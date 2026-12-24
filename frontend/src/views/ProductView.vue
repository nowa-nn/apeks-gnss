<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { products, getProductBySlug } from '../data/products.js';
import { catalogState } from '../lib/medusa.js';
import { calcDiscountPercent } from '../data/filterDefaults.js';
import { resolveAsset } from '../utils/assets.js';

const route = useRoute();
const router = useRouter();

// Find current product from route param without prematurely falling back before Medusa sync
const matchedProduct = computed(() => getProductBySlug(route.params.slug));
const isWaitingCatalog = computed(() => !matchedProduct.value && !catalogState.loaded);
const isMissingProduct = computed(() => !matchedProduct.value && catalogState.loaded);

const product = computed(() => matchedProduct.value || products[0]);

const categorySlugMap = {
  'ГНСС-приёмники': 'gnss',
  'Контроллеры и планшеты': 'controllers',
  'Полевые контроллеры и планшеты': 'controllers',
  'Электронные тахеометры': 'total-stations',
  'Нивелиры и уровни': 'levels',
  'Оптические нивелиры': 'levels',
  'Радиосвязь': 'radio',
  'Аксессуары': 'accessories',
  'Полевое ПО': 'software'
};

const categorySlug = computed(() => {
  if (!product.value) return '';
  if (Array.isArray(product.value.categoryHandles) && product.value.categoryHandles.length > 0) {
    return product.value.categoryHandles[0];
  }
  if (!product.value.category) return '';
  return categorySlugMap[product.value.category] || product.value.category;
});

// Related products from the same category first, fallback to others
const relatedProducts = computed(() => {
  const others = products.filter(p => p.slug !== product.value.slug);
  const sameCat = others.filter(p => p.category && p.category === product.value.category);
  const diffCat = others.filter(p => !p.category || p.category !== product.value.category);
  return [...sameCat, ...diffCat];
});

// Active image in gallery
const activeImage = ref(product.value.mainImage);

// Quantity selector
const quantity = ref(1);

// Kit options selection
const selectedAddonIndices = ref([]);
const selectedVariantId = ref(null);

const kitAddonsList = computed(() => {
  if (Array.isArray(product.value.kitAddons)) {
    return product.value.kitAddons;
  }
  const list = [];
  if (product.value.kitOptions?.software) {
    list.push({
      id: 'addon-software',
      name: product.value.kitOptions.software.name,
      price: Number(product.value.kitOptions.software.price) || 0,
      index: 0,
      variantId: product.value.kitOptions.software.variantId || null,
    });
  }
  if (product.value.kitOptions?.controller) {
    list.push({
      id: 'addon-controller',
      name: product.value.kitOptions.controller.name,
      price: Number(product.value.kitOptions.controller.price) || 0,
      index: list.length,
      variantId: product.value.kitOptions.controller.variantId || null,
    });
  }
  return list;
});

function isAddonSelected(idx) {
  return selectedAddonIndices.value.includes(idx);
}

function toggleAddon(idx) {
  if (isAddonSelected(idx)) {
    selectedAddonIndices.value = selectedAddonIndices.value.filter((i) => i !== idx);
  } else {
    selectedAddonIndices.value = [...selectedAddonIndices.value, idx].sort((a, b) => a - b);
  }
}

const selectedMask = computed(() =>
  selectedAddonIndices.value.reduce((mask, idx) => mask | (1 << idx), 0)
);

const activeComboVariant = computed(() => {
  const comboMap = product.value.kitComboVariants || {};
  return comboMap[selectedMask.value] || null;
});

const hasAnySelectedAddon = computed(() => selectedAddonIndices.value.length > 0);

const isVariantsMode = computed(() => {
  if (kitAddonsList.value.length > 0) return false;
  if (product.value.kitMode === 'variants') return true;
  if (product.value.kitMode === 'addons') return false;
  return Boolean(
    Array.isArray(product.value.kitVariants) &&
    product.value.kitVariants.length > 0 &&
    !product.value.kitOptions?.software &&
    !product.value.kitOptions?.controller
  );
});

const visibleKitVariants = computed(() => {
  const list = product.value.kitVariants || [];
  if (list.length > 1) return list;
  if (list.length === 1 && list[0].title && list[0].title !== 'Базовая') return list;
  return [];
});

const activeKitVariant = computed(() => {
  const list = product.value.kitVariants || [];
  if (!list.length) return null;
  return list.find(v => v.id === selectedVariantId.value) || list[0];
});

const totalPrice = computed(() => {
  if (isVariantsMode.value && activeKitVariant.value) {
    return activeKitVariant.value.price ?? product.value.price ?? 0;
  }
  if (activeComboVariant.value && typeof activeComboVariant.value.price === 'number') {
    return activeComboVariant.value.price;
  }
  if (
    kitAddonsList.value.length === 2 &&
    selectedAddonIndices.value.length === 2 &&
    typeof product.value.kitOptions?.fullPrice === 'number'
  ) {
    return product.value.kitOptions.fullPrice;
  }
  let total = product.value.price || 0;
  for (const addon of kitAddonsList.value) {
    if (isAddonSelected(addon.index)) {
      total += Number(addon.price) || 0;
    }
  }
  return total;
});

