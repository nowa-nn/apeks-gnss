<script setup>
import { computed, onMounted, ref } from 'vue';
import { useVideosCms } from '../composables/useVideosCms.js';
import { resolveAsset } from '../utils/assets.js';
import VideoPlayerModal from '../components/common/VideoPlayerModal.vue';

const {
  videosData,
  showOverlays,
  activeTarget,
  selectTarget,
  addVideoCard,
  loadPublicVideos,
} = useVideosCms();

const videosList = computed(() => videosData.value.items || []);
const activeVideo = ref(null);

onMounted(() => {
  loadPublicVideos();
});

function handleVideoCardClick(vid, idx) {
  if (showOverlays.value) {
    selectTarget('videosCard', idx, 'videos');
    return;
  }
  activeVideo.value = vid;
}
</script>

<template>
  <div class="bg-[#F4F6F9] min-h-screen py-8 sm:py-12">
    <div class="max-w-7xl mx-auto px-4 sm:px-8">

      <!-- Breadcrumbs -->
      <nav class="flex items-center gap-2 text-xs text-neutral-muted mb-6">
        <router-link to="/" class="hover:text-brand transition">Главная</router-link>
        <span>/</span>
        <span class="text-neutral-dark font-medium">Видео</span>
      </nav>

      <!-- Header -->
      <div class="mb-8 pb-4 border-b border-neutral-border flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 class="text-2xl sm:text-3xl font-bold text-neutral-dark">APEKS в работе</h1>
          <p class="text-xs sm:text-sm text-neutral-muted mt-1.5">
            Реальные полевые испытания, обзоры функционала и демонстрация работы оборудования в суровых условиях.
          </p>
        </div>
        <button
          v-if="showOverlays"
          type="button"
          @click="addVideoCard"
          class="inline-flex items-center px-4 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-medium cursor-pointer shrink-0"
        >
          + Добавить видео
        </button>
      </div>

      <!-- Video Cards Grid -->
      <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div
          v-for="(vid, idx) in videosList"
          :key="vid.id || idx"
          @click="handleVideoCardClick(vid, idx)"
          :class="[
            'group cursor-pointer bg-white rounded-xl border border-neutral-border hover:border-brand transition shadow-xs overflow-hidden flex flex-col justify-between',
            showOverlays
              ? activeTarget?.section === 'videosCard' && activeTarget?.index === idx
                ? 'outline outline-2 outline-[#016C8A]'
                : 'hover:outline hover:outline-1 hover:outline-dashed hover:outline-[#016C8A]/60'
              : ''
          ]"
        >
          <div>
            <div class="relative h-48 sm:h-52 overflow-hidden bg-neutral-dark">
              <img :src="resolveAsset(vid.image)" :alt="vid.title" class="w-full h-full object-cover transition duration-500 opacity-90 group-hover:opacity-100">
              <div class="absolute inset-0 bg-black/20 group-hover:bg-black/10 transition"></div>
              <div class="absolute inset-0 flex items-center justify-center">
                <div class="w-12 h-12 rounded-full bg-white/95 text-[#016C8A] group-hover:bg-brand group-hover:text-white flex items-center justify-center shadow-lg transition">
                  <svg class="w-5 h-5 ml-0.5 fill-current" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
                </div>
              </div>
              <div v-if="vid.duration" class="absolute bottom-3 left-3 bg-black/75 backdrop-blur-xs text-white text-[11px] font-medium px-2.5 py-1 rounded">
                {{ vid.duration }}
              </div>
            </div>
            <div class="p-5">
              <h2 class="font-bold text-sm sm:text-base text-neutral-dark group-hover:text-brand transition">{{ vid.title }}</h2>
              <p class="text-xs text-neutral-muted mt-1.5 leading-relaxed">
                {{ vid.description }}
              </p>
            </div>
          </div>
          <div class="px-5 pb-5 pt-0">
            <span class="text-xs font-semibold text-brand">{{ vid.linkText || 'Смотреть видео' }}</span>
          </div>
        </div>
      </div>

    </div>

    <VideoPlayerModal :video="activeVideo" @close="activeVideo = null" />
  </div>
</template>
