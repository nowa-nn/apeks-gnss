import { computed, ref } from 'vue';
import {
  adminLogin,
  fetchAdminCms,
  fetchStoreCms,
  rollbackAdminCms,
  saveAdminCms,
  uploadAdminFile,
  verifyAdminToken,
} from '../lib/medusa.js';

const TOKEN_KEY = 'apeks_medusa_admin_token';
const ACTIVE_KEY = 'apeks_editor_active';

const adminToken = ref('');
const isAuthChecking = ref(false);
const isEditMode = ref(false);
const isPreviewMode = ref(false);
const activePageKey = ref('homepage');
const activeTarget = ref(null);
const pendingPanel = ref('');
const editorError = ref('');
const editorNotice = ref('');

const registry = new Map();

export function createCmsDocument(key, cloneDefaultFn, mergeFn) {
  if (registry.has(key)) return registry.get(key);

  const data = ref(cloneDefaultFn());
  const publishedJson = ref(JSON.stringify(data.value));
  const publishedMeta = ref(null);
  const history = ref([]);
  const isLoading = ref(false);
  const isLoaded = ref(false);
  const isSaving = ref(false);
  let loadedPublic = false;

  const isDirty = computed(() => JSON.stringify(data.value) !== publishedJson.value);

  function applySnapshot(snapshot) {
    if (snapshot?.data) {
      const merged = mergeFn(snapshot.data);
      data.value = merged;
      publishedJson.value = JSON.stringify(merged);
      publishedMeta.value = { version: snapshot.version, saved_at: snapshot.saved_at };
    } else {
      const def = cloneDefaultFn();
      data.value = def;
      publishedJson.value = JSON.stringify(def);
      publishedMeta.value = null;
    }
  }

  async function loadPublic(force = false) {
    if (loadedPublic && !force) return;
    isLoading.value = true;
    try {
      const snapshot = await fetchStoreCms(key);
      if (snapshot?.data && (!adminToken.value || !isDirty.value)) {
        applySnapshot(snapshot);
      } else if (!snapshot?.data && !adminToken.value) {
        publishedMeta.value = null;
      }
      loadedPublic = true;
    } catch (err) {
      console.warn(`CMS ${key}:`, err?.message || err);
    } finally {
      isLoading.value = false;
      isLoaded.value = true;
    }
  }

  async function loadAdmin() {
    if (!adminToken.value) return;
    try {
      const res = await fetchAdminCms(adminToken.value, key);
      history.value = Array.isArray(res.history) ? res.history : [];
      if (res.current?.data && !isDirty.value) {
        applySnapshot(res.current);
      } else if (res.current) {
        publishedMeta.value = { version: res.current.version, saved_at: res.current.saved_at };
      }
      isLoaded.value = true;
    } catch (err) {
      if (err.status === 401 || err.status === 403) {
        clearStoredSession();
        editorError.value = 'Сессия администратора истекла, войдите снова';
      } else {
        editorError.value = err.message || 'Не удалось загрузить данные CMS';
      }
    }
  }

  async function publish(silent = false) {
    if (!adminToken.value) return false;
    isSaving.value = true;
    editorError.value = '';
    try {
      const res = await saveAdminCms(adminToken.value, key, data.value);
      history.value = Array.isArray(res.history) ? res.history : [];
      applySnapshot(res.current);
      if (!silent) {
        setNotice(`Опубликована версия v${res.current.version}`);
      }
      return true;
    } catch (err) {
      if (err.status === 401 || err.status === 403) {
        clearStoredSession();
      }
      editorError.value = err.message || 'Не удалось сохранить изменения';
      return false;
    } finally {
      isSaving.value = false;
    }
  }

  async function rollback(version) {
    if (!adminToken.value) return false;
    isSaving.value = true;
    editorError.value = '';
    try {
      const res = await rollbackAdminCms(adminToken.value, key, Number(version));
      history.value = Array.isArray(res.history) ? res.history : [];
      applySnapshot(res.current);
      setNotice(`Восстановлена версия v${version} (новая v${res.current.version})`);
      return true;
    } catch (err) {
      if (err.status === 401 || err.status === 403) {
        clearStoredSession();
      }
      editorError.value = err.message || 'Не удалось восстановить версию';
      return false;
    } finally {
      isSaving.value = false;
    }
  }

  function discard() {
    data.value = JSON.parse(publishedJson.value);
    setNotice('Несохранённые правки отменены');
  }

  function resetToDefaults() {
    data.value = cloneDefaultFn();
    setNotice('Загружены стандартные значения. Нажмите «Опубликовать», чтобы сохранить.');
  }

  const doc = {
    key,
    data,
    publishedMeta,
    history,
    isDirty,
    isLoading,
    isLoaded,
    isSaving,
    loadPublic,
    loadAdmin,
    publish,
    rollback,
    discard,
    resetToDefaults,
  };
  registry.set(key, doc);
  return doc;
}

function clearStoredSession() {
  adminToken.value = '';
  activeTarget.value = null;
  if (typeof sessionStorage !== 'undefined') {
    sessionStorage.removeItem(TOKEN_KEY);
  }
}

function setNotice(msg) {
  editorNotice.value = msg;
  if (msg) {
    setTimeout(() => {
      if (editorNotice.value === msg) editorNotice.value = '';
    }, 4500);
  }
}