const totalOldPrice = computed(() => {
  const cur = totalPrice.value || 0;
  if (isVariantsMode.value && activeKitVariant.value) {
    const varOld = Number(activeKitVariant.value.oldPrice) || 0;
    if (varOld > cur) return varOld;
    if (activeKitVariant.value.id === product.value.baseVariantId && Number(product.value.oldPrice) > cur) {
      return Number(product.value.oldPrice);
    }
    const pct = Number(product.value.discountPercent) || 0;
    if (pct > 0 && pct < 100 && cur > 0) {
      return Math.round(cur / (1 - pct / 100));
    }
    return 0;
  }
  const baseOld = Number(product.value.oldPrice) || 0;
  const baseCur = Number(product.value.price) || 0;
  if (baseOld > baseCur && baseCur > 0) {
    if (!hasAnySelectedAddon.value) return baseOld;
    const addonsDelta = Math.max(0, cur - baseCur);
    return baseOld + addonsDelta;
  }
  return 0;
});

const activeDiscountPercent = computed(() => {
  return calcDiscountPercent(totalPrice.value, totalOldPrice.value, product.value.discountPercent);
});

const safeQuantity = computed(() => Math.max(1, Number(quantity.value) || 1));

const displayTotalPrice = computed(() => (totalPrice.value || 0) * safeQuantity.value);

const displayTotalOldPrice = computed(() => (totalOldPrice.value || 0) * safeQuantity.value);

const isFullKit = computed(() => {
  if (kitAddonsList.value.length === 0) return true;
  return selectedAddonIndices.value.length === kitAddonsList.value.length;
});

function itemDiscountPercent(item) {
  return calcDiscountPercent(item?.price, item?.oldPrice, item?.discountPercent);
}

function decrementQty() {
  if (quantity.value > 1) {
    quantity.value -= 1;
  }
}

function incrementQty() {
  quantity.value += 1;
}

// Gallery navigation
function selectImage(img) {
  activeImage.value = img;
}

function nextImage() {
  const gallery = product.value.gallery || [product.value.mainImage];
  const currentIdx = gallery.indexOf(activeImage.value);
  const nextIdx = (currentIdx + 1) % gallery.length;
  activeImage.value = gallery[nextIdx];
}

function prevImage() {
  const gallery = product.value.gallery || [product.value.mainImage];
  const currentIdx = gallery.indexOf(activeImage.value);
  const prevIdx = (currentIdx - 1 + gallery.length) % gallery.length;
  activeImage.value = gallery[prevIdx];
}

// ============================================================
// Fullscreen Gallery Lightbox with Zoom / Лупа
// ============================================================
const isLightboxOpen = ref(false);
const zoomLevel = ref(1);
const panX = ref(0);
const panY = ref(0);
const isDragging = ref(false);
let startDragX = 0;
let startDragY = 0;

const galleryImages = computed(() => {
  return product.value.gallery && product.value.gallery.length > 0
    ? product.value.gallery
    : [product.value.mainImage];
});

const currentGalleryIndex = computed(() => {
  const idx = galleryImages.value.indexOf(activeImage.value);
  return idx >= 0 ? idx : 0;
});

function openLightbox() {
  zoomLevel.value = 1;
  panX.value = 0;
  panY.value = 0;
  isLightboxOpen.value = true;
  document.body.style.overflow = 'hidden';
}

function closeLightbox() {
  isLightboxOpen.value = false;
  zoomLevel.value = 1;
  panX.value = 0;
  panY.value = 0;
  document.body.style.overflow = '';
}

function zoomIn() {
  if (zoomLevel.value < 3) {
    zoomLevel.value = Math.min(3, +(zoomLevel.value + 0.5).toFixed(1));
  }
}

function zoomOut() {
  if (zoomLevel.value > 1) {
    zoomLevel.value = Math.max(1, +(zoomLevel.value - 0.5).toFixed(1));
    if (zoomLevel.value === 1) {
      panX.value = 0;
      panY.value = 0;
    }
  }
}

function resetZoom() {
  zoomLevel.value = 1;
  panX.value = 0;
  panY.value = 0;
}

function toggleZoomOnClick() {
  if (zoomLevel.value === 1) {
    zoomLevel.value = 2;
  } else {
    resetZoom();
  }
}

function handleWheel(e) {
  if (e.deltaY < 0) {
    zoomIn();
  } else {
    zoomOut();
  }
}

function handleMouseDown(e) {
  if (zoomLevel.value > 1) {
    isDragging.value = true;
    startDragX = e.clientX - panX.value;
    startDragY = e.clientY - panY.value;
  }
}

function handleMouseMove(e) {
  if (isDragging.value && zoomLevel.value > 1) {
    panX.value = e.clientX - startDragX;
    panY.value = e.clientY - startDragY;
  }
}

function handleMouseUp() {
  isDragging.value = false;
}

function nextLightboxImage() {
  const len = galleryImages.value.length;
  const nextIdx = (currentGalleryIndex.value + 1) % len;
  activeImage.value = galleryImages.value[nextIdx];
  resetZoom();
}

function prevLightboxImage() {
  const len = galleryImages.value.length;
  const prevIdx = (currentGalleryIndex.value - 1 + len) % len;
  activeImage.value = galleryImages.value[prevIdx];
  resetZoom();
}

function selectLightboxImage(img) {
  activeImage.value = img;
  resetZoom();
}

function onLightboxKeydown(e) {
  if (!isLightboxOpen.value) return;
  if (e.key === 'Escape') closeLightbox();
  if (e.key === 'ArrowRight') nextLightboxImage();
  if (e.key === 'ArrowLeft') prevLightboxImage();
  if (e.key === '+' || e.key === '=') zoomIn();
  if (e.key === '-') zoomOut();
}

onMounted(() => {
  window.addEventListener('keydown', onLightboxKeydown);
});

