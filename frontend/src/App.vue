<script setup>
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import AppHeader from './components/layout/AppHeader.vue';
import AppFooter from './components/layout/AppFooter.vue';
import CartDrawer from './components/cart/CartDrawer.vue';
import CookieBanner from './components/common/CookieBanner.vue';
import HomepageEditor from './components/editor/HomepageEditor.vue';
import { useCart } from './composables/useCart.js';
import { useHomepage } from './composables/useHomepage.js';
import { useNews } from './composables/useNews.js';
import { useNavigation } from './composables/useNavigation.js';
import { usePages } from './composables/usePages.js';
import { useInstructions } from './composables/useInstructions.js';
import { useServicesCms } from './composables/useServicesCms.js';
import { useVideosCms } from './composables/useVideosCms.js';
import { catalogState, syncCatalog } from './lib/medusa.js';
import { isExternalHref } from './utils/sanitize.js';

const route = useRoute();
const router = useRouter();
const {
  detectEditParam,
  loadAllPublicCms,
  loadAllAdminStates,
  setPageKey,
  isEditMode,
  isAuthenticated,
  isPreviewMode,
  activeTarget,
} = useHomepage();
useNews();
const { navigationItems, resolveNavHref } = useNavigation();
usePages();
useInstructions();
useServicesCms();
useVideosCms();

const openMobileSubIds = ref({});
const showInspectorPush = computed(
  () => isEditMode.value && isAuthenticated.value && Boolean(activeTarget.value) && !isPreviewMode.value
);

const mobileCatalogLinks = computed(() =>
  (catalogState.categories || []).map((c) => ({
    id: c.id || c.handle,
    name: c.name,
    to: `/catalog?category=${encodeURIComponent(c.legacyId || c.handle || c.name)}`,
  }))
);

function toggleMobileSubmenu(id) {
  openMobileSubIds.value[id] = !openMobileSubIds.value[id];
}

function handleMobileNavClick(event, entry) {
  const href = resolveNavHref(entry);
  toggleMobileMenu();
  if (!href || href === '#') {
    event.preventDefault();
    return;
  }
  if (href === '#contacts') {
    event.preventDefault();
    scrollToContacts('');
    return;
  }
  if (href === '/#about' || href === '#about') {
    scrollToAbout(event);
    return;
  }
  if (href.startsWith('tel:') || href.startsWith('mailto:')) {
    return;
  }
  if (isExternalHref(href)) {
    event.preventDefault();
    window.open(href, '_blank', 'noopener,noreferrer');
    return;
  }
  event.preventDefault();
  router.push(href);
}

const {
  cartItems,
  isCartOpen,
  totalCount,
  totalPrice,
  openCart,
  closeCart,
  toggleCart,
  addToCart,
  changeQty,
  removeItem,
  clearCart,
  formatRub
} = useCart();

function toggleDropdown(id) {
  if (id === 'catalogDropdown' && window.toggleCatalogDropdown) {
    window.toggleCatalogDropdown();
    return;
  }
  const el = document.getElementById(id);
  if (el) el.classList.toggle('hidden');
}

function toggleMobileMenu() {
  const menu = document.getElementById('mobileMenuDrawer');
  if (menu) menu.classList.toggle('hidden');
}

function toggleMobileCatalog() {
  const dropdown = document.getElementById('mobileCatalogDropdown');
  const arrow = document.getElementById('mobileCatalogArrow');
  if (dropdown) {
    dropdown.classList.toggle('hidden');
    if (arrow) {
      arrow.classList.toggle('rotate-180');
    }
  }
}

function closeModal(id) {
  const el = document.getElementById(id);
  if (el) el.classList.add('hidden');
}

function scrollToContacts(subject) {
  if (subject && typeof subject === 'string') {
    window.__apeksContactSubject = subject;
  }
  const el = document.getElementById('contacts');
  if (el) {
    el.scrollIntoView({ behavior: 'smooth' });
    if (subject && typeof subject === 'string') {
      setTimeout(() => {
        const input = document.getElementById('consultModelInput');
        if (input) {
          input.value = subject;
          input.dispatchEvent(new Event('input', { bubbles: true }));
          input.focus();
        }
      }, 400);
    }
  } else {
    router.push({
      path: '/',
      hash: '#contacts',
      query: subject && typeof subject === 'string' ? { subject } : undefined,
    });
  }
}

