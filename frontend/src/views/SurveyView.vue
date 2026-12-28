<script setup>
import { ref, onMounted, onUnmounted } from 'vue';
import { fetchSurveyStatus, submitSurvey } from '../lib/medusa.js';

const STORAGE_KEY = 'apeks_survey_submission';
const COOKIE_KEY = 'apeks_survey_number';

const QUESTIONS = [
  {
    id: 'role',
    title: '1. Кто вы по роду деятельности?',
    options: [
      'Геодезист',
      'Кадастровый инженер',
      'Руководитель',
      'Прораб, бригадир',
      'Студент или начинающий специалист',
      'Другое',
    ],
  },
  {
    id: 'equipment',
    title: '2. С каким оборудованием работаете чаще всего?',
    options: [
      'GNSS-приёмник',
      'Тахеометр',
      'Нивелир или уровень',
      'Смешанный комплект',
      'Другое',
    ],
  },
  {
    id: 'task',
    title: '3. Какая задача стоит перед вами чаще всего?',
    options: [
      'Съёмка и подготовка данных',
      'Разбивочные работы',
      'Контроль и мониторинг',
      'Обучение и первые проекты',
      'Другое',
    ],
  },
  {
    id: 'obstacle',
    title: '4. Что чаще всего мешает при выполнении полевых работ?',
    options: [
      'Погода и условия',
      'Батарея и питание',
      'Не правильно поставленная задача или планирование',
      'Другое',
      'Ничего не мешает',
    ],
  },
  {
    id: 'upgrade',
    title: '5. Планируете ли обновление комплекта оборудования?',
    options: [
      'Да, до начала весеннего сезона',
      'Да, в течение сезона',
      'Пока присматриваюсь',
      'Обновление не планирую',
      'Другое',
    ],
  },
  {
    id: 'selection',
    title: '6. Как Вам удобнее выбирать оборудование под свои задачи?',
    options: [
      'Самостоятельно изучаю характеристики',
      'Консультируюсь с коллегами инженерами',
      'Обычно сравниваю 2–3 модели',
      'Обращаюсь к продавцам и прошу точный расчёт и предложения под задачи',
    ],
  },
  {
    id: 'budget',
    title: '7. Какой диапазон бюджета считаете приемлемым для покупки электронного тахеометра?',
    options: [
      'До 100 000 ₽',
      '100 000 – 300 000 ₽',
      '300 000 – 700 000 ₽',
      'Более 700 000 ₽',
      'Не знаю рыночные цены',
    ],
  },
  {
    id: 'gift',
    title: '8. Что бы вы хотели получить в подарок?',
    options: [
      'Аксессуар для приборов',
      'Сертификат на обслуживание',
      'Скидку на покупку',
      'Обучение',
      'Что-то из мерча',
      'Другое',
    ],
  },
];

const answers = ref(
  Object.fromEntries(QUESTIONS.map((q) => [q.id, '']))
);
const customNotes = ref({});
const telegram = ref('');
const consent = ref(false);

const isSubmitting = ref(false);
const errorMessage = ref('');
const missingQuestionId = ref('');
const showSuccessModal = ref(false);
const savedSubmission = ref(null);
const surveyClosed = ref(false);

function readCookie(name) {
  try {
    const match = document.cookie.match(new RegExp('(?:^|; )' + name + '=([^;]*)'));
    return match ? decodeURIComponent(match[1]) : null;
  } catch {
    return null;
  }
}

function writeCookie(name, value, days = 365) {
  try {
    const expires = new Date(Date.now() + days * 864e5).toUTCString();
    document.cookie = `${name}=${encodeURIComponent(value)}; expires=${expires}; path=/; SameSite=Lax`;
  } catch {
    // ignore cookie errors
  }
}

