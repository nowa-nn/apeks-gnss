<script setup>
import CheckoutSimplifiedView from './CheckoutSimplifiedView.vue';
import CheckoutFullView from './CheckoutFullView.vue';

// Переключатель режима оформления заказа:
// true  — временный упрощённый вариант (3 поля, оплата наличными при получении)
// false — полная версия чекаута (СДЭК / Самовывоз, СБП / Наличные)
const USE_SIMPLIFIED_CHECKOUT = true;
</script>

<template>
  <CheckoutSimplifiedView v-if="USE_SIMPLIFIED_CHECKOUT" />
  <CheckoutFullView v-else />
</template>
