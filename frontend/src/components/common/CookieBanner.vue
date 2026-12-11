<script setup>
import { ref, onMounted } from 'vue';

const STORAGE_KEY = 'apeks_cookie_consent';
const isVisible = ref(false);

onMounted(() => {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) {
      isVisible.value = true;
    } else if (saved === 'accepted' && typeof window.__apeksEnableMetrika === 'function') {
      window.__apeksEnableMetrika();
    }
  } catch {
    isVisible.value = true;
  }
});

function acceptAll() {
  try {
    localStorage.setItem(STORAGE_KEY, 'accepted');
  } catch {
    // ignore storage errors
  }
  if (typeof window.__apeksEnableMetrika === 'function') {
    window.__apeksEnableMetrika();
  }
  isVisible.value = false;
}

function acceptEssentialOnly() {
  try {
    localStorage.setItem(STORAGE_KEY, 'essential');
  } catch {
    // ignore storage errors
  }
  isVisible.value = false;
}
</script>

<template>
  <aside
    v-if="isVisible"
    role="dialog"
    aria-label="Уведомление об использовании файлов cookie"
    class="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-6 sm:max-w-md z-40 bg-white border border-neutral-border rounded-xl shadow-xl p-4 sm:p-5"
  >
    <div class="text-xs sm:text-[13px] text-neutral-dark leading-relaxed">
      <p class="font-bold text-[#0B2530] mb-1">Файлы cookie и веб-аналитика</p>
      <p class="text-neutral-muted">
        Мы используем технические cookie для работы корзины и фильтров, а также сервис «Яндекс.Метрика» для анализа посещаемости. Подробнее — в
        <router-link to="/privacy" class="text-brand hover:underline font-medium">Политике конфиденциальности</router-link>.
      </p>
    </div>

    <div class="mt-3.5 flex flex-wrap items-center gap-2">
      <button
        type="button"
        @click="acceptAll"
        class="px-4 py-2 rounded-lg bg-brand hover:bg-[#01556D] text-white text-xs font-semibold transition cursor-pointer shadow-xs"
      >
        Принять
      </button>
      <button
        type="button"
        @click="acceptEssentialOnly"
        class="px-3.5 py-2 rounded-lg bg-white hover:bg-neutral-bg text-neutral-dark border border-neutral-border text-xs font-medium transition cursor-pointer"
      >
        Только необходимые
      </button>
    </div>
  </aside>
</template>
