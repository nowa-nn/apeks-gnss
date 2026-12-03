<script setup>
import { computed, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { useHomepage } from '../../composables/useHomepage.js';
import { useNews } from '../../composables/useNews.js';
import { useNavigation } from '../../composables/useNavigation.js';
import { usePages } from '../../composables/usePages.js';
import { useInstructions } from '../../composables/useInstructions.js';
import { useServicesCms } from '../../composables/useServicesCms.js';
import { useVideosCms } from '../../composables/useVideosCms.js';
import { products } from '../../data/products.js';
import { resolveAsset } from '../../utils/assets.js';
import LinkTargetPicker from './LinkTargetPicker.vue';
import PagesAndNavPanels from './PagesAndNavPanels.vue';

const router = useRouter();

const {
  homepage,
  publishedMeta: homepageMeta,
  history: homepageHistory,
  isDirty: isHomepageDirty,
  isSaving: isHomepageSaving,
  isAuthChecking,
  isEditMode,
  isPreviewMode,
  isAuthenticated,
  activePageKey,
  activeTarget,
  editorError,
  editorNotice,
  loginEditor,
  logoutEditor,
  exitEditMode,
  publishChanges: publishHomepage,
  rollbackToVersion: rollbackHomepage,
  discardChanges: discardHomepage,
  resetToTemplateDefaults: resetHomepageDefaults,
  uploadMedia,
  selectTarget,
  openPanel,
  getDocument,
  getAllDocuments,
  publishAllDirty,
} = useHomepage();

const { newsData, addNewsItem } = useNews();
useNavigation();
const { customPages } = usePages();
useInstructions();
useServicesCms();
useVideosCms();

const email = ref('');
const password = ref('');
const loginError = ref('');
const isLoggingIn = ref(false);
const showHistory = ref(false);
const historyDocKey = ref('homepage');
const uploadingField = ref('');
const uploadError = ref('');

const docLabels = {
  homepage: 'Главная',
  navigation: 'Меню хедера',
  pages: 'Созданные страницы',
  instructions: 'Инструкции и ПО',
  services: 'Услуги и сервис',
  videos: 'Видео',
  news: 'Новости',
};

const pageSectionLabels = {
  homepage: {
    hero: 'Hero-слайдер',
    catalog: 'Каталог оборудования',
    services: 'Услуги и сервис',
    featured: 'Лучшие предложения',
    about: 'О компании',
    videos: 'Видеообзоры',
    downloads: 'Центр загрузок',
    news: 'Новости на главной',
    contacts: 'Контакты и форма',
  },
  news: {
    newsHeader: 'Заголовок страницы новостей',
    newsItem: 'Карточки новостей',
  },
  instructions: {
    instructionsCard: 'Карточки инструкций и ПО',
  },
  services: {
    servicesCard: 'Карточки услуг',
  },
  videos: {
    videosCard: 'Карточки видео',
  },
  pages: {
    pageBlock: 'Редактор страницы',
  },
};

const globalSectionTitles = {
  __pages: 'Страницы сайта',
  __navigation: 'Меню хедера',
};

const activeSection = computed(() => activeTarget.value?.section || '');
const activeIndex = computed(() =>
  typeof activeTarget.value?.index === 'number' ? activeTarget.value.index : 0
);

const drawerTitle = computed(() => {
  if (globalSectionTitles[activeSection.value]) {
    return globalSectionTitles[activeSection.value];
  }
  const map = pageSectionLabels[activePageKey.value] || {};
  return map[activeSection.value] || docLabels[activePageKey.value] || 'Параметры';
});

const currentSectionLabels = computed(() => pageSectionLabels[activePageKey.value] || null);

const allDocs = computed(() => getAllDocuments());
const dirtyDocs = computed(() => allDocs.value.filter((d) => d.isDirty.value));
const hasAnyDirty = computed(() => dirtyDocs.value.length > 0);
const isAnySaving = computed(() => allDocs.value.some((d) => d.isSaving.value));

const activePageDoc = computed(() => {
  if (activeSection.value === '__navigation') return getDocument('navigation');
  return getDocument(activePageKey.value) || getDocument('homepage');
});

const historyDoc = computed(() => getDocument(historyDocKey.value) || activePageDoc.value);
const totalHistoryCount = computed(() => activePageDoc.value?.history.value?.length || 0);

watch(
  [() => activePageKey.value, () => activeSection.value],
  ([key, sec]) => {
    uploadError.value = '';
    if (sec === '__navigation') {
      historyDocKey.value = 'navigation';
    } else if (docLabels[key]) {
      historyDocKey.value = key;
    }
  },
  { immediate: true }
);

function toggleHistoryModal() {
  if (!showHistory.value) {
    historyDocKey.value = activeSection.value === '__navigation' ? 'navigation' : (docLabels[activePageKey.value] ? activePageKey.value : 'homepage');
  }
  showHistory.value = !showHistory.value;
}

async function handleRollbackVersion(version) {
  const doc = historyDoc.value;
  if (!doc) return;
  const ok = await doc.rollback(version);
  if (ok) {
    showHistory.value = false;
  }
}

function discardAllChanges() {
  for (const doc of dirtyDocs.value) {
    doc.discard();
  }
}

function switchEditorPage(pagePath) {
  showHistory.value = false;
  router.push({ path: pagePath, query: { edit: '1' } });
}

function toggleNewsSelection(newsId) {
  if (!Array.isArray(homepage.value.newsSection.selectedIds)) {
    homepage.value.newsSection.selectedIds = [];
  }
  const list = homepage.value.newsSection.selectedIds;
  const idx = list.indexOf(newsId);
  if (idx >= 0) {
    list.splice(idx, 1);
  } else {
    list.push(newsId);
  }
}

function isNewsSelected(newsId) {
  return (
    Array.isArray(homepage.value.newsSection.selectedIds) &&
    homepage.value.newsSection.selectedIds.includes(newsId)
  );
}

const selectedNewsObjects = computed(() => {
  const ids = homepage.value.newsSection.selectedIds || [];
  const all = newsData.value.items || [];
  return ids.map((id) => all.find((n) => n.id === id)).filter(Boolean);
});

const currentNewsItem = computed(() => {
  if (activeSection.value !== 'newsItem') return null;
  const items = newsData.value.items || [];
  return items[activeIndex.value] || items[0] || null;
});

function removeNewsItemAt(idx) {
  const items = newsData.value.items || [];
  if (!items.length) return;
  const [removed] = items.splice(idx, 1);
  if (removed?.id && Array.isArray(homepage.value.newsSection.selectedIds)) {
    homepage.value.newsSection.selectedIds = homepage.value.newsSection.selectedIds.filter(
      (id) => id !== removed.id
    );
  }
  if (items.length > 0) {
    selectTarget('newsItem', Math.max(0, idx - 1), 'news');
  } else {
    activeTarget.value = null;
  }
}

async function handleLogin() {
  loginError.value = '';
  isLoggingIn.value = true;
  try {
    await loginEditor(email.value, password.value);
    password.value = '';
  } catch (err) {
    loginError.value = err.message || 'Не удалось войти';
  } finally {
    isLoggingIn.value = false;
  }
}

function formatDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

async function handleFileUpload(event, onDone, key = 'file') {
  const file = event.target?.files?.[0];
  if (!file) return;
  uploadingField.value = key;
  uploadError.value = '';
  try {
    const url = await uploadMedia(file);
    onDone(url);
  } catch (err) {
    uploadError.value = err.message || 'Ошибка загрузки файла';
  } finally {
    uploadingField.value = '';
    if (event.target) event.target.value = '';
  }
}

function moveItem(arr, index, delta) {
  const next = index + delta;
  if (!Array.isArray(arr) || next < 0 || next >= arr.length) return index;
  const [item] = arr.splice(index, 1);
  arr.splice(next, 0, item);
  return next;
}

function addHeroSlide() {
  homepage.value.heroSlides.push({
    id: `slide-${Date.now()}`,
    title: 'Новый слайд APEKS',
    description: 'Краткое описание оборудования или предложения',
    buttonText: 'Смотреть в каталоге',
    buttonLink: '/catalog',
    bgColor: '#080d1c',
    desktopImage: 'assets/banner-1-2-1.png',
    desktopWebp: '',
    mobileImage: 'assets/banner-1-2-1.png',
    mobileWebp: '',
  });
  selectTarget('hero', homepage.value.heroSlides.length - 1);
}

function removeHeroSlide(idx) {
  if (homepage.value.heroSlides.length <= 1) return;
  homepage.value.heroSlides.splice(idx, 1);
  selectTarget('hero', Math.max(0, idx - 1));
}

function setHeroDesktopImage(slide, url) {
  slide.desktopImage = url;
  slide.desktopWebp = '';
  if (!slide.mobileImage || slide.mobileImage === slide.desktopImage) {
    slide.mobileImage = url;
    slide.mobileWebp = '';
  }
}

function setHeroMobileImage(slide, url) {
  slide.mobileImage = url;
  slide.mobileWebp = '';
}

function addListItem(section, list, template) {
  list.push({ ...template, id: `${section}-${Date.now()}` });
  selectTarget(section, list.length - 1);
}

function removeListItem(section, list, idx) {
  if (list.length <= 1) return;
  list.splice(idx, 1);
  selectTarget(section, Math.max(0, idx - 1));
}

const currentSlide = computed(() => {
  if (activeSection.value !== 'hero') return null;
  const slides = homepage.value.heroSlides;
  return slides[activeIndex.value] || slides[0] || null;
});

function setSelectedIndex(idx) {
  if (!activeTarget.value) return;
  activeTarget.value = {
    pageKey: activeTarget.value.pageKey || activePageKey.value,
    section: activeTarget.value.section,
    index: idx,
    blockIndex: activeTarget.value.blockIndex ?? null,
  };
}
</script>

<template>
  <Teleport to="body">
    <div v-if="isEditMode" class="font-sans">
      <!-- LOGIN MODAL (WHEN UNAUTHENTICATED) -->
      <div
        v-if="!isAuthenticated"
        class="fixed inset-0 z-[95] bg-zinc-950/50 backdrop-blur-xs flex items-center justify-center p-4"
      >
        <div class="w-full max-w-md bg-white rounded-xl border border-zinc-200 shadow-2xl p-6 space-y-5">
          <div class="flex items-start justify-between gap-3">
            <div>
              <h2 class="text-base font-semibold text-zinc-900">Редактор сайта APEKS</h2>
              <p class="text-xs text-zinc-500 mt-1">
                Авторизуйтесь под учётной записью администратора для управления содержимым сайта.
              </p>
            </div>
            <button
              type="button"
              @click="exitEditMode"
              class="text-zinc-400 hover:text-zinc-700 p-1 cursor-pointer"
              title="Закрыть"
            >
              ✕
            </button>
          </div>

          <div v-if="isAuthChecking" class="py-6 text-center text-xs text-zinc-500">
            Проверка активной сессии...
          </div>

          <form v-else @submit.prevent="handleLogin" class="space-y-3.5" autocomplete="off">
            <div>
              <label class="block text-xs font-medium text-zinc-700 mb-1">Email администратора</label>
              <input
                v-model="email"
                type="email"
                required
                autocomplete="username"
                class="w-full h-9 px-3 rounded-md border border-zinc-200 text-xs text-zinc-900 focus:outline-none focus:border-zinc-400"
                placeholder="name@company.ru"
              />
            </div>
            <div>
              <label class="block text-xs font-medium text-zinc-700 mb-1">Пароль</label>
              <input
                v-model="password"
                type="password"
                required
                autocomplete="current-password"
                class="w-full h-9 px-3 rounded-md border border-zinc-200 text-xs text-zinc-900 focus:outline-none focus:border-zinc-400"
                placeholder="••••••••"
              />
            </div>

            <p v-if="loginError || editorError" class="text-xs text-rose-600 font-medium">
              {{ loginError || editorError }}
            </p>

            <div class="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                @click="exitEditMode"
                class="h-8 px-3.5 rounded-md border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-700 cursor-pointer"
              >
                Отмена
              </button>
              <button
                type="submit"
                :disabled="isLoggingIn"
                class="h-8 px-4 rounded-md bg-zinc-900 hover:bg-zinc-800 disabled:opacity-50 text-white text-xs font-medium cursor-pointer"
              >
                {{ isLoggingIn ? 'Вход...' : 'Войти' }}
              </button>
            </div>
          </form>
        </div>
      </div>

      <!-- MEDUSA-STYLE WORKSPACE BAR & INSPECTOR -->
      <div v-else>
        <!-- TOP TOOLBAR (z-[90] ABOVE DRAWER) -->
        <div class="fixed top-0 inset-x-0 z-[90] h-14 bg-white border-b border-zinc-200 text-zinc-900 shadow-xs">
          <div class="h-full px-3 sm:px-5 flex items-center justify-between gap-3 overflow-x-auto no-scrollbar">
            <!-- Left Navigation & Managers -->
            <div class="flex items-center gap-2 shrink-0">
              <button
                type="button"
                @click="openPanel('__pages')"
                :class="[
                  'h-8 px-3 rounded-md border text-xs font-medium transition whitespace-nowrap cursor-pointer',
                  activeSection === '__pages'
                    ? 'bg-zinc-900 text-white border-zinc-900'
                    : 'bg-white border-zinc-200 text-zinc-900 hover:bg-zinc-50'
                ]"
              >
                Страницы сайта
              </button>

              <button
                type="button"
                @click="openPanel('__navigation')"
                :class="[
                  'h-8 px-3 rounded-md border text-xs font-medium transition whitespace-nowrap cursor-pointer',
                  activeSection === '__navigation'
                    ? 'bg-zinc-900 text-white border-zinc-900'
                    : 'bg-white border-zinc-200 text-zinc-900 hover:bg-zinc-50'
                ]"
              >
                Меню хедера
              </button>

              <span class="hidden md:inline-block h-4 w-px bg-zinc-200 mx-0.5"></span>

              <span class="hidden md:inline text-xs text-zinc-500 whitespace-nowrap">
                {{ docLabels[activePageKey] || 'Раздел' }}
              </span>

              <select
                v-if="currentSectionLabels"
                :value="currentSectionLabels[activeSection] ? activeSection : ''"
                @change="selectTarget($event.target.value, 0)"
                class="hidden sm:block h-8 px-2.5 rounded-md border border-zinc-200 bg-zinc-50 text-xs text-zinc-900 focus:outline-none focus:border-zinc-400 cursor-pointer max-w-[200px]"
              >
                <option value="" disabled>Выбрать блок...</option>
                <option v-for="(label, key) in currentSectionLabels" :key="key" :value="key">
                  {{ label }}
                </option>
              </select>
            </div>

            <!-- Right Actions -->
            <div class="flex items-center gap-2 shrink-0">
              <span v-if="hasAnyDirty" class="hidden xl:inline text-xs text-amber-700 font-medium whitespace-nowrap">
                Есть несохранённые правки ({{ dirtyDocs.length }})
              </span>
              <span v-else-if="activePageDoc?.publishedMeta?.value" class="hidden xl:inline text-xs text-zinc-500 whitespace-nowrap">
                v{{ activePageDoc.publishedMeta.value.version }}
              </span>

              <button
                type="button"
                @click="isPreviewMode = !isPreviewMode"
                :class="[
                  'h-8 px-3 rounded-md border text-xs font-medium transition whitespace-nowrap cursor-pointer',
                  isPreviewMode
                    ? 'bg-zinc-900 text-white border-zinc-900'
                    : 'bg-white border-zinc-200 text-zinc-800 hover:bg-zinc-50'
                ]"
              >
                {{ isPreviewMode ? 'К правкам' : 'Просмотр' }}
              </button>

              <button
                type="button"
                @click="toggleHistoryModal"
                :class="[
                  'h-8 px-3 rounded-md border text-xs font-medium transition whitespace-nowrap cursor-pointer',
                  showHistory
                    ? 'bg-zinc-900 text-white border-zinc-900'
                    : 'bg-white border-zinc-200 text-zinc-800 hover:bg-zinc-50'
                ]"
              >
                История ({{ totalHistoryCount }})
              </button>

              <button
                v-if="hasAnyDirty"
                type="button"
                @click="discardAllChanges"
                class="h-8 px-3 rounded-md border border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-700 text-xs font-medium whitespace-nowrap cursor-pointer"
              >
                Отменить
              </button>

              <button
                type="button"
                :disabled="isAnySaving || !hasAnyDirty"
                @click="publishAllDirty"
                class="h-8 px-3.5 rounded-md bg-zinc-900 hover:bg-zinc-800 disabled:opacity-40 text-white text-xs font-medium transition whitespace-nowrap cursor-pointer"
              >
                {{ isAnySaving ? 'Сохранение...' : 'Опубликовать' }}
              </button>

              <button
                type="button"
                @click="logoutEditor(); exitEditMode()"
                class="h-8 px-3 rounded-md border border-zinc-200 bg-white hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 text-zinc-700 text-xs font-medium transition whitespace-nowrap cursor-pointer"
              >
                Выйти
              </button>
            </div>
          </div>
        </div>

        <!-- VERSION HISTORY MODAL / POPOVER (z-[95] ALWAYS ABOVE EVERYTHING) -->
        <div
          v-if="showHistory"
          class="fixed inset-0 z-[95] bg-zinc-950/25 flex items-start justify-end pt-16 px-4 sm:px-6"
          @click.self="showHistory = false"
        >
          <div class="w-full max-w-sm bg-white border border-zinc-200 rounded-xl shadow-2xl overflow-hidden text-xs text-zinc-900">
            <div class="px-4 py-3 border-b border-zinc-200 flex items-center justify-between gap-2 bg-zinc-50">
              <h3 class="text-sm font-semibold text-zinc-900">История версий</h3>
              <button type="button" @click="showHistory = false" class="text-zinc-400 hover:text-zinc-700 p-1 cursor-pointer">✕</button>
            </div>

            <div class="p-4 space-y-3">
              <div>
                <label class="block text-zinc-600 mb-1">Раздел</label>
                <select
                  v-model="historyDocKey"
                  class="w-full h-8 px-2.5 rounded-md border border-zinc-200 bg-white text-zinc-900 cursor-pointer"
                >
                  <option v-for="(label, key) in docLabels" :key="key" :value="key">
                    {{ label }}
                  </option>
                </select>
              </div>

              <div v-if="historyDoc?.publishedMeta?.value" class="p-2.5 rounded-lg border border-zinc-200 bg-zinc-50">
                <div class="font-medium text-zinc-900">
                  Текущая версия: v{{ historyDoc.publishedMeta.value.version }}
                </div>
                <div class="text-[11px] text-zinc-500 mt-0.5">
                  Сохранена: {{ formatDate(historyDoc.publishedMeta.value.saved_at) }}
                </div>
              </div>
              <div v-else class="p-2.5 rounded-lg border border-zinc-200 bg-zinc-50 text-zinc-600">
                Используются базовые данные витрины (ещё не публиковалось).
              </div>

              <div v-if="!(historyDoc?.history?.value?.length)" class="py-4 text-center text-zinc-500">
                Сохранённых предыдущих версий для этого раздела пока нет. Они появятся после повторной публикации изменений.
              </div>

              <div v-else class="max-h-64 overflow-y-auto divide-y divide-zinc-200 border border-zinc-200 rounded-lg">
                <div
                  v-for="item in historyDoc.history.value"
                  :key="item.version"
                  class="px-3 py-2.5 flex items-center justify-between gap-3 bg-white"
                >
                  <div>
                    <div class="font-medium text-zinc-900">Версия v{{ item.version }}</div>
                    <div class="text-[11px] text-zinc-500">{{ formatDate(item.saved_at) }}</div>
                  </div>
                  <button
                    type="button"
                    :disabled="historyDoc.isSaving.value"
                    @click="handleRollbackVersion(item.version)"
                    class="h-7 px-2.5 rounded-md border border-zinc-200 bg-white hover:bg-zinc-900 hover:text-white hover:border-zinc-900 font-medium transition cursor-pointer shrink-0"
                  >
                    Восстановить
                  </button>
                </div>
              </div>

              <div class="pt-2 border-t border-zinc-200">
                <button
                  type="button"
                  @click="historyDoc?.resetToDefaults(); showHistory = false"
                  class="w-full h-8 rounded-md border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 font-medium cursor-pointer"
                >
                  Сбросить раздел к исходным настройкам
                </button>
              </div>
            </div>
          </div>
        </div>

        <!-- FLOATING NOTICE / ERROR TOAST -->
        <div
          v-if="editorNotice || editorError"
          class="fixed bottom-5 left-1/2 -translate-x-1/2 z-[95] px-4 py-2 rounded-lg shadow-lg text-xs font-medium border"
          :class="editorError ? 'bg-rose-600 text-white border-rose-700' : 'bg-zinc-900 text-white border-zinc-800'"
        >
          {{ editorError || editorNotice }}
        </div>

        <!-- RIGHT SIDE INSPECTOR DRAWER (MEDUSA STYLE) -->
        <aside
          v-if="activeTarget && !isPreviewMode"
          class="fixed top-14 right-0 bottom-0 w-full sm:w-[440px] z-[85] bg-white border-l border-zinc-200 shadow-lg flex flex-col"
        >
          <div class="px-5 py-3.5 border-b border-zinc-200 flex items-center justify-between bg-zinc-50 shrink-0">
            <h3 class="text-sm font-semibold text-zinc-900 truncate pr-2">
              {{ drawerTitle }}
            </h3>
            <button
              type="button"
              @click="activeTarget = null"
              class="w-7 h-7 rounded-md hover:bg-zinc-200/70 text-zinc-500 hover:text-zinc-900 flex items-center justify-center cursor-pointer"
              aria-label="Закрыть панель"
            >
              ✕
            </button>
          </div>

          <div class="flex-1 overflow-y-auto p-5 space-y-5 text-xs text-zinc-900">
            <p v-if="uploadError" class="p-2.5 rounded-md bg-rose-50 border border-rose-200 text-rose-700 font-medium">
              {{ uploadError }}
            </p>

            <!-- PAGES MANAGER, HEADER MENU, CUSTOM PAGE BUILDER & SECTION CARDS -->
            <PagesAndNavPanels
              v-if="
                activeSection === '__pages' ||
                activeSection === '__navigation' ||
                activeSection === 'pageBlock' ||
                activeSection === 'instructionsCard' ||
                activeSection === 'servicesCard' ||
                activeSection === 'videosCard'
              "
            />

            <!-- 1. HERO SLIDER (STYLE CONTROLS REMOVED) -->
            <template v-else-if="activeSection === 'hero' && currentSlide">
              <div class="space-y-2">
                <div class="flex items-center justify-between">
                  <span class="font-semibold text-zinc-900">Слайды ({{ homepage.heroSlides.length }})</span>
                  <button
                    type="button"
                    @click="addHeroSlide"
                    class="h-7 px-2.5 rounded-md bg-zinc-900 hover:bg-zinc-800 text-white font-medium cursor-pointer"
                  >
                    + Добавить слайд
                  </button>
                </div>
                <div class="flex flex-wrap gap-1.5">
                  <button
                    v-for="(slide, idx) in homepage.heroSlides"
                    :key="slide.id || idx"
                    type="button"
                    @click="setSelectedIndex(idx)"
                    :class="[
                      'px-3 py-1 rounded-md border font-medium cursor-pointer transition',
                      idx === activeIndex
                        ? 'bg-zinc-900 text-white border-zinc-900'
                        : 'bg-white text-zinc-800 border-zinc-200 hover:bg-zinc-50'
                    ]"
                  >
                    Слайд {{ idx + 1 }}
                  </button>
                </div>
                <div class="flex items-center gap-1.5 pt-1">
                  <button
                    type="button"
                    :disabled="activeIndex <= 0"
                    @click="setSelectedIndex(moveItem(homepage.heroSlides, activeIndex, -1))"
                    class="h-7 px-2.5 rounded-md border border-zinc-200 disabled:opacity-40 cursor-pointer"
                  >
                    ← Влево
                  </button>
                  <button
                    type="button"
                    :disabled="activeIndex >= homepage.heroSlides.length - 1"
                    @click="setSelectedIndex(moveItem(homepage.heroSlides, activeIndex, 1))"
                    class="h-7 px-2.5 rounded-md border border-zinc-200 disabled:opacity-40 cursor-pointer"
                  >
                    Вправо →
                  </button>
                  <button
                    type="button"
                    :disabled="homepage.heroSlides.length <= 1"
                    @click="removeHeroSlide(activeIndex)"
                    class="ml-auto h-7 px-2.5 rounded-md text-rose-600 hover:bg-rose-50 disabled:opacity-40 cursor-pointer"
                  >
                    Удалить
                  </button>
                </div>
              </div>

              <div class="space-y-3 pt-3 border-t border-zinc-200">
                <div>
                  <label class="block text-zinc-600 mb-1">Заголовок</label>
                  <input v-model="currentSlide.title" type="text" class="w-full h-8 px-2.5 rounded-md border border-zinc-200 focus:outline-none focus:border-zinc-400" />
                </div>
                <div>
                  <label class="block text-zinc-600 mb-1">Описание</label>
                  <textarea v-model="currentSlide.description" rows="3" class="w-full p-2.5 rounded-md border border-zinc-200 focus:outline-none focus:border-zinc-400" />
                </div>
                <div>
                  <label class="block text-zinc-600 mb-1">Текст кнопки</label>
                  <input v-model="currentSlide.buttonText" type="text" class="w-full h-8 px-2.5 rounded-md border border-zinc-200 focus:outline-none focus:border-zinc-400" />
                </div>
                <div>
                  <label class="block text-zinc-600 mb-1">Ссылка кнопки</label>
                  <LinkTargetPicker
                    :model-url="currentSlide.buttonLink"
                    :allow-products="true"
                    placeholder="/product/apeks_ap10"
                    @update:model-url="currentSlide.buttonLink = $event"
                  />
                </div>

                <div class="p-3 rounded-lg bg-zinc-50 border border-zinc-200 space-y-2">
                  <div class="flex items-center justify-between">
                    <span class="font-medium text-zinc-800">Фото баннера (Десктоп)</span>
                    <label class="h-7 px-2.5 rounded-md bg-zinc-900 hover:bg-zinc-800 text-white font-medium flex items-center cursor-pointer">
                      {{ uploadingField === 'hero-desktop' ? 'Загрузка...' : 'Загрузить фото' }}
                      <input
                        type="file"
                        accept="image/*"
                        class="hidden"
                        @change="handleFileUpload($event, (url) => setHeroDesktopImage(currentSlide, url), 'hero-desktop')"
                      />
                    </label>
                  </div>
                  <img
                    v-if="currentSlide.desktopImage"
                    :src="resolveAsset(currentSlide.desktopImage)"
                    class="w-full h-24 object-cover rounded border border-zinc-200 bg-zinc-900"
                  />
                  <input
                    :value="currentSlide.desktopImage"
                    @input="setHeroDesktopImage(currentSlide, $event.target.value)"
                    type="text"
                    class="w-full h-8 px-2.5 rounded-md border border-zinc-200 bg-white font-mono text-[11px]"
                    placeholder="assets/... или /static/..."
                  />
                </div>

                <div class="p-3 rounded-lg bg-zinc-50 border border-zinc-200 space-y-2">
                  <div class="flex items-center justify-between">
                    <span class="font-medium text-zinc-800">Фото баннера (Мобильное)</span>
                    <label class="h-7 px-2.5 rounded-md bg-zinc-900 hover:bg-zinc-800 text-white font-medium flex items-center cursor-pointer">
                      {{ uploadingField === 'hero-mobile' ? 'Загрузка...' : 'Загрузить фото' }}
                      <input
                        type="file"
                        accept="image/*"
                        class="hidden"
                        @change="handleFileUpload($event, (url) => setHeroMobileImage(currentSlide, url), 'hero-mobile')"
                      />
                    </label>
                  </div>
                  <img
                    v-if="currentSlide.mobileImage"
                    :src="resolveAsset(currentSlide.mobileImage)"
                    class="w-full h-20 object-cover rounded border border-zinc-200 bg-zinc-900"
                  />
                  <input
                    :value="currentSlide.mobileImage"
                    @input="setHeroMobileImage(currentSlide, $event.target.value)"
                    type="text"
                    class="w-full h-8 px-2.5 rounded-md border border-zinc-200 bg-white font-mono text-[11px]"
                    placeholder="assets/... или /static/..."
                  />
                </div>
              </div>
            </template>

            <!-- 2. CATALOG SECTION -->
            <template v-else-if="activeSection === 'catalog'">
              <div class="space-y-3">
                <div>
                  <label class="block text-zinc-600 mb-1">Заголовок блока</label>
                  <input v-model="homepage.catalogSection.title" type="text" class="w-full h-8 px-2.5 rounded-md border border-zinc-200" />
                </div>
                <div class="grid grid-cols-2 gap-2">
                  <div>
                    <label class="block text-zinc-600 mb-1">Кнопка «Смотреть все»</label>
                    <input v-model="homepage.catalogSection.buttonText" type="text" class="w-full h-8 px-2.5 rounded-md border border-zinc-200" />
                  </div>
                  <div>
                    <label class="block text-zinc-600 mb-1">Ссылка кнопки</label>
                    <input v-model="homepage.catalogSection.buttonLink" type="text" class="w-full h-8 px-2.5 rounded-md border border-zinc-200" />
                  </div>
                </div>
              </div>

              <div class="pt-3 border-t border-zinc-200 space-y-3">
                <div class="flex items-center justify-between">
                  <span class="font-semibold text-zinc-900">Категории</span>
                  <button
                    type="button"
                    @click="addListItem('catalog', homepage.catalogSection.categories, { title: 'Новая категория', image: 'assets/ap40_laser.png', link: '/catalog' })"
                    class="h-7 px-2.5 rounded-md bg-zinc-900 text-white font-medium cursor-pointer"
                  >
                    + Добавить
                  </button>
                </div>
                <div
                  v-for="(cat, idx) in homepage.catalogSection.categories"
                  :key="cat.id || idx"
                  :class="['p-3 rounded-lg border space-y-2', idx === activeIndex ? 'border-zinc-900 bg-zinc-50' : 'border-zinc-200 bg-white']"
                >
                  <div class="flex items-center justify-between gap-2">
                    <span class="font-medium">{{ idx + 1 }}. {{ cat.title }}</span>
                    <div class="flex items-center gap-1">
                      <button type="button" :disabled="idx === 0" @click="moveItem(homepage.catalogSection.categories, idx, -1)" class="w-6 h-6 border border-zinc-200 rounded disabled:opacity-30 cursor-pointer">↑</button>
                      <button type="button" :disabled="idx === homepage.catalogSection.categories.length - 1" @click="moveItem(homepage.catalogSection.categories, idx, 1)" class="w-6 h-6 border border-zinc-200 rounded disabled:opacity-30 cursor-pointer">↓</button>
                      <button type="button" :disabled="homepage.catalogSection.categories.length <= 1" @click="removeListItem('catalog', homepage.catalogSection.categories, idx)" class="w-6 h-6 text-rose-600 cursor-pointer">✕</button>
                    </div>
                  </div>
                  <input v-model="cat.title" type="text" class="w-full h-8 px-2.5 rounded-md border border-zinc-200 bg-white" placeholder="Название" />
                  <input v-model="cat.link" type="text" class="w-full h-8 px-2.5 rounded-md border border-zinc-200 bg-white font-mono text-[11px]" placeholder="/catalog?category=..." />
                  <div class="flex items-center gap-2">
                    <img :src="resolveAsset(cat.image)" class="w-9 h-9 object-contain rounded border border-zinc-200 bg-white p-1 shrink-0" />
                    <input v-model="cat.image" type="text" class="flex-1 h-8 px-2 rounded-md border border-zinc-200 bg-white font-mono text-[11px]" />
                    <label class="h-8 px-2.5 rounded-md bg-zinc-900 text-white font-medium flex items-center cursor-pointer shrink-0">
                      {{ uploadingField === `cat-${idx}` ? '...' : 'Фото' }}
                      <input type="file" accept="image/*" class="hidden" @change="handleFileUpload($event, (u) => { cat.image = u; }, `cat-${idx}`)" />
                    </label>
                  </div>
                </div>
              </div>
            </template>

            <!-- 3. SERVICES SECTION -->
            <template v-else-if="activeSection === 'services'">
              <div class="space-y-3">
                <div>
                  <label class="block text-zinc-600 mb-1">Заголовок блока</label>
                  <input v-model="homepage.servicesSection.title" type="text" class="w-full h-8 px-2.5 rounded-md border border-zinc-200" />
                </div>
                <div class="grid grid-cols-2 gap-2">
                  <div>
                    <label class="block text-zinc-600 mb-1">Текст ссылки</label>
                    <input v-model="homepage.servicesSection.allLinkText" type="text" class="w-full h-8 px-2.5 rounded-md border border-zinc-200" />
                  </div>
                  <div>
                    <label class="block text-zinc-600 mb-1">URL ссылки</label>
                    <input v-model="homepage.servicesSection.allLinkUrl" type="text" class="w-full h-8 px-2.5 rounded-md border border-zinc-200" />
                  </div>
                </div>
              </div>
              <div class="pt-3 border-t border-zinc-200 space-y-3">
                <div class="flex items-center justify-between">
                  <span class="font-semibold text-zinc-900">Карточки услуг</span>
                  <button
                    type="button"
                    @click="addListItem('services', homepage.servicesSection.items, { title: 'Новая услуга', description: 'Описание услуги', buttonText: 'Оставить заявку', contactSubject: 'Заявка на услугу' })"
                    class="h-7 px-2.5 rounded-md bg-zinc-900 text-white font-medium cursor-pointer"
                  >
                    + Добавить
                  </button>
                </div>
                <div
                  v-for="(srv, idx) in homepage.servicesSection.items"
                  :key="srv.id || idx"
                  :class="['p-3 rounded-lg border space-y-2', idx === activeIndex ? 'border-zinc-900 bg-zinc-50' : 'border-zinc-200 bg-white']"
                >
                  <div class="flex items-center justify-between">
                    <span class="font-medium">{{ idx + 1 }}. {{ srv.title }}</span>
                    <div class="flex items-center gap-1">
                      <button type="button" :disabled="idx === 0" @click="moveItem(homepage.servicesSection.items, idx, -1)" class="w-6 h-6 border border-zinc-200 rounded disabled:opacity-30 cursor-pointer">↑</button>
                      <button type="button" :disabled="idx === homepage.servicesSection.items.length - 1" @click="moveItem(homepage.servicesSection.items, idx, 1)" class="w-6 h-6 border border-zinc-200 rounded disabled:opacity-30 cursor-pointer">↓</button>
                      <button type="button" :disabled="homepage.servicesSection.items.length <= 1" @click="removeListItem('services', homepage.servicesSection.items, idx)" class="w-6 h-6 text-rose-600 cursor-pointer">✕</button>
                    </div>
                  </div>
                  <input v-model="srv.title" type="text" class="w-full h-8 px-2.5 rounded-md border border-zinc-200 bg-white" placeholder="Заголовок" />
                  <textarea v-model="srv.description" rows="2" class="w-full p-2 rounded-md border border-zinc-200 bg-white" placeholder="Описание" />
                  <div class="grid grid-cols-2 gap-2">
                    <input v-model="srv.buttonText" type="text" class="h-8 px-2.5 rounded-md border border-zinc-200 bg-white" placeholder="Кнопка" />
                    <input v-model="srv.contactSubject" type="text" class="h-8 px-2.5 rounded-md border border-zinc-200 bg-white" placeholder="Тема в форму" />
                  </div>
                </div>
              </div>
            </template>

            <!-- 4. FEATURED PRODUCTS -->
            <template v-else-if="activeSection === 'featured'">
              <div>
                <label class="block text-zinc-600 mb-1">Заголовок блока</label>
                <input v-model="homepage.featuredSection.title" type="text" class="w-full h-8 px-2.5 rounded-md border border-zinc-200" />
              </div>
              <div class="pt-3 border-t border-zinc-200 space-y-3">
                <div class="flex items-center justify-between">
                  <span class="font-semibold text-zinc-900">Товары в подборке</span>
                  <button
                    type="button"
                    @click="addListItem('featured', homepage.featuredSection.items, { slug: products[0]?.slug || 'apeks_ap10', description: products[0]?.shortDesc || '', customImage: '', buttonText: 'Подробнее' })"
                    class="h-7 px-2.5 rounded-md bg-zinc-900 text-white font-medium cursor-pointer"
                  >
                    + Добавить
                  </button>
                </div>
                <div
                  v-for="(item, idx) in homepage.featuredSection.items"
                  :key="item.id || idx"
                  :class="['p-3 rounded-lg border space-y-2', idx === activeIndex ? 'border-zinc-900 bg-zinc-50' : 'border-zinc-200 bg-white']"
                >
                  <div class="flex items-center justify-between">
                    <span class="font-medium">Карточка {{ idx + 1 }}</span>
                    <div class="flex items-center gap-1">
                      <button type="button" :disabled="idx === 0" @click="moveItem(homepage.featuredSection.items, idx, -1)" class="w-6 h-6 border border-zinc-200 rounded disabled:opacity-30 cursor-pointer">↑</button>
                      <button type="button" :disabled="idx === homepage.featuredSection.items.length - 1" @click="moveItem(homepage.featuredSection.items, idx, 1)" class="w-6 h-6 border border-zinc-200 rounded disabled:opacity-30 cursor-pointer">↓</button>
                      <button type="button" :disabled="homepage.featuredSection.items.length <= 1" @click="removeListItem('featured', homepage.featuredSection.items, idx)" class="w-6 h-6 text-rose-600 cursor-pointer">✕</button>
                    </div>
                  </div>
                  <select v-model="item.slug" class="w-full h-8 px-2.5 rounded-md border border-zinc-200 bg-white font-medium">
                    <option v-for="p in products" :key="p.slug" :value="p.slug">
                      {{ p.title }} ({{ p.article }})
                    </option>
                  </select>
                  <textarea v-model="item.description" rows="2" class="w-full p-2 rounded-md border border-zinc-200 bg-white" placeholder="Краткое описание" />
                  <div class="flex items-center gap-2">
                    <input v-model="item.customImage" type="text" class="flex-1 h-8 px-2 rounded-md border border-zinc-200 bg-white font-mono text-[11px]" placeholder="Своё фото (пусто = из товара)" />
                    <label class="h-8 px-2.5 rounded-md bg-zinc-900 text-white font-medium flex items-center cursor-pointer shrink-0">
                      {{ uploadingField === `feat-${idx}` ? '...' : 'Фото' }}
                      <input type="file" accept="image/*" class="hidden" @change="handleFileUpload($event, (u) => { item.customImage = u; }, `feat-${idx}`)" />
                    </label>
                  </div>
                </div>
              </div>
            </template>

            <!-- 5. ABOUT SECTION -->
            <template v-else-if="activeSection === 'about'">
              <div class="space-y-3">
                <div>
                  <label class="block text-zinc-600 mb-1">Заголовок</label>
                  <input v-model="homepage.aboutSection.title" type="text" class="w-full h-8 px-2.5 rounded-md border border-zinc-200" />
                </div>
                <div>
                  <label class="block text-zinc-600 mb-1">Основной текст</label>
                  <textarea v-model="homepage.aboutSection.description" rows="4" class="w-full p-2.5 rounded-md border border-zinc-200" />
                </div>
              </div>
              <div class="pt-3 border-t border-zinc-200 space-y-3">
                <span class="font-semibold text-zinc-900 block">Карточки преимуществ</span>
                <div
                  v-for="(card, idx) in homepage.aboutSection.cards"
                  :key="card.id || idx"
                  :class="['p-3 rounded-lg border space-y-2', idx === activeIndex ? 'border-zinc-900 bg-zinc-50' : 'border-zinc-200 bg-white']"
                >
                  <input v-model="card.title" type="text" class="w-full h-8 px-2.5 rounded-md border border-zinc-200 bg-white" />
                  <textarea v-model="card.text" rows="2" class="w-full p-2 rounded-md border border-zinc-200 bg-white" />
                </div>
              </div>
            </template>

            <!-- 6. VIDEOS SECTION -->
            <template v-else-if="activeSection === 'videos'">
              <div class="space-y-3">
                <div>
                  <label class="block text-zinc-600 mb-1">Заголовок</label>
                  <input v-model="homepage.videosSection.title" type="text" class="w-full h-8 px-2.5 rounded-md border border-zinc-200" />
                </div>
                <div>
                  <label class="block text-zinc-600 mb-1">Подзаголовок</label>
                  <textarea v-model="homepage.videosSection.subtitle" rows="2" class="w-full p-2 rounded-md border border-zinc-200" />
                </div>
              </div>
              <div class="pt-3 border-t border-zinc-200 space-y-3">
                <div class="flex items-center justify-between">
                  <span class="font-semibold text-zinc-900">Видеоролики на главной</span>
                  <button
                    type="button"
                    @click="addListItem('videos', homepage.videosSection.items, { title: 'Новое видео', description: 'Описание видеообзора', duration: '1 мин', image: 'assets/video_preview_lineup.jpg', linkText: 'Смотреть', videoUrl: '', contactSubject: 'Видео APEKS' })"
                    class="h-7 px-2.5 rounded-md bg-zinc-900 text-white font-medium cursor-pointer"
                  >
                    + Добавить
                  </button>
                </div>
                <div
                  v-for="(vid, idx) in homepage.videosSection.items"
                  :key="vid.id || idx"
                  :class="['p-3 rounded-lg border space-y-2', idx === activeIndex ? 'border-zinc-900 bg-zinc-50' : 'border-zinc-200 bg-white']"
                >
                  <div class="flex items-center justify-between">
                    <span class="font-medium">{{ idx + 1 }}. {{ vid.title }}</span>
                    <div class="flex items-center gap-1">
                      <button type="button" :disabled="idx === 0" @click="moveItem(homepage.videosSection.items, idx, -1)" class="w-6 h-6 border border-zinc-200 rounded disabled:opacity-30 cursor-pointer">↑</button>
                      <button type="button" :disabled="idx === homepage.videosSection.items.length - 1" @click="moveItem(homepage.videosSection.items, idx, 1)" class="w-6 h-6 border border-zinc-200 rounded disabled:opacity-30 cursor-pointer">↓</button>
                      <button type="button" :disabled="homepage.videosSection.items.length <= 1" @click="removeListItem('videos', homepage.videosSection.items, idx)" class="w-6 h-6 text-rose-600 cursor-pointer">✕</button>
                    </div>
                  </div>
                  <input v-model="vid.title" type="text" class="w-full h-8 px-2.5 rounded-md border border-zinc-200 bg-white" placeholder="Название" />
                  <textarea v-model="vid.description" rows="2" class="w-full p-2 rounded-md border border-zinc-200 bg-white" placeholder="Описание" />
                  <div class="grid grid-cols-2 gap-2">
                    <input v-model="vid.duration" type="text" class="h-8 px-2.5 rounded-md border border-zinc-200 bg-white" placeholder="Длительность" />
                    <input v-model="vid.linkText" type="text" class="h-8 px-2.5 rounded-md border border-zinc-200 bg-white" placeholder="Текст ссылки" />
                  </div>
                  <input v-model="vid.videoUrl" type="text" class="w-full h-8 px-2.5 rounded-md border border-zinc-200 bg-white font-mono text-[11px]" placeholder="Ссылка на видео" />
                  <div class="flex items-center gap-2">
                    <img :src="resolveAsset(vid.image)" class="w-12 h-8 object-cover rounded border bg-white shrink-0" />
                    <input v-model="vid.image" type="text" class="flex-1 h-8 px-2 rounded-md border border-zinc-200 bg-white font-mono text-[11px]" />
                    <label class="h-8 px-2.5 rounded-md bg-zinc-900 text-white font-medium flex items-center cursor-pointer shrink-0">
                      {{ uploadingField === `vid-${idx}` ? '...' : 'Превью' }}
                      <input type="file" accept="image/*" class="hidden" @change="handleFileUpload($event, (u) => { vid.image = u; }, `vid-${idx}`)" />
                    </label>
                  </div>
                </div>
              </div>
            </template>

            <!-- 7. DOWNLOADS SECTION -->
            <template v-else-if="activeSection === 'downloads'">
              <div class="space-y-3">
                <div>
                  <label class="block text-zinc-600 mb-1">Заголовок</label>
                  <input v-model="homepage.downloadsSection.title" type="text" class="w-full h-8 px-2.5 rounded-md border border-zinc-200" />
                </div>
                <div>
                  <label class="block text-zinc-600 mb-1">Подзаголовок</label>
                  <input v-model="homepage.downloadsSection.subtitle" type="text" class="w-full h-8 px-2.5 rounded-md border border-zinc-200" />
                </div>
              </div>
              <div class="pt-3 border-t border-zinc-200 space-y-3">
                <div class="flex items-center justify-between">
                  <span class="font-semibold text-zinc-900">Файлы для скачивания</span>
                  <button
                    type="button"
                    @click="addListItem('downloads', homepage.downloadsSection.items, { title: 'Новый файл', subtitle: 'Инструкция • PDF', buttonText: 'Скачать', fileUrl: '', contactSubject: 'Запрос файла' })"
                    class="h-7 px-2.5 rounded-md bg-zinc-900 text-white font-medium cursor-pointer"
                  >
                    + Добавить
                  </button>
                </div>
                <div
                  v-for="(dl, idx) in homepage.downloadsSection.items"
                  :key="dl.id || idx"
                  :class="['p-3 rounded-lg border space-y-2', idx === activeIndex ? 'border-zinc-900 bg-zinc-50' : 'border-zinc-200 bg-white']"
                >
                  <div class="flex items-center justify-between">
                    <span class="font-medium">{{ idx + 1 }}. {{ dl.title }}</span>
                    <div class="flex items-center gap-1">
                      <button type="button" :disabled="idx === 0" @click="moveItem(homepage.downloadsSection.items, idx, -1)" class="w-6 h-6 border border-zinc-200 rounded disabled:opacity-30 cursor-pointer">↑</button>
                      <button type="button" :disabled="idx === homepage.downloadsSection.items.length - 1" @click="moveItem(homepage.downloadsSection.items, idx, 1)" class="w-6 h-6 border border-zinc-200 rounded disabled:opacity-30 cursor-pointer">↓</button>
                      <button type="button" :disabled="homepage.downloadsSection.items.length <= 1" @click="removeListItem('downloads', homepage.downloadsSection.items, idx)" class="w-6 h-6 text-rose-600 cursor-pointer">✕</button>
                    </div>
                  </div>
                  <input v-model="dl.title" type="text" class="w-full h-8 px-2.5 rounded-md border border-zinc-200 bg-white" placeholder="Название" />
                  <input v-model="dl.subtitle" type="text" class="w-full h-8 px-2.5 rounded-md border border-zinc-200 bg-white" placeholder="Подпись (формат)" />
                  <div class="flex items-center gap-2">
                    <input v-model="dl.fileUrl" type="text" class="flex-1 h-8 px-2 rounded-md border border-zinc-200 bg-white font-mono text-[11px]" placeholder="URL файла (пусто = форма)" />
                    <label class="h-8 px-2.5 rounded-md bg-zinc-900 text-white font-medium flex items-center cursor-pointer shrink-0">
                      {{ uploadingField === `dl-${idx}` ? '...' : 'Файл' }}
                      <input type="file" class="hidden" @change="handleFileUpload($event, (u) => { dl.fileUrl = u; }, `dl-${idx}`)" />
                    </label>
                  </div>
                </div>
              </div>
            </template>

            <!-- 8. HOMEPAGE NEWS SELECTOR -->
            <template v-else-if="activeSection === 'news'">
              <div class="space-y-3">
                <div>
                  <label class="block text-zinc-600 mb-1">Заголовок блока</label>
                  <input v-model="homepage.newsSection.title" type="text" class="w-full h-8 px-2.5 rounded-md border border-zinc-200" />
                </div>
                <div>
                  <label class="block text-zinc-600 mb-1">Подзаголовок</label>
                  <input v-model="homepage.newsSection.subtitle" type="text" class="w-full h-8 px-2.5 rounded-md border border-zinc-200" />
                </div>
                <div>
                  <label class="block text-zinc-600 mb-1">Текст ссылки на все новости</label>
                  <input v-model="homepage.newsSection.allLinkText" type="text" class="w-full h-8 px-2.5 rounded-md border border-zinc-200" />
                </div>
              </div>

              <div class="pt-3 border-t border-zinc-200 space-y-2.5">
                <div class="font-semibold text-zinc-900">Порядок на главной ({{ selectedNewsObjects.length }})</div>
                <div v-if="!selectedNewsObjects.length" class="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-800">
                  Отметьте нужные новости ниже.
                </div>
                <div v-else class="space-y-1.5">
                  <div
                    v-for="(item, idx) in selectedNewsObjects"
                    :key="item.id"
                    class="p-2 rounded-md border border-zinc-200 bg-zinc-50 flex items-center justify-between gap-2"
                  >
                    <span class="font-medium truncate">{{ idx + 1 }}. {{ item.title }}</span>
                    <div class="flex items-center gap-1 shrink-0">
                      <button type="button" :disabled="idx === 0" @click="moveItem(homepage.newsSection.selectedIds, idx, -1)" class="w-6 h-6 border border-zinc-200 rounded bg-white disabled:opacity-30 cursor-pointer">↑</button>
                      <button type="button" :disabled="idx === selectedNewsObjects.length - 1" @click="moveItem(homepage.newsSection.selectedIds, idx, 1)" class="w-6 h-6 border border-zinc-200 rounded bg-white disabled:opacity-30 cursor-pointer">↓</button>
                      <button type="button" @click="toggleNewsSelection(item.id)" class="w-6 h-6 text-rose-600 cursor-pointer">✕</button>
                    </div>
                  </div>
                </div>
              </div>

              <div class="pt-3 border-t border-zinc-200 space-y-2.5">
                <span class="font-semibold text-zinc-900 block">Существующие новости</span>
                <div class="space-y-1.5 max-h-60 overflow-y-auto pr-1">
                  <label
                    v-for="item in newsData.items"
                    :key="item.id"
                    class="p-2.5 rounded-lg border border-zinc-200 hover:border-zinc-400 flex items-start gap-2.5 cursor-pointer bg-white"
                  >
                    <input
                      type="checkbox"
                      :checked="isNewsSelected(item.id)"
                      @change="toggleNewsSelection(item.id)"
                      class="mt-0.5 w-4 h-4 accent-zinc-900 cursor-pointer shrink-0"
                    />
                    <img :src="resolveAsset(item.image)" class="w-10 h-8 object-cover rounded border border-zinc-200 shrink-0" />
                    <div class="min-w-0">
                      <div class="font-medium text-zinc-900 leading-snug line-clamp-2">{{ item.title }}</div>
                      <div class="text-[11px] text-zinc-500 mt-0.5">
                        {{ item.date || 'Без даты' }} <span v-if="item.published === false">· Скрыта</span>
                      </div>
                    </div>
                  </label>
                </div>

                <button
                  type="button"
                  @click="switchEditorPage('/news')"
                  class="w-full h-8 px-3 rounded-md bg-zinc-900 hover:bg-zinc-800 text-white font-medium transition cursor-pointer"
                >
                  Перейти к управлению новостями →
                </button>
              </div>
            </template>

            <!-- NEWS PAGE: HEADER -->
            <template v-else-if="activeSection === 'newsHeader'">
              <div class="space-y-3">
                <div>
                  <label class="block text-zinc-600 mb-1">Заголовок страницы новостей</label>
                  <input v-model="newsData.title" type="text" class="w-full h-8 px-2.5 rounded-md border border-zinc-200" />
                </div>
                <div>
                  <label class="block text-zinc-600 mb-1">Подзаголовок</label>
                  <textarea v-model="newsData.subtitle" rows="3" class="w-full p-2.5 rounded-md border border-zinc-200" />
                </div>
              </div>
            </template>

            <!-- NEWS PAGE: BLOG ITEMS + CUSTOM PAGE BUTTON LINK -->
            <template v-else-if="activeSection === 'newsItem'">
              <div class="space-y-2.5">
                <div class="flex items-center justify-between">
                  <span class="font-semibold text-zinc-900">Карточки и статьи ({{ newsData.items.length }})</span>
                  <button
                    type="button"
                    @click="addNewsItem"
                    class="h-7 px-2.5 rounded-md bg-zinc-900 hover:bg-zinc-800 text-white font-medium cursor-pointer"
                  >
                    + Добавить новость
                  </button>
                </div>

                <div class="flex flex-wrap gap-1.5">
                  <button
                    v-for="(item, idx) in newsData.items"
                    :key="item.id || idx"
                    type="button"
                    @click="setSelectedIndex(idx)"
                    :class="[
                      'px-2.5 py-1 rounded-md border font-medium cursor-pointer transition max-w-[180px] truncate',
                      idx === activeIndex
                        ? 'bg-zinc-900 text-white border-zinc-900'
                        : 'bg-white text-zinc-800 border-zinc-200 hover:bg-zinc-50'
                    ]"
                  >
                    {{ idx + 1 }}. {{ item.title }}
                  </button>
                </div>
              </div>

              <div v-if="currentNewsItem" class="space-y-3 pt-3 border-t border-zinc-200">
                <div class="flex items-center gap-1.5">
                  <button
                    type="button"
                    :disabled="activeIndex <= 0"
                    @click="setSelectedIndex(moveItem(newsData.items, activeIndex, -1))"
                    class="h-7 px-2.5 rounded-md border border-zinc-200 disabled:opacity-40 cursor-pointer"
                  >
                    ↑ Выше
                  </button>
                  <button
                    type="button"
                    :disabled="activeIndex >= newsData.items.length - 1"
                    @click="setSelectedIndex(moveItem(newsData.items, activeIndex, 1))"
                    class="h-7 px-2.5 rounded-md border border-zinc-200 disabled:opacity-40 cursor-pointer"
                  >
                    ↓ Ниже
                  </button>
                  <button
                    type="button"
                    @click="removeNewsItemAt(activeIndex)"
                    class="ml-auto h-7 px-2.5 rounded-md text-rose-600 hover:bg-rose-50 cursor-pointer"
                  >
                    Удалить
                  </button>
                </div>

                <label class="flex items-center gap-2 p-2.5 rounded-md bg-zinc-50 border border-zinc-200 cursor-pointer">
                  <input
                    type="checkbox"
                    :checked="currentNewsItem.published !== false"
                    @change="currentNewsItem.published = $event.target.checked"
                    class="w-4 h-4 accent-zinc-900 cursor-pointer"
                  />
                  <span class="font-medium text-zinc-900">Опубликована на сайте</span>
                </label>

                <div>
                  <label class="block text-zinc-600 mb-1">Заголовок новости</label>
                  <input v-model="currentNewsItem.title" type="text" class="w-full h-8 px-2.5 rounded-md border border-zinc-200" />
                </div>

                <div class="grid grid-cols-2 gap-2">
                  <div>
                    <label class="block text-zinc-600 mb-1">Дата</label>
                    <input v-model="currentNewsItem.date" type="date" class="w-full h-8 px-2.5 rounded-md border border-zinc-200" />
                  </div>
                  <div>
                    <label class="block text-zinc-600 mb-1">Рубрика</label>
                    <input v-model="currentNewsItem.category" type="text" class="w-full h-8 px-2.5 rounded-md border border-zinc-200" placeholder="Новости" />
                  </div>
                </div>

                <div>
                  <label class="block text-zinc-600 mb-1">Краткий анонс (для карточки)</label>
                  <textarea v-model="currentNewsItem.summary" rows="3" class="w-full p-2.5 rounded-md border border-zinc-200" />
                </div>

                <div>
                  <label class="block text-zinc-600 mb-1">Полный текст статьи</label>
                  <textarea v-model="currentNewsItem.content" rows="5" class="w-full p-2.5 rounded-md border border-zinc-200" />
                </div>

                <div class="p-3 rounded-lg bg-zinc-50 border border-zinc-200 space-y-2">
                  <div class="flex items-center justify-between">
                    <span class="font-medium text-zinc-800">Обложка новости</span>
                    <label class="h-7 px-2.5 rounded-md bg-zinc-900 hover:bg-zinc-800 text-white font-medium flex items-center cursor-pointer">
                      {{ uploadingField === 'news-cover' ? 'Загрузка...' : 'Загрузить фото' }}
                      <input
                        type="file"
                        accept="image/*"
                        class="hidden"
                        @change="handleFileUpload($event, (u) => { currentNewsItem.image = u; }, 'news-cover')"
                      />
                    </label>
                  </div>
                  <img v-if="currentNewsItem.image" :src="resolveAsset(currentNewsItem.image)" class="w-full h-24 object-cover rounded border bg-white" />
                  <input v-model="currentNewsItem.image" type="text" class="w-full h-8 px-2.5 rounded-md border border-zinc-200 bg-white font-mono text-[11px]" />
                </div>

                <div>
                  <label class="block text-zinc-600 mb-1">Текст кнопки карточки</label>
                  <input v-model="currentNewsItem.buttonText" type="text" class="w-full h-8 px-2.5 rounded-md border border-zinc-200" />
                </div>

                <div>
                  <label class="block text-zinc-600 mb-1">Переход по кнопке карточки (статья или страница)</label>
                  <LinkTargetPicker
                    :model-url="currentNewsItem.linkUrl"
                    :model-page-id="currentNewsItem.linkPageId"
                    :allow-article-option="true"
                    :allow-products="true"
                    placeholder="Пусто = открыть статью в блоге"
                    @update:model-url="currentNewsItem.linkUrl = $event"
                    @update:model-page-id="currentNewsItem.linkPageId = $event"
                  />
                  <p v-if="!customPages.length" class="text-[11px] text-zinc-500 mt-1">
                    Чтобы привязать к кнопке новую страницу, создайте её в разделе «Страницы сайта».
                  </p>
                </div>
              </div>
            </template>

            <!-- 9. CONTACTS SECTION -->
            <template v-else-if="activeSection === 'contacts'">
              <div class="space-y-3">
                <div>
                  <label class="block text-zinc-600 mb-1">Заголовок</label>
                  <input v-model="homepage.contactsSection.title" type="text" class="w-full h-8 px-2.5 rounded-md border border-zinc-200" />
                </div>
                <div>
                  <label class="block text-zinc-600 mb-1">Подзаголовок</label>
                  <textarea v-model="homepage.contactsSection.subtitle" rows="3" class="w-full p-2 rounded-md border border-zinc-200" />
                </div>
                <div>
                  <label class="block text-zinc-600 mb-1">Пункты списка (по одному в строке)</label>
                  <textarea
                    :value="homepage.contactsSection.bullets.join('\n')"
                    @input="homepage.contactsSection.bullets = $event.target.value.split('\n').filter(Boolean)"
                    rows="3"
                    class="w-full p-2 rounded-md border border-zinc-200"
                  />
                </div>
                <div class="grid grid-cols-2 gap-2">
                  <div>
                    <label class="block text-zinc-600 mb-1">Телефон (текст)</label>
                    <input v-model="homepage.contactsSection.phone" type="text" class="w-full h-8 px-2.5 rounded-md border border-zinc-200" />
                  </div>
                  <div>
                    <label class="block text-zinc-600 mb-1">Телефон (tel:)</label>
                    <input v-model="homepage.contactsSection.phoneHref" type="text" class="w-full h-8 px-2.5 rounded-md border border-zinc-200" />
                  </div>
                </div>
                <div>
                  <label class="block text-zinc-600 mb-1">Email</label>
                  <input v-model="homepage.contactsSection.email" type="text" class="w-full h-8 px-2.5 rounded-md border border-zinc-200" />
                </div>
              </div>
            </template>
          </div>
        </aside>
      </div>
    </div>
  </Teleport>
</template>
