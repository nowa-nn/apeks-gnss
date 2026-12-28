import { reactive } from 'vue';
import { products } from '../data/products.js';
import {
  DEFAULT_CATEGORIES,
  LEGACY_CATEGORY_ALIASES,
  calcDiscountPercent,
  cloneDefaultFilters,
  mergeCatalogFilters,
  normalizeTextToken,
} from '../data/filterDefaults.js';
import { getMedusaBaseUrl, normalizeMediaUrl } from '../utils/assets.js';

const apiUrl = getMedusaBaseUrl();
const publishableKey = import.meta.env.VITE_MEDUSA_PUBLISHABLE_KEY;

export const catalogState = reactive({
  loaded: false,
  error: '',
  categories: DEFAULT_CATEGORIES.map((c) => ({ ...c })),
  filters: cloneDefaultFilters(),
});

async function request(path, options = {}) {
  if (!publishableKey) throw new Error('Ключ витрины Medusa не настроен');
  const response = await fetch(`${apiUrl}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      'x-publishable-api-key': publishableKey,
      ...options.headers,
    },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const err = new Error(body.message || `Ошибка сервера (${response.status})`);
    err.status = response.status;
    throw err;
  }
  return body;
}

async function adminRequest(path, token, options = {}) {
  if (!token) throw new Error('Требуется вход администратора');
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
  const headers = {
    Authorization: `Bearer ${token}`,
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...options.headers,
  };
  const response = await fetch(`${apiUrl}${path}`, {
    cache: 'no-store',
    ...options,
    headers,
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const err = new Error(body.message || `Ошибка сервера (${response.status})`);
    err.status = response.status;
    throw err;
  }
  return body;
}

let storeDataPromise;

async function safeOptionalRequest(path) {
  try {
    return await request(path);
  } catch {
    return null;
  }
}

async function getStoreData() {
  if (!storeDataPromise) {
    storeDataPromise = (async () => {
      const [{ regions }, catRes, filterRes] = await Promise.all([
        request('/store/regions'),
        safeOptionalRequest('/store/product-categories?limit=200'),
        safeOptionalRequest('/store/cms/catalog_filters'),
      ]);
      const region = regions.find((item) => item.currency_code === 'rub');
      if (!region) throw new Error('Регион России в Medusa не найден');
      const query = new URLSearchParams({
        region_id: region.id,
        limit: '100',
        fields: '*categories,*images,*tags,*type,+metadata',
      });
      const { products: medusaProducts } = await request(`/store/products?${query}`);
      return {
        region,
        medusaProducts,
        medusaCategories: catRes?.product_categories || [],
        remoteFilters: filterRes?.content?.data || filterRes?.content || null,
      };
    })().catch((error) => {
      storeDataPromise = null;
      throw error;
    });
  }
  return storeDataPromise;
}

function baseVariant(product) {
  return product.variants?.find((variant) => variant.sku?.endsWith('-base')) || product.variants?.[0];
}

function variantPrice(variant) {
  return variant?.calculated_price?.calculated_amount;
}

function inferLegacyId(cat) {
  const nameNorm = normalizeTextToken(cat.name);
  const handleNorm = normalizeTextToken(cat.handle);
  for (const [legacyId, targetName] of Object.entries(LEGACY_CATEGORY_ALIASES)) {
    const targetNorm = normalizeTextToken(targetName);
    if (nameNorm === targetNorm || handleNorm === targetNorm || handleNorm === legacyId) {
      return legacyId;
    }
  }
  return handleNorm || cat.id;
}

function applyRemoteToItem(item, remote, isNewProduct) {
  const meta = remote.metadata && typeof remote.metadata === 'object' ? remote.metadata : {};
  const variants = Array.isArray(remote.variants) ? remote.variants : [];
  const base = baseVariant(remote);
  const amount = variantPrice(base);

  item.medusaId = remote.id;
  item.handle = remote.handle;
  if (remote.title) item.title = remote.title;
  if (typeof remote.subtitle === 'string' && (isNewProduct || meta.subtitle_configured || remote.subtitle)) {
    item.subtitle = remote.subtitle;
  }
  if (typeof remote.description === 'string' && (isNewProduct || remote.description)) {
    item.description = remote.description;
  }
  if (typeof meta.short_desc === 'string' && (isNewProduct || meta.short_desc.trim())) {
    item.shortDesc = meta.short_desc;
  }
  if (typeof meta.article === 'string' && meta.article.trim()) {
    item.article = meta.article.trim();
  }
  if (typeof meta.manufacturer === 'string' && meta.manufacturer.trim()) {
    item.manufacturer = meta.manufacturer.trim();
  } else if (isNewProduct && !item.manufacturer) {
    item.manufacturer = 'APEKS';
  }
  if (typeof meta.in_stock === 'boolean') {
    item.inStock = meta.in_stock;
  }
  if (typeof meta.stock_note === 'string' && meta.stock_note.trim()) {
    item.stockNote = meta.stock_note;
  }
  if (typeof meta.badge === 'string') {
    item.badge = meta.badge;
  }

  // Categories
  if (Array.isArray(remote.categories) && remote.categories.length > 0) {
    item.category = remote.categories[0].name;
    item.categoryIds = remote.categories.map((c) => c.id);
    item.categoryHandles = remote.categories.map((c) => c.handle).filter(Boolean);
  } else if (isNewProduct) {
    item.category = '';
    item.categoryIds = [];
    item.categoryHandles = [];
  }

  // Images & thumbnail
  const uploadedGallery = (remote.images || [])
    .map((img) => normalizeMediaUrl(img?.url))
    .filter(Boolean);
  const remoteThumb = remote.thumbnail ? normalizeMediaUrl(remote.thumbnail) : '';
  const hasCustomThumb = remoteThumb && (
    isNewProduct ||
    remoteThumb.includes('/static/') ||
    remoteThumb.includes('apeksgnss.ru/assets/')
  );
  if (hasCustomThumb) {
    item.mainImage = remoteThumb;
  } else if (isNewProduct && uploadedGallery.length > 0) {
    item.mainImage = uploadedGallery[0];
  } else if (isNewProduct && !item.mainImage) {
    item.mainImage = 'assets/client_title_apeks_ap10.png';
  }
  if (uploadedGallery.length > 0) {
    item.gallery = uploadedGallery;
  } else if (hasCustomThumb && (!Array.isArray(item.gallery) || item.gallery.length === 0 || isNewProduct || meta.gallery_configured)) {
    item.gallery = [item.mainImage];
  } else if (isNewProduct) {
    item.gallery = [item.mainImage];
  }

  // Base price & discount
  if (typeof amount === 'number') {
    item.price = amount;
  }
  const metaOldPrice = meta.old_price !== undefined && meta.old_price !== null ? Number(meta.old_price) : null;
  const metaDiscountPercent = meta.discount_percent !== undefined && meta.discount_percent !== null ? Number(meta.discount_percent) : 0;
  if (metaOldPrice && metaOldPrice > (item.price || 0)) {
    item.oldPrice = metaOldPrice;
    item.discountPercent = calcDiscountPercent(item.price, metaOldPrice, metaDiscountPercent);
  } else if (metaDiscountPercent > 0 && metaDiscountPercent < 100 && (item.price || 0) > 0) {
    item.oldPrice = Math.round(item.price / (1 - metaDiscountPercent / 100));
    item.discountPercent = Math.round(metaDiscountPercent);
  } else if ('old_price' in meta || 'discount_percent' in meta) {
    item.oldPrice = null;
    item.discountPercent = 0;
  }

  // Kits & Variants
  const kitCfg = meta.kit_config && typeof meta.kit_config === 'object' ? meta.kit_config : null;
  const variantOldPrices = meta.variant_old_prices && typeof meta.variant_old_prices === 'object' ? meta.variant_old_prices : {};
  item.baseVariantId = base?.id || null;
  item.medusaVariants = variants.map((v) => ({
    id: v.id,
    sku: v.sku || '',
    title: v.title || 'Базовая',
    price: typeof variantPrice(v) === 'number' ? variantPrice(v) : (item.price || 0),
    oldPrice: variantOldPrices[v.id] ?? variantOldPrices[v.sku] ?? null,
  }));

  const isLegacyStdSku = (sku) =>
    Boolean(sku && (sku.endsWith('-base') || sku.endsWith('-software') || sku.endsWith('-controller') || sku.endsWith('-full')));

  if (kitCfg?.mode === 'variants') {
    item.kitMode = 'variants';
    item.kitAddons = [];
    item.kitComboVariants = {};
    const orderMap = new Map();
    if (Array.isArray(kitCfg.variants)) {
      kitCfg.variants.forEach((kv, i) => {
        if (kv.sku) orderMap.set(kv.sku, i);
        if (kv.title) orderMap.set(`t:${kv.title}`, i);
      });
    }
    item.kitVariants = [...item.medusaVariants].sort((a, b) => {
      const ia = orderMap.get(a.sku) ?? orderMap.get(`t:${a.title}`) ?? 999;
      const ib = orderMap.get(b.sku) ?? orderMap.get(`t:${b.title}`) ?? 999;
      return ia - ib;
    });
    item.kitOptions = null;
    item.kit = {
      ...(item.kit || {}),
      hasBonusPole: false,
    };
  } else if (kitCfg?.mode === 'addons') {
    item.kitMode = 'addons';
    item.kitVariants = [];
    const basePrice = typeof amount === 'number' ? amount : (item.price || 0);
    const kitMasks = meta.kit_masks && typeof meta.kit_masks === 'object' ? meta.kit_masks : {};
    const comboMap = {};
    variants.forEach((v) => {
      const sku = String(v.sku || '');
      const amt = typeof variantPrice(v) === 'number' ? variantPrice(v) : basePrice;
      let mask = kitMasks[sku];
      if (mask === undefined) {
        if (sku.endsWith('-base')) mask = 0;
        else if (sku.endsWith('-software')) mask = 1;
        else if (sku.endsWith('-controller')) mask = 2;
        else if (sku.endsWith('-full')) mask = 3;
      }
      if (typeof mask === 'number') {
        comboMap[mask] = { variantId: v.id, sku, title: v.title || 'Базовая', price: amt };
      }
    });
    item.kitComboVariants = comboMap;

    const softwareVar = variants.find((v) => v.sku?.endsWith('-software'));
    const controllerVar = variants.find((v) => v.sku?.endsWith('-controller'));
    const fullVar = variants.find((v) => v.sku?.endsWith('-full'));

    const rawAddons = Array.isArray(kitCfg.addons)
      ? kitCfg.addons
      : [
          ...(kitCfg.software?.enabled && kitCfg.software?.name
            ? [{ id: 'addon-software', name: kitCfg.software.name, price: kitCfg.software.price }]
            : []),
          ...(kitCfg.controller?.enabled && kitCfg.controller?.name
            ? [{ id: 'addon-controller', name: kitCfg.controller.name, price: kitCfg.controller.price }]
            : []),
        ];

    item.kitAddons = rawAddons
      .filter((a) => a && a.name)
      .map((a, idx) => {
        const mask = 1 << idx;
        const matchedCombo = comboMap[mask];
        const deltaPrice = matchedCombo
          ? Math.max(0, matchedCombo.price - basePrice)
          : Math.max(0, Math.round(Number(a.price) || 0));
        return {
          id: String(a.id || `addon-${idx + 1}`),
          name: String(a.name).trim(),
          price: deltaPrice,
          index: idx,
        };
      });

    const swPrice = softwareVar && typeof variantPrice(softwareVar) === 'number'
      ? Math.max(0, variantPrice(softwareVar) - basePrice)
      : (typeof kitCfg.software?.price === 'number' ? kitCfg.software.price : null);
    const ctrlPrice = controllerVar && typeof variantPrice(controllerVar) === 'number'
      ? Math.max(0, variantPrice(controllerVar) - basePrice)
      : (typeof kitCfg.controller?.price === 'number' ? kitCfg.controller.price : null);
    const hasBonusPole = kitCfg.hasBonusPole !== undefined
      ? Boolean(kitCfg.hasBonusPole)
      : Boolean(item.kit?.hasBonusPole || item.kitOptions?.bonusPole);
    const bonusText = kitCfg.bonusPoleText || item.kit?.bonusPoleText || item.kitOptions?.bonusPole || 'Карбоновая веха 2.2 м в подарок';

    item.kitOptions = {
      software: kitCfg.software?.name && softwareVar && swPrice !== null
        ? { name: kitCfg.software.name, price: swPrice, variantId: softwareVar.id }
        : null,
      controller: kitCfg.controller?.name && controllerVar && ctrlPrice !== null
        ? { name: kitCfg.controller.name, price: ctrlPrice, variantId: controllerVar.id }
        : null,
      fullPrice: fullVar && typeof variantPrice(fullVar) === 'number' ? variantPrice(fullVar) : (typeof kitCfg.fullPrice === 'number' ? kitCfg.fullPrice : undefined),
      fullVariantId: fullVar?.id || null,
      bonusPole: hasBonusPole ? bonusText : null,
    };
    item.kit = {
      ...(item.kit || {}),
      hasBonusPole,
      bonusPoleText: bonusText,
    };
  } else {
    // Legacy auto-sync for existing products without explicit metadata.kit_config
    const hasOnlyLegacySkus = variants.length > 0 && variants.every((v) => isLegacyStdSku(v.sku));
    if (variants.length > 1 && (!hasOnlyLegacySkus || (!item.kitOptions?.software && !item.kitOptions?.controller))) {
      item.kitMode = 'variants';
      item.kitVariants = item.medusaVariants;
      item.kitAddons = [];
      item.kitComboVariants = {};
    } else if (item.kitOptions && (item.kitOptions.software || item.kitOptions.controller)) {
      item.kitMode = 'addons';
      item.kitVariants = [];
      const software = variants.find((variant) => variant.sku?.endsWith('-software'));
      const controller = variants.find((variant) => variant.sku?.endsWith('-controller'));
      const full = variants.find((variant) => variant.sku?.endsWith('-full'));
      if (typeof amount === 'number' && item.kitOptions.software) {
        if (software && typeof variantPrice(software) === 'number') {
          item.kitOptions.software.price = variantPrice(software) - amount;
          item.kitOptions.software.variantId = software.id;
        } else if (variants.length > 0 && !software) {
          item.kitOptions.software = null;
        }
      }
      if (typeof amount === 'number' && item.kitOptions.controller) {
        if (controller && typeof variantPrice(controller) === 'number') {
          item.kitOptions.controller.price = variantPrice(controller) - amount;
          item.kitOptions.controller.variantId = controller.id;
        } else if (variants.length > 0 && !controller) {
          item.kitOptions.controller = null;
        }
      }
      if (full && typeof variantPrice(full) === 'number') {
        item.kitOptions.fullPrice = variantPrice(full);
        item.kitOptions.fullVariantId = full.id;
      }
      item.kitAddons = [
        ...(item.kitOptions.software ? [{ id: 'addon-software', name: item.kitOptions.software.name, price: item.kitOptions.software.price, index: 0 }] : []),
        ...(item.kitOptions.controller ? [{ id: 'addon-controller', name: item.kitOptions.controller.name, price: item.kitOptions.controller.price, index: item.kitOptions.software ? 1 : 0 }] : []),
      ];
      item.kitComboVariants = {
        ...(base ? { 0: { variantId: base.id, sku: base.sku, title: base.title, price: amount ?? item.price } } : {}),
        ...(software ? { 1: { variantId: software.id, sku: software.sku, title: software.title, price: variantPrice(software) } } : {}),
        ...(controller ? { [item.kitOptions.software ? 2 : 1]: { variantId: controller.id, sku: controller.sku, title: controller.title, price: variantPrice(controller) } } : {}),
        ...(full ? { 3: { variantId: full.id, sku: full.sku, title: full.title, price: variantPrice(full) } } : {}),
      };
    } else {
      item.kitMode = 'variants';
      item.kitVariants = item.medusaVariants;
      item.kitAddons = [];
      item.kitComboVariants = {};
    }
  }

  // Brochure
  if (meta.hide_brochure === true || meta.brochure_url === '') {
    item.brochureUrl = '';
    item.brochureFileName = '';
    item.brochureSize = '';
  } else if (typeof meta.brochure_url === 'string' && meta.brochure_url.trim()) {
    item.brochureUrl = normalizeMediaUrl(meta.brochure_url.trim());
    item.brochureFileName = meta.brochure_file_name || item.brochureFileName || 'brochure.pdf';
    item.brochureSize = meta.brochure_size || item.brochureSize || '';
  }

  // Technical Advantages ("Технические преимущества")
  if (meta.show_promo_features === false) {
    item.promoFeatures = [];
  } else if (Array.isArray(meta.promo_features)) {
    item.promoFeatures = meta.promo_features.filter((f) => f && (f.title || f.text));
  } else if (isNewProduct) {
    item.promoFeatures = [];
  }

  // Specs
  if (Array.isArray(meta.specs) && meta.specs.length > 0) {
    item.specs = meta.specs;
  } else if (isNewProduct && !Array.isArray(item.specs)) {
    item.specs = [];
  }

  // Filters metadata
  if (meta.filters_configured === true || Array.isArray(meta.filters)) {
    item.filtersConfigured = meta.filters_configured === true;
    item.filters = Array.isArray(meta.filters) ? meta.filters.map(String) : [];
  } else if (isNewProduct) {
    item.filtersConfigured = false;
    item.filters = [];
  }
}

export async function syncCatalog() {
  try {
    const { medusaProducts, medusaCategories, remoteFilters } = await getStoreData();

    if (Array.isArray(medusaCategories) && medusaCategories.length > 0) {
      const activeCats = medusaCategories.filter((c) => c.is_active !== false);
      const activeById = new Map(activeCats.map((c) => [c.id, c]));
      const childrenByParent = new Map();
      for (const c of activeCats) {
        const pid = c.parent_category_id && activeById.has(c.parent_category_id)
          ? c.parent_category_id
          : '__root__';
        const list = childrenByParent.get(pid) || [];
        list.push(c);
        childrenByParent.set(pid, list);
      }
      for (const list of childrenByParent.values()) {
        list.sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999) || String(a.name).localeCompare(String(b.name), 'ru'));
      }
      const sortedCats = [];
      const visitedCats = new Set();
      const walkCats = (parentKey, depth) => {
        for (const c of childrenByParent.get(parentKey) || []) {
          if (visitedCats.has(c.id)) continue;
          visitedCats.add(c.id);
          sortedCats.push({
            id: c.id,
            handle: c.handle || normalizeTextToken(c.name).replace(/\s+/g, '-'),
            name: c.name,
            legacyId: inferLegacyId(c),
            parentId: c.parent_category_id && activeById.has(c.parent_category_id) ? c.parent_category_id : null,
            depth,
          });
          walkCats(c.id, depth + 1);
        }
      };
      walkCats('__root__', 0);
      catalogState.categories = sortedCats;
    }

    catalogState.filters = mergeCatalogFilters(remoteFilters);

    if (Array.isArray(medusaProducts) && medusaProducts.length > 0) {
      const matchedHandles = new Set();
      let nextSynthId = products.reduce((max, p) => Math.max(max, Number(p.id) || 0), 100) + 1;

      for (const remote of medusaProducts) {
        const remoteSlugMeta = remote.metadata?.apeks_slug;
        const existing =
          products.find(
            (item) =>
              item.slug.replaceAll('_', '-') === remote.handle ||
              item.slug === remote.handle
          ) ||
          products.find((item) => remoteSlugMeta && item.slug === remoteSlugMeta);
        if (existing) {
          matchedHandles.add(existing.slug);
          applyRemoteToItem(existing, remote, false);
        } else {
          const newSlug = remoteSlugMeta || remote.handle || remote.id;
          const fresh = {
            id: nextSynthId++,
            slug: newSlug,
            aliases: [remote.handle, remote.metadata?.article].filter(Boolean),
            title: remote.title || 'Товар',
            subtitle: remote.subtitle || '',
            article: remote.metadata?.article || remote.variants?.[0]?.sku || '',
            category: '',
            manufacturer: 'APEKS',
            price: 0,
            oldPrice: null,
            discountPercent: 0,
            inStock: true,
            stockNote: 'В наличии · Официальный представитель в России',
            brochureUrl: '',
            brochureFileName: '',
            brochureSize: '',
            mainImage: 'assets/client_title_apeks_ap10.png',
            gallery: [],
            badge: '',
            shortDesc: '',
            description: '',
            kit: { hasBonusPole: false },
            kitOptions: null,
            kitVariants: [],
            specs: [],
            promoFeatures: [],
            filters: [],
            filtersConfigured: false,
            isFromMedusaOnly: true,
          };
          applyRemoteToItem(fresh, remote, true);
          products.push(fresh);
          matchedHandles.add(fresh.slug);
        }
      }

      // Remove items no longer published in Medusa when Medusa catalog was returned
      for (let i = products.length - 1; i >= 0; i -= 1) {
        if (!matchedHandles.has(products[i].slug) && !products[i].preserveWhenMissingFromMedusa) {
          products.splice(i, 1);
        }
      }
    }

    catalogState.loaded = true;
    catalogState.error = '';
  } catch (err) {
    catalogState.loaded = true;
    catalogState.error = err?.message || 'Ошибка синхронизации каталога';
    throw err;
  }
}

export async function fetchStoreCms(key) {
  if (!publishableKey) return null;
  const response = await fetch(`${apiUrl}/store/cms/${encodeURIComponent(key)}`, {
    cache: 'no-store',
    headers: {
      'Content-Type': 'application/json',
      'x-publishable-api-key': publishableKey,
    },
  });
  if (!response.ok) return null;
  const body = await response.json().catch(() => ({}));
  return body?.content || null;
}

export async function verifyAdminToken(token) {
  return adminRequest('/admin/users/me', token);
}

export async function fetchStoreHomepage() {
  return fetchStoreCms('homepage');
}

export async function adminLogin(email, password) {
  const response = await fetch(`${apiUrl}/auth/user/emailpass`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: email.trim(), password }),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || !body.token) {
    throw new Error(body.message || 'Неверный логин или пароль администратора');
  }
  await adminRequest('/admin/users/me', body.token);
  return body.token;
}

export async function fetchAdminCms(token, key) {
  return adminRequest(`/admin/cms/${encodeURIComponent(key)}`, token);
}

export async function saveAdminCms(token, key, data) {
  return adminRequest(`/admin/cms/${encodeURIComponent(key)}`, token, {
    method: 'POST',
    body: JSON.stringify({ data }),
  });
}

export async function rollbackAdminCms(token, key, version) {
  return adminRequest(`/admin/cms/${encodeURIComponent(key)}/rollback`, token, {
    method: 'POST',
    body: JSON.stringify({ version }),
  });
}

export async function fetchAdminHomepage(token) {
  return fetchAdminCms(token, 'homepage');
}

export async function saveAdminHomepage(token, data) {
  return saveAdminCms(token, 'homepage', data);
}

export async function rollbackAdminHomepage(token, version) {
  return rollbackAdminCms(token, 'homepage', version);
}

export function uploadAdminFile(token, file, onProgress = null) {
  if (!token) return Promise.reject(new Error('Требуется вход администратора'));
  return new Promise((resolve, reject) => {
    const form = new FormData();
    form.append('files', file, file.name);
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${apiUrl}/admin/apeks-uploads`, true);
    xhr.setRequestHeader('Authorization', `Bearer ${token}`);

    if (xhr.upload && typeof onProgress === 'function') {
      xhr.upload.onprogress = (ev) => {
        if (ev.lengthComputable && ev.total > 0) {
          onProgress(Math.min(99, Math.round((ev.loaded / ev.total) * 100)));
        }
      };
    }

    xhr.onload = () => {
      let body = {};
      try {
        body = JSON.parse(xhr.responseText || '{}');
      } catch {
        body = {};
      }
      if (xhr.status < 200 || xhr.status >= 300) {
        const err = new Error(body.message || `Ошибка загрузки файла (${xhr.status})`);
        err.status = xhr.status;
        reject(err);
        return;
      }
      const uploaded = body.files?.[0];
      if (!uploaded?.url) {
        reject(new Error('Сервер не вернул ссылку на загруженный файл'));
        return;
      }
      if (typeof onProgress === 'function') onProgress(100);
      resolve(normalizeMediaUrl(uploaded.url));
    };

    xhr.onerror = () => {
      reject(new Error('Сетевая ошибка при отправке файла (проверьте размер файла или соединение)'));
    };
    xhr.ontimeout = () => {
      reject(new Error('Превышено время ожидания загрузки файла'));
    };
    xhr.send(form);
  });
}

