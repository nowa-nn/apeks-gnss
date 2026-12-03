export interface FilterOptionConfig {
  id: string
  label: string
  shortLabel?: string
  combine?: "and" | "or"
}

export interface FilterGroupConfig {
  id: string
  title: string
  categoryHandles: string[]
  showWhenAll: boolean
  matchMode: "and" | "or" | "mixed"
  options: FilterOptionConfig[]
}

export interface CatalogFiltersConfig {
  showPriceFilter: boolean
  showManufacturerFilter: boolean
  showInStockFilter: boolean
  groups: FilterGroupConfig[]
}

export const DEFAULT_CATALOG_FILTERS: CatalogFiltersConfig = {
  showPriceFilter: true,
  showManufacturerFilter: true,
  showInStockFilter: true,
  groups: [
    {
      id: "gnss_tech",
      title: "Технологии (для GNSS)",
      categoryHandles: ["гнсс-приёмники", "gnss"],
      showWhenAll: false,
      matchMode: "and",
      options: [
        { id: "hasImu", label: "Компенсация наклона (IMU)", shortLabel: "IMU", combine: "and" },
        { id: "hasLaser", label: "Лазерный дальномер", shortLabel: "Лазер", combine: "and" },
        { id: "hasCameraAr", label: "Камера AR", shortLabel: "Камера AR", combine: "and" },
        { id: "hasCameraVr", label: "Камера VR / фотограмметрия", shortLabel: "Камера VR", combine: "and" },
        { id: "hasRadio2W", label: "УКВ радиомодем 2 ватт", shortLabel: "УКВ 2 Вт", combine: "and" },
        { id: "hasRadio5W", label: "УКВ радиомодем 5 ватт", shortLabel: "УКВ 5 Вт", combine: "and" },
      ],
    },
    {
      id: "controllers_type",
      title: "Тип и оснащение",
      categoryHandles: ["контроллеры-и-планшеты", "controllers"],
      showWhenAll: false,
      matchMode: "mixed",
      options: [
        { id: "isController", label: "Полевой контроллер", shortLabel: "Контроллер", combine: "or" },
        { id: "isTablet", label: "Полевой планшет", shortLabel: "Планшет", combine: "or" },
        { id: "hasRtkModule", label: "RTK модуль", shortLabel: "RTK модуль", combine: "and" },
      ],
    },
    {
      id: "software_purpose",
      title: "Назначение ПО",
      categoryHandles: ["полевое-по", "software"],
      showWhenAll: false,
      matchMode: "or",
      options: [
        { id: "isSwGnss", label: "Полевое ПО для ГНСС", shortLabel: "Полевое ПО для ГНСС", combine: "or" },
        { id: "isSwTacheometer", label: "Полевое ПО для тахеометров", shortLabel: "Полевое ПО для тахеометров", combine: "or" },
        { id: "isSwPostProcessing", label: "ПО для постобработки", shortLabel: "ПО для постобработки", combine: "or" },
        { id: "isSwOther", label: "Прочее ПО", shortLabel: "Прочее ПО", combine: "or" },
      ],
    },
    {
      id: "radio_type",
      title: "Тип оборудования",
      categoryHandles: ["радиосвязь", "radio"],
      showWhenAll: false,
      matchMode: "or",
      options: [
        { id: "isRadioModem", label: "Радиомодемы", shortLabel: "Радиомодемы", combine: "or" },
        { id: "isRadioAntenna", label: "УКВ радиоантенны", shortLabel: "УКВ радиоантенны", combine: "or" },
        { id: "isRadioOther", label: "Прочие периферийные устройства", shortLabel: "Прочие периферийные устройства", combine: "or" },
      ],
    },
  ],
}
