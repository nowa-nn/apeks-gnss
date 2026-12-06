<script setup>
import { ref } from 'vue';
import { useCmsEditor } from '../../composables/useCmsEditor.js';

const props = defineProps({
  accept: { type: String, default: '' },
  label: { type: String, default: 'Перетащите файл сюда или выберите' },
  hint: { type: String, default: '' },
});

const emit = defineEmits(['uploaded', 'error']);

const { uploadMedia } = useCmsEditor();
const isDragOver = ref(false);
const isUploading = ref(false);
const progress = ref(0);

async function processFile(file) {
  if (!file || isUploading.value) return;
  isUploading.value = true;
  progress.value = 0;
  try {
    const url = await uploadMedia(file, (pct) => {
      progress.value = pct;
    });
    emit('uploaded', { url, file });
  } catch (err) {
    emit('error', err?.message || 'Ошибка загрузки файла');
  } finally {
    isUploading.value = false;
    progress.value = 0;
  }
}

function handleFileInput(event) {
  const file = event.target?.files?.[0];
  if (file) processFile(file);
  if (event.target) event.target.value = '';
}

function handleDrop(event) {
  isDragOver.value = false;
  const file = event.dataTransfer?.files?.[0];
  if (file) processFile(file);
}
</script>

<template>
  <label
    @dragover.prevent="isDragOver = true"
    @dragleave="isDragOver = false"
    @drop.prevent="handleDrop"
    :class="[
      'flex flex-col items-center justify-center rounded-md border border-dashed px-3 py-2.5 text-center transition cursor-pointer',
      isDragOver ? 'border-zinc-900 bg-zinc-100' : 'border-zinc-300 bg-white hover:bg-zinc-50'
    ]"
  >
    <span class="text-[11px] font-medium text-zinc-900">
      {{ isUploading ? `Загрузка... ${progress}%` : label }}
    </span>
    <span v-if="hint && !isUploading" class="text-[10px] text-zinc-500 mt-0.5">
      {{ hint }}
    </span>
    <div v-if="isUploading" class="w-full max-w-[200px] h-1 bg-zinc-200 rounded-full overflow-hidden mt-1.5">
      <div class="h-full bg-zinc-900 transition-all duration-150" :style="{ width: `${progress}%` }"></div>
    </div>
    <input type="file" :accept="accept" class="hidden" :disabled="isUploading" @change="handleFileInput" />
  </label>
</template>
