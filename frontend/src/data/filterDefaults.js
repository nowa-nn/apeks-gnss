export const DEFAULT_CATEGORIES = [
  { id: 'cat-gnss', handle: 'гнсс-приёмники', name: 'ГНСС-приёмники', legacyId: 'gnss' },
  { id: 'cat-controllers', handle: 'контроллеры-и-планшеты', name: 'Контроллеры и планшеты', legacyId: 'controllers' },
  { id: 'cat-total-stations', handle: 'электронные-тахеометры', name: 'Электронные тахеометры', legacyId: 'total-stations' },
  { id: 'cat-levels', handle: 'нивелиры-и-уровни', name: 'Нивелиры и уровни', legacyId: 'levels' },
  { id: 'cat-radio', handle: 'радиосвязь', name: 'Радиосвязь', legacyId: 'radio' },
  { id: 'cat-accessories', handle: 'аксессуары', name: 'Аксессуары', legacyId: 'accessories' },
  { id: 'cat-software', handle: 'полевое-по', name: 'Полевое ПО', legacyId: 'software' },
];

export const LEGACY_CATEGORY_ALIASES = {
  gnss: 'гнсс-приёмники',
  controllers: 'контроллеры-и-планшеты',
  'total-stations': 'электронные-тахеометры',
  levels: 'нивелиры-и-уровни',
  radio: 'радиосвязь',
  accessories: 'аксессуары',
  software: 'полевое-по',
};

export const DEFAULT_CATALOG_FILTERS = {
  showPriceFilter: true,
  showManufacturerFilter: true,
  showInStockFilter: true,
  groups: [
    {
      id: 'gnss_tech',
      title: 'Технологии (для GNSS)',
      categoryHandles: ['гнсс-приёмники', 'gnss'],
      showWhenAll: false,
      matchMode: 'and',
      options: [
        { id: 'hasImu', label: 'Компенсация наклона (IMU)', shortLabel: 'IMU', combine: 'and' },
        { id: 'hasLaser', label: 'Лазерный дальномер', shortLabel: 'Лазер', combine: 'and' },
        { id: 'hasCameraAr', label: 'Камера AR', shortLabel: 'Камера AR', combine: 'and' },
        { id: 'hasCameraVr', label: 'Камера VR / фотограмметрия', shortLabel: 'Камера VR', combine: 'and' },
        { id: 'hasRadio2W', label: 'УКВ радиомодем 2 ватт', shortLabel: 'УКВ 2 Вт', combine: 'and' },
        { id: 'hasRadio5W', label: 'УКВ радиомодем 5 ватт', shortLabel: 'УКВ 5 Вт', combine: 'and' },
      ],
    },
    {
      id: 'controllers_type',
      title: 'Тип и оснащение',
      categoryHandles: ['контроллеры-и-планшеты', 'controllers'],
      showWhenAll: false,
      matchMode: 'mixed',
      options: [
        { id: 'isController', label: 'Полевой контроллер', shortLabel: 'Контроллер', combine: 'or' },
        { id: 'isTablet', label: 'Полевой планшет', shortLabel: 'Планшет', combine: 'or' },
        { id: 'hasRtkModule', label: 'RTK модуль', shortLabel: 'RTK модуль', combine: 'and' },
      ],
    },
    {
      id: 'software_purpose',
      title: 'Назначение ПО',
      categoryHandles: ['полевое-по', 'software'],
      showWhenAll: false,
      matchMode: 'or',
      options: [
        { id: 'isSwGnss', label: 'Полевое ПО для ГНСС', shortLabel: 'Полевое ПО для ГНСС', combine: 'or' },
        { id: 'isSwTacheometer', label: 'Полевое ПО для тахеометров', shortLabel: 'Полевое ПО для тахеометров', combine: 'or' },
        { id: 'isSwPostProcessing', label: 'ПО для постобработки', shortLabel: 'ПО для постобработки', combine: 'or' },
        { id: 'isSwOther', label: 'Прочее ПО', shortLabel: 'Прочее ПО', combine: 'or' },
      ],
    },
    {
      id: 'radio_type',
      title: 'Тип оборудования',
      categoryHandles: ['радиосвязь', 'radio'],
      showWhenAll: false,
      matchMode: 'or',
      options: [
        { id: 'isRadioModem', label: 'Радиомодемы', shortLabel: 'Радиомодемы', combine: 'or' },
        { id: 'isRadioAntenna', label: 'УКВ радиоантенны', shortLabel: 'УКВ радиоантенны', combine: 'or' },
        { id: 'isRadioOther', label: 'Прочие периферийные устройства', shortLabel: 'Прочие периферийные устройства', combine: 'or' },
      ],
    },
  ],
};

export function cloneDefaultFilters() {
  return JSON.parse(JSON.stringify(DEFAULT_CATALOG_FILTERS));
}

export function normalizeTextToken(val) {
  return String(val || '')
    .trim()
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/\+/g, ' ');
}

export function mergeCatalogFilters(remoteData) {
  const fallback = cloneDefaultFilters();
  if (!remoteData || typeof remoteData !== 'object') return fallback;
  return {
    showPriceFilter: remoteData.showPriceFilter !== false,
    showManufacturerFilter: remoteData.showManufacturerFilter !== false,
    showInStockFilter: remoteData.showInStockFilter !== false,
    groups: Array.isArray(remoteData.groups)
      ? remoteData.groups
          .filter((g) => g && g.id && g.title)
          .map((g) => ({
            id: String(g.id),
            title: String(g.title),
            categoryHandles: Array.isArray(g.categoryHandles) ? g.categoryHandles.map(String) : [],
            showWhenAll: Boolean(g.showWhenAll),
            matchMode: g.matchMode === 'or' || g.matchMode === 'mixed' ? g.matchMode : 'and',
            options: Array.isArray(g.options)
              ? g.options
                  .filter((o) => o && o.id && o.label)
                  .map((o) => ({
                    id: String(o.id),
                    label: String(o.label),
                    shortLabel: String(o.shortLabel || o.label),
                    combine: o.combine === 'or' ? 'or' : (g.matchMode === 'or' ? 'or' : 'and'),
                  }))
              : [],
          }))
      : fallback.groups,
  };
}

export function calcDiscountPercent(price, oldPrice, explicitPercent) {
  const p = Number(price) || 0;
  const oldP = Number(oldPrice) || 0;
  if (oldP > p && p > 0) {
    return Math.max(1, Math.min(99, Math.round(((oldP - p) / oldP) * 100)));
  }
  const exp = Number(explicitPercent) || 0;
  if (exp > 0 && exp < 100 && oldP > p) {
    return Math.round(exp);
  }
  return 0;
}