onUnmounted(() => {
  window.removeEventListener('keydown', onLightboxKeydown);
  document.body.style.overflow = '';
});

// Format currency
function formatRub(num) {
  if (!num) return '0 ₽';
  return num.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' ₽';
}

// Add to cart with current quantity and selected kit options
function handleAddToCart() {
  if (window.addToCart) {
    if (isVariantsMode.value && activeKitVariant.value) {
      const variant = activeKitVariant.value;
      const isBaseOnly = !variant.title || variant.title === 'Базовая';
      const configuredTitle = isBaseOnly
        ? product.value.title
        : `${product.value.title} [${variant.title}]`;
      window.addToCart({
        id: `${product.value.slug}:${variant.id}`,
        variantId: variant.id,
        title: configuredTitle,
        price: totalPrice.value,
        img: product.value.mainImage,
        subtitle: product.value.subtitle,
        slug: product.value.slug,
        configuration: variant.sku || variant.id || 'base',
        qty: quantity.value
      });
      return;
    }

    let configuredTitle = product.value.title;
    const selectedAddons = kitAddonsList.value.filter((a) => isAddonSelected(a.index));
    const optionsList = selectedAddons.map((a) => a.name);
    const bonusText = product.value.kit?.bonusPoleText || product.value.kitOptions?.bonusPole;
    if (isFullKit.value && product.value.kit?.hasBonusPole && bonusText) {
      optionsList.push(bonusText);
    }
    if (optionsList.length > 0) {
      configuredTitle += ` [${optionsList.join(', ')}]`;
    }

    const mask = selectedMask.value;
    const configuration =
      mask === 0
        ? 'base'
        : selectedAddons.length === 2 &&
            product.value.kitOptions?.software &&
            product.value.kitOptions?.controller
          ? 'full'
          : mask === 1 && product.value.kitOptions?.software
            ? 'software'
            : mask === 2 && product.value.kitOptions?.controller
              ? 'controller'
              : `mask-${mask}`;

    const resolvedVariantId =
      activeComboVariant.value?.variantId ||
      (configuration === 'full'
        ? product.value.kitOptions?.fullVariantId
        : configuration === 'software'
          ? product.value.kitOptions?.software?.variantId
          : configuration === 'controller'
            ? product.value.kitOptions?.controller?.variantId
            : product.value.baseVariantId);
    window.addToCart({
      id: `${product.value.slug}:${configuration}`,
      variantId: resolvedVariantId || null,
      title: configuredTitle,
      price: totalPrice.value,
      img: product.value.mainImage,
      subtitle: product.value.subtitle,
      slug: product.value.slug,
      configuration,
      qty: quantity.value
    });
  }
}

function goToProduct(slug) {
  router.push(`/product/${slug}`);
}

