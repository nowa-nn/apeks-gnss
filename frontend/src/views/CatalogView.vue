<script setup>
import { ref, computed, onMounted, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { products } from '../data/products.js';
import { catalogState } from '../lib/medusa.js';
import { LEGACY_CATEGORY_ALIASES, calcDiscountPercent, normalizeTextToken } from '../data/filterDefaults.js';
import { resolveAsset } from '../utils/assets.js';

const route = useRoute();
const router = useRouter();

// Dynamic Categories synced with Medusa
const categories = computed(() => [
  { id: 'all', handle: 'all', name: 'Все товары', parentId: null, depth: 0 },
  ...catalogState.categories.map((cat) => ({
    id: cat.handle || cat.id,
    medusaId: cat.id,
    handle: cat.handle || cat.id,
    legacyId: cat.legacyId || '',
    name: cat.name,
    parentId: cat.parentId || null,
    depth: Number(cat.depth) || 0,
  })),
]);

const rootCategories = computed(() =>
  categories.value.filter((c) => c.id === 'all' || !c.parentId)
);

const activeSubcategoryPills = computed(() => {
  if (selectedCategories.value.length === 0) return [];
  const activeSet = new Set();
  for (const selHandle of selectedCategories.value) {
    const selCat = categories.value.find((c) => c.handle === selHandle);
    if (!selCat) continue;
    const ownerId = selCat.parentId || selCat.medusaId;
    if (ownerId) activeSet.add(ownerId);
    if (selCat.medusaId) activeSet.add(selCat.medusaId);
  }
  return categories.value.filter((c) => c.parentId && activeSet.has(c.parentId));
});

// Multi-select category handles
const selectedCategories = ref([]);
const searchQuery = ref('');
const priceMin = ref(null);
const priceMax = ref(null);
const selectedManufacturers = ref([]);
const activeFilterOptions = ref({});

const filterInStock = ref(false);
const sortBy = ref('default');
const showMobileFilters = ref(false);

const hasMultipleSelected = computed(() => selectedCategories.value.length > 1);

const filterConfig = computed(() => catalogState.filters || {
  showPriceFilter: true,
  showManufacturerFilter: true,
  showInStockFilter: true,
  groups: [],
});

function matchCategoryToken(part, cat) {
  if (!part || !cat || cat.id === 'all') return false;
  const normPart = normalizeTextToken(part);
  const normName = normalizeTextToken(cat.name);
  const normHandle = normalizeTextToken(cat.handle);
  const normLegacy = normalizeTextToken(cat.legacyId);
  const normId = normalizeTextToken(cat.medusaId || cat.id);
  if (normPart === normHandle || normPart === normName || normPart === normId || (normLegacy && normPart === normLegacy)) {
    return true;
  }
  const aliasTarget = LEGACY_CATEGORY_ALIASES[normPart];
  if (aliasTarget && normalizeTextToken(aliasTarget) === normName) {
    return true;
  }
  if (normPart === 'по' || normPart.includes('программ')) return normLegacy === 'software' || normName.includes('по');
  if (normPart.includes('радио') || normPart.includes('модем') || normPart.includes('периф')) return normLegacy === 'radio' || normName.includes('радио');
  if (normPart.includes('контролл') || normPart.includes('планшет')) return normLegacy === 'controllers' || normName.includes('контролл');
  if (normPart.includes('тахеометр')) return normLegacy === 'total-stations' || normName.includes('тахеометр');
  if (normPart.includes('нивелир') || normPart.includes('уровен') || normPart.includes('уровн')) return normLegacy === 'levels' || normName.includes('нивелир');
  if (normPart.includes('аксессуар')) return normLegacy === 'accessories' || normName.includes('аксессуар');
  if (normPart.includes('гнсс') || normPart.includes('приемник')) return normLegacy === 'gnss' || normName.includes('гнсс');
  return false;
}

function collectSubtreeCategories(rootCat) {
  const result = [rootCat];
  const seen = new Set([rootCat.medusaId || rootCat.id]);
  let added = true;
  while (added) {
    added = false;
    for (const candidate of categories.value) {
      if (candidate.id === 'all' || !candidate.parentId) continue;
      const key = candidate.medusaId || candidate.id;
      if (seen.has(candidate.parentId) && !seen.has(key)) {
        seen.add(key);
        result.push(candidate);
        added = true;
      }
    }
  }
  return result;
}

function matchSingleCategoryDirect(prod, cat) {
  if (cat.medusaId && Array.isArray(prod.categoryIds) && prod.categoryIds.includes(cat.medusaId)) {
    return true;
  }
  if (cat.handle && Array.isArray(prod.categoryHandles) && prod.categoryHandles.includes(cat.handle)) {
    return true;
  }
  return normalizeTextToken(prod.category) === normalizeTextToken(cat.name);
}

function matchProductCategory(prod, cat) {
  if (!cat || cat.id === 'all') return true;
  const subtree = collectSubtreeCategories(cat);
  return subtree.some((entry) => matchSingleCategoryDirect(prod, entry));
}

function isCategoryActive(catHandle) {
  if (catHandle === 'all') {
    return selectedCategories.value.length === 0;
  }
  return selectedCategories.value.includes(catHandle);
}

function initFromQuery() {
  if (route.query.category) {
    const rawVal = String(route.query.category);
    const parts = rawVal.split(',').map((s) => s.trim()).filter(Boolean);
    const matched = [];
    const availableCats = categories.value.filter((c) => c.id !== 'all');
    for (const part of parts) {
      if (normalizeTextToken(part) === 'all') continue;
      const found = availableCats.find((c) => matchCategoryToken(part, c));
      if (found) matched.push(found.handle);
    }
    selectedCategories.value = [...new Set(matched)];
  } else {
    selectedCategories.value = [];
  }
  if (route.query.q !== undefined) {
    searchQuery.value = String(route.query.q || '');
  }
}

const availableManufacturers = computed(() => {
  const brands = new Set();
  for (const p of products) {
    const b = (p.manufacturer || '').trim();
    if (b) brands.add(b);
  }
  return [...brands].sort((a, b) => a.localeCompare(b, 'ru'));
});

function getManufacturerCount(brand) {
  return products.filter((p) => (p.manufacturer || '').trim() === brand).length;
}

onMounted(() => {
  initFromQuery();
});

watch(
  () => [route.query, catalogState.categories],
  () => {
    initFromQuery();
  },
  { deep: true }
);

function syncCategoryQuery() {
  const val = selectedCategories.value.length === 0
    ? undefined
    : (selectedCategories.value.length === 1 ? selectedCategories.value[0] : selectedCategories.value.join(','));
  router.replace({
    path: '/catalog',
    query: {
      ...route.query,
      category: val,
    },
  });
}

function collectCategoryChain(cat) {
  const chain = [];
  const visited = new Set();
  let cur = cat;
  while (cur && !visited.has(cur.handle)) {
    visited.add(cur.handle);
    chain.push(cur);
    cur = cur.parentId ? categories.value.find((c) => c.medusaId === cur.parentId) : null;
  }
  return chain;
}

function isGroupVisible(group) {
  if (!group || !Array.isArray(group.options) || group.options.length === 0) return false;
  const handles = (group.categoryHandles || []).map(normalizeTextToken).filter(Boolean);
  if (handles.length === 0) return true;
  if (selectedCategories.value.length === 0) return Boolean(group.showWhenAll);
  return selectedCategories.value.some((selHandle) => {
    const selCat = categories.value.find((c) => c.handle === selHandle);
    const chain = selCat ? collectCategoryChain(selCat) : [{ handle: selHandle }];
    const selTokens = chain.flatMap((c) => [
      normalizeTextToken(c.handle),
      normalizeTextToken(c.medusaId),
      normalizeTextToken(c.name),
      normalizeTextToken(c.legacyId),
    ]).filter(Boolean);
    return selTokens.some((tok) => handles.includes(tok));
  });
}

const visibleFilterGroups = computed(() => {
  return (filterConfig.value.groups || []).filter(isGroupVisible);
});

function resetSubFilters() {
  const visibleOptionIds = new Set();
  for (const grp of visibleFilterGroups.value) {
    for (const opt of grp.options) visibleOptionIds.add(opt.id);
  }
  for (const key of Object.keys(activeFilterOptions.value)) {
    if (!visibleOptionIds.has(key)) {
      delete activeFilterOptions.value[key];
    }
  }
}

function handleTopCategoryClick(catHandle) {
  const sb = document.querySelector('.sidebar-filter-scroll');
  if (sb) sb.scrollTop = 0;

  if (catHandle === 'all') {
    selectedCategories.value = [];
    resetSubFilters();
    syncCategoryQuery();
    return;
  }

  if (selectedCategories.value.includes(catHandle)) {
    selectedCategories.value = selectedCategories.value.filter((id) => id !== catHandle);
    resetSubFilters();
    syncCategoryQuery();
    return;
  }

  selectedCategories.value = [catHandle];
  resetSubFilters();
  syncCategoryQuery();
}

function toggleCategoryCheckbox(catHandle) {
  const idx = selectedCategories.value.indexOf(catHandle);
  if (idx === -1) {
    selectedCategories.value.push(catHandle);
  } else {
    selectedCategories.value.splice(idx, 1);
  }
  resetSubFilters();
  syncCategoryQuery();
}

function toggleManufacturer(brand) {
  const idx = selectedManufacturers.value.indexOf(brand);
  if (idx === -1) {
    selectedManufacturers.value.push(brand);
  } else {
    selectedManufacturers.value.splice(idx, 1);
  }
}

function setOptionActive(optId, checked) {
  if (checked) {
    activeFilterOptions.value[optId] = true;
  } else {
    delete activeFilterOptions.value[optId];
  }
}

function resetFilters() {
  selectedCategories.value = [];
  searchQuery.value = '';
  priceMin.value = null;
  priceMax.value = null;
  selectedManufacturers.value = [];
  activeFilterOptions.value = {};
  filterInStock.value = false;
  sortBy.value = 'default';
  router.replace({ path: '/catalog' });
}

const activeFilterChips = computed(() => {
  const chips = [];
  for (const grp of visibleFilterGroups.value) {
    for (const opt of grp.options) {
      if (activeFilterOptions.value[opt.id]) {
        chips.push({ id: opt.id, label: opt.shortLabel || opt.label });
      }
    }
  }
  return chips;
});

const hasActiveFilters = computed(() => {
  return (
    selectedCategories.value.length > 0 ||
    searchQuery.value.trim() !== '' ||
    (priceMin.value !== null && priceMin.value !== '') ||
    (priceMax.value !== null && priceMax.value !== '') ||
    selectedManufacturers.value.length > 0 ||
    activeFilterChips.value.length > 0 ||
    filterInStock.value
  );
});

function getCategoryCount(catHandle) {
  if (catHandle === 'all') return products.length;
  const catObj = categories.value.find((c) => c.handle === catHandle || c.id === catHandle);
  if (!catObj) return 0;
  return products.filter((p) => matchProductCategory(p, catObj)).length;
}

function prodMatchesOption(prod, optId) {
  if (prod.filtersConfigured) {
    return Array.isArray(prod.filters) && prod.filters.includes(optId);
  }
  return Boolean(prod[optId]) || (Array.isArray(prod.filters) && prod.filters.includes(optId));
}

const filteredProducts = computed(() => {
  const list = products.filter((p) => {
    if (selectedCategories.value.length > 0) {
      const selectedCatObjs = selectedCategories.value
        .map((handle) => categories.value.find((c) => c.handle === handle))
        .filter(Boolean);
      if (!selectedCatObjs.some((catObj) => matchProductCategory(p, catObj))) {
        return false;
      }
    }

    if (searchQuery.value && searchQuery.value.trim()) {
      const q = searchQuery.value.trim().toLowerCase();
      const matchTitle = (p.title || '').toLowerCase().includes(q);
      const matchArticle = p.article && p.article.toLowerCase().includes(q);
      const matchDesc = p.shortDesc && p.shortDesc.toLowerCase().includes(q);
      if (!matchTitle && !matchArticle && !matchDesc) return false;
    }

    if (selectedManufacturers.value.length > 0) {
      if (!selectedManufacturers.value.includes((p.manufacturer || '').trim())) return false;
    }

    if (priceMin.value !== null && priceMin.value !== '' && !isNaN(priceMin.value)) {
      if (p.price < Number(priceMin.value)) return false;
    }
    if (priceMax.value !== null && priceMax.value !== '' && !isNaN(priceMax.value)) {
      if (p.price > Number(priceMax.value)) return false;
    }

    for (const grp of visibleFilterGroups.value) {
      const checkedOpts = grp.options.filter((opt) => activeFilterOptions.value[opt.id]);
      if (checkedOpts.length === 0) continue;

      if (grp.matchMode === 'or') {
        if (!checkedOpts.some((opt) => prodMatchesOption(p, opt.id))) return false;
      } else if (grp.matchMode === 'mixed') {
        const orOpts = checkedOpts.filter((opt) => opt.combine === 'or');
        const andOpts = checkedOpts.filter((opt) => opt.combine !== 'or');
        if (orOpts.length > 0 && !orOpts.some((opt) => prodMatchesOption(p, opt.id))) return false;
        if (andOpts.some((opt) => !prodMatchesOption(p, opt.id))) return false;
      } else {
        if (checkedOpts.some((opt) => !prodMatchesOption(p, opt.id))) return false;
      }
    }

    if (filterInStock.value && !p.inStock) return false;

    return true;
  });

  if (sortBy.value === 'price_asc') return [...list].sort((a, b) => a.price - b.price);
  if (sortBy.value === 'price_desc') return [...list].sort((a, b) => b.price - a.price);
  if (sortBy.value === 'name_asc') return [...list].sort((a, b) => (a.title || '').localeCompare(b.title || '', 'ru'));
  return list;
});

function formatRub(num) {
  if (!num && num !== 0) return 'По запросу';
  if (Number(num) === 0) return 'По запросу';
  return num.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' ₽';
}

function getCardDiscount(prod) {
  return calcDiscountPercent(prod?.price, prod?.oldPrice, prod?.discountPercent);
}

function hasOldPrice(prod) {
  return typeof prod?.oldPrice === 'number' && prod.oldPrice > (prod?.price || 0);
}

function handleAddToCart(prod, event) {
  if (event) event.stopPropagation();
  if (window.addToCart) {
    const firstVariant = Array.isArray(prod.kitVariants) && prod.kitVariants.length > 0 ? prod.kitVariants[0] : null;
    window.addToCart({
      id: `${prod.slug}:${prod.baseVariantId || firstVariant?.id || 'base'}`,
      variantId: prod.baseVariantId || firstVariant?.id || null,
      title: prod.title,
      price: prod.price,
      img: prod.mainImage,
      slug: prod.slug,
      configuration: firstVariant?.sku || 'base',
      qty: 1,
    });
  }
}

function goToProduct(slug) {
  router.push(`/product/${slug}`);
}
</script>

<template>
  <div class="bg-white min-h-screen">

    <!-- Breadcrumbs -->
    <div class="max-w-7xl mx-auto px-4 sm:px-8 pt-8 sm:pt-10 pb-3 bg-white">
      <nav class="flex items-center gap-2 text-xs text-neutral-muted flex-wrap">
        <router-link to="/" class="hover:text-brand transition flex items-center gap-1">
          <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7"/>
          </svg>
          <span>Главная</span>
        </router-link>
        <span class="text-neutral-300">/</span>
        <span class="text-neutral-dark font-medium">Каталог оборудования</span>
      </nav>
    </div>

    <!-- Main Catalog Section -->
    <section class="pt-2 pb-16 bg-white">
      <div class="max-w-7xl mx-auto px-4 sm:px-8">

        <!-- Header -->
        <div class="mb-6 sm:mb-8 pb-4 border-b border-neutral-border flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h1 class="text-2xl sm:text-3xl font-extrabold text-[#0B2530] tracking-tight">
              Каталог оборудования
            </h1>
            <p class="text-xs sm:text-sm text-neutral-muted mt-1">
              Профессиональное спутниковое, оптическое и геодезическое оборудование с официальной гарантией
            </p>
          </div>

          <!-- Quick Search in Catalog -->
          <div class="relative w-full md:w-72">
            <svg class="w-4 h-4 text-neutral-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z"/>
            </svg>
            <input
              v-model="searchQuery"
              type="text"
              placeholder="Поиск по названию или артикулу..."
              class="w-full h-9 pl-9 pr-3 text-xs bg-[#F4F6F9] hover:bg-[#EEF1F6] focus:bg-white border border-neutral-border focus:border-brand rounded-lg text-neutral-dark focus:outline-none transition"
            />
            <button
              v-if="searchQuery"
              @click="searchQuery = ''"
              class="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-muted hover:text-neutral-dark text-xs p-1 cursor-pointer"
              title="Очистить"
            >
              ✕
            </button>
          </div>
        </div>

        <!-- Category Pills -->
        <div class="space-y-2 mb-6">
          <div class="flex flex-wrap items-center gap-2">
            <button
              v-for="cat in rootCategories"
              :key="cat.handle"
              @click="handleTopCategoryClick(cat.handle)"
              :class="[
                'px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition cursor-pointer flex items-center gap-1.5',
                isCategoryActive(cat.handle)
                  ? (hasMultipleSelected ? 'bg-[#01556D] text-white shadow-xs' : 'bg-brand text-white shadow-xs')
                  : 'bg-white border border-neutral-border text-neutral-dark hover:border-neutral-muted hover:bg-[#F8FAFC]'
              ]"
              :title="isCategoryActive(cat.handle) ? 'Нажмите, чтобы отменить выбор' : cat.name"
            >
              <span>{{ cat.name }}</span>
              <span :class="isCategoryActive(cat.handle) ? 'opacity-80 text-[10px]' : 'text-neutral-muted text-[10px]'">
                ({{ getCategoryCount(cat.handle) }})
              </span>
            </button>
          </div>

          <div v-if="activeSubcategoryPills.length > 0" class="flex flex-wrap items-center gap-1.5 pl-1">
            <span class="text-[11px] font-medium text-neutral-muted mr-1">Подкатегории:</span>
            <button
              v-for="sub in activeSubcategoryPills"
              :key="sub.handle"
              @click="handleTopCategoryClick(sub.handle)"
              :class="[
                'px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap transition cursor-pointer flex items-center gap-1',
                isCategoryActive(sub.handle)
                  ? 'bg-[#01556D] text-white shadow-xs'
                  : 'bg-[#F4F6F9] border border-neutral-border text-neutral-dark hover:border-brand hover:bg-white'
              ]"
            >
              <span>{{ sub.name }}</span>
              <span :class="isCategoryActive(sub.handle) ? 'opacity-80 text-[10px]' : 'text-neutral-muted text-[10px]'">
                ({{ getCategoryCount(sub.handle) }})
              </span>
            </button>
          </div>
        </div>

        <!-- Mobile Controls Bar -->
        <div class="lg:hidden mb-4 flex items-center justify-between gap-3">
          <button
            @click="showMobileFilters = !showMobileFilters"
            class="inline-flex items-center gap-2 px-3.5 py-2 border border-neutral-border rounded-lg bg-white text-xs font-semibold text-neutral-dark hover:border-brand cursor-pointer shadow-xs"
          >
            <svg class="w-4 h-4 text-brand" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z"/>
            </svg>
            <span>Фильтры</span>
            <span v-if="hasActiveFilters" class="w-2 h-2 rounded-full bg-brand"></span>
          </button>

          <div class="relative">
            <select
              v-model="sortBy"
              class="h-9 pl-3 pr-8 text-xs bg-white border border-neutral-border rounded-lg text-neutral-dark focus:border-brand focus:outline-none cursor-pointer appearance-none shadow-xs"
              aria-label="Сортировка товаров"
            >
              <option value="default">По умолчанию</option>
              <option value="price_asc">Сначала дешевле</option>
              <option value="price_desc">Сначала дороже</option>
              <option value="name_asc">По названию (А–Я)</option>
            </select>
            <svg class="w-3.5 h-3.5 text-neutral-muted absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"/>
            </svg>
          </div>
        </div>

        <!-- Main Layout: Sidebar + Grid -->
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">

          <!-- LEFT SIDEBAR: FILTERS -->
          <aside
            :class="[
              'lg:col-span-3 lg:sticky lg:top-28 self-start',
              showMobileFilters ? 'block' : 'hidden lg:block'
            ]"
          >
            <div class="border border-neutral-border rounded-xl bg-white shadow-xs py-3.5">
              <div class="sidebar-filter-scroll max-h-[75vh] lg:max-h-[calc(100vh-10rem)] overflow-y-auto px-5">
                <div class="sidebar-content-ltr space-y-6">

                  <!-- Filter Header -->
                  <div class="flex items-center justify-between pb-3 border-b border-neutral-border">
                    <span class="text-sm font-bold text-neutral-dark">Фильтры</span>
                    <button
                      v-if="hasActiveFilters"
                      @click="resetFilters"
                      class="text-xs text-brand hover:underline font-medium cursor-pointer"
                    >
                      Сбросить всё
                    </button>
                  </div>

                  <!-- Category Filter -->
                  <div class="space-y-2.5">
                    <span class="text-xs font-bold text-neutral-dark block">
                      Категория оборудования
                    </span>
                    <div class="space-y-1.5">
                      <label
                        v-for="cat in categories.filter((c) => c.id !== 'all')"
                        :key="cat.handle"
                        :style="{ paddingLeft: cat.depth > 0 ? `${Math.min(cat.depth, 3) * 14}px` : undefined }"
                        class="flex items-center gap-2 text-xs text-neutral-dark cursor-pointer select-none hover:text-brand transition"
                      >
                        <input
                          type="checkbox"
                          :checked="selectedCategories.includes(cat.handle)"
                          @change="toggleCategoryCheckbox(cat.handle)"
                          class="w-3.5 h-3.5 rounded text-brand focus:ring-0 accent-[#016C8A] cursor-pointer"
                        />
                        <span :class="cat.depth > 0 ? 'text-neutral-muted' : ''">{{ cat.depth > 0 ? `↳ ${cat.name}` : cat.name }}</span>
                        <span class="text-neutral-muted ml-auto text-[11px]">({{ getCategoryCount(cat.handle) }})</span>
                      </label>
                    </div>
                  </div>

                  <!-- Price Filter -->
                  <div v-if="filterConfig.showPriceFilter !== false" class="space-y-2 pt-2 border-t border-neutral-border/60">
                    <label class="text-xs font-bold text-neutral-dark block">
                      Цена, ₽
                    </label>
                    <div class="grid grid-cols-2 gap-2">
                      <input
                        v-model.number="priceMin"
                        type="number"
                        placeholder="от 25 000"
                        class="w-full h-8 px-2.5 text-xs bg-[#F4F6F9] border border-neutral-border rounded text-neutral-dark focus:bg-white focus:border-brand focus:outline-none transition"
                      />
                      <input
                        v-model.number="priceMax"
                        type="number"
                        placeholder="до 250 000"
                        class="w-full h-8 px-2.5 text-xs bg-[#F4F6F9] border border-neutral-border rounded text-neutral-dark focus:bg-white focus:border-brand focus:outline-none transition"
                      />
                    </div>
                  </div>

                  <!-- Manufacturer Filter (dynamic from catalog products) -->
                  <div v-if="filterConfig.showManufacturerFilter !== false && availableManufacturers.length > 0" class="space-y-2.5 pt-2 border-t border-neutral-border/60">
                    <span class="text-xs font-bold text-neutral-dark block">
                      Производитель
                    </span>
                    <div class="space-y-1.5">
                      <label
                        v-for="brand in availableManufacturers"
                        :key="brand"
                        class="flex items-center gap-2 text-xs text-neutral-dark cursor-pointer select-none"
                      >
                        <input
                          type="checkbox"
                          :value="brand"
                          :checked="selectedManufacturers.includes(brand)"
                          @change="toggleManufacturer(brand)"
                          class="w-3.5 h-3.5 rounded text-brand focus:ring-0 accent-[#016C8A] cursor-pointer"
                        />
                        <span>{{ brand }}</span>
                        <span class="text-neutral-muted ml-auto text-[11px]">({{ getManufacturerCount(brand) }})</span>
                      </label>
                    </div>
                  </div>

                  <!-- Dynamic Filter Groups synchronized with Medusa Admin -->
                  <div
                    v-for="group in visibleFilterGroups"
                    :key="group.id"
                    class="space-y-2.5 pt-2 border-t border-neutral-border/60"
                  >
                    <span class="text-xs font-bold text-neutral-dark block">
                      {{ group.title }}
                    </span>
                    <div class="space-y-2">
                      <label
                        v-for="opt in group.options"
                        :key="opt.id"
                        class="flex items-center gap-2 text-xs text-neutral-dark cursor-pointer select-none"
                      >
                        <input
                          type="checkbox"
                          :checked="Boolean(activeFilterOptions[opt.id])"
                          @change="setOptionActive(opt.id, $event.target.checked)"
                          class="w-3.5 h-3.5 rounded text-brand focus:ring-0 accent-[#016C8A] cursor-pointer"
                        />
                        <span>{{ opt.label }}</span>
                      </label>
                    </div>
                  </div>

                  <!-- Availability Filter -->
                  <div v-if="filterConfig.showInStockFilter !== false" class="space-y-2 pt-2 border-t border-neutral-border/60">
                    <label class="flex items-center gap-2 text-xs text-neutral-dark cursor-pointer select-none">
                      <input
                        type="checkbox"
                        v-model="filterInStock"
                        class="w-3.5 h-3.5 rounded text-brand focus:ring-0 accent-[#016C8A] cursor-pointer"
                      />
                      <span>Только в наличии</span>
                    </label>
                  </div>

                  <!-- Reset Button at bottom of sidebar -->
                  <div v-if="hasActiveFilters" class="pt-2">
                    <button
                      @click="resetFilters"
                      class="w-full py-2 rounded-lg border border-neutral-border hover:border-neutral-muted text-xs text-neutral-dark font-medium transition cursor-pointer"
                    >
                      Очистить фильтры
                    </button>
                  </div>

                </div>
              </div>
            </div>
          </aside>

          <!-- RIGHT MAIN: SORTING BAR & PRODUCTS GRID -->
          <main class="lg:col-span-9 space-y-5">

            <!-- Desktop Top Controls Bar -->
            <div class="hidden lg:flex items-center justify-between gap-4 pb-3 border-b border-neutral-border/60">
              <div class="text-xs text-neutral-muted">
                Найдено: <b class="text-neutral-dark">{{ filteredProducts.length }}</b> товаров
              </div>

              <div class="flex items-center gap-2">
                <label for="catalogSortDesktop" class="text-xs text-neutral-muted whitespace-nowrap">Сортировка:</label>
                <div class="relative">
                  <select
                    id="catalogSortDesktop"
                    v-model="sortBy"
                    class="h-9 pl-3 pr-8 text-xs bg-white border border-neutral-border rounded-lg text-neutral-dark focus:border-brand focus:outline-none cursor-pointer appearance-none shadow-xs"
                  >
                    <option value="default">По умолчанию</option>
                    <option value="price_asc">Сначала дешевле</option>
                    <option value="price_desc">Сначала дороже</option>
                    <option value="name_asc">По названию (А–Я)</option>
                  </select>
                  <svg class="w-3.5 h-3.5 text-neutral-muted absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"/>
                  </svg>
                </div>
              </div>
            </div>

            <!-- Active Filter Badges Bar -->
            <div v-if="hasActiveFilters" class="flex items-center gap-2 flex-wrap text-xs">
              <span class="text-neutral-muted text-[11px]">Активные фильтры:</span>

              <span
                v-for="catHandle in selectedCategories"
                :key="catHandle"
                class="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#F4F6F9] border border-neutral-border text-neutral-dark text-[11px]"
              >
                <span>{{ categories.find((c) => c.handle === catHandle)?.name || catHandle }}</span>
                <button @click="toggleCategoryCheckbox(catHandle)" class="hover:text-brand cursor-pointer">×</button>
              </span>

              <span
                v-for="brand in selectedManufacturers"
                :key="brand"
                class="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#F4F6F9] border border-neutral-border text-neutral-dark text-[11px]"
              >
                <span>{{ brand }}</span>
                <button @click="toggleManufacturer(brand)" class="hover:text-brand cursor-pointer">×</button>
              </span>

              <span
                v-for="chip in activeFilterChips"
                :key="chip.id"
                class="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#F4F6F9] border border-neutral-border text-neutral-dark text-[11px]"
              >
                <span>{{ chip.label }}</span>
                <button @click="setOptionActive(chip.id, false)" class="hover:text-brand cursor-pointer">×</button>
              </span>

              <span
                v-if="filterInStock"
                class="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#F4F6F9] border border-neutral-border text-neutral-dark text-[11px]"
              >
                <span>В наличии</span>
                <button @click="filterInStock = false" class="hover:text-brand cursor-pointer">×</button>
              </span>

              <span
                v-if="priceMin || priceMax"
                class="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#F4F6F9] border border-neutral-border text-neutral-dark text-[11px]"
              >
                <span>Цена: {{ priceMin ? 'от ' + priceMin : '' }} {{ priceMax ? 'до ' + priceMax : '' }} ₽</span>
                <button @click="priceMin = null; priceMax = null" class="hover:text-brand cursor-pointer">×</button>
              </span>

              <button
                @click="resetFilters"
                class="text-brand hover:underline text-[11px] font-medium ml-1 cursor-pointer"
              >
                Сбросить все
              </button>
            </div>

            <!-- Products Grid -->
            <div
              v-if="filteredProducts.length > 0"
              class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6"
            >
              <div
                v-for="prod in filteredProducts"
                :key="prod.id || prod.slug"
                @click="goToProduct(prod.slug)"
                class="product-card bg-white rounded-xl border border-neutral-border hover:border-brand transition p-5 flex flex-col justify-between hover:shadow-xs group cursor-pointer"
              >
                <div>

                  <!-- Image Box with Discount Badge -->
                  <div class="h-44 sm:h-48 flex items-center justify-center p-3 product-img-box rounded-lg mb-3.5 relative overflow-hidden">
                    <span
                      v-if="getCardDiscount(prod) > 0"
                      class="absolute top-2.5 left-2.5 z-10 px-2 py-0.5 rounded-md bg-[#E11D48] text-white text-[11px] font-bold leading-tight shadow-xs"
                    >
                      -{{ getCardDiscount(prod) }}%
                    </span>
                    <span
                      v-else-if="prod.badge"
                      class="absolute top-2.5 left-2.5 z-10 px-2 py-0.5 rounded-md bg-brand text-white text-[10px] font-semibold leading-tight shadow-xs"
                    >
                      {{ prod.badge }}
                    </span>
                    <img
                      :src="resolveAsset(prod.mainImage)"
                      :alt="prod.title"
                      class="max-h-36 sm:max-h-40 w-auto max-w-full h-auto object-contain transition duration-300"
                      loading="lazy"
                    />
                  </div>

                  <!-- Article -->
                  <div v-if="prod.article" class="text-[11px] text-neutral-muted">
                    Артикул: {{ prod.article }}
                  </div>

                  <!-- Title -->
                  <h2 class="text-sm sm:text-base font-bold text-neutral-dark group-hover:text-brand transition mt-1 line-clamp-2 leading-snug">
                    {{ prod.title }}
                  </h2>

                </div>

                <!-- Footer with Price, Crossed-out Old Price & Button -->
                <div class="pt-3 mt-2.5 border-t border-neutral-border flex items-center justify-between gap-3">
                  <div>
                    <div class="flex items-baseline flex-wrap gap-x-2">
                      <span class="text-base sm:text-lg font-bold text-neutral-dark leading-none">
                        {{ formatRub(prod.price) }}
                      </span>
                      <span v-if="hasOldPrice(prod)" class="text-xs text-neutral-muted line-through leading-none">
                        {{ formatRub(prod.oldPrice) }}
                      </span>
                    </div>
                    <span class="text-[10px] text-neutral-muted mt-1 block">
                      {{ prod.inStock ? 'В наличии' : 'Под заказ' }}
                    </span>
                  </div>

                  <div class="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      @click="handleAddToCart(prod, $event)"
                      class="h-9 px-3 rounded-lg bg-[#016C8A] hover:bg-[#01556D] text-white text-xs font-semibold transition flex items-center gap-1.5 shadow-xs cursor-pointer"
                      title="В корзину"
                    >
                      <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z"/>
                      </svg>
                      <span class="hidden sm:inline">В корзину</span>
                    </button>
                  </div>
                </div>

              </div>
            </div>

            <!-- Empty State -->
            <div
              v-else
              class="py-16 text-center border border-dashed border-neutral-border rounded-xl space-y-3"
            >
              <div class="w-12 h-12 mx-auto rounded-full bg-[#F4F6F9] flex items-center justify-center text-neutral-muted">
                <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/>
                </svg>
              </div>
              <h3 class="text-base font-bold text-neutral-dark">
                Товары не найдены
              </h3>
              <p class="text-xs text-neutral-muted max-w-sm mx-auto">
                По заданным параметрам ничего не найдено. Попробуйте изменить параметры отбора или сбросить фильтры.
              </p>
              <button
                @click="resetFilters"
                class="inline-flex items-center justify-center px-4 py-2 rounded-lg bg-brand hover:bg-[#01556D] text-white text-xs font-semibold transition cursor-pointer"
              >
                Сбросить фильтры
              </button>
            </div>

          </main>

        </div>

      </div>
    </section>

  </div>
</template>