export function useCmsEditor() {
  const isAuthenticated = computed(() => Boolean(adminToken.value));
  const showOverlays = computed(() => isEditMode.value && isAuthenticated.value && !isPreviewMode.value);

  async function validateStoredSession() {
    if (typeof sessionStorage === 'undefined') return false;
    const stored = sessionStorage.getItem(TOKEN_KEY) || '';
    if (!stored) {
      adminToken.value = '';
      return false;
    }
    if (adminToken.value === stored) {
      applyPendingPanel();
      return true;
    }
    isAuthChecking.value = true;
    try {
      await verifyAdminToken(stored);
      adminToken.value = stored;
      await loadAllAdminStates();
      applyPendingPanel();
      return true;
    } catch {
      sessionStorage.removeItem(TOKEN_KEY);
      adminToken.value = '';
      activeTarget.value = null;
      return false;
    } finally {
      isAuthChecking.value = false;
    }
  }

  function applyPendingPanel() {
    if (!pendingPanel.value || !adminToken.value) return;
    if (pendingPanel.value === 'pages') {
      openPanel('__pages');
    } else if (pendingPanel.value === 'navigation') {
      openPanel('__navigation');
    }
    pendingPanel.value = '';
  }

  function detectEditParam() {
    if (typeof window === 'undefined') return false;
    const params = new URLSearchParams(window.location.search);
    const panelParam = params.get('panel') || '';
    if (panelParam === 'pages' || panelParam === 'navigation') {
      pendingPanel.value = panelParam;
    }
    const hasEditQuery = params.get('edit') === '1' || params.get('edit') === 'true';
    const hasStoredActive = typeof sessionStorage !== 'undefined' && sessionStorage.getItem(ACTIVE_KEY) === '1';

    if (hasEditQuery) {
      sessionStorage.setItem(ACTIVE_KEY, '1');
      isEditMode.value = true;
      validateStoredSession();
      return true;
    }
    if (hasStoredActive && typeof sessionStorage !== 'undefined' && sessionStorage.getItem(TOKEN_KEY)) {
      isEditMode.value = true;
      validateStoredSession();
      return true;
    }
    if (hasStoredActive) {
      sessionStorage.removeItem(ACTIVE_KEY);
    }
    return false;
  }

  async function loadAllPublicCms() {
    await Promise.all([...registry.values()].map((doc) => doc.loadPublic()));
  }

  async function loadAllAdminStates() {
    if (!adminToken.value) return;
    await Promise.all([...registry.values()].map((doc) => doc.loadAdmin()));
  }

  async function loginEditor(email, password) {
    editorError.value = '';
    const token = await adminLogin(email, password);
    adminToken.value = token;
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(TOKEN_KEY, token);
      sessionStorage.setItem(ACTIVE_KEY, '1');
    }
    isEditMode.value = true;
    await loadAllAdminStates();
    applyPendingPanel();
    setNotice('Вход выполнен');
  }

  function logoutEditor() {
    clearStoredSession();
  }

  function exitEditMode() {
    isEditMode.value = false;
    isPreviewMode.value = false;
    activeTarget.value = null;
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.removeItem(ACTIVE_KEY);
    }
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (url.searchParams.has('edit')) {
        url.searchParams.delete('edit');
        window.history.replaceState({}, '', url.pathname + url.search + url.hash);
      }
    }
  }

  async function uploadMedia(file, onProgress = null) {
    if (!adminToken.value) throw new Error('Требуется авторизация');
    return uploadAdminFile(adminToken.value, file, onProgress);
  }

  function selectTarget(section, index = null, pageKey = activePageKey.value, blockIndex = null) {
    if (!isEditMode.value || isPreviewMode.value || !isAuthenticated.value) return;
    activeTarget.value = { pageKey, section, index, blockIndex };
  }

  function openPanel(panelSection) {
    if (!isEditMode.value || !isAuthenticated.value) return;
    isPreviewMode.value = false;
    activeTarget.value = { pageKey: '__global', section: panelSection, index: 0, blockIndex: null };
  }

  function setPageKey(key) {
    if (activePageKey.value !== key) {
      activePageKey.value = key;
      if (activeTarget.value && activeTarget.value.pageKey !== '__global') {
        activeTarget.value = null;
      }
    }
  }

  function getDocument(key) {
    return registry.get(key) || null;
  }

  function getAllDocuments() {
    return [...registry.values()];
  }

  async function publishAllDirty() {
    if (!adminToken.value) return false;
    const dirtyDocs = [...registry.values()].filter((d) => d.isDirty.value);
    if (!dirtyDocs.length) return true;
    const results = await Promise.all(dirtyDocs.map((d) => d.publish(true)));
    if (results.every(Boolean)) {
      const msg = dirtyDocs.length === 1
        ? `Опубликована версия v${dirtyDocs[0].publishedMeta.value?.version || 1}`
        : `Опубликованы изменения (${dirtyDocs.length} разд.)`;
      setNotice(msg);
      return true;
    }
    return false;
  }

  return {
    adminToken,
    isAuthChecking,
    isEditMode,
    isPreviewMode,
    isAuthenticated,
    showOverlays,
    activePageKey,
    activeTarget,
    editorError,
    editorNotice,
    detectEditParam,
    validateStoredSession,
    loadAllPublicCms,
    loadAllAdminStates,
    loginEditor,
    logoutEditor,
    exitEditMode,
    uploadMedia,
    selectTarget,
    openPanel,
    setPageKey,
    setNotice,
    getDocument,
    getAllDocuments,
    publishAllDirty,
  };
}