const productsByTitleLength = () => [...products].sort(
  (a, b) => (b.title?.length || 0) - (a.title?.length || 0)
);

function cartVariant(item, medusaProducts) {
  const local = products.find((product) => item.slug && product.slug === item.slug)
    || productsByTitleLength().find((product) => item.title?.startsWith(product.title));
  const remote = medusaProducts.find(
    (product) =>
      (local?.medusaId && product.id === local.medusaId) ||
      product.handle === local?.slug?.replaceAll('_', '-') ||
      product.handle === item.slug?.replaceAll('_', '-') ||
      product.handle === item.slug
  );
  if (!remote) throw new Error(`Товар «${item.title}» не найден в Medusa`);

  let variant = null;
  if (item.variantId) {
    variant = remote.variants?.find((entry) => entry.id === item.variantId) || null;
  }
  if (!variant) {
    const configuration = item.configuration || (
      item.title?.includes('[')
        ? item.title.includes('ПО') && item.title.includes('Контроллер') ? 'full'
          : item.title.includes('ПО') ? 'software' : 'controller'
        : 'base'
    );
    variant = remote.variants?.find(
      (entry) => entry.sku?.endsWith(`-${configuration}`) || entry.sku === configuration || entry.id === configuration
    );
  }
  if (!variant) throw new Error(`Комплектация «${item.title}» недоступна`);
  const amount = variantPrice(variant);
  if (typeof amount === 'number' && amount !== Number(item.price)) {
    throw new Error(`Цена «${item.title}» изменилась. Обновите страницу и добавьте товар заново.`);
  }
  return variant;
}

