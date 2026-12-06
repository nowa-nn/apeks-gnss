<script setup>
import { computed, onMounted, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { usePages } from '../composables/usePages.js';
import { resolveAsset } from '../utils/assets.js';
import { sanitizeEmbedVideoUrl, sanitizeRichTextHtml } from '../utils/sanitize.js';

const props = defineProps({
  page: {
    type: Object,
    default: null,
  },
  slug: {
    type: String,
    default: '',
  },
  customSlug: {
    type: String,
    default: '',
  },
});

const route = useRoute();
const router = useRouter();
const {
  customPages,
  findPageBySlug,
  isPagesLoaded,
  loadPublicPages,
  showOverlays,
  activeTarget,
  selectTarget,
  openPanel,
} = usePages();

const routeSlug = computed(() =>
  String(props.slug || props.customSlug || route.params.slug || route.params.customSlug || '')
    .trim()
    .toLowerCase()
);

const isTemplateRoute = computed(
  () => route.name === 'PageTemplate' || (!routeSlug.value && !props.page)
);

const matchedCustomPage = computed(() => {
  if (!routeSlug.value) return null;
  return findPageBySlug(routeSlug.value, showOverlays.value);
});

const defaultPage = {
  id: 'default-preview',
  title: 'Информационная страница APEKS',
  subtitle: 'Раздел для публикации тематических статей, обзоров технологий, фотоматериалов и документов.',
  blocks: [
    {
      id: 'block-1',
      type: 'heading',
      text: 'Обзор оборудования и решений',
      subtitle: '',
    },
    {
      id: 'block-2',
      type: 'text',
      heading: '',
      content:
        'Современные геодезические задачи требуют высокой скорости сбора пространственных данных при сохранении миллиметровой точности.\n\nСпутниковые приёмники и тахеометры APEKS разрабатываются с учётом жёстких условий эксплуатации на строительных площадках и в полевых изысканиях.',
      quote: 'Точность и надёжность геодезического инструмента — основа безопасности любого строительного объекта.',
    },
    {
      id: 'block-3',
      type: 'image',
      src: 'assets/banner-1-2-1.webp',
      alt: 'Спутниковое геодезическое оборудование APEKS',
      caption: 'Полевые испытания приёмников APEKS на объекте инфраструктурного строительства.',
    },
    {
      id: 'block-4',
      type: 'downloads',
      heading: 'Файлы для скачивания',
      description: 'Технические спецификации, методические материалы и инструкции.',
      files: [
        {
          id: 'file-1',
          name: 'Брошюра и технические характеристики AM02',
          format: 'PDF',
          size: '2,4 МБ',
          url: 'assets/AM02_брошюра_RU.pdf',
          filename: 'APEKS_AM02_Brochure.pdf',
        },
      ],
    },
  ],
};

const activePage = computed(() => {
  if (props.page) return props.page;
  if (matchedCustomPage.value) return matchedCustomPage.value;
  if (isTemplateRoute.value) {
    return customPages.value[0] || defaultPage;
  }
  return null;
});

const activePageIndex = computed(() => {
  if (!activePage.value?.id) return -1;
  return customPages.value.findIndex((p) => p.id === activePage.value.id);
});

watch(
  [() => routeSlug.value, () => isPagesLoaded.value, () => matchedCustomPage.value, () => showOverlays.value],
  ([slug, loaded, found, overlays]) => {
    if (slug && loaded && !found && !overlays && !props.page) {
      router.replace('/');
    }
  },
  { immediate: true }
);

onMounted(() => {
  loadPublicPages();
  window.scrollTo({ top: 0, behavior: 'smooth' });
});

function resolveMedia(media) {
  if (!media) return '';
  if (typeof media === 'object' && media.id) {
    return `/assets/${media.id}`;
  }
  return resolveAsset(media);
}

function downloadFile(file) {
  const url = resolveMedia(file?.url || file?.file);
  if (!url) return;
  const link = document.createElement('a');
  link.href = url;
  link.download = file.filename || file.name || 'document';
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function splitParagraphs(text) {
  return String(text || '')
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
}

function hasHtmlMarkup(text) {
  return /<(p|br|strong|b|em|i|ul|ol|li|blockquote|h[1-6])\b/i.test(String(text || ''));
}

function selectPageBlock(blockIndex = null) {
  if (!showOverlays.value) return;
  if (activePageIndex.value >= 0 && customPages.value[activePageIndex.value]) {
    selectTarget('pageBlock', activePageIndex.value, 'pages', blockIndex);
  }
}

function blockOutlineClass(blockIndex) {
  if (!showOverlays.value || activePageIndex.value < 0) return '';
  const isSelected =
    activeTarget.value?.section === 'pageBlock' &&
    activeTarget.value?.index === activePageIndex.value &&
    activeTarget.value?.blockIndex === blockIndex;
  return isSelected
    ? 'outline outline-2 outline-[#016C8A] outline-offset-4 rounded-lg cursor-pointer'
    : 'hover:outline hover:outline-1 hover:outline-dashed hover:outline-[#016C8A]/60 outline-offset-4 rounded-lg cursor-pointer transition';
}

function addBlockToActivePage(blockType) {
  const page = activePage.value;
  if (!page || activePageIndex.value < 0) return;
  const id = `blk-${Date.now()}`;
  let newBlock;
  if (blockType === 'heading') {
    newBlock = { id, type: 'heading', text: 'Новый заголовок', subtitle: '' };
  } else if (blockType === 'image') {
    newBlock = { id, type: 'image', src: 'assets/banner-1-2-1.webp', alt: '', caption: '' };
  } else if (blockType === 'gallery') {
    newBlock = {
      id,
      type: 'gallery',
      heading: 'Фотогалерея',
      items: [{ id: `gal-${Date.now()}`, src: 'assets/video_preview_lineup.jpg', alt: '', caption: '' }],
    };
  } else if (blockType === 'downloads') {
    newBlock = {
      id,
      type: 'downloads',
      heading: 'Файлы для скачивания',
      description: '',
      files: [],
    };
  } else {
    newBlock = { id, type: 'text', heading: '', content: 'Новый текстовый блок страницы.', quote: '' };
  }
  page.blocks.push(newBlock);
  selectPageBlock(page.blocks.length - 1);
}
</script>

<template>
  <div class="bg-white min-h-screen">
    <div v-if="!activePage && !isPagesLoaded" class="max-w-7xl mx-auto px-4 sm:px-8 py-16">
      <div class="animate-pulse space-y-4">
        <div class="h-8 bg-neutral-100 rounded w-1/3"></div>
        <div class="h-4 bg-neutral-100 rounded w-2/3"></div>
        <div class="h-64 bg-neutral-100 rounded-xl mt-6"></div>
      </div>
    </div>

    <div v-else-if="!activePage && showOverlays" class="max-w-4xl mx-auto px-4 sm:px-8 py-16 text-center space-y-3">
      <h1 class="text-xl font-bold text-neutral-dark">Страница ещё не создана</h1>
      <p class="text-sm text-neutral-muted">
        Откройте «Страницы сайта» в верхней панели редактора, чтобы создать страницу по этой ссылке.
      </p>
      <button
        type="button"
        @click="openPanel('__pages')"
        class="inline-flex items-center px-4 py-2 rounded-md bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-medium cursor-pointer"
      >
        Открыть список страниц
      </button>
    </div>

    <template v-else-if="activePage">
      <div
        v-if="showOverlays && activePage.id === 'default-preview'"
        class="max-w-7xl mx-auto px-4 sm:px-8 pt-6"
      >
        <div class="p-4 rounded-lg border border-amber-200 bg-amber-50 flex flex-wrap items-center justify-between gap-3">
          <div class="text-xs text-amber-900">
            <span class="font-semibold">Созданных страниц пока нет — ниже показан пример структуры.</span>
            Чтобы создать и редактировать свою страницу, нажмите «Создать страницу».
          </div>
          <button
            type="button"
            @click="openPanel('__pages')"
            class="px-3.5 py-2 rounded-md bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-medium cursor-pointer shrink-0"
          >
            + Создать страницу
          </button>
        </div>
      </div>

      <div
        v-else-if="showOverlays && isTemplateRoute && activePageIndex >= 0"
        class="max-w-7xl mx-auto px-4 sm:px-8 pt-6"
      >
        <div class="px-4 py-2.5 rounded-lg border border-zinc-200 bg-zinc-50 flex flex-wrap items-center justify-between gap-3">
          <div class="text-xs text-zinc-700">
            Открыта для редактирования страница: <span class="font-semibold text-zinc-900">{{ activePage.title }}</span>
            <span class="text-zinc-500 ml-1">(/{{ activePage.slug }})</span>
          </div>
          <div class="flex items-center gap-2">
            <button
              type="button"
              @click="selectPageBlock(null)"
              class="px-3 py-1.5 rounded-md border border-zinc-300 bg-white hover:bg-zinc-100 text-xs font-medium text-zinc-900 cursor-pointer"
            >
              Настройки страницы
            </button>
            <button
              type="button"
              @click="openPanel('__pages')"
              class="px-3 py-1.5 rounded-md bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-medium cursor-pointer"
            >
              Все страницы и создание новой
            </button>
          </div>
        </div>
      </div>
      <div class="max-w-7xl mx-auto px-4 sm:px-8 pt-6 sm:pt-8 pb-3 bg-white">
        <nav class="flex items-center gap-2 text-xs text-neutral-muted flex-wrap">
          <router-link to="/" class="hover:text-brand transition flex items-center gap-1">
            <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
            </svg>
            <span>Главная</span>
          </router-link>
          <span class="text-neutral-300">/</span>
          <span class="text-neutral-dark font-medium">{{ activePage.title }}</span>
        </nav>
      </div>

      <article class="pt-2 pb-20 bg-white">
        <div class="max-w-7xl mx-auto px-4 sm:px-8">
          <header
            @click="selectPageBlock(null)"
            :class="[
              'mb-10 pb-5 border-b border-neutral-border',
              showOverlays && activePageIndex >= 0
                ? activeTarget?.section === 'pageBlock' && activeTarget?.index === activePageIndex && activeTarget?.blockIndex === null
                  ? 'outline outline-2 outline-[#016C8A] outline-offset-4 rounded-lg cursor-pointer'
                  : 'hover:outline hover:outline-1 hover:outline-dashed hover:outline-[#016C8A]/60 outline-offset-4 rounded-lg cursor-pointer transition'
                : ''
            ]"
          >
            <h1 class="text-2xl sm:text-4xl font-extrabold text-[#0B2530] tracking-tight leading-tight">
              {{ activePage.title }}
            </h1>
            <p v-if="activePage.subtitle" class="text-sm sm:text-base text-neutral-muted mt-3 leading-relaxed">
              {{ activePage.subtitle }}
            </p>
          </header>

          <div class="space-y-10 w-full">
            <template v-for="(block, bIdx) in activePage.blocks" :key="block.id || bIdx">
              <!-- HEADING BLOCK -->
              <section
                v-if="block.type === 'heading'"
                @click="selectPageBlock(bIdx)"
                :class="['space-y-1.5', blockOutlineClass(bIdx)]"
              >
                <h2 class="text-xl sm:text-2xl font-bold text-[#0B2530] tracking-tight">
                  {{ block.text || block.heading }}
                </h2>
                <p v-if="block.subtitle" class="text-xs sm:text-sm text-neutral-muted leading-relaxed">
                  {{ block.subtitle }}
                </p>
              </section>

              <!-- TEXT BLOCK -->
              <section
                v-else-if="block.type === 'text'"
                @click="selectPageBlock(bIdx)"
                :class="['space-y-3', blockOutlineClass(bIdx)]"
              >
                <h2 v-if="block.heading" class="text-xl sm:text-2xl font-bold text-neutral-dark">
                  {{ block.heading }}
                </h2>

                <div
                  v-if="block.content && hasHtmlMarkup(block.content)"
                  v-html="sanitizeRichTextHtml(block.content)"
                  class="text-xs sm:text-sm text-neutral-muted leading-relaxed max-w-none"
                ></div>
                <div v-else-if="block.content" class="space-y-3 text-sm sm:text-[15px] text-neutral-dark leading-relaxed">
                  <p v-for="(para, pIdx) in splitParagraphs(block.content)" :key="pIdx" class="whitespace-pre-line">
                    {{ para }}
                  </p>
                </div>

                <blockquote
                  v-if="block.quote"
                  class="my-4 p-4 sm:p-5 border-l-4 border-brand bg-[#F8FAFC] rounded-r-lg font-medium text-neutral-dark italic text-sm"
                >
                  {{ block.quote }}
                </blockquote>
              </section>

              <!-- IMAGE BLOCK -->
              <section
                v-else-if="block.type === 'image'"
                @click="selectPageBlock(bIdx)"
                :class="['space-y-2.5', blockOutlineClass(bIdx)]"
              >
                <div v-if="block.src || block.image" class="rounded-xl overflow-hidden border border-neutral-border bg-white shadow-xs">
                  <img
                    :src="resolveMedia(block.src || block.image)"
                    :alt="block.alt || activePage.title"
                    class="w-full h-auto max-h-[540px] object-cover"
                  />
                </div>
                <p v-if="block.caption" class="text-[11px] sm:text-xs text-neutral-muted text-center italic">
                  {{ block.caption }}
                </p>
              </section>

              <!-- PHOTO GALLERY BLOCK -->
              <section
                v-else-if="block.type === 'gallery'"
                @click="selectPageBlock(bIdx)"
                :class="['space-y-4', blockOutlineClass(bIdx)]"
              >
                <h2 v-if="block.heading" class="text-xl sm:text-2xl font-bold text-neutral-dark">
                  {{ block.heading }}
                </h2>
                <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  <figure
                    v-for="(photo, idx) in block.items || []"
                    :key="photo.id || idx"
                    class="rounded-xl overflow-hidden border border-neutral-border bg-white shadow-xs flex flex-col"
                  >
                    <div class="aspect-[16/10] bg-[#F8FAFC] overflow-hidden">
                      <img
                        v-if="photo.src"
                        :src="resolveMedia(photo.src)"
                        :alt="photo.alt || photo.caption || activePage.title"
                        class="w-full h-full object-cover"
                      />
                    </div>
                    <figcaption v-if="photo.caption" class="px-3.5 py-2.5 text-xs text-neutral-muted border-t border-neutral-border/70">
                      {{ photo.caption }}
                    </figcaption>
                  </figure>
                </div>
              </section>

              <!-- VIDEO BLOCK -->
              <section
                v-else-if="block.type === 'video'"
                @click="selectPageBlock(bIdx)"
                :class="['space-y-3', blockOutlineClass(bIdx)]"
              >
                <h2 v-if="block.heading" class="text-xl sm:text-2xl font-bold text-neutral-dark">
                  {{ block.heading }}
                </h2>
                <div
                  v-if="sanitizeEmbedVideoUrl(block.videoUrl)"
                  class="rounded-xl overflow-hidden border border-neutral-border bg-black aspect-video"
                >
                  <iframe
                    :src="sanitizeEmbedVideoUrl(block.videoUrl)"
                    class="w-full h-full border-0"
                    allow="clipboard-write; autoplay; fullscreen"
                    allowfullscreen
                    :title="block.title || activePage.title"
                  ></iframe>
                </div>
                <div v-else class="relative rounded-xl overflow-hidden border border-neutral-border bg-neutral-900 shadow-xs aspect-video flex items-center justify-center">
                  <img
                    v-if="block.poster"
                    :src="resolveMedia(block.poster)"
                    :alt="block.title"
                    class="w-full h-full object-cover opacity-80"
                  />
                </div>
                <p v-if="block.caption" class="text-[11px] sm:text-xs text-neutral-muted text-center italic">
                  {{ block.caption }}
                </p>
              </section>

              <!-- DOWNLOADS BLOCK -->
              <section
                v-else-if="block.type === 'downloads'"
                @click="selectPageBlock(bIdx)"
                :class="['space-y-4', blockOutlineClass(bIdx)]"
              >
                <div>
                  <h2 v-if="block.heading" class="text-xl sm:text-2xl font-bold text-neutral-dark">
                    {{ block.heading }}
                  </h2>
                  <p v-if="block.description" class="text-xs sm:text-sm text-neutral-muted mt-1">
                    {{ block.description }}
                  </p>
                </div>

                <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div
                    v-for="file in block.files || []"
                    :key="file.id"
                    class="p-4 rounded-xl border border-neutral-border bg-white shadow-xs flex items-center justify-between gap-4 hover:border-brand transition"
                  >
                    <div class="flex items-center gap-3 min-w-0">
                      <div class="w-10 h-10 rounded-lg bg-[#F8FAFC] border border-neutral-border/60 flex items-center justify-center shrink-0 text-brand">
                        <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
                        </svg>
                      </div>
                      <div class="min-w-0">
                        <h4 class="text-xs sm:text-sm font-bold text-neutral-dark truncate" :title="file.name">
                          {{ file.name }}
                        </h4>
                        <p class="text-[11px] text-neutral-muted">
                          {{ [file.format, file.size].filter(Boolean).join(' • ') || 'Файл' }}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      @click.stop="downloadFile(file)"
                      class="px-3.5 py-1.5 rounded-lg bg-brand hover:bg-[#01556D] text-white text-xs font-semibold transition cursor-pointer shrink-0 shadow-xs"
                    >
                      Скачать
                    </button>
                  </div>
                </div>
              </section>
            </template>
          </div>

          <!-- QUICK ADD BLOCKS BAR IN EDIT MODE -->
          <div
            v-if="showOverlays && activePageIndex >= 0"
            class="mt-10 p-4 rounded-lg border border-dashed border-zinc-300 bg-zinc-50 flex flex-wrap items-center gap-2"
          >
            <span class="text-xs font-medium text-zinc-600 mr-2">Добавить блок на страницу:</span>
            <button type="button" @click="addBlockToActivePage('heading')" class="px-3 py-1.5 rounded-md border border-zinc-200 bg-white hover:bg-zinc-100 text-xs font-medium text-zinc-900 cursor-pointer">+ Заголовок</button>
            <button type="button" @click="addBlockToActivePage('text')" class="px-3 py-1.5 rounded-md border border-zinc-200 bg-white hover:bg-zinc-100 text-xs font-medium text-zinc-900 cursor-pointer">+ Текст</button>
            <button type="button" @click="addBlockToActivePage('image')" class="px-3 py-1.5 rounded-md border border-zinc-200 bg-white hover:bg-zinc-100 text-xs font-medium text-zinc-900 cursor-pointer">+ Изображение</button>
            <button type="button" @click="addBlockToActivePage('gallery')" class="px-3 py-1.5 rounded-md border border-zinc-200 bg-white hover:bg-zinc-100 text-xs font-medium text-zinc-900 cursor-pointer">+ Фотогалерея</button>
            <button type="button" @click="addBlockToActivePage('downloads')" class="px-3 py-1.5 rounded-md border border-zinc-200 bg-white hover:bg-zinc-100 text-xs font-medium text-zinc-900 cursor-pointer">+ Файлы</button>
          </div>
        </div>
      </article>
    </template>
  </div>
</template>
