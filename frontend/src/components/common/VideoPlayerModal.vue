<script setup>
import { computed, onMounted, onUnmounted } from 'vue';
import { sanitizeEmbedVideoUrl } from '../../utils/sanitize.js';

const props = defineProps({
  video: {
    type: Object,
    default: null,
  },
});

const emit = defineEmits(['close']);
const safeEmbedUrl = computed(() => sanitizeEmbedVideoUrl(props.video?.videoUrl));

function handleKeydown(e) {
  if (e.key === 'Escape' && props.video) {
    emit('close');
  }
}

onMounted(() => {
  document.addEventListener('keydown', handleKeydown);
});

onUnmounted(() => {
  document.removeEventListener('keydown', handleKeydown);
});
</script>

<template>
  <Teleport to="body">
    <div
      v-if="video"
      class="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4"
      @click.self="emit('close')"
    >
      <div class="relative w-full max-w-4xl bg-neutral-dark rounded-xl overflow-hidden shadow-2xl border border-white/10">
        <div class="flex items-center justify-between px-4 py-3 bg-[#0B2530] border-b border-white/10">
          <h3 class="text-sm sm:text-base font-bold text-white truncate pr-4">
            {{ video.title }}
          </h3>
          <button
            type="button"
            @click="emit('close')"
            class="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition cursor-pointer shrink-0"
            aria-label="Закрыть видео"
          >
            <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
        <div class="relative w-full aspect-video bg-black">
          <iframe
            v-if="safeEmbedUrl"
            :src="safeEmbedUrl"
            class="w-full h-full border-0"
            allow="clipboard-write; autoplay; fullscreen"
            allowfullscreen
            :title="video.title"
          ></iframe>
          <div v-else class="w-full h-full flex items-center justify-center text-xs text-slate-300 px-6 text-center">
            Видеофайл пока не прикреплён или ссылка недоступна.
          </div>
        </div>
      </div>
    </div>
  </Teleport>
</template>
