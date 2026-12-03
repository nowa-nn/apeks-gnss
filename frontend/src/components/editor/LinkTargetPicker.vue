<script setup>
import { computed } from 'vue';
import { usePages } from '../../composables/usePages.js';
import { products } from '../../data/products.js';

const props = defineProps({
  modelUrl: { type: String, default: '' },
  modelPageId: { type: String, default: '' },
  allowArticleOption: { type: Boolean, default: false },
  allowProducts: { type: Boolean, default: false },
  placeholder: { type: String, default: '/catalog' },
});

const emit = defineEmits(['update:modelUrl', 'update:modelPageId']);

const { customPages, getPagePath } = usePages();

const systemLinks = [
  { label: 'Главная страница (/)', value: '/' },
  { label: 'Каталог оборудования (/catalog)', value: '/catalog' },
  { label: 'Услуги и сервис (/services)', value: '/services' },
  { label: 'Инструкции и ПО (/instructions)', value: '/instructions' },
  { label: 'Видео (/videos)', value: '/videos' },
  { label: 'Новости (/news)', value: '/news' },
  { label: 'Партнёрам (/partners)', value: '/partners' },
  { label: 'О компании (/#about)', value: '/#about' },
  { label: 'Контакты (#contacts)', value: '#contacts' },
];

const selectValue = computed(() => {
  if (props.modelPageId) {
    return `page:${props.modelPageId}`;
  }
  if (!props.modelUrl) {
    return props.allowArticleOption ? '__article__' : '';
  }
  return `url:${props.modelUrl}`;
});

function handleSelectChange(event) {
  const val = event.target.value;
  if (!val || val === '__custom__') return;
  if (val === '__article__') {
    emit('update:modelPageId', '');
    emit('update:modelUrl', '');
    return;
  }
  if (val.startsWith('page:')) {
    const pid = val.slice(5);
    const pg = customPages.value.find((p) => p.id === pid);
    emit('update:modelPageId', pid);
    emit('update:modelUrl', pg ? getPagePath(pg) : '');
    return;
  }
  if (val.startsWith('url:')) {
    emit('update:modelPageId', '');
    emit('update:modelUrl', val.slice(4));
  }
}

function handleManualInput(event) {
  emit('update:modelPageId', '');
  emit('update:modelUrl', event.target.value);
}
</script>

<template>
  <div class="space-y-1.5">
    <select
      :value="selectValue"
      @change="handleSelectChange"
      class="w-full h-8 px-2.5 rounded-md border border-zinc-200 bg-zinc-50 text-xs text-zinc-900 focus:outline-none focus:border-zinc-400 cursor-pointer"
    >
      <option v-if="allowArticleOption" value="__article__">Открыть статью в блоге (/news?article=...)</option>
      <option v-else value="__custom__">Выбрать страницу или раздел...</option>

      <optgroup v-if="customPages.length" label="Созданные страницы">
        <option v-for="pg in customPages" :key="pg.id" :value="`page:${pg.id}`">
          {{ pg.title }} ({{ getPagePath(pg) }})
        </option>
      </optgroup>

      <optgroup label="Разделы сайта">
        <option v-for="sys in systemLinks" :key="sys.value" :value="`url:${sys.value}`">
          {{ sys.label }}
        </option>
      </optgroup>

      <optgroup v-if="allowProducts" label="Товары">
        <option v-for="p in products" :key="p.slug" :value="`url:/product/${p.slug}`">
          {{ p.title }} (/product/{{ p.slug }})
        </option>
      </optgroup>
    </select>

    <input
      :value="modelUrl"
      @input="handleManualInput"
      type="text"
      :placeholder="placeholder"
      class="w-full h-8 px-2.5 rounded-md border border-zinc-200 bg-white text-xs text-zinc-900 placeholder-zinc-400 focus:outline-none focus:border-zinc-400 font-mono"
    />
  </div>
</template>
