<script setup>
import { ref } from 'vue';
import { useCart, formatRub } from '../composables/useCart.js';
import { useFormValidation } from '../composables/useFormValidation.js';
import { resolveAsset } from '../utils/assets.js';
import { placeOrder } from '../lib/medusa.js';

const {
  cartItems,
  totalCount,
  totalPrice,
  clearCart
} = useCart();

const {
  onPhoneKeyDown,
  onPhoneInput,
  validatePhoneNumber
} = useFormValidation();

// Simplified Checkout Form state (3 fields: Name, Phone, Address + Cash on Delivery)
const form = ref({
  fullName: '',
  phone: '',
  address: '',
  paymentMethod: 'cash_on_delivery',
  agreeTerms: false,
  agreeOffer: false
});

const errors = ref({});
const submitError = ref('');
const isSubmitting = ref(false);
const isOrderSubmitted = ref(false);
const submittedOrderNumber = ref('');
const submittedOrderDate = ref('');
const submittedOrderData = ref(null);

function validatePhone() {
  const err = validatePhoneNumber(form.value.phone);
  if (err) errors.value.phone = err;
  else delete errors.value.phone;
  return !err;
}

function handlePhoneKeyDown(e) {
  const phoneRef = {
    get value() { return form.value.phone; },
    set value(v) { form.value.phone = v; }
  };
  onPhoneKeyDown(e, phoneRef, () => {
    if (errors.value.phone) validatePhone();
  });
}

function handlePhoneInput(e) {
  const phoneRef = {
    get value() { return form.value.phone; },
    set value(v) { form.value.phone = v; }
  };
  onPhoneInput(e, phoneRef, () => {
    if (errors.value.phone) validatePhone();
  });
}

function validateForm() {
  const errs = {};

  if (!form.value.fullName.trim()) {
    errs.fullName = 'Укажите ваше имя';
  }

  const phoneErr = validatePhoneNumber(form.value.phone);
  if (phoneErr) {
    errs.phone = phoneErr;
  }

  if (!form.value.address.trim()) {
    errs.address = 'Укажите адрес доставки';
  }

  if (!form.value.agreeTerms) {
    errs.agreeTerms = 'Необходимо согласие на обработку персональных данных';
  }

  if (!form.value.agreeOffer) {
    errs.agreeOffer = 'Необходимо согласие с условиями публичной оферты';
  }

  errors.value = errs;
  return Object.keys(errs).length === 0;
}

