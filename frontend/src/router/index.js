import { createRouter, createWebHistory } from 'vue-router';
import HomeView from '../views/HomeView.vue';
import ProductView from '../views/ProductView.vue';
import CatalogView from '../views/CatalogView.vue';
import CheckoutView from '../views/CheckoutView.vue';
import CheckoutFullView from '../views/CheckoutFullView.vue';
import PrivacyView from '../views/PrivacyView.vue';
import OfferView from '../views/OfferView.vue';
import DeliveryView from '../views/DeliveryView.vue';
import SurveyView from '../views/SurveyView.vue';
import ServicesView from '../views/ServicesView.vue';
import InstructionsView from '../views/InstructionsView.vue';
import PartnersView from '../views/PartnersView.vue';
import NewsView from '../views/NewsView.vue';
import VideosView from '../views/VideosView.vue';
import UniversalPageView from '../views/UniversalPageView.vue';

const isGhPages = typeof window !== 'undefined' && window.location.hostname.includes('github.io');
const isDocsSubdir = typeof window !== 'undefined' && window.location.pathname.startsWith('/apeks-gnss/docs');
const base = isGhPages ? (isDocsSubdir ? '/apeks-gnss/docs/' : '/apeks-gnss/') : '/';

const routes = [
  {
    path: '/',
    name: 'Home',
    component: HomeView,
  },
  {
    path: '/index.html',
    redirect: '/',
  },
  {
    path: '/docs',
    redirect: '/',
  },
  {
    path: '/docs/index.html',
    redirect: '/',
  },
  {
    path: '/catalog',
    name: 'Catalog',
    component: CatalogView,
  },
  {
    path: '/checkout',
    name: 'Checkout',
    component: CheckoutView,
  },
  {
    path: '/checkout-full',
    name: 'CheckoutFull',
    component: CheckoutFullView,
  },
  {
    path: '/products',
    redirect: '/catalog',
  },
  {
    path: '/product/:slug',
    name: 'Product',
    component: ProductView,
    props: true,
  },
  {
    path: '/products/:slug',
    name: 'ProductsSlug',
    component: ProductView,
    props: true,
  },
  {
    path: '/services',
    name: 'Services',
    component: ServicesView,
    alias: ['/uslugi', '/service']
  },
  {
    path: '/instructions',
    name: 'Instructions',
    component: InstructionsView,
    alias: ['/manuals', '/instrukcii', '/downloads']
  },
  {
    path: '/partners',
    name: 'Partners',
    component: PartnersView,
    alias: ['/partneram', '/dealers']
  },
  {
    path: '/news',
    name: 'News',
    component: NewsView,
    alias: ['/novosti']
  },
  {
    path: '/videos',
    name: 'Videos',
    component: VideosView,
    alias: ['/video']
  },
  {
    path: '/news/:slug',
    name: 'NewsDetail',
    component: NewsView,
    props: true,
  },
  {
    path: '/page-template',
    name: 'PageTemplate',
    component: UniversalPageView,
    alias: ['/template', '/custom-page']
  },
  {
    path: '/page/:slug',
    name: 'CustomPagePrefixed',
    component: UniversalPageView,
    props: true,
  },
  {
    path: '/privacy',
    name: 'Privacy',
    component: PrivacyView,
  },
  {
    path: '/offer',
    name: 'Offer',
    component: OfferView,
  },
  {
    path: '/delivery',
    name: 'Delivery',
    component: DeliveryView,
    alias: ['/dostavka', '/vozvrat', '/delivery-and-return']
  },
  {
    path: '/survey',
    name: 'Survey',
    component: SurveyView,
    alias: ['/anketa', '/opros', '/survery']
  },
  {
    path: '/oferta',
    redirect: '/offer',
  },
  {
    path: '/shop-terms.php',
    redirect: '/offer',
  },
  {
    path: '/terms',
    redirect: '/offer',
  },
  {
    path: '/:customSlug',
    name: 'CustomPage',
    component: UniversalPageView,
    props: true,
  },
  {
    path: '/:pathMatch(.*)*',
    redirect: '/',
  }
];

const router = createRouter({
  history: createWebHistory(base),
  routes,
  scrollBehavior(to, from, savedPosition) {
    if (savedPosition) {
      return savedPosition;
    } else if (to.hash) {
      return { el: to.hash, behavior: 'smooth', top: 96 };
    } else {
      return { top: 0, behavior: 'smooth' };
    }
  }
});

// Handle hash fallback if an old link with hash is opened (e.g. /#/product/apeks_ap10)
router.beforeEach((to, from, next) => {
  if (typeof window !== 'undefined' && window.location.hash.startsWith('#/')) {
    const hashPath = window.location.hash.slice(1);
    window.location.hash = '';
    return next(hashPath);
  }
  next();
});

router.afterEach((to, from) => {
  if (typeof window !== 'undefined' && typeof window.ym === 'function' && from.matched.length > 0 && to.fullPath !== from.fullPath) {
    const prevUrl = window.location.origin + from.fullPath;
    window.ym(114931120, 'hit', window.location.origin + to.fullPath, {
      referer: prevUrl,
    });
  }
});

export default router;