function scrollToAbout(e) {
  if (e) e.preventDefault();
  const el = document.getElementById('about');
  if (el) {
    el.scrollIntoView({ behavior: 'smooth' });
  } else {
    router.push({ path: '/', hash: '#about' });
  }
}

function filterStoreProducts(query) {
  const q = query.trim().toLowerCase();
  const items = document.querySelectorAll('.product-item');
  items.forEach(el => {
    const text = el.innerText.toLowerCase();
    if (!q || text.includes(q)) {
      el.style.display = 'flex';
    } else {
      el.style.display = 'none';
    }
  });
}

function syncEditorPageKey() {
  if (route.name === 'News' || route.name === 'NewsDetail') {
    setPageKey('news');
  } else if (route.name === 'Instructions') {
    setPageKey('instructions');
  } else if (route.name === 'Services') {
    setPageKey('services');
  } else if (route.name === 'Videos') {
    setPageKey('videos');
  } else if (route.name === 'PageTemplate' || route.name === 'CustomPage' || route.name === 'CustomPagePrefixed') {
    setPageKey('pages');
  } else {
    setPageKey('homepage');
  }
}

watch(() => [route.name, route.params?.slug, route.params?.customSlug], syncEditorPageKey);

onMounted(() => {
  detectEditParam();
  syncEditorPageKey();
  loadAllPublicCms();
  if (isEditMode.value && isAuthenticated.value) {
    loadAllAdminStates();
  }
  syncCatalog().catch((error) => console.warn('Medusa catalog:', error.message));
  window.formatRub = formatRub;
  window.toggleDropdown = toggleDropdown;
  window.toggleCartDrawer = toggleCart;
  window.openCart = openCart;
  window.closeCart = closeCart;
  window.toggleMobileMenu = toggleMobileMenu;
  window.toggleMobileCatalog = toggleMobileCatalog;
  window.closeModal = closeModal;
  window.scrollToContacts = scrollToContacts;
  window.addToCart = addToCart;
  window.changeQty = changeQty;
  window.removeItem = removeItem;
  window.clearCart = clearCart;
  window.filterStoreProducts = filterStoreProducts;
});
</script>