async function submitOrder() {
  if (isSubmitting.value) return;
  submitError.value = '';
  if (!validateForm()) {
    const firstError = Object.keys(errors.value)[0];
    const el = document.getElementById(`field-${firstError}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.focus();
    }
    return;
  }

  isSubmitting.value = true;
  let orderNumber = '';
  let dateStr = new Date().toLocaleDateString('ru-RU', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });

  try {
    const items = cartItems.value.map((item) => ({ ...item }));
    const order = await placeOrder({
      ...form.value,
      checkoutMode: 'simplified',
      deliveryType: 'manager_confirm',
      paymentLabel: 'Оплата наличными при получении',
      city: ''
    }, items);
    orderNumber = order?.display_id ? `AP-${order.display_id}` : (order?.id || '');
    if (order?.created_at) {
      dateStr = new Date(order.created_at).toLocaleDateString('ru-RU', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    }

    submittedOrderData.value = {
      orderNumber,
      dateStr,
      items: [...cartItems.value],
      totalCount: totalCount.value,
      totalPrice: totalPrice.value,
      form: { ...form.value }
    };

    submittedOrderNumber.value = orderNumber;
    submittedOrderDate.value = dateStr;
    isSubmitting.value = false;
    isOrderSubmitted.value = true;
    clearCart();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } catch (error) {
    isSubmitting.value = false;
    submitError.value = error?.message || 'Не удалось оформить заказ. Попробуйте ещё раз или свяжитесь с менеджером по телефону.';
  }
}
</script>

<template>
  <div class="bg-white min-h-[85vh] py-8 sm:py-12">
    <div class="max-w-7xl mx-auto px-4 sm:px-8">

      <!-- SUCCESS CONFIRMATION STATE -->
      <div v-if="isOrderSubmitted && submittedOrderData" class="max-w-2xl mx-auto py-4 space-y-8">
        <div class="text-center space-y-2 pb-6 border-b border-neutral-border">
          <h1 class="text-2xl sm:text-3xl font-extrabold text-neutral-dark">
            Заказ успешно оформлен!
          </h1>
          <p class="text-sm text-neutral-muted max-w-lg mx-auto">
            Номер вашего заказа: <span class="font-bold text-neutral-dark">{{ submittedOrderNumber }}</span> от {{ submittedOrderDate }}
          </p>
          <p class="text-xs sm:text-sm text-neutral-dark font-medium pt-1">
            После оформления заказа с вами свяжется менеджер отдела продаж для подтверждения заказа и уточнения деталей доставки.
          </p>
        </div>

        <!-- Order Summary Details -->
        <div class="space-y-6">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-6 text-xs">
            <div class="space-y-1.5 pb-4 border-b sm:border-b-0 sm:border-r border-neutral-border/60 sm:pr-6">
              <span class="text-neutral-muted block">Получатель:</span>
              <div class="font-bold text-neutral-dark text-sm">
                {{ submittedOrderData.form.fullName }}
              </div>
              <div class="text-neutral-muted">
                {{ submittedOrderData.form.phone }}
              </div>
            </div>

            <div class="space-y-1.5">
              <span class="text-neutral-muted block">Адрес и оплата:</span>
              <div class="text-neutral-dark font-medium">
                {{ submittedOrderData.form.address }}
              </div>
              <div class="text-brand font-semibold pt-1">
                Наличными при получении
              </div>
            </div>
          </div>

          <!-- Items Ordered List -->
          <div class="pt-4">
            <h3 class="text-xs font-bold text-neutral-dark uppercase tracking-wider mb-3">Состав заказа</h3>
            <div class="border-t border-b border-neutral-border divide-y divide-neutral-border">
              <div
                v-for="item in submittedOrderData.items"
                :key="item.title"
                class="py-3.5 flex items-center justify-between gap-4"
              >
                <div class="flex items-center gap-3">
                  <img :src="resolveAsset(item.img || 'assets/client_title_apeks_ap10.png')" :alt="item.title" class="w-12 h-12 object-contain bg-[#F4F6F9] rounded border border-neutral-border p-1">
                  <div>
                    <div class="text-xs sm:text-sm font-bold text-neutral-dark">{{ item.title }}</div>
                    <div class="text-[11px] text-neutral-muted">{{ item.qty }} шт. × {{ formatRub(item.price) }}</div>
                  </div>
                </div>
                <div class="text-right font-bold text-xs sm:text-sm text-neutral-dark">
                  {{ formatRub(item.price * item.qty) }}
                </div>
              </div>
            </div>
          </div>

          <!-- Order Total Details -->
          <div class="flex flex-col items-start pt-2 space-y-1 text-xs text-left">
            <div class="text-base sm:text-lg font-extrabold text-neutral-dark pt-1">
              Итого к оплате: {{ formatRub(submittedOrderData.totalPrice) }}
            </div>
          </div>

          <div class="pt-2">
            <router-link
              to="/catalog"
              class="inline-flex items-center justify-center px-6 py-2.5 rounded-lg bg-brand hover:bg-[#01556D] text-white text-xs font-bold transition shadow-xs"
            >
              Вернуться в каталог
            </router-link>
          </div>
        </div>
      </div>

      <!-- EMPTY CART STATE -->
      <div v-else-if="cartItems.length === 0" class="max-w-xl mx-auto py-16 text-center space-y-4">
        <div class="w-16 h-16 rounded-full bg-[#F4F6F9] text-neutral-muted flex items-center justify-center mx-auto">
          <svg class="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.6" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z"/>
          </svg>
        </div>
        <div class="space-y-1.5">
          <h2 class="text-lg font-bold text-neutral-dark">В вашей корзине пока нет товаров</h2>
          <p class="text-xs text-neutral-muted leading-relaxed">
            Для оформления заказа добавьте оборудование из каталога
          </p>
        </div>
        <router-link
          to="/catalog"
          class="inline-flex items-center justify-center px-6 py-2.5 rounded-lg bg-brand hover:bg-[#01556D] text-white text-xs font-bold transition shadow-xs"
        >
          Перейти в каталог
        </router-link>
      </div>

      <!-- ACTIVE SIMPLIFIED CHECKOUT FORM -->
      <div v-else class="space-y-10">

        <!-- Page Header -->
        <div class="space-y-1.5 pb-4 border-b border-neutral-border">
          <h1 class="text-2xl sm:text-3xl font-extrabold text-neutral-dark tracking-tight">
            Оформление заказа
          </h1>
          <p class="text-xs sm:text-sm text-neutral-muted">
            После оформления заказа с вами свяжется менеджер для подтверждения заказа и уточнения деталей доставки
          </p>
        </div>

        <!-- 2 Column Layout -->
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-10 xl:gap-16 items-start">

          <!-- LEFT COLUMN: 3 Inputs + Cash Payment + 2 Checkboxes -->
          <div class="lg:col-span-7 xl:col-span-8 space-y-10">

            <!-- SECTION 1: Контактные данные и адрес (3 поля) -->
            <section class="space-y-4">
              <h2 class="text-base font-bold text-neutral-dark">
                Данные для заказа
              </h2>

              <div class="space-y-4">
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <!-- 1. Имя -->
                  <div>
                    <label class="block text-xs font-semibold text-neutral-dark mb-1.5">
                      Имя <span class="text-brand">*</span>
                    </label>
                    <input
                      id="field-fullName"
                      v-model="form.fullName"
                      type="text"
                      placeholder="Например: Алексей"
                      :class="[
                        'w-full h-11 px-3.5 text-xs sm:text-sm bg-[#F8FAFC] hover:bg-[#EEF1F6] focus:bg-white border rounded-lg text-neutral-dark placeholder-neutral-muted focus:outline-none transition',
                        errors.fullName ? 'border-red-400 focus:border-red-500' : 'border-neutral-border focus:border-brand'
                      ]"
                    />
                    <p v-if="errors.fullName" class="text-[11px] text-red-500 mt-1">{{ errors.fullName }}</p>
                  </div>

                  <!-- 2. Номер телефона -->
                  <div>
                    <label class="block text-xs font-semibold text-neutral-dark mb-1.5">
                      Номер телефона <span class="text-brand">*</span>
                    </label>
                    <input
                      id="field-phone"
                      :value="form.phone"
                      @keydown="handlePhoneKeyDown"
                      @input="handlePhoneInput"
                      @blur="validatePhone"
                      type="tel"
                      maxlength="18"
                      placeholder="+7 (___) ___-__-__"
                      :class="[
                        'w-full h-11 px-3.5 text-xs sm:text-sm bg-[#F8FAFC] hover:bg-[#EEF1F6] focus:bg-white border rounded-lg text-neutral-dark placeholder-neutral-muted focus:outline-none transition',
                        errors.phone ? 'border-red-400 focus:border-red-500' : 'border-neutral-border focus:border-brand'
                      ]"
                    />
                    <p v-if="errors.phone" class="text-[11px] text-red-500 mt-1">{{ errors.phone }}</p>
                  </div>
                </div>

                <!-- 3. Адрес -->
                <div>
                  <label class="block text-xs font-semibold text-neutral-dark mb-1.5">
                    Адрес <span class="text-brand">*</span>
                  </label>
                  <input
                    id="field-address"
                    v-model="form.address"
                    type="text"
                    placeholder="Город, улица, дом, пункт выдачи или офис"
                    :class="[
                      'w-full h-11 px-3.5 text-xs sm:text-sm bg-[#F8FAFC] hover:bg-[#EEF1F6] focus:bg-white border rounded-lg text-neutral-dark placeholder-neutral-muted focus:outline-none transition',
                      errors.address ? 'border-red-400 focus:border-red-500' : 'border-neutral-border focus:border-brand'
                    ]"
                  />
                  <p v-if="errors.address" class="text-[11px] text-red-500 mt-1">{{ errors.address }}</p>
                </div>
              </div>
            </section>

            <!-- SECTION 2: Способ оплаты (единственный метод) -->
            <section class="space-y-4">
              <h2 class="text-base font-bold text-neutral-dark">
                Способ оплаты
              </h2>

              <div class="p-4 rounded-xl border border-brand bg-brand-light/25 ring-1 ring-brand flex flex-col justify-between">
                <div class="space-y-1">
                  <div class="flex items-center justify-between">
                    <span class="text-sm font-bold text-neutral-dark">
                      Наличными при получении
                    </span>
                    <div class="w-4 h-4 rounded-full border border-brand flex items-center justify-center shrink-0">
                      <div class="w-2 h-2 rounded-full bg-brand"></div>
                    </div>
                  </div>
                  <p class="text-xs text-neutral-muted leading-tight">
                    Оплата наличными при получении заказа. После оформления заказа с вами свяжется менеджер для подтверждения заказа и согласования доставки.
                  </p>
                </div>
              </div>

              <!-- Информационное уведомление -->
              <div class="p-4 rounded-xl border border-neutral-border bg-[#F8FAFC] text-xs text-neutral-dark leading-relaxed">
                С вами свяжется менеджер после оформления заказа для подтверждения наличия, комплектации и условий получения товара.
              </div>

              <!-- Два чекбокса согласия -->
              <div class="pt-1 space-y-2.5">
                <div>
                  <label class="flex items-center gap-2.5 cursor-pointer group">
                    <input
                      id="field-agreeTerms"
                      v-model="form.agreeTerms"
                      type="checkbox"
                      class="w-4 h-4 rounded border-neutral-300 text-brand focus:ring-brand accent-[#016C8A] hover:border-brand transition cursor-pointer shrink-0 shadow-xs"
                    />
                    <span class="text-xs text-neutral-muted group-hover:text-neutral-dark transition leading-normal">
                      Я согласен на обработку моих персональных данных в соответствии с <router-link to="/privacy" class="text-brand hover:underline font-semibold transition" @click.stop>политикой конфиденциальности</router-link>
                    </span>
                  </label>
                  <p v-if="errors.agreeTerms" class="text-[11px] text-red-500 mt-1 pl-6.5">{{ errors.agreeTerms }}</p>
                </div>

                <div>
                  <label class="flex items-center gap-2.5 cursor-pointer group">
                    <input
                      id="field-agreeOffer"
                      v-model="form.agreeOffer"
                      type="checkbox"
                      class="w-4 h-4 rounded border-neutral-300 text-brand focus:ring-brand accent-[#016C8A] hover:border-brand transition cursor-pointer shrink-0 shadow-xs"
                    />
                    <span class="text-xs text-neutral-muted group-hover:text-neutral-dark transition leading-normal">
                      Я согласен с условиями <router-link to="/offer" class="text-brand hover:underline font-semibold transition" @click.stop>публичной оферты</router-link>
                    </span>
                  </label>
                  <p v-if="errors.agreeOffer" class="text-[11px] text-red-500 mt-1 pl-6.5">{{ errors.agreeOffer }}</p>
                </div>
              </div>
            </section>

          </div>

          <!-- RIGHT COLUMN: Sticky Order Summary -->
          <div class="lg:col-span-5 xl:col-span-4 sticky top-28 space-y-6">
            <div class="border border-neutral-border rounded-2xl p-5 sm:p-6 space-y-5 bg-white shadow-xs">
              <div class="pb-3 border-b border-neutral-border/70">
                <h3 class="text-base font-bold text-neutral-dark">Ваш заказ</h3>
              </div>

              <div class="max-h-72 sm:max-h-80 overflow-y-auto custom-scrollbar space-y-3 pr-4 sm:pr-5">
                <div
                  v-for="item in cartItems"
                  :key="item.id || item.title"
                  class="flex items-center justify-between gap-3 text-xs"
                >
                  <div class="flex items-center gap-2.5 min-w-0">
                    <img
                      :src="resolveAsset(item.img || 'assets/client_title_apeks_ap10.png')"
                      :alt="item.title"
                      class="w-10 h-10 object-contain bg-[#F4F6F9] rounded border border-neutral-border p-1 shrink-0"
                    />
                    <div class="min-w-0">
                      <div class="font-bold text-neutral-dark truncate" :title="item.title">
                        {{ item.title }}
                      </div>
                      <div class="text-[11px] text-neutral-muted">
                        {{ item.qty }} шт. × {{ formatRub(item.price) }}
                      </div>
                    </div>
                  </div>
                  <div class="font-bold text-neutral-dark whitespace-nowrap text-right">
                    {{ formatRub(item.price * item.qty) }}
                  </div>
                </div>
              </div>

              <div class="pt-3 border-t border-neutral-border/70 space-y-2 text-xs">
                <div class="flex items-center justify-between text-neutral-muted">
                  <span>Стоимость оборудования:</span>
                  <span class="font-semibold text-neutral-dark">{{ formatRub(totalPrice) }}</span>
                </div>
                <div class="flex items-center justify-between text-neutral-muted">
                  <span>Оплата:</span>
                  <span class="font-semibold text-neutral-dark">Наличными при получении</span>
                </div>
              </div>

              <div class="pt-4 border-t border-neutral-border/70 flex items-baseline justify-between">
                <span class="text-sm font-bold text-neutral-dark">Итого:</span>
                <span class="text-xl sm:text-2xl font-extrabold text-neutral-dark">
                  {{ formatRub(totalPrice) }}
                </span>
              </div>

              <div v-if="submitError" class="p-3 rounded-lg bg-red-50 border border-red-200 text-red-600 text-xs font-medium">
                {{ submitError }}
              </div>

              <button
                type="button"
                @click="submitOrder"
                :disabled="isSubmitting"
                class="w-full h-12 rounded-lg bg-brand hover:bg-[#01556D] disabled:bg-neutral-muted text-white text-sm font-bold transition flex items-center justify-center gap-2 cursor-pointer shadow-xs"
              >
                <svg v-if="isSubmitting" class="animate-spin w-4 h-4 text-white" fill="none" viewBox="0 0 24 24">
                  <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                  <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
                <span>{{ isSubmitting ? 'Оформление заказа...' : 'Подтвердить заказ' }}</span>
              </button>
            </div>
          </div>

        </div>
      </div>

    </div>
  </div>
</template>
