<script setup>
import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';
import { usePages } from '../../composables/usePages.js';
import { useNavigation } from '../../composables/useNavigation.js';
import { useInstructions } from '../../composables/useInstructions.js';
import { useServicesCms } from '../../composables/useServicesCms.js';
import { useVideosCms } from '../../composables/useVideosCms.js';
import { resolveAsset } from '../../utils/assets.js';
import { isReservedPageSlug, slugifyPageName } from '../../utils/sanitize.js';
import LinkTargetPicker from './LinkTargetPicker.vue';

const router = useRouter();

const {
  customPages,
  createPageFromTemplate,
  deleteCustomPage,
  getPagePath,
  activeTarget,
  selectTarget,
  openPanel,
  uploadMedia,
  setNotice,
} = usePages();

const { navigationData, addNavItem, addNavChild } = useNavigation();
const { instructionsData, addInstructionCard } = useInstructions();
const { servicesData, addServiceCard } = useServicesCms();
const { videosData, addVideoCard } = useVideosCms();

const newPageTitle = ref('');
const newPageSlug = ref('');
const newPageSlugManual = ref(false);
const pageSlugError = ref('');

const uploadingKey = ref('');
const localError = ref('');

const activeSection = computed(() => activeTarget.value?.section || '');
const activeIndex = computed(() =>
  typeof activeTarget.value?.index === 'number' ? activeTarget.value.index : 0
);
const activeBlockIndex = computed(() =>
  typeof activeTarget.value?.blockIndex === 'number' ? activeTarget.value.blockIndex : null
);

const systemSectionsList = [
  { key: 'homepage', title: 'Главная страница', desc: 'Все блоки главной витрины', path: '/' },
  { key: 'instructions', title: 'Инструкции и ПО', desc: 'Только карточки документации и ПО', path: '/instructions' },
  { key: 'services', title: 'Услуги и сервис', desc: 'Только карточки услуг', path: '/services' },
  { key: 'videos', title: 'Видео', desc: 'Только карточки видеообзоров', path: '/videos' },
  { key: 'news', title: 'Новости', desc: 'Блог и карточки новостей', path: '/news' },
];

const currentCustomPage = computed(() => {
  if (activeSection.value !== 'pageBlock') return null;
  return customPages.value[activeIndex.value] || customPages.value[0] || null;
});

const currentInstruction = computed(() => {
  if (activeSection.value !== 'instructionsCard') return null;
  const items = instructionsData.value.items || [];
  return items[activeIndex.value] || items[0] || null;
});

const currentService = computed(() => {
  if (activeSection.value !== 'servicesCard') return null;
  const items = servicesData.value.items || [];
  return items[activeIndex.value] || items[0] || null;
});

const currentVideo = computed(() => {
  if (activeSection.value !== 'videosCard') return null;
  const items = videosData.value.items || [];
  return items[activeIndex.value] || items[0] || null;
});

function onNewTitleInput() {
  if (!newPageSlugManual.value) {
    newPageSlug.value = slugifyPageName(newPageTitle.value);
  }
}

function handleCreatePage() {
  pageSlugError.value = '';
  const title = newPageTitle.value.trim();
  if (!title) {
    pageSlugError.value = 'Укажите название страницы';
    return;
  }
  const desiredSlug = slugifyPageName(newPageSlug.value || title);
  if (!desiredSlug) {
    pageSlugError.value = 'Укажите корректное имя ссылки латиницей';
    return;
  }
  if (isReservedPageSlug(desiredSlug)) {
    pageSlugError.value = `Ссылка «/${desiredSlug}» занята системным разделом`;
    return;
  }
  if (customPages.value.some((p) => String(p.slug || '').toLowerCase() === desiredSlug)) {
    pageSlugError.value = `Страница «/${desiredSlug}» уже существует`;
    return;
  }

  const page = createPageFromTemplate({ title, slug: desiredSlug });
  newPageTitle.value = '';
  newPageSlug.value = '';
  newPageSlugManual.value = false;

  const idx = customPages.value.findIndex((p) => p.id === page.id);
  router.push({ path: getPagePath(page), query: { edit: '1' } }).then(() => {
    selectTarget('pageBlock', idx, 'pages', 0);
  });
}

function openCustomPageEditor(page, idx) {
  router.push({ path: getPagePath(page), query: { edit: '1' } }).then(() => {
    selectTarget('pageBlock', idx, 'pages', null);
  });
}

function openSystemPageEditor(key, path) {
  const defaultSectionMap = {
    instructions: 'instructionsCard',
    services: 'servicesCard',
    videos: 'videosCard',
    news: 'newsItem',
  };
  router.push({ path, query: { edit: '1' } }).then(() => {
    const sec = defaultSectionMap[key];
    if (sec) {
      selectTarget(sec, 0, key);
    } else {
      activeTarget.value = null;
    }
  });
}

function handleSlugEdit(page, rawVal) {
  localError.value = '';
  const cleaned = slugifyPageName(rawVal);
  if (!cleaned) {
    localError.value = 'Имя ссылки не может быть пустым';
    return;
  }
  if (isReservedPageSlug(cleaned)) {
    localError.value = `Путь «/${cleaned}» зарезервирован системой`;
    return;
  }
  const dup = customPages.value.find(
    (p) => p.id !== page.id && String(p.slug || '').toLowerCase() === cleaned
  );
  if (dup) {
    localError.value = `Ссылка «/${cleaned}» уже используется страницей «${dup.title}»`;
    return;
  }
  page.slug = cleaned;
  for (const item of navigationData.value.items || []) {
    if (item.pageId === page.id) item.url = getPagePath(page);
    for (const sub of item.children || []) {
      if (sub.pageId === page.id) sub.url = getPagePath(page);
    }
  }
}