export async function submitLead(payload) {
  return request('/store/notifications/lead', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchSurveyStatus() {
  return request('/store/survey', { cache: 'no-store' });
}

export async function submitSurvey(payload) {
  return request('/store/survey', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function placeOrder(form, cartItems) {
  const { region, medusaProducts } = await getStoreData();
  const selected = cartItems.map((item) => ({
    variant: cartVariant(item, medusaProducts),
    quantity: Math.max(1, Number(item.qty) || 1),
  }));
  if (!selected.length) throw new Error('Корзина пуста');

  const { cart } = await request('/store/carts', {
    method: 'POST', body: JSON.stringify({ region_id: region.id }),
  });
  for (const item of selected) {
    await request(`/store/carts/${cart.id}/line-items`, {
      method: 'POST', body: JSON.stringify({ variant_id: item.variant.id, quantity: item.quantity }),
    });
  }
  const name = (form.fullName || 'Покупатель').trim().split(/\s+/);
  const deliveryType = form.deliveryType || 'manager_confirm';
  const deliveryAddress = deliveryType === 'pickup'
    ? 'Самовывоз: г. Одинцово, ул. Западная, д. 181'
    : [form.city?.trim(), form.address?.trim()].filter(Boolean).join(', ') || 'Не указан';
  const address = {
    first_name: name[1] || name[0], last_name: name[0],
    phone: form.phone, country_code: 'ru',
    city: deliveryType === 'pickup' ? 'Одинцово' : (form.city?.trim() || 'Не указан'),
    address_1: deliveryType === 'pickup' ? 'Западная, 181' : (form.address?.trim() || 'Не указан'),
  };
  await request(`/store/carts/${cart.id}`, {
    method: 'POST', body: JSON.stringify({
      email: form.email?.trim() || 'order@apeksgnss.ru', shipping_address: address,
      metadata: {
        checkout_mode: form.checkoutMode || 'full',
        delivery_type: deliveryType,
        customer_name: (form.fullName || '').trim(),
        customer_phone: (form.phone || '').trim(),
        customer_email: (form.email || '').trim(),
        delivery_address: deliveryAddress,
        payment_intent: form.paymentMethod === 'sbp' ? 'sbp_later' : (form.paymentMethod || 'cash_on_delivery'),
        payment_label: form.paymentLabel || '',
        comment: (form.comment || '').trim(),
      },
    }),
  });
  const { shipping_options: shippingOptions } = await request(`/store/shipping-options?cart_id=${cart.id}`);
  const shipping = shippingOptions.find((option) => option.type?.code === deliveryType)
    || shippingOptions.find((option) =>
      option.name?.toLowerCase().includes(
        deliveryType === 'pickup'
          ? 'самовывоз'
          : deliveryType === 'manager_confirm'
            ? 'менеджер'
            : 'сдэк'
      )
    )
    || shippingOptions[0];
  if (!shipping) throw new Error('Способ доставки недоступен');
  await request(`/store/carts/${cart.id}/shipping-methods`, {
    method: 'POST', body: JSON.stringify({ option_id: shipping.id }),
  });
  const { payment_collection: collection } = await request('/store/payment-collections', {
    method: 'POST', body: JSON.stringify({ cart_id: cart.id }),
  });
  await request(`/store/payment-collections/${collection.id}/payment-sessions`, {
    method: 'POST', body: JSON.stringify({ provider_id: 'pp_system_default' }),
  });
  const completed = await request(`/store/carts/${cart.id}/complete`, { method: 'POST' });
  if (completed.type !== 'order' || !completed.order) {
    throw new Error('Заказ не подтверждён сервером. Проверьте его статус у менеджера.');
  }
  return completed.order;
}