// Reset view on route change
watch(
  () => [matchedProduct.value, catalogState.loaded, route.params.slug],
  ([found, loaded]) => {
    if (found) {
      activeImage.value = found.mainImage;
      quantity.value = 1;
      selectedAddonIndices.value = [];
      selectedVariantId.value = found.kitVariants?.[0]?.id || null;
      if (found.slug && route.params.slug !== found.slug) {
        router.replace({
          path: `/product/${found.slug}`,
          query: route.query,
          hash: route.hash,
        });
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (loaded) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  },
  { immediate: true }
);

watch(
  () => matchedProduct.value?.mainImage,
  (newMain) => {
    if (newMain && !activeImage.value) {
      activeImage.value = newMain;
    } else if (newMain && matchedProduct.value && !galleryImages.value.includes(activeImage.value)) {
      activeImage.value = newMain;
    }
  }
);
</script>

<template>
  <div class="bg-white min-h-screen">

    <div v-if="isWaitingCatalog" class="max-w-7xl mx-auto px-4 sm:px-8 py-24 text-center text-sm text-neutral-muted">
      Загрузка информации о товаре...
    </div>

    <div v-else-if="isMissingProduct" class="max-w-3xl mx-auto px-4 sm:px-8 py-24 text-center space-y-4">
      <h1 class="text-2xl font-bold text-neutral-dark">Товар не найден</h1>
      <p class="text-sm text-neutral-muted">Возможно, он был снят с публикации или ссылка устарела.</p>
      <router-link to="/catalog" class="inline-flex items-center px-5 py-2.5 rounded-lg bg-brand hover:bg-[#01556D] text-white text-xs font-semibold transition">
        Перейти в каталог
      </router-link>
    </div>

    <template v-else>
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
        <router-link to="/catalog" class="hover:text-brand transition">
          Каталог
        </router-link>
        <template v-if="product.category">
          <span class="text-neutral-300">/</span>
          <router-link 
            :to="{ path: '/catalog', query: categorySlug ? { category: categorySlug } : undefined }" 
            class="hover:text-brand transition"
          >
            {{ product.category }}
          </router-link>
        </template>
        <span class="text-neutral-300">/</span>
        <span class="text-neutral-dark font-medium">{{ product.title }}</span>
      </nav>
    </div>

    <!-- Main Showcase Layout: 2 Columns on Desktop (Белый фон, без разделителя) -->
    <section class="pt-2 pb-10 bg-white">
      <div class="max-w-7xl mx-auto px-4 sm:px-8">
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
          
          <!-- LEFT COLUMN: Gallery (col-span-7, sticky desktop scroll) -->
          <div class="lg:col-span-7 lg:sticky lg:top-28 space-y-4">
            
            <!-- Main Image Viewport with Vignette -->
            <div class="relative w-full product-img-box rounded-xl border border-neutral-border p-6 sm:p-10 flex items-center justify-center min-h-[380px] sm:min-h-[460px] lg:min-h-[500px] group">
              
              <span
                v-if="activeDiscountPercent > 0"
                class="absolute top-4 left-4 z-10 px-2.5 py-1 rounded-md bg-[#E11D48] text-white text-xs font-bold shadow-xs"
              >
                -{{ activeDiscountPercent }}%
              </span>

              <!-- Fullscreen Button in Top-Right: Opens in-page lightbox gallery -->
              <button 
                type="button"
                @click.stop="openLightbox" 
                class="absolute top-4 right-4 z-10 inline-flex items-center gap-1.5 text-xs text-neutral-muted hover:text-brand transition select-none cursor-pointer focus:outline-none"
                title="Открыть изображение в полном размере"
              >
                <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 8V4m0 0h4M4 4l5 5m11-1V4m0 0h-4m4 0l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5l-5-5m5 5v-4m0 4h-4"/>
                </svg>
                <span>В полный экран</span>
              </button>

              <!-- Previous Image Arrow (без подложки/кружков) -->
              <button 
                v-if="product.gallery && product.gallery.length > 1"
                type="button"
                @click.stop="prevImage"
                class="absolute left-3 top-1/2 -translate-y-1/2 z-10 p-2 text-neutral-400 hover:text-brand transition focus:outline-none cursor-pointer"
                aria-label="Предыдущее фото"
              >
                <svg class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7"/>
                </svg>
              </button>

              <!-- Main Instrument Image -->
              <img 
                :src="resolveAsset(activeImage)" 
                :alt="product.title" 
                @click="openLightbox"
                class="max-h-[320px] sm:max-h-[400px] lg:max-h-[440px] w-auto max-w-full h-auto object-contain transition-all duration-300"
              />

              <!-- Next Image Arrow (без подложки/кружков) -->
              <button 
                v-if="product.gallery && product.gallery.length > 1"
                type="button"
                @click.stop="nextImage"
                class="absolute right-3 top-1/2 -translate-y-1/2 z-10 p-2 text-neutral-400 hover:text-brand transition focus:outline-none cursor-pointer"
                aria-label="Следующее фото"
              >
                <svg class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7"/>
                </svg>
              </button>

            </div>

            <!-- Thumbnail Strip Under Main Photo -->
            <div 
              v-if="product.gallery && product.gallery.length > 1"
              class="flex items-center gap-3 overflow-x-auto pb-1"
            >
              <button 
                v-for="(img, idx) in product.gallery" 
                :key="idx"
                type="button"
                @click="selectImage(img)"
                :class="[
                  'w-16 h-16 sm:w-20 sm:h-20 rounded-lg p-2 border transition flex items-center justify-center bg-white shrink-0 focus:outline-none cursor-pointer',
                  activeImage === img ? 'border-brand ring-2 ring-brand/20' : 'border-neutral-border hover:border-neutral-muted'
                ]"
                :aria-label="'Фото ' + (idx + 1)"
              >
                <img :src="resolveAsset(img)" :alt="product.title + ' миниатюра ' + (idx + 1)" class="max-h-full max-w-full object-contain" />
              </button>
            </div>

          </div>

          <!-- RIGHT COLUMN: Commercial Details & Purchase Block (col-span-5) -->
          <div class="lg:col-span-5 space-y-5">
            
            <!-- Title & Article (Артикул без подложки) -->
            <div class="space-y-1.5">
              <h1 class="text-2xl sm:text-3xl font-extrabold text-[#0B2530] tracking-tight leading-tight">
                {{ product.title }}
              </h1>
              <p class="text-xs text-neutral-muted">
                Артикул: {{ product.article }}
              </p>
            </div>

            <!-- Price & Discount Badge -->
            <div class="flex items-baseline flex-wrap gap-x-3 gap-y-1">
              <span class="text-xl sm:text-2xl font-bold text-neutral-dark">
                {{ formatRub(displayTotalPrice) }}
              </span>
              <span v-if="displayTotalOldPrice > displayTotalPrice" class="text-sm sm:text-base text-neutral-muted line-through">
                {{ formatRub(displayTotalOldPrice) }}
              </span>
              <span
                v-if="activeDiscountPercent > 0"
                class="px-2 py-0.5 rounded-md bg-[#E11D48] text-white text-xs font-bold leading-tight self-center"
              >
                -{{ activeDiscountPercent }}%
              </span>
              <span v-if="safeQuantity > 1" class="text-xs text-neutral-muted">
                ({{ safeQuantity }} × {{ formatRub(totalPrice) }}<template v-if="!isVariantsMode && hasAnySelectedAddon">, базовая: {{ formatRub(product.price) }}</template>)
              </span>
              <span v-else-if="!isVariantsMode && hasAnySelectedAddon" class="text-xs text-neutral-muted">
                (базовая: {{ formatRub(product.price) }})
              </span>
            </div>

            <!-- Short Overview Text -->
            <div class="text-xs sm:text-sm text-neutral-muted leading-relaxed">
              <p>{{ product.shortDesc }}</p>
            </div>

            <!-- Выбор комплектации (свободный список вариантов или чекбоксы опций) -->
            <div v-if="isVariantsMode && visibleKitVariants.length > 0" class="space-y-2 pt-1 pb-1">
              <div class="text-xs font-semibold text-neutral-dark">
                Комплектация:
              </div>
              <div class="space-y-1.5">
                <label
                  v-for="variant in visibleKitVariants"
                  :key="variant.id"
                  @click="selectedVariantId = variant.id"
                  :class="[
                    'flex items-center justify-between px-3 py-2 rounded-lg border text-xs cursor-pointer transition',
                    activeKitVariant?.id === variant.id
                      ? 'border-brand bg-brand/5 text-neutral-dark font-medium'
                      : 'border-neutral-border hover:border-neutral-muted bg-white text-neutral-dark'
                  ]"
                >
                  <span class="flex items-center gap-2 min-w-0">
                    <input
                      type="radio"
                      name="productKitVariant"
                      :value="variant.id"
                      v-model="selectedVariantId"
                      class="w-3.5 h-3.5 text-brand focus:ring-0 accent-[#016C8A] cursor-pointer shrink-0"
                    />
                    <span class="truncate">{{ variant.title }}</span>
                  </span>
                  <span class="shrink-0 pl-2 flex items-baseline gap-2">
                    <span v-if="variant.oldPrice && variant.oldPrice > variant.price" class="text-[11px] text-neutral-muted line-through">
                      {{ formatRub(variant.oldPrice) }}
                    </span>
                    <span class="text-neutral-dark font-semibold">{{ formatRub(variant.price) }}</span>
                  </span>
                </label>
              </div>
            </div>

            <div v-else-if="kitAddonsList.length > 0" class="space-y-2 pt-1 pb-1">
              <div class="text-xs font-semibold text-neutral-dark">
                Комплектация:
              </div>

              <div class="space-y-1.5">
                <label
                  v-for="addon in kitAddonsList"
                  :key="addon.id || addon.index"
                  :class="[
                    'flex items-center justify-between px-3 py-2 rounded-lg border text-xs cursor-pointer transition',
                    isAddonSelected(addon.index)
                      ? 'border-brand bg-brand/5 text-neutral-dark font-medium'
                      : 'border-neutral-border hover:border-neutral-muted bg-white text-neutral-dark'
                  ]"
                >
                  <span class="flex items-center gap-2 min-w-0">
                    <input
                      type="checkbox"
                      :checked="isAddonSelected(addon.index)"
                      @change="toggleAddon(addon.index)"
                      class="w-3.5 h-3.5 rounded text-brand focus:ring-0 accent-[#016C8A] cursor-pointer shrink-0"
                    />
                    <span class="truncate">{{ addon.name }}</span>
                  </span>
                  <span class="text-neutral-muted shrink-0 pl-2 font-semibold">+{{ formatRub(addon.price) }}</span>
                </label>
              </div>

              <!-- Бонусный подарок при покупке полного комплекта -->
              <div v-if="product.kit?.hasBonusPole || product.kitOptions?.bonusPole" class="text-[12px] pt-0.5 leading-snug">
                <span v-if="isFullKit" class="text-brand font-medium inline-flex items-center gap-1.5 lg:whitespace-nowrap">
                  <svg class="w-3.5 h-3.5 text-brand shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v13m0-13V6a2 2 0 112 2h-2zm0 0V6a2 2 0 10-2 2h2zm-8 4h16v9a2 2 0 01-2 2H6a2 2 0 01-2-2v-9zm-1-4h18a1 1 0 011 1v3H2V9a1 1 0 011-1z"/>
                  </svg>
                  <span>✓ В комплекте: {{ product.kit?.bonusPoleText || product.kitOptions?.bonusPole || 'Карбоновая веха 2.2 м в подарок' }}</span>
                </span>
                <span v-else class="text-neutral-muted inline-flex items-center gap-1.5 lg:whitespace-nowrap">
                  <svg class="w-3.5 h-3.5 text-brand shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v13m0-13V6a2 2 0 112 2h-2zm0 0V6a2 2 0 10-2 2h2zm-8 4h16v9a2 2 0 01-2 2H6a2 2 0 01-2-2v-9zm-1-4h18a1 1 0 011 1v3H2V9a1 1 0 011-1z"/>
                  </svg>
                  <span>В комплекте (при выборе всех опций): {{ product.kit?.bonusPoleText || product.kitOptions?.bonusPole || 'Карбоновая веха 2.2 м в подарок' }}</span>
                </span>
              </div>
            </div>

            <div v-else-if="!isVariantsMode && (product.kit?.hasBonusPole || product.kitOptions?.bonusPole)" class="pt-1 pb-1 text-[12px] leading-snug">
              <span class="text-brand font-medium inline-flex items-center gap-1.5 lg:whitespace-nowrap">
                <svg class="w-3.5 h-3.5 text-brand shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v13m0-13V6a2 2 0 112 2h-2zm0 0V6a2 2 0 10-2 2h2zm-8 4h16v9a2 2 0 01-2 2H6a2 2 0 01-2-2v-9zm-1-4h18a1 1 0 011 1v3H2V9a1 1 0 011-1z"/>
                </svg>
                <span>✓ В комплекте: {{ product.kit?.bonusPoleText || product.kitOptions?.bonusPole || 'Карбоновая веха 2.2 м в подарок' }}</span>
              </span>
            </div>

            <!-- Stepper & Кнопка «В корзину» (Строго под описанием) -->
            <div class="space-y-3 pt-1">
              <div class="flex items-center gap-3">
                
                <!-- Quantity Stepper -->
                <div class="flex items-center border border-neutral-border rounded-lg bg-[#F4F6F9] px-2 h-11 shrink-0">
                  <button 
                    type="button"
                    @click="decrementQty"
                    class="w-7 h-7 flex items-center justify-center text-neutral-muted hover:text-neutral-dark rounded hover:bg-white text-base font-bold transition focus:outline-none cursor-pointer"
                    aria-label="Уменьшить количество"
                  >
                    -
                  </button>
                  <span class="px-3 text-sm font-bold text-neutral-dark min-w-[28px] text-center select-none">
                    {{ quantity }}
                  </span>
                  <button 
                    type="button"
                    @click="incrementQty"
                    class="w-7 h-7 flex items-center justify-center text-neutral-muted hover:text-neutral-dark rounded hover:bg-white text-base font-bold transition focus:outline-none cursor-pointer"
                    aria-label="Увеличить количество"
                  >
                    +
                  </button>
                </div>

                <!-- Primary CTA: Add to Cart -->
                <button 
                  type="button"
                  @click="handleAddToCart"
                  class="flex-1 h-11 px-6 rounded-lg bg-brand hover:bg-[#01556D] text-white font-semibold text-xs sm:text-sm transition flex items-center justify-center gap-2 shadow-xs cursor-pointer"
                >
                  <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z"/>
                  </svg>
                  <span>Добавить в корзину</span>
                </button>

              </div>

              <!-- Или позвоните в отдел продаж (строго под кнопкой добавить в корзину) -->
              <div class="text-xs text-neutral-muted pt-0.5">
                <span>Или позвоните в отдел продаж: </span>
                <a href="tel:+79269730003" class="text-neutral-dark font-semibold hover:text-brand transition whitespace-nowrap">+7 926 973-00-03</a>
              </div>
            </div>

            <!-- Service Points: Размещены под кнопкой «В корзину», без карточек внутри карточки -->
            <div class="border-t border-neutral-border pt-5 divide-y divide-neutral-border space-y-3.5">
              
              <!-- 1. Быстрая доставка по всей России -->
              <div class="flex items-start gap-3 pt-3.5 first:pt-0">
                <svg class="w-5 h-5 text-brand shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" d="M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8m-9 4h4"/>
                </svg>
                <div>
                  <div class="text-xs font-bold text-neutral-dark">Быстрая доставка по всей России</div>
                  <div class="text-[11px] text-neutral-muted mt-0.5 leading-relaxed">
                    Осуществляем безопасную доставку в любую точку России и ближнего зарубежья. Условия доставки согласуем индивидуально.
                  </div>
                </div>
              </div>

              <!-- 2. Официальная гарантия и поддержка -->
              <div class="flex items-start gap-3 pt-3.5">
                <svg class="w-5 h-5 text-brand shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"/>
                </svg>
                <div>
                  <div class="text-xs font-bold text-neutral-dark">Официальная гарантия и поддержка</div>
                  <div class="text-[11px] text-neutral-muted mt-0.5 leading-relaxed">
                    Единственный официальный представитель APEKS в РФ. Поддержка высокой квалификации на всех этапах сотрудничества.
                  </div>
                </div>
              </div>

              <!-- 3. Честный Trade-in и консультация -->
              <div class="flex items-start gap-3 pt-3.5">
                <svg class="w-5 h-5 text-brand shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4"/>
                </svg>
                <div>
                  <div class="text-xs font-bold text-neutral-dark">Честный Trade-in и консультация</div>
                  <div class="text-[11px] text-neutral-muted mt-0.5 leading-relaxed">
                    Выгодные условия обмена старого оборудования на новое, экспертная помощь специалистов в подборе прибора под ваши задачи.
                  </div>
                </div>
              </div>

            </div>

          </div>

        </div>
      </div>
    </section>

    <!-- Technical Advantages: Технические преимущества (Только заголовки и текст, без картинок, выше характеристик) -->
    <section v-if="product.promoFeatures && product.promoFeatures.length" class="py-8 sm:py-10 bg-white">
      <div class="max-w-7xl mx-auto px-4 sm:px-8">
        
        <!-- Заголовок «Технические преимущества» (одного размера с характеристиками) -->
        <div class="mb-6 sm:mb-8 pb-3 border-b border-neutral-border">
          <h2 class="text-xl sm:text-2xl font-bold text-neutral-dark">
            Технические преимущества
          </h2>
        </div>

        <!-- Сетка преимуществ: только заголовки и текст (без картинок) -->
        <div class="grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-6 sm:gap-y-8">
          <div 
            v-for="(feature, idx) in product.promoFeatures" 
            :key="idx"
            class="space-y-1.5"
          >
            <h3 class="text-base sm:text-lg font-bold text-neutral-dark leading-snug">
              {{ feature.title }}
            </h3>
            <p class="text-xs sm:text-sm text-neutral-muted leading-relaxed">
              {{ feature.text }}
            </p>
          </div>
        </div>

      </div>
    </section>

    <!-- Technical Specifications: Технические характеристики (Статичный формат, заголовок одного размера) -->
    <section v-if="product.specs && product.specs.length" class="py-8 sm:py-10 bg-white">
      <div class="max-w-7xl mx-auto px-4 sm:px-8">
        
        <!-- Заголовок «Технические характеристики» (одного размера с преимуществами) -->
        <div class="mb-6 sm:mb-8 pb-3 border-b border-neutral-border">
          <h2 class="text-xl sm:text-2xl font-bold text-neutral-dark">
            Технические характеристики
          </h2>
        </div>

        <!-- Статичная таблица параметров -->
        <div class="space-y-8">
          <div v-for="(group, gIdx) in product.specs" :key="gIdx">
            <h3 class="text-xs font-bold uppercase tracking-wider text-neutral-dark mb-2 pb-1 border-b border-neutral-border/60">
              {{ group.group }}
            </h3>
            <div class="divide-y divide-neutral-border/60">
              <div 
                v-for="(item, iIdx) in group.items" 
                :key="iIdx"
                class="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1 sm:gap-4 text-xs"
              >
                <span class="text-neutral-muted sm:w-1/3">{{ item.name }}</span>
                <span class="font-medium text-neutral-dark sm:w-2/3">{{ item.val }}</span>
              </div>
            </div>
          </div>
        </div>

      </div>
    </section>

    <!-- Brochure Download Section: Под блоком Технические характеристики на всю ширину сетки страницы -->
    <section v-if="product.brochureUrl" class="py-8 sm:py-10 bg-white">
      <div class="max-w-7xl mx-auto px-4 sm:px-8">
        
        <!-- Заголовок того же размера, что и Технические характеристики -->
        <div class="mb-6 sm:mb-8 pb-3 border-b border-neutral-border">
          <h2 class="text-xl sm:text-2xl font-bold text-neutral-dark">
            Узнайте больше о технических возможностях устройства
          </h2>
        </div>

        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <p class="text-xs sm:text-sm text-neutral-muted max-w-2xl leading-relaxed">
            Скачайте официальный буклет APEKS с полными метрологическими характеристиками, схемами подключения и результатами полевых тестов.
          </p>
          <a 
            :href="resolveAsset(product.brochureUrl)" 
            :download="product.brochureFileName || 'brochure.pdf'"
            target="_blank" 
            rel="noopener"
            class="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-brand hover:bg-[#01556D] text-white font-medium text-xs sm:text-sm transition shrink-0 cursor-pointer shadow-xs"
          >
            <svg class="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/>
            </svg>
            <span>Скачать брошюру</span>
          </a>
        </div>

      </div>
    </section>

    <!-- Related Products: «Другие модели из серии» (Чистый белый фон, без межблочного разделителя) -->
    <section class="py-12 sm:py-16 bg-white">
      <div class="max-w-7xl mx-auto px-4 sm:px-8">
        <div class="mb-8 pb-3 border-b border-neutral-border flex items-center justify-between">
          <h2 class="text-xl sm:text-2xl font-bold text-neutral-dark">
            Другие модели из серии
          </h2>
          <router-link to="/catalog" class="text-xs sm:text-[13px] font-semibold text-brand hover:text-brand-dark transition">
            Весь каталог &rarr;
          </router-link>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          <div 
            v-for="rel in relatedProducts.slice(0, 3)" 
            :key="rel.id"
            class="product-item bg-white rounded-lg border border-neutral-border hover:border-brand transition p-5 flex flex-col justify-between hover:shadow-xs group cursor-pointer"
            @click="goToProduct(rel.slug)"
          >
            <div>
              <div class="h-44 flex items-center justify-center p-3 product-img-box rounded-md mb-4 relative overflow-hidden">
                <span
                  v-if="itemDiscountPercent(rel) > 0"
                  class="absolute top-2.5 left-2.5 z-10 px-2 py-0.5 rounded-md bg-[#E11D48] text-white text-[11px] font-bold leading-tight shadow-xs"
                >
                  -{{ itemDiscountPercent(rel) }}%
                </span>
                <img 
                  :src="resolveAsset(rel.mainImage)" 
                  :alt="rel.title" 
                  class="max-h-36 w-auto max-w-full h-auto object-contain transition duration-300"
                />
              </div>
              <div class="text-[11px] text-neutral-muted">Артикул: {{ rel.article }}</div>
              <h3 class="text-base font-bold text-neutral-dark mt-0.5 group-hover:text-brand transition">
                {{ rel.title }}
              </h3>
              <p class="text-xs text-neutral-muted mt-1.5 leading-relaxed line-clamp-2">
                {{ rel.shortDesc }}
              </p>
            </div>

            <div class="pt-4 mt-4 border-t border-neutral-border">
              <div class="mb-3 flex items-baseline flex-wrap gap-x-2">
                <span class="text-base font-bold text-neutral-dark">{{ formatRub(rel.price) }}</span>
                <span v-if="rel.oldPrice && rel.oldPrice > rel.price" class="text-xs text-neutral-muted line-through">
                  {{ formatRub(rel.oldPrice) }}
                </span>
              </div>
              <button 
                type="button"
                @click.stop="goToProduct(rel.slug)"
                class="block w-full py-2.5 rounded bg-brand hover:bg-[#01556D] text-white text-xs font-semibold transition text-center cursor-pointer"
              >
                Подробнее
              </button>
            </div>
          </div>
        </div>

      </div>
    </section>


    <!-- ============================================================ -->
    <!-- Fullscreen Gallery & Lightbox Modal with Zoom / Лупа         -->
    <!-- ============================================================ -->
    <Teleport to="body">
      <div 
        v-if="isLightboxOpen" 
        id="productLightbox"
        role="dialog"
        aria-modal="true"
        aria-label="Галерея изображений"
        class="fixed inset-0 z-50 bg-[#0B1520]/95 backdrop-blur-md flex flex-col justify-between select-none animate-in fade-in duration-200"
      >
        <!-- Top Bar: Title, Counter & Controls -->
        <div class="h-16 px-4 sm:px-8 border-b border-white/10 flex items-center justify-between gap-4 text-white shrink-0 z-20 bg-[#0B1520]/80">
          <div class="min-w-0">
            <h3 class="font-bold text-sm sm:text-base truncate">{{ product.title }}</h3>
            <div class="text-[11px] text-slate-400 mt-0.5">
              Фото {{ currentGalleryIndex + 1 }} из {{ galleryImages.length }}
            </div>
          </div>

          <!-- Toolbar: Zoom Out (-), Zoom Level, Zoom In (+), Reset (1:1), Close -->
          <div class="flex items-center gap-1.5 sm:gap-2">
            <!-- Zoom Out Button (Лупа -) -->
            <button 
              type="button" 
              @click.stop="zoomOut" 
              :disabled="zoomLevel <= 1"
              class="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 disabled:opacity-30 disabled:hover:bg-transparent transition focus:outline-none cursor-pointer"
              title="Уменьшить масштаб (-)"
              aria-label="Уменьшить"
            >
              <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0zM13 10H7"/>
              </svg>
            </button>

            <!-- Zoom indicator -->
            <span class="text-xs font-semibold px-2 py-1 rounded bg-white/10 text-slate-200 min-w-[50px] text-center">
              {{ Math.round(zoomLevel * 100) }}%
            </span>

            <!-- Zoom In Button (Лупа +) -->
            <button 
              type="button" 
              @click.stop="zoomIn" 
              :disabled="zoomLevel >= 3"
              class="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 disabled:opacity-30 disabled:hover:bg-transparent transition focus:outline-none cursor-pointer"
              title="Увеличить масштаб (+)"
              aria-label="Увеличить"
            >
              <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0zM10 7v6m3-3H7"/>
              </svg>
            </button>

            <!-- Reset Zoom (1:1) -->
            <button 
              type="button" 
              @click.stop="resetZoom" 
              class="hidden sm:inline-flex items-center px-2.5 py-1 text-xs font-semibold rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition focus:outline-none cursor-pointer"
              title="Сбросить масштаб (1:1)"
            >
              1:1
            </button>

            <div class="w-px h-5 bg-white/10 mx-1"></div>

            <!-- Close Button -->
            <button 
              type="button" 
              @click="closeLightbox" 
              class="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition focus:outline-none cursor-pointer"
              title="Закрыть (Esc)"
              aria-label="Закрыть"
            >
              <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/>
              </svg>
            </button>
          </div>
        </div>

        <!-- Center Image Viewport -->
        <div 
          class="relative flex-1 flex items-center justify-center overflow-hidden p-4 select-none"
          @wheel.prevent="handleWheel"
          @mousedown="handleMouseDown"
          @mousemove="handleMouseMove"
          @mouseup="handleMouseUp"
          @mouseleave="handleMouseUp"
        >
          <!-- Prev Arrow -->
          <button 
            v-if="galleryImages.length > 1"
            type="button"
            @click.stop="prevLightboxImage" 
            class="absolute left-4 top-1/2 -translate-y-1/2 z-20 w-12 h-12 rounded-full bg-black/50 hover:bg-brand text-white flex items-center justify-center backdrop-blur-xs transition focus:outline-none cursor-pointer shadow-lg"
            aria-label="Предыдущее фото"
          >
            <svg class="w-6 h-6 -ml-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M15 19l-7-7 7-7"/>
            </svg>
          </button>

          <!-- Scaled and Draggable Image -->
          <div 
            class="relative transition-transform duration-75 ease-out"
            :style="{
              transform: `translate(${panX}px, ${panY}px) scale(${zoomLevel})`,
              cursor: zoomLevel > 1 ? (isDragging ? 'grabbing' : 'grab') : 'zoom-in'
            }"
            @click="toggleZoomOnClick"
          >
            <img 
              :src="resolveAsset(activeImage)" 
              :alt="product.title" 
              class="max-h-[70vh] sm:max-h-[75vh] w-auto max-w-[90vw] object-contain drop-shadow-2xl pointer-events-none"
              draggable="false"
            />
          </div>

          <!-- Next Arrow -->
          <button 
            v-if="galleryImages.length > 1"
            type="button"
            @click.stop="nextLightboxImage" 
            class="absolute right-4 top-1/2 -translate-y-1/2 z-20 w-12 h-12 rounded-full bg-black/50 hover:bg-brand text-white flex items-center justify-center backdrop-blur-xs transition focus:outline-none cursor-pointer shadow-lg"
            aria-label="Следующее фото"
          >
            <svg class="w-6 h-6 ml-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M9 5l7 7-7 7"/>
            </svg>
          </button>
        </div>

        <!-- Bottom Thumbnail Bar -->
        <div 
          v-if="galleryImages.length > 1" 
          class="h-20 px-4 border-t border-white/10 flex items-center justify-center gap-3 overflow-x-auto bg-[#0B1520]/80 z-20 shrink-0"
        >
          <button 
            v-for="(img, idx) in galleryImages" 
            :key="idx"
            type="button"
            @click.stop="selectLightboxImage(img)"
            :class="[
              'w-14 h-14 rounded-lg p-1.5 border transition flex items-center justify-center bg-white/5 hover:bg-white/10 shrink-0 focus:outline-none cursor-pointer',
              activeImage === img ? 'border-brand ring-2 ring-brand' : 'border-white/20 opacity-60 hover:opacity-100'
            ]"
          >
            <img :src="resolveAsset(img)" :alt="product.title" class="max-h-full max-w-full object-contain pointer-events-none" />
          </button>
        </div>
      </div>
    </Teleport>
    </template>
  </div>
</template>