function attachPageToHeader(page, parentId = '') {
  const path = getPagePath(page);
  if (!parentId) {
    addNavItem({ label: page.title, url: path, pageId: page.id });
    setNotice(`Пункт «${page.title}» добавлен в меню хедера`);
  } else {
    const parent = navigationData.value.items.find((i) => i.id === parentId);
    if (parent) {
      addNavChild(parent, { label: page.title, url: path, pageId: page.id });
      setNotice(`Подпункт «${page.title}» добавлен в «${parent.label}»`);
    }
  }
  openPanel('__navigation');
}

function moveArrItem(arr, idx, delta) {
  const next = idx + delta;
  if (!Array.isArray(arr) || next < 0 || next >= arr.length) return idx;
  const [moved] = arr.splice(idx, 1);
  arr.splice(next, 0, moved);
  return next;
}

function selectPageIndex(idx, blkIdx = null) {
  selectTarget('pageBlock', idx, 'pages', blkIdx);
}

function formatBytesHuman(bytes) {
  const num = Number(bytes || 0);
  if (!num) return '';
  if (num < 1024) return `${num} Б`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(0)} КБ`;
  return `${(num / (1024 * 1024)).toFixed(1)} МБ`;
}

function guessFormatFromFile(file) {
  const ext = String(file?.name || '').split('.').pop()?.toUpperCase();
  return ext && ext.length <= 6 ? ext : 'FILE';
}

async function handleUpload(event, key, onDone) {
  const file = event.target?.files?.[0];
  if (!file) return;
  uploadingKey.value = key;
  localError.value = '';
  try {
    const url = await uploadMedia(file);
    onDone(url, file);
  } catch (err) {
    localError.value = err?.message || 'Не удалось загрузить файл';
  } finally {
    uploadingKey.value = '';
    if (event.target) event.target.value = '';
  }
}

function addBlockToCurrentPage(type) {
  const page = currentCustomPage.value;
  if (!page) return;
  const id = `blk-${Date.now()}`;
  if (type === 'heading') {
    page.blocks.push({ id, type: 'heading', text: 'Новый заголовок', subtitle: '' });
  } else if (type === 'image') {
    page.blocks.push({ id, type: 'image', src: 'assets/banner-1-2-1.webp', alt: '', caption: '' });
  } else if (type === 'gallery') {
    page.blocks.push({
      id,
      type: 'gallery',
      heading: 'Фотогалерея',
      items: [{ id: `gal-${Date.now()}`, src: 'assets/video_preview_lineup.jpg', alt: '', caption: '' }],
    });
  } else if (type === 'downloads') {
    page.blocks.push({
      id,
      type: 'downloads',
      heading: 'Файлы для скачивания',
      description: '',
      files: [],
    });
  } else {
    page.blocks.push({ id, type: 'text', heading: '', content: 'Текст раздела.', quote: '' });
  }
  selectPageIndex(activeIndex.value, page.blocks.length - 1);
}

function removeBlockAt(idx) {
  const page = currentCustomPage.value;
  if (!page) return;
  page.blocks.splice(idx, 1);
  selectPageIndex(activeIndex.value, page.blocks.length ? Math.max(0, idx - 1) : null);
}

const blockTypeLabels = {
  heading: 'Заголовок',
  text: 'Текст',
  image: 'Изображение',
  gallery: 'Фотогалерея',
  downloads: 'Файлы',
  video: 'Видео',
};
</script>

<template>
  <div class="space-y-5 text-xs text-zinc-900">
    <p v-if="localError" class="p-2.5 rounded-md bg-rose-50 border border-rose-200 text-rose-700 font-medium">
      {{ localError }}
    </p>

    <!-- 1. PAGES MANAGER (__pages) -->
    <template v-if="activeSection === '__pages'">
      <div class="p-3.5 rounded-lg border border-zinc-200 bg-zinc-50 space-y-3">
        <div class="font-semibold text-zinc-900">Создать новую страницу</div>
        <div>
          <label class="block text-zinc-600 mb-1">Название страницы</label>
          <input
            v-model="newPageTitle"
            @input="onNewTitleInput"
            type="text"
            placeholder="Например: Обучение работе с RTK"
            class="w-full h-8 px-2.5 rounded-md border border-zinc-200 bg-white focus:outline-none focus:border-zinc-400"
          />
        </div>
        <div>
          <label class="block text-zinc-600 mb-1">Имя ссылки (URL)</label>
          <div class="flex items-center rounded-md border border-zinc-200 bg-white overflow-hidden">
            <span class="px-2.5 text-zinc-400 bg-zinc-50 border-r border-zinc-200 h-8 flex items-center font-mono text-[11px]">apeksgnss.ru/</span>
            <input
              v-model="newPageSlug"
              @input="newPageSlugManual = true"
              type="text"
              placeholder="obuchenie-rtk"
              class="flex-1 h-8 px-2.5 font-mono text-[11px] focus:outline-none"
            />
          </div>
        </div>
        <p v-if="pageSlugError" class="text-rose-600 font-medium">{{ pageSlugError }}</p>
        <button
          type="button"
          @click="handleCreatePage"
          class="w-full h-8 rounded-md bg-zinc-900 hover:bg-zinc-800 text-white font-medium cursor-pointer transition"
        >
          Создать и открыть редактор
        </button>
      </div>

      <div class="space-y-2.5 pt-1">
        <div class="font-semibold text-zinc-900">Созданные страницы ({{ customPages.length }})</div>
        <div v-if="!customPages.length" class="p-3 rounded-lg border border-dashed border-zinc-200 text-zinc-500">
          Пользовательских страниц пока нет. Создайте первую страницу выше — в неё можно добавлять заголовки, текст, фото и файлы, а затем привязать в меню хедера или новости.
        </div>
        <div
          v-for="(pg, idx) in customPages"
          :key="pg.id"
          class="p-3 rounded-lg border border-zinc-200 bg-white space-y-2"
        >
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0">
              <div class="font-semibold text-zinc-900 truncate">{{ pg.title }}</div>
              <div class="text-[11px] text-zinc-500 font-mono truncate">
                {{ getPagePath(pg) }} · {{ pg.published !== false ? 'Опубликована' : 'Скрыта' }}
              </div>
            </div>
            <button
              type="button"
              @click="deleteCustomPage(pg.id)"
              class="px-2 py-1 rounded text-rose-600 hover:bg-rose-50 cursor-pointer shrink-0"
              title="Удалить страницу"
            >
              Удалить
            </button>
          </div>
          <div class="flex flex-wrap items-center gap-1.5 pt-1">
            <button
              type="button"
              @click="openCustomPageEditor(pg, idx)"
              class="h-7 px-2.5 rounded-md bg-zinc-900 hover:bg-zinc-800 text-white font-medium cursor-pointer"
            >
              Редактировать
            </button>
            <select
              @change="$event.target.value && attachPageToHeader(pg, $event.target.value === '__top__' ? '' : $event.target.value); $event.target.value = ''"
              class="h-7 px-2 rounded-md border border-zinc-200 bg-zinc-50 text-zinc-700 cursor-pointer max-w-[200px]"
            >
              <option value="">+ В меню хедера...</option>
              <option value="__top__">Как отдельный пункт</option>
              <option v-for="nav in navigationData.items" :key="nav.id" :value="nav.id">
                Как подпункт в «{{ nav.label }}»
              </option>
            </select>
          </div>
        </div>
      </div>

      <div class="space-y-2 pt-3 border-t border-zinc-200">
        <div class="font-semibold text-zinc-900">Страницы сайта</div>
        <div
          v-for="sys in systemSectionsList"
          :key="sys.key"
          class="p-3 rounded-lg border border-zinc-200 bg-white flex items-center justify-between gap-3"
        >
          <div class="min-w-0">
            <div class="font-medium text-zinc-900">{{ sys.title }}</div>
            <div class="text-[11px] text-zinc-500 truncate">{{ sys.path }} · {{ sys.desc }}</div>
          </div>
          <button
            type="button"
            @click="openSystemPageEditor(sys.key, sys.path)"
            class="h-7 px-2.5 rounded-md border border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-900 font-medium cursor-pointer shrink-0"
          >
            Открыть
          </button>
        </div>
      </div>
    </template>

    <!-- 2. HEADER MENU EDITOR (__navigation) -->
    <template v-else-if="activeSection === '__navigation'">
      <div class="flex items-center justify-between gap-2">
        <span class="font-semibold text-zinc-900">Пункты верхнего меню ({{ navigationData.items.length }})</span>
        <button
          type="button"
          @click="addNavItem()"
          class="h-7 px-2.5 rounded-md bg-zinc-900 hover:bg-zinc-800 text-white font-medium cursor-pointer"
        >
          + Добавить пункт
        </button>
      </div>

      <div
        v-for="(item, idx) in navigationData.items"
        :key="item.id || idx"
        class="p-3.5 rounded-lg border border-zinc-200 bg-white space-y-2.5"
      >
        <div class="flex items-center justify-between gap-2">
          <span class="font-semibold text-zinc-900 truncate">{{ idx + 1 }}. {{ item.label || 'Пункт' }}</span>
          <div class="flex items-center gap-1 shrink-0">
            <button type="button" :disabled="idx === 0" @click="moveArrItem(navigationData.items, idx, -1)" class="w-6 h-6 rounded border border-zinc-200 disabled:opacity-35 cursor-pointer">↑</button>
            <button type="button" :disabled="idx === navigationData.items.length - 1" @click="moveArrItem(navigationData.items, idx, 1)" class="w-6 h-6 rounded border border-zinc-200 disabled:opacity-35 cursor-pointer">↓</button>
            <button type="button" :disabled="navigationData.items.length <= 1" @click="navigationData.items.splice(idx, 1)" class="w-6 h-6 rounded text-rose-600 hover:bg-rose-50 disabled:opacity-35 cursor-pointer">✕</button>
          </div>
        </div>

        <div>
          <label class="block text-zinc-600 mb-1">Название пункта</label>
          <input v-model="item.label" type="text" class="w-full h-8 px-2.5 rounded-md border border-zinc-200 focus:outline-none focus:border-zinc-400" />
        </div>

        <div>
          <label class="block text-zinc-600 mb-1">Ссылка при клике</label>
          <LinkTargetPicker
            :model-url="item.url"
            :model-page-id="item.pageId"
            @update:model-url="item.url = $event"
            @update:model-page-id="item.pageId = $event"
          />
        </div>

        <div class="pt-2 border-t border-zinc-100 space-y-2">
          <div class="flex items-center justify-between">
            <span class="font-medium text-zinc-700">Подпункты ({{ (item.children || []).length }})</span>
            <button
              type="button"
              @click="addNavChild(item)"
              class="h-6 px-2 rounded border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 text-zinc-900 font-medium cursor-pointer"
            >
              + Подпункт
            </button>
          </div>

          <p v-if="item.children && item.children.length" class="text-[11px] text-zinc-500">
            При наличии подпунктов справа отображается бирюзовая стрелка и выпадающее меню при наведении.
          </p>

          <div
            v-for="(sub, sIdx) in item.children || []"
            :key="sub.id || sIdx"
            class="p-2.5 rounded-md border border-zinc-200 bg-zinc-50 space-y-2"
          >
            <div class="flex items-center justify-between gap-2">
              <span class="font-medium text-zinc-800 truncate">{{ idx + 1 }}.{{ sIdx + 1 }} {{ sub.label }}</span>
              <div class="flex items-center gap-1 shrink-0">
                <button type="button" :disabled="sIdx === 0" @click="moveArrItem(item.children, sIdx, -1)" class="w-6 h-6 rounded border border-zinc-200 bg-white disabled:opacity-35 cursor-pointer">↑</button>
                <button type="button" :disabled="sIdx === item.children.length - 1" @click="moveArrItem(item.children, sIdx, 1)" class="w-6 h-6 rounded border border-zinc-200 bg-white disabled:opacity-35 cursor-pointer">↓</button>
                <button type="button" @click="item.children.splice(sIdx, 1)" class="w-6 h-6 rounded text-rose-600 hover:bg-rose-50 cursor-pointer">✕</button>
              </div>
            </div>
            <input v-model="sub.label" type="text" placeholder="Название подпункта" class="w-full h-8 px-2.5 rounded-md border border-zinc-200 bg-white focus:outline-none focus:border-zinc-400" />
            <LinkTargetPicker
              :model-url="sub.url"
              :model-page-id="sub.pageId"
              @update:model-url="sub.url = $event"
              @update:model-page-id="sub.pageId = $event"
            />
          </div>
        </div>
      </div>
    </template>

    <!-- 3. CUSTOM PAGE BUILDER (pageBlock) -->
    <template v-else-if="activeSection === 'pageBlock'">
      <div v-if="!currentCustomPage" class="p-4 rounded-lg border border-dashed border-zinc-200 text-zinc-500 space-y-3">
        <p>Выберите созданную страницу или создайте новую в разделе «Страницы».</p>
        <button type="button" @click="openPanel('__pages')" class="h-8 px-3 rounded-md bg-zinc-900 text-white font-medium cursor-pointer">
          Перейти к списку страниц
        </button>
      </div>

      <div v-else class="space-y-4">
        <div class="p-3.5 rounded-lg border border-zinc-200 bg-zinc-50 space-y-2.5">
          <div class="flex items-center justify-between gap-2">
            <span class="font-semibold text-zinc-900">Параметры страницы</span>
            <button
              type="button"
              @click="openPanel('__pages')"
              class="text-zinc-600 hover:text-zinc-900 underline cursor-pointer"
            >
              Все страницы
            </button>
          </div>
          <div>
            <label class="block text-zinc-600 mb-1">Заголовок (H1)</label>
            <input v-model="currentCustomPage.title" type="text" class="w-full h-8 px-2.5 rounded-md border border-zinc-200 bg-white focus:outline-none focus:border-zinc-400" />
          </div>
          <div>
            <label class="block text-zinc-600 mb-1">Подзаголовок</label>
            <textarea v-model="currentCustomPage.subtitle" rows="2" class="w-full p-2 rounded-md border border-zinc-200 bg-white focus:outline-none focus:border-zinc-400" />
          </div>
          <div>
            <label class="block text-zinc-600 mb-1">Имя ссылки (URL)</label>
            <div class="flex items-center rounded-md border border-zinc-200 bg-white overflow-hidden">
              <span class="px-2 text-zinc-400 bg-zinc-50 border-r border-zinc-200 h-8 flex items-center font-mono text-[11px]">/</span>
              <input
                :value="currentCustomPage.slug"
                @change="handleSlugEdit(currentCustomPage, $event.target.value)"
                type="text"
                class="flex-1 h-8 px-2.5 font-mono text-[11px] focus:outline-none"
              />
            </div>
          </div>
          <label class="flex items-center gap-2 pt-1 cursor-pointer">
            <input
              type="checkbox"
              :checked="currentCustomPage.published !== false"
              @change="currentCustomPage.published = $event.target.checked"
              class="w-4 h-4 accent-zinc-900 cursor-pointer"
            />
            <span class="font-medium text-zinc-800">Страница опубликована</span>
          </label>
          <select
            @change="$event.target.value && attachPageToHeader(currentCustomPage, $event.target.value === '__top__' ? '' : $event.target.value); $event.target.value = ''"
            class="w-full h-8 px-2 rounded-md border border-zinc-200 bg-white text-zinc-800 cursor-pointer"
          >
            <option value="">Добавить эту страницу в меню хедера...</option>
            <option value="__top__">Добавить отдельным пунктом хедера</option>
            <option v-for="nav in navigationData.items" :key="nav.id" :value="nav.id">
              Добавить подпунктом в «{{ nav.label }}»
            </option>
          </select>
        </div>

        <div class="space-y-2">
          <div class="font-semibold text-zinc-900">Добавить блок содержимого</div>
          <div class="flex flex-wrap gap-1.5">
            <button type="button" @click="addBlockToCurrentPage('heading')" class="h-7 px-2.5 rounded-md border border-zinc-200 bg-white hover:bg-zinc-50 font-medium cursor-pointer">+ Заголовок</button>
            <button type="button" @click="addBlockToCurrentPage('text')" class="h-7 px-2.5 rounded-md border border-zinc-200 bg-white hover:bg-zinc-50 font-medium cursor-pointer">+ Текст</button>
            <button type="button" @click="addBlockToCurrentPage('image')" class="h-7 px-2.5 rounded-md border border-zinc-200 bg-white hover:bg-zinc-50 font-medium cursor-pointer">+ Изображение</button>
            <button type="button" @click="addBlockToCurrentPage('gallery')" class="h-7 px-2.5 rounded-md border border-zinc-200 bg-white hover:bg-zinc-50 font-medium cursor-pointer">+ Фотогалерея</button>
            <button type="button" @click="addBlockToCurrentPage('downloads')" class="h-7 px-2.5 rounded-md border border-zinc-200 bg-white hover:bg-zinc-50 font-medium cursor-pointer">+ Файлы</button>
          </div>
        </div>

        <div class="space-y-3 pt-1">
          <div
            v-for="(blk, bIdx) in currentCustomPage.blocks || []"
            :key="blk.id || bIdx"
            @click="selectPageIndex(activeIndex, bIdx)"
            :class="[
              'p-3.5 rounded-lg border space-y-2.5 bg-white',
              activeBlockIndex === bIdx ? 'border-zinc-900 ring-1 ring-zinc-900/15' : 'border-zinc-200'
            ]"
          >
            <div class="flex items-center justify-between gap-2">
              <span class="font-semibold text-zinc-900">{{ bIdx + 1 }}. {{ blockTypeLabels[blk.type] || blk.type }}</span>
              <div class="flex items-center gap-1">
                <button type="button" :disabled="bIdx === 0" @click.stop="selectPageIndex(activeIndex, moveArrItem(currentCustomPage.blocks, bIdx, -1))" class="w-6 h-6 rounded border border-zinc-200 disabled:opacity-35 cursor-pointer">↑</button>
                <button type="button" :disabled="bIdx === currentCustomPage.blocks.length - 1" @click.stop="selectPageIndex(activeIndex, moveArrItem(currentCustomPage.blocks, bIdx, 1))" class="w-6 h-6 rounded border border-zinc-200 disabled:opacity-35 cursor-pointer">↓</button>
                <button type="button" @click.stop="removeBlockAt(bIdx)" class="w-6 h-6 rounded text-rose-600 hover:bg-rose-50 cursor-pointer">✕</button>
              </div>
            </div>

            <template v-if="blk.type === 'heading'">
              <input v-model="blk.text" type="text" placeholder="Текст заголовка" class="w-full h-8 px-2.5 rounded-md border border-zinc-200 focus:outline-none focus:border-zinc-400" />
              <input v-model="blk.subtitle" type="text" placeholder="Подзаголовок (необязательно)" class="w-full h-8 px-2.5 rounded-md border border-zinc-200 focus:outline-none focus:border-zinc-400" />
            </template>

            <template v-else-if="blk.type === 'text'">
              <input v-model="blk.heading" type="text" placeholder="Заголовок блока (необязательно)" class="w-full h-8 px-2.5 rounded-md border border-zinc-200 focus:outline-none focus:border-zinc-400" />
              <textarea v-model="blk.content" rows="4" placeholder="Основной текст (разделяйте абзацы пустой строкой)" class="w-full p-2.5 rounded-md border border-zinc-200 focus:outline-none focus:border-zinc-400" />
              <input v-model="blk.quote" type="text" placeholder="Выделенная цитата (необязательно)" class="w-full h-8 px-2.5 rounded-md border border-zinc-200 focus:outline-none focus:border-zinc-400" />
            </template>

            <template v-else-if="blk.type === 'image'">
              <img v-if="blk.src" :src="resolveAsset(blk.src)" class="w-full h-24 object-cover rounded border border-zinc-200 bg-zinc-50" />
              <div class="flex items-center gap-2">
                <input v-model="blk.src" type="text" placeholder="assets/... или /static/..." class="flex-1 h-8 px-2.5 rounded-md border border-zinc-200 font-mono text-[11px]" />
                <label class="h-8 px-3 rounded-md bg-zinc-900 hover:bg-zinc-800 text-white font-medium flex items-center cursor-pointer shrink-0">
                  {{ uploadingKey === `pg-img-${bIdx}` ? '...' : 'Фото' }}
                  <input type="file" accept="image/*" class="hidden" @change="handleUpload($event, `pg-img-${bIdx}`, (u) => { blk.src = u; })" />
                </label>
              </div>
              <input v-model="blk.caption" type="text" placeholder="Подпись под изображением" class="w-full h-8 px-2.5 rounded-md border border-zinc-200" />
            </template>

            <template v-else-if="blk.type === 'gallery'">
              <input v-model="blk.heading" type="text" placeholder="Заголовок галереи" class="w-full h-8 px-2.5 rounded-md border border-zinc-200" />
              <div v-for="(ph, pIdx) in blk.items || []" :key="ph.id || pIdx" class="p-2 rounded-md border border-zinc-200 bg-zinc-50 space-y-1.5">
                <div class="flex items-center justify-between gap-2">
                  <span class="font-medium text-zinc-700">Фото {{ pIdx + 1 }}</span>
                  <button type="button" @click="blk.items.splice(pIdx, 1)" class="text-rose-600 cursor-pointer">✕</button>
                </div>
                <img v-if="ph.src" :src="resolveAsset(ph.src)" class="w-full h-20 object-cover rounded border bg-white" />
                <div class="flex items-center gap-1.5">
                  <input v-model="ph.src" type="text" placeholder="URL фото" class="flex-1 h-8 px-2 rounded border border-zinc-200 bg-white font-mono text-[11px]" />
                  <label class="h-8 px-2.5 rounded bg-zinc-900 text-white font-medium flex items-center cursor-pointer shrink-0">
                    {{ uploadingKey === `gal-${bIdx}-${pIdx}` ? '...' : 'Фото' }}
                    <input type="file" accept="image/*" class="hidden" @change="handleUpload($event, `gal-${bIdx}-${pIdx}`, (u) => { ph.src = u; })" />
                  </label>
                </div>
                <input v-model="ph.caption" type="text" placeholder="Подпись" class="w-full h-8 px-2 rounded border border-zinc-200 bg-white" />
              </div>
              <button
                type="button"
                @click="blk.items.push({ id: `gal-${Date.now()}`, src: '', alt: '', caption: '' })"
                class="w-full h-7 rounded-md border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 font-medium cursor-pointer"
              >
                + Добавить фото в галерею
              </button>
            </template>

            <template v-else-if="blk.type === 'downloads'">
              <input v-model="blk.heading" type="text" placeholder="Заголовок блока файлов" class="w-full h-8 px-2.5 rounded-md border border-zinc-200" />
              <input v-model="blk.description" type="text" placeholder="Описание (необязательно)" class="w-full h-8 px-2.5 rounded-md border border-zinc-200" />
              <div v-for="(fl, fIdx) in blk.files || []" :key="fl.id || fIdx" class="p-2 rounded-md border border-zinc-200 bg-zinc-50 space-y-1.5">
                <div class="flex items-center justify-between gap-2">
                  <span class="font-medium text-zinc-700 truncate">Файл {{ fIdx + 1 }}</span>
                  <button type="button" @click="blk.files.splice(fIdx, 1)" class="text-rose-600 cursor-pointer">✕</button>
                </div>
                <input v-model="fl.name" type="text" placeholder="Отображаемое название файла" class="w-full h-8 px-2 rounded border border-zinc-200 bg-white" />
                <div class="grid grid-cols-2 gap-1.5">
                  <input v-model="fl.format" type="text" placeholder="PDF / ZIP" class="h-8 px-2 rounded border border-zinc-200 bg-white" />
                  <input v-model="fl.size" type="text" placeholder="2.4 МБ" class="h-8 px-2 rounded border border-zinc-200 bg-white" />
                </div>
                <div class="flex items-center gap-1.5">
                  <input v-model="fl.url" type="text" placeholder="URL файла" class="flex-1 h-8 px-2 rounded border border-zinc-200 bg-white font-mono text-[11px]" />
                  <label class="h-8 px-2.5 rounded bg-zinc-900 text-white font-medium flex items-center cursor-pointer shrink-0">
                    {{ uploadingKey === `file-${bIdx}-${fIdx}` ? '...' : 'Загрузить' }}
                    <input
                      type="file"
                      class="hidden"
                      @change="handleUpload($event, `file-${bIdx}-${fIdx}`, (u, raw) => { fl.url = u; fl.filename = raw.name; if (!fl.name || fl.name === 'Файл') fl.name = raw.name; fl.format = guessFormatFromFile(raw); fl.size = formatBytesHuman(raw.size); })"
                    />
                  </label>
                </div>
              </div>
              <button
                type="button"
                @click="blk.files.push({ id: `file-${Date.now()}`, name: 'Документ', format: 'PDF', size: '', url: '', filename: '' })"
                class="w-full h-7 rounded-md border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 font-medium cursor-pointer"
              >
                + Прикрепить файл
              </button>
            </template>
          </div>
        </div>
      </div>
    </template>

    <!-- 4. INSTRUCTIONS CARDS ONLY -->
    <template v-else-if="activeSection === 'instructionsCard'">
      <div class="flex items-center justify-between gap-2">
        <span class="font-semibold text-zinc-900">Карточки инструкций и ПО ({{ instructionsData.items.length }})</span>
        <button type="button" @click="addInstructionCard" class="h-7 px-2.5 rounded-md bg-zinc-900 hover:bg-zinc-800 text-white font-medium cursor-pointer">
          + Добавить карточку
        </button>
      </div>
      <div class="flex flex-wrap gap-1.5">
        <button
          v-for="(item, idx) in instructionsData.items"
          :key="item.id || idx"
          type="button"
          @click="selectTarget('instructionsCard', idx, 'instructions')"
          :class="[
            'px-2.5 py-1 rounded-md border font-medium cursor-pointer max-w-[180px] truncate',
            idx === activeIndex ? 'bg-zinc-900 text-white border-zinc-900' : 'bg-white text-zinc-800 border-zinc-200 hover:bg-zinc-50'
          ]"
        >
          {{ idx + 1 }}. {{ item.title }}
        </button>
      </div>
      <div v-if="currentInstruction" class="space-y-3 pt-3 border-t border-zinc-200">
        <div class="flex items-center gap-1.5">
          <button type="button" :disabled="activeIndex <= 0" @click="selectTarget('instructionsCard', moveArrItem(instructionsData.items, activeIndex, -1), 'instructions')" class="h-7 px-2.5 rounded border border-zinc-200 disabled:opacity-40 cursor-pointer">↑ Выше</button>
          <button type="button" :disabled="activeIndex >= instructionsData.items.length - 1" @click="selectTarget('instructionsCard', moveArrItem(instructionsData.items, activeIndex, 1), 'instructions')" class="h-7 px-2.5 rounded border border-zinc-200 disabled:opacity-40 cursor-pointer">↓ Ниже</button>
          <button
            type="button"
            :disabled="instructionsData.items.length <= 1"
            @click="instructionsData.items.splice(activeIndex, 1); selectTarget('instructionsCard', Math.max(0, activeIndex - 1), 'instructions')"
            class="ml-auto h-7 px-2.5 rounded text-rose-600 hover:bg-rose-50 disabled:opacity-40 cursor-pointer"
          >
            Удалить
          </button>
        </div>
        <div>
          <label class="block text-zinc-600 mb-1">Категория</label>
          <input v-model="currentInstruction.category" type="text" class="w-full h-8 px-2.5 rounded-md border border-zinc-200" />
        </div>
        <div>
          <label class="block text-zinc-600 mb-1">Название карточки</label>
          <input v-model="currentInstruction.title" type="text" class="w-full h-8 px-2.5 rounded-md border border-zinc-200" />
        </div>
        <div>
          <label class="block text-zinc-600 mb-1">Описание</label>
          <textarea v-model="currentInstruction.description" rows="3" class="w-full p-2.5 rounded-md border border-zinc-200" />
        </div>
        <div class="grid grid-cols-2 gap-2">
          <div>
            <label class="block text-zinc-600 mb-1">Версия</label>
            <input v-model="currentInstruction.version" type="text" class="w-full h-8 px-2.5 rounded-md border border-zinc-200" />
          </div>
          <div>
            <label class="block text-zinc-600 mb-1">Размер файла</label>
            <input v-model="currentInstruction.fileSize" type="text" class="w-full h-8 px-2.5 rounded-md border border-zinc-200" />
          </div>
        </div>
        <div class="p-3 rounded-lg border border-zinc-200 bg-zinc-50 space-y-2">
          <div class="flex items-center justify-between">
            <span class="font-medium text-zinc-800">Файл для скачивания</span>
            <label class="h-7 px-2.5 rounded-md bg-zinc-900 hover:bg-zinc-800 text-white font-medium flex items-center cursor-pointer">
              {{ uploadingKey === 'inst-file' ? 'Загрузка...' : 'Загрузить файл' }}
              <input
                type="file"
                class="hidden"
                @change="handleUpload($event, 'inst-file', (u, raw) => { currentInstruction.downloadUrl = u; currentInstruction.fileName = raw.name; currentInstruction.fileType = guessFormatFromFile(raw); currentInstruction.fileSize = formatBytesHuman(raw.size); })"
              />
            </label>
          </div>
          <input v-model="currentInstruction.fileName" type="text" placeholder="Имя файла при скачивании" class="w-full h-8 px-2.5 rounded-md border border-zinc-200 bg-white" />
          <input v-model="currentInstruction.downloadUrl" type="text" placeholder="URL файла" class="w-full h-8 px-2.5 rounded-md border border-zinc-200 bg-white font-mono text-[11px]" />
        </div>
      </div>
    </template>

    <!-- 5. SERVICES CARDS ONLY -->
    <template v-else-if="activeSection === 'servicesCard'">
      <div class="flex items-center justify-between gap-2">
        <span class="font-semibold text-zinc-900">Карточки услуг ({{ servicesData.items.length }})</span>
        <button type="button" @click="addServiceCard" class="h-7 px-2.5 rounded-md bg-zinc-900 hover:bg-zinc-800 text-white font-medium cursor-pointer">
          + Добавить услугу
        </button>
      </div>
      <div class="flex flex-wrap gap-1.5">
        <button
          v-for="(srv, idx) in servicesData.items"
          :key="srv.id || idx"
          type="button"
          @click="selectTarget('servicesCard', idx, 'services')"
          :class="[
            'px-2.5 py-1 rounded-md border font-medium cursor-pointer max-w-[180px] truncate',
            idx === activeIndex ? 'bg-zinc-900 text-white border-zinc-900' : 'bg-white text-zinc-800 border-zinc-200 hover:bg-zinc-50'
          ]"
        >
          {{ idx + 1 }}. {{ srv.title }}
        </button>
      </div>
      <div v-if="currentService" class="space-y-3 pt-3 border-t border-zinc-200">
        <div class="flex items-center gap-1.5">
          <button type="button" :disabled="activeIndex <= 0" @click="selectTarget('servicesCard', moveArrItem(servicesData.items, activeIndex, -1), 'services')" class="h-7 px-2.5 rounded border border-zinc-200 disabled:opacity-40 cursor-pointer">↑ Выше</button>
          <button type="button" :disabled="activeIndex >= servicesData.items.length - 1" @click="selectTarget('servicesCard', moveArrItem(servicesData.items, activeIndex, 1), 'services')" class="h-7 px-2.5 rounded border border-zinc-200 disabled:opacity-40 cursor-pointer">↓ Ниже</button>
          <button
            type="button"
            :disabled="servicesData.items.length <= 1"
            @click="servicesData.items.splice(activeIndex, 1); selectTarget('servicesCard', Math.max(0, activeIndex - 1), 'services')"
            class="ml-auto h-7 px-2.5 rounded text-rose-600 hover:bg-rose-50 disabled:opacity-40 cursor-pointer"
          >
            Удалить
          </button>
        </div>
        <div>
          <label class="block text-zinc-600 mb-1">Название услуги</label>
          <input v-model="currentService.title" type="text" class="w-full h-8 px-2.5 rounded-md border border-zinc-200" />
        </div>
        <div>
          <label class="block text-zinc-600 mb-1">Краткое описание</label>
          <textarea v-model="currentService.shortDesc" rows="2" class="w-full p-2.5 rounded-md border border-zinc-200" />
        </div>
        <div>
          <label class="block text-zinc-600 mb-1">Подробное описание</label>
          <textarea v-model="currentService.fullDesc" rows="4" class="w-full p-2.5 rounded-md border border-zinc-200" />
        </div>
        <div class="grid grid-cols-2 gap-2">
          <div>
            <label class="block text-zinc-600 mb-1">Текст кнопки</label>
            <input v-model="currentService.actionText" type="text" class="w-full h-8 px-2.5 rounded-md border border-zinc-200" />
          </div>
          <div>
            <label class="block text-zinc-600 mb-1">Тема заявки</label>
            <input v-model="currentService.modalSubject" type="text" class="w-full h-8 px-2.5 rounded-md border border-zinc-200" />
          </div>
        </div>
      </div>
    </template>

    <!-- 6. VIDEOS CARDS ONLY -->
    <template v-else-if="activeSection === 'videosCard'">
      <div class="flex items-center justify-between gap-2">
        <span class="font-semibold text-zinc-900">Карточки видео ({{ videosData.items.length }})</span>
        <button type="button" @click="addVideoCard" class="h-7 px-2.5 rounded-md bg-zinc-900 hover:bg-zinc-800 text-white font-medium cursor-pointer">
          + Добавить видео
        </button>
      </div>
      <div class="flex flex-wrap gap-1.5">
        <button
          v-for="(vid, idx) in videosData.items"
          :key="vid.id || idx"
          type="button"
          @click="selectTarget('videosCard', idx, 'videos')"
          :class="[
            'px-2.5 py-1 rounded-md border font-medium cursor-pointer max-w-[180px] truncate',
            idx === activeIndex ? 'bg-zinc-900 text-white border-zinc-900' : 'bg-white text-zinc-800 border-zinc-200 hover:bg-zinc-50'
          ]"
        >
          {{ idx + 1 }}. {{ vid.title }}
        </button>
      </div>
      <div v-if="currentVideo" class="space-y-3 pt-3 border-t border-zinc-200">
        <div class="flex items-center gap-1.5">
          <button type="button" :disabled="activeIndex <= 0" @click="selectTarget('videosCard', moveArrItem(videosData.items, activeIndex, -1), 'videos')" class="h-7 px-2.5 rounded border border-zinc-200 disabled:opacity-40 cursor-pointer">↑ Выше</button>
          <button type="button" :disabled="activeIndex >= videosData.items.length - 1" @click="selectTarget('videosCard', moveArrItem(videosData.items, activeIndex, 1), 'videos')" class="h-7 px-2.5 rounded border border-zinc-200 disabled:opacity-40 cursor-pointer">↓ Ниже</button>
          <button
            type="button"
            :disabled="videosData.items.length <= 1"
            @click="videosData.items.splice(activeIndex, 1); selectTarget('videosCard', Math.max(0, activeIndex - 1), 'videos')"
            class="ml-auto h-7 px-2.5 rounded text-rose-600 hover:bg-rose-50 disabled:opacity-40 cursor-pointer"
          >
            Удалить
          </button>
        </div>
        <div>
          <label class="block text-zinc-600 mb-1">Название видео</label>
          <input v-model="currentVideo.title" type="text" class="w-full h-8 px-2.5 rounded-md border border-zinc-200" />
        </div>
        <div>
          <label class="block text-zinc-600 mb-1">Описание</label>
          <textarea v-model="currentVideo.description" rows="3" class="w-full p-2.5 rounded-md border border-zinc-200" />
        </div>
        <div class="grid grid-cols-2 gap-2">
          <div>
            <label class="block text-zinc-600 mb-1">Длительность</label>
            <input v-model="currentVideo.duration" type="text" placeholder="3 мин 15 с" class="w-full h-8 px-2.5 rounded-md border border-zinc-200" />
          </div>
          <div>
            <label class="block text-zinc-600 mb-1">Текст ссылки</label>
            <input v-model="currentVideo.linkText" type="text" placeholder="Смотреть видео" class="w-full h-8 px-2.5 rounded-md border border-zinc-200" />
          </div>
        </div>
        <div>
          <label class="block text-zinc-600 mb-1">Ссылка на видео (Rutube / YouTube)</label>
          <input v-model="currentVideo.videoUrl" type="text" placeholder="https://rutube.ru/play/embed/..." class="w-full h-8 px-2.5 rounded-md border border-zinc-200 font-mono text-[11px]" />
        </div>
        <div class="p-3 rounded-lg border border-zinc-200 bg-zinc-50 space-y-2">
          <div class="flex items-center justify-between">
            <span class="font-medium text-zinc-800">Обложка видео</span>
            <label class="h-7 px-2.5 rounded-md bg-zinc-900 hover:bg-zinc-800 text-white font-medium flex items-center cursor-pointer">
              {{ uploadingKey === 'vid-poster' ? 'Загрузка...' : 'Загрузить фото' }}
              <input type="file" accept="image/*" class="hidden" @change="handleUpload($event, 'vid-poster', (u) => { currentVideo.image = u; })" />
            </label>
          </div>
          <img v-if="currentVideo.image" :src="resolveAsset(currentVideo.image)" class="w-full h-24 object-cover rounded border bg-white" />
          <input v-model="currentVideo.image" type="text" class="w-full h-8 px-2.5 rounded-md border border-zinc-200 bg-white font-mono text-[11px]" />
        </div>
      </div>
    </template>
  </div>
</template>
