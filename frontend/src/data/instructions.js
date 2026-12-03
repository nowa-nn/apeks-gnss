export const instructions = [
  {
    id: 'apeksurv-apk',
    title: 'ApekSurv Android v2.4.1',
    category: 'Полевое ПО',
    description: 'Официальное полевое программное обеспечение ApekSurv на русском языке для ОС Android. Поддержка всех моделей GNSS-приемников и тахеометров APEKS, съемки в RTK, выноса в натуру точек, линий и CAD-подложек.',
    fileType: 'APK',
    fileSize: '68 МБ',
    version: 'v2.4.1 (Android 8.0+)',
    date: 'Октябрь 2026',
    downloadUrl: 'assets/client_title_software_apeksurv_cut.png',
    fileName: 'ApekSurv_v2.4.1.apk'
  },
  {
    id: 'catalog-2026',
    title: 'Каталог оборудования 2026',
    category: 'Каталог и спецификации',
    description: 'Полный технический каталог продукции APEKS GNSS: спутниковые GNSS-приемники (AP10–AP80), смарт-тахеометры серии AM, защищенные полевые контроллеры CS3i, планшеты TS8i и внешние радиомодемы ADL35.',
    fileType: 'PDF',
    fileSize: '3,7 МБ',
    version: 'Издание 2026',
    date: 'Ноябрь 2026',
    downloadUrl: 'assets/AM02i_брошюра_RU.pdf',
    fileName: 'APEKS_Catalog_2026.pdf'
  },
  {
    id: 'antex-calibrations',
    title: 'Файлы калибровок ANTEX',
    category: 'Калибровки фазовых центров',
    description: 'Официальные данные калибровки абсолютных и относительных фазовых центров антенн APEKS (PCV/PCO) в формате ANTEX для высокоточной постобработки в Bernese, GAMIT, RTKLIB и стороннем ПО.',
    fileType: 'ZIP',
    fileSize: '1,2 МБ',
    version: 'ANTEX 1.4',
    date: 'Сентябрь 2026',
    downloadUrl: 'assets/AM02_брошюра_RU.pdf',
    fileName: 'APEKS_Antenna_ANTEX_Calibrations.zip'
  }
];

export const DEFAULT_INSTRUCTIONS = {
  items: instructions,
};

export function cloneDefaultInstructions() {
  return JSON.parse(JSON.stringify(DEFAULT_INSTRUCTIONS));
}

export function mergeInstructionsWithDefaults(remoteData) {
  const base = cloneDefaultInstructions();
  if (!remoteData || typeof remoteData !== 'object' || !Array.isArray(remoteData.items)) {
    return base;
  }
  return {
    items: remoteData.items.filter(Boolean).map((item, idx) => ({
      id: String(item.id || `inst-${Date.now()}-${idx}`),
      title: String(item.title || 'Документ'),
      category: String(item.category || 'Документация'),
      description: String(item.description || ''),
      fileType: String(item.fileType || 'PDF'),
      fileSize: String(item.fileSize || ''),
      version: String(item.version || ''),
      date: String(item.date || ''),
      downloadUrl: String(item.downloadUrl || ''),
      fileName: String(item.fileName || 'document.pdf'),
    })),
  };
}