function eraseCookie(name) {
  try {
    document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/; SameSite=Lax`;
  } catch {
    // ignore cookie errors
  }
}

function clearSavedSubmission() {
  savedSubmission.value = null;
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
  eraseCookie(COOKIE_KEY);
}

function loadSavedSubmission() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.number) {
        savedSubmission.value = parsed;
        return;
      }
    }
  } catch {
    // ignore storage errors
  }
  const cookieNumber = readCookie(COOKIE_KEY);
  if (cookieNumber) {
    savedSubmission.value = {
      number: Number(cookieNumber) || cookieNumber,
      telegram: '',
      submittedAt: null,
      resetAt: null,
    };
  }
}

async function syncSurveyStatus() {
  try {
    const status = await fetchSurveyStatus();
    if (!status || status.enabled === false) {
      surveyClosed.value = true;
      return;
    }
    surveyClosed.value = false;
    if (savedSubmission.value) {
      const savedNum = Number(savedSubmission.value.number) || 0;
      const serverCount = Number(status.counter) || 0;
      const savedResetAt = savedSubmission.value.resetAt || null;
      const serverResetAt = status.reset_at || null;
      // Clear stale test state automatically if the admin reset the counter to 0.
      if ((serverResetAt && savedResetAt !== serverResetAt) || savedNum > serverCount) {
        clearSavedSubmission();
      }
    }
  } catch (err) {
    if (err?.status === 404 || err?.status === 410) {
      surveyClosed.value = true;
    }
  }
}

function persistSubmission(record) {
  savedSubmission.value = record;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(record));
  } catch {
    // ignore storage errors
  }
  writeCookie(COOKIE_KEY, String(record.number));
}

function handleKeydown(e) {
  if (e.key === 'Escape' && showSuccessModal.value) {
    showSuccessModal.value = false;
  }
}

onMounted(() => {
  window.scrollTo({ top: 0, behavior: 'smooth' });
  loadSavedSubmission();
  syncSurveyStatus();
  document.addEventListener('keydown', handleKeydown);
});

onUnmounted(() => {
  document.removeEventListener('keydown', handleKeydown);
});

async function handleSubmit() {
  errorMessage.value = '';
  missingQuestionId.value = '';

  if (surveyClosed.value) {
    errorMessage.value = 'Акция завершена. Приём анкет закрыт.';
    return;
  }

  if (savedSubmission.value?.number) {
    showSuccessModal.value = true;
    return;
  }

  const missingQuestion = QUESTIONS.find((q) => !answers.value[q.id]);
  if (missingQuestion) {
    missingQuestionId.value = missingQuestion.id;
    errorMessage.value = `Пожалуйста, ответьте на обязательный вопрос: «${missingQuestion.title}»`;
    const el = document.getElementById(`question-${missingQuestion.id}`);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return;
  }

  const tgValue = telegram.value.trim();
  if (!tgValue) {
    errorMessage.value = 'Пожалуйста, укажите ваш никнейм в Telegram.';
    return;
  }

  if (!consent.value) {
    errorMessage.value = 'Пожалуйста, подтвердите согласие на обработку персональных данных.';
    return;
  }

  const normalizedTg = tgValue.startsWith('@') ? tgValue : `@${tgValue}`;
  isSubmitting.value = true;
  try {
    const formattedAnswers = QUESTIONS.map((q) => {
      const selected = answers.value[q.id];
      const extra = selected === 'Другое' && customNotes.value[q.id]?.trim()
        ? customNotes.value[q.id].trim()
        : '';
      return {
        id: q.id,
        question: q.title,
        answer: selected,
        ...(extra ? { note: extra } : {}),
      };
    });

    const result = await submitSurvey({
      telegram: normalizedTg,
      consent: true,
      pageUrl: typeof window !== 'undefined' ? window.location.href : '',
      answers: formattedAnswers,
    });

    persistSubmission({
      number: result.participant_number,
      telegram: result.telegram || normalizedTg,
      submittedAt: result.submitted_at || new Date().toISOString(),
      resetAt: result.reset_at || null,
    });
    showSuccessModal.value = true;
  } catch (err) {
    if (err?.status === 404 || err?.status === 410) {
      surveyClosed.value = true;
    }
    errorMessage.value = err?.message || 'Не удалось отправить анкету. Попробуйте еще раз.';
  } finally {
    isSubmitting.value = false;
  }
}
</script>

<template>
  <div class="bg-[#F4F6F9] min-h-screen py-8 sm:py-12">
    <div class="max-w-3xl mx-auto px-4 sm:px-8">

      <!-- Breadcrumbs -->
      <nav class="flex items-center gap-2 text-xs text-neutral-muted mb-6">
        <router-link to="/" class="hover:text-brand transition">Главная</router-link>
        <span>/</span>
        <span class="text-neutral-dark font-medium">Анкета</span>
      </nav>

      <!-- Persistent Respondent Badge (kept after closing popup & across reloads) -->
      <div
        v-if="savedSubmission"
        class="mb-6 p-4 sm:p-5 rounded-xl bg-white border border-brand/40 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3"
      >
        <div class="flex items-start sm:items-center gap-3">
          <div class="w-10 h-10 rounded-lg bg-brand/10 text-brand flex items-center justify-center shrink-0">
            <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <div>
            <p class="text-sm font-bold text-[#0B2530]">
              Вы уже заполнили анкету — ваш порядковый номер: <span class="text-brand">№ {{ savedSubmission.number }}</span>
            </p>
            <p class="text-xs text-neutral-muted mt-0.5">
              Спасибо за участие в опросе APEKS GNSS<span v-if="savedSubmission.telegram"> · {{ savedSubmission.telegram }}</span>
            </p>
          </div>
        </div>
        <span class="inline-flex items-center justify-center px-3 py-1.5 rounded-lg bg-[#F4F6F9] border border-neutral-border text-xs font-bold text-[#0B2530] shrink-0">
          Участник № {{ savedSubmission.number }}
        </span>
      </div>

      <!-- Closed / Ended Promo State -->
      <div
        v-if="surveyClosed"
        class="bg-white rounded-xl border border-neutral-border p-6 sm:p-8 shadow-xs text-center space-y-4"
      >
        <h1 class="text-xl font-extrabold text-[#0B2530]">
          Приём анкет завершён
        </h1>
        <p class="text-sm text-neutral-muted max-w-md mx-auto">
          Акционная анкета сейчас закрыта. Благодарим всех участников за обратную связь!
        </p>
        <div class="pt-1 flex flex-wrap justify-center gap-3">
          <router-link
            to="/"
            class="px-5 h-10 inline-flex items-center justify-center rounded-lg bg-brand hover:bg-[#01556D] text-white text-sm font-semibold transition"
          >
            На главную
          </router-link>
          <router-link
            to="/catalog"
            class="px-5 h-10 inline-flex items-center justify-center rounded-lg border border-neutral-border bg-white hover:bg-[#F8FAFC] text-neutral-dark text-sm font-semibold transition"
          >
            Перейти в каталог
          </router-link>
        </div>
      </div>

      <!-- Survey Form -->
      <form v-else @submit.prevent="handleSubmit" class="space-y-4">
        <div
          v-for="q in QUESTIONS"
          :key="q.id"
          :id="`question-${q.id}`"
          :class="[
            'bg-white rounded-xl border p-5 sm:p-6 shadow-xs transition',
            missingQuestionId === q.id && !answers[q.id] ? 'border-red-400' : 'border-neutral-border'
          ]"
        >
          <p class="text-sm sm:text-base font-bold text-[#0B2530] mb-3.5">
            {{ q.title }} <span class="text-red-500">*</span>
          </p>

          <div class="space-y-2">
            <label
              v-for="option in q.options"
              :key="option"
              :class="[
                'flex items-start gap-3 p-3 rounded-lg border transition cursor-pointer text-xs sm:text-sm',
                answers[q.id] === option
                  ? 'border-brand bg-brand/5 text-[#0B2530] font-medium'
                  : 'border-neutral-border hover:border-brand/50 hover:bg-[#F8FAFC] text-neutral-dark'
              ]"
            >
              <input
                type="radio"
                :name="q.id"
                :value="option"
                v-model="answers[q.id]"
                required
                class="mt-0.5 accent-[#016C8A] cursor-pointer"
              />
              <span>{{ option }}</span>
            </label>
          </div>

          <div v-if="answers[q.id] === 'Другое'" class="mt-3">
            <input
              v-model="customNotes[q.id]"
              type="text"
              placeholder="Уточните ваш вариант (необязательно)"
              class="w-full h-10 px-3.5 rounded-lg border border-neutral-border focus:border-brand focus:outline-none text-xs sm:text-sm bg-[#F8FAFC] focus:bg-white transition"
            />
          </div>
        </div>

        <!-- Telegram Nickname -->
        <div class="bg-white rounded-xl border border-neutral-border p-5 sm:p-6 shadow-xs">
          <label for="surveyTelegram" class="block text-sm sm:text-base font-bold text-[#0B2530] mb-2">
            Ваш никнейм Telegram <span class="text-red-500">*</span>
          </label>
          <p class="text-xs text-neutral-muted mb-3">
            Укажите ваш никнейм в формате @username для обратной связи и участия в розыгрыше/подарках.
          </p>
          <input
            id="surveyTelegram"
            v-model="telegram"
            type="text"
            required
            placeholder="@username"
            class="w-full h-11 px-4 rounded-lg border border-neutral-border focus:border-brand focus:outline-none text-sm bg-[#F8FAFC] focus:bg-white transition"
          />

          <label class="flex items-start gap-2.5 mt-4 text-xs text-neutral-muted cursor-pointer">
            <input
              v-model="consent"
              type="checkbox"
              required
              class="mt-0.5 accent-[#016C8A] cursor-pointer"
            />
            <span>
              Я согласен(а) на обработку персональных данных в соответствии с
              <router-link to="/privacy" class="text-brand hover:underline font-medium">Политикой конфиденциальности</router-link>.
            </span>
          </label>
        </div>

        <div
          v-if="errorMessage"
          class="p-3.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs sm:text-sm font-medium"
        >
          {{ errorMessage }}
        </div>

        <div class="pt-2">
          <button
            type="submit"
            :disabled="isSubmitting || Boolean(savedSubmission)"
            class="w-full sm:w-auto px-8 h-12 rounded-lg bg-brand hover:bg-[#01556D] disabled:opacity-60 text-white text-sm font-semibold transition cursor-pointer shadow-xs"
          >
            {{
              isSubmitting
                ? 'Отправка анкеты...'
                : savedSubmission
                  ? `Анкета отправлена (№ ${savedSubmission.number})`
                  : 'Отправить анкету'
            }}
          </button>
        </div>
      </form>
    </div>

    <!-- Success Popup Modal -->
    <Teleport to="body">
      <div
        v-if="showSuccessModal && savedSubmission"
        class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
        @click.self="showSuccessModal = false"
      >
        <div class="relative w-full max-w-md bg-white rounded-xl border border-neutral-border shadow-2xl p-6 sm:p-8 text-center">
          <button
            type="button"
            @click="showSuccessModal = false"
            class="absolute top-3.5 right-3.5 p-1.5 rounded-lg text-neutral-muted hover:text-neutral-dark hover:bg-neutral-bg transition cursor-pointer"
            aria-label="Закрыть окно"
          >
            <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>

          <div class="w-12 h-12 rounded-full bg-brand/10 text-brand flex items-center justify-center mx-auto mb-4">
            <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
            </svg>
          </div>

          <h2 class="text-xl font-extrabold text-[#0B2530]">
            Анкета успешно отправлена!
          </h2>
          <p class="text-sm text-neutral-muted mt-2">
            Спасибо за ваши ответы. Ваш порядковый номер опрошенного пользователя:
          </p>

          <div class="my-5 py-3 px-5 rounded-lg bg-[#F4F6F9] border border-neutral-border inline-block">
            <span class="text-2xl font-extrabold text-brand">№ {{ savedSubmission.number }}</span>
          </div>

          <div>
            <button
              type="button"
              @click="showSuccessModal = false"
              class="w-full h-11 rounded-lg bg-brand hover:bg-[#01556D] text-white text-sm font-semibold transition cursor-pointer"
            >
              Понятно
            </button>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>