<template>
  <div
    :class="[
      'flex flex-col min-h-screen transition-[padding] duration-150',
      isEditMode && isAuthenticated ? 'pt-14' : '',
      showInspectorPush ? 'lg:pr-[440px]' : ''
    ]"
  >
    <!-- Identical Global Header across all pages -->
    <AppHeader />

    <!-- Router View (HomeView, CatalogView, ProductView, CheckoutView, etc.) -->
    <main class="flex-1">
      <router-view />
    </main>

    <!-- Identical Global Footer across all pages -->
    <AppFooter />

    <!-- Slide-Over Cart Drawer -->
    <CartDrawer />

    <!-- Cookie Consent Banner -->
    <CookieBanner />

    <!-- Visual Homepage Editor Overlay (only active in ?edit=1 mode) -->
    <HomepageEditor />

    <!-- Slide-Over Mobile Menu Drawer -->
    <div id="mobileMenuDrawer" class="fixed inset-0 z-50 bg-black/50 flex justify-end hidden">
      <div class="w-full max-w-xs sm:max-w-sm bg-white h-full shadow-2xl flex flex-col justify-between overflow-y-auto">
        <div>
          <div class="p-4 border-b border-neutral-border flex items-center justify-between bg-neutral-bg">
            <span class="font-bold text-base text-neutral-dark">Меню</span>
            <button @click="toggleMobileMenu" class="text-neutral-muted hover:text-neutral-dark p-1 cursor-pointer">
              <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
            </button>
          </div>

          <div class="p-4 border-b border-neutral-border">
            <div class="relative flex items-center">
              <svg class="w-4 h-4 text-neutral-muted absolute left-3.5 pointer-events-none" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z"/>
              </svg>
              <input type="text" @keyup="filterStoreProducts($event.target.value)" placeholder="Поиск по каталогу..." 
                class="w-full bg-[#F4F6F9] text-neutral-dark border border-neutral-border rounded-lg pl-10 pr-4 py-2 text-xs placeholder-neutral-muted focus:outline-none focus:border-brand">
            </div>
          </div>

          <div class="py-2">
            <div>
              <button type="button" @click="toggleMobileCatalog" class="w-full px-4 py-2.5 text-sm font-semibold text-neutral-dark hover:text-brand flex items-center justify-between transition focus:outline-none cursor-pointer">
                <span>Каталог</span>
                <svg id="mobileCatalogArrow" class="w-4 h-4 text-neutral-muted transition-transform duration-200 transform" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"/>
                </svg>
              </button>

              <div id="mobileCatalogDropdown" class="hidden pl-8 pr-4 py-1.5 space-y-0.5 bg-[#F8FAFC] border-y border-neutral-border/60">
                <router-link
                  v-for="cat in mobileCatalogLinks"
                  :key="cat.id"
                  :to="cat.to"
                  @click="toggleMobileMenu"
                  class="block py-2 text-xs sm:text-sm font-medium text-neutral-dark hover:text-brand transition"
                >
                  {{ cat.name }}
                </router-link>
                <router-link to="/catalog" @click="toggleMobileMenu" class="block py-2 text-xs sm:text-sm font-bold text-brand hover:text-brand-dark transition">Весь каталог оборудования &rarr;</router-link>
              </div>
            </div>

            <div v-for="item in navigationItems" :key="item.id">
              <div class="flex items-center justify-between">
                <a
                  :href="resolveNavHref(item)"
                  @click="handleMobileNavClick($event, item)"
                  class="flex-1 block px-4 py-2.5 text-sm font-semibold text-neutral-dark hover:text-brand transition"
                >
                  {{ item.label }}
                </a>
                <button
                  v-if="item.children && item.children.length > 0"
                  type="button"
                  @click="toggleMobileSubmenu(item.id)"
                  class="px-3 py-2.5 text-[#016C8A] cursor-pointer"
                  aria-label="Показать подпункты"
                >
                  <svg
                    :class="['w-4 h-4 transition-transform', openMobileSubIds[item.id] ? 'rotate-180' : '']"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.2" d="M19 9l-7 7-7-7" />
                  </svg>
                </button>
              </div>
              <div
                v-if="item.children && item.children.length > 0 && openMobileSubIds[item.id]"
                class="pl-7 pr-4 py-1 space-y-0.5 bg-[#F8FAFC] border-y border-neutral-border/60"
              >
                <a
                  v-for="sub in item.children"
                  :key="sub.id"
                  :href="resolveNavHref(sub)"
                  @click="handleMobileNavClick($event, sub)"
                  class="block py-2 text-xs sm:text-sm font-medium text-neutral-dark hover:text-brand transition"
                >
                  {{ sub.label }}
                </a>
              </div>
            </div>
          </div>
        </div>

        <div class="p-4 border-t border-neutral-border bg-neutral-bg space-y-3">
          <a href="tel:+79269730003" class="block text-center py-2.5 px-4 rounded-lg bg-brand text-white font-bold text-sm hover:bg-brand-dark transition">
            +7 926 973-00-03
          </a>
          <div class="text-[11px] text-neutral-muted text-center space-y-1">
            <div><a href="tel:+79998019252" class="hover:text-brand transition">+7 999 801-92-52</a> · <a href="tel:+79288202300" class="hover:text-brand transition">+7 928 820-23-00</a></div>
            <div>Пн–Пт 09:00–18:00 (МСК)</div>
            <div><a href="mailto:apeksgnss@mail.ru" class="text-brand hover:underline">apeksgnss@mail.ru</a></div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
