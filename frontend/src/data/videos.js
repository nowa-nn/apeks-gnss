export const ALL_VIDEOS = [
  {
    id: 'vid-1',
    title: 'Оборудование APEKS',
    description: 'Обзор основных продуктов APEKS: спутниковые RTK-приёмники, контроллеры и программное обеспечение ApekSurv.',
    duration: '51 с',
    image: 'assets/video_preview_lineup.jpg',
    linkText: 'Смотреть обзор',
    videoUrl: 'https://rutube.ru/play/embed/f1a3de5425cc2af6da9d21e228d37c17',
    contactSubject: 'Видео: Оборудование APEKS',
  },
  {
    id: 'vid-2',
    title: 'APEKS AP20 AR',
    description: 'Разбивка по стрелкам на экране контроллера: визуальный вынос точек в натуру с дополненной реальностью.',
    duration: '4 мин 48 с',
    image: 'assets/video_preview_ap20ar.jpg',
    linkText: 'Смотреть демонстрацию',
    videoUrl: 'https://rutube.ru/play/embed/29d1bba39c68587ca7b19b00665dc7e2',
    contactSubject: 'Видео: APEKS AP20 AR',
  },
  {
    id: 'vid-3',
    title: 'Базовая станция APEKS MAX 5',
    description: 'Универсальный базовый ГНСС-приёмник APEKS MAX 5: обзор возможностей и работа в полевых условиях.',
    duration: '6 мин 02 с',
    image: 'https://pic.rtbcdn.ru/video/2026-11-02/6d/89/6d89194fb301df97b59444e1724aafcb.jpg',
    linkText: 'Смотреть полевой тест',
    videoUrl: 'https://rutube.ru/play/embed/5898b1feb4c2d78c67b1d4ce931bd6cd',
    contactSubject: 'Видео: Базовая станция APEKS MAX 5',
  },
  {
    id: 'vid-4',
    title: 'APEKS промо',
    description: 'Официальный промо-ролик APEKS GNSS: технологии и оборудование для геодезических задач.',
    duration: '2 мин 03 с',
    image: 'https://pic.rtbcdn.ru/video/2026-07-01/1b/1b/1b1b22df5ce712124305e7a73ad84e39.jpg',
    linkText: 'Смотреть видео',
    videoUrl: 'https://rutube.ru/play/embed/52df0f381a1027528a20936ec7e44292',
    contactSubject: 'Видео: APEKS промо',
  },
  {
    id: 'vid-5',
    title: 'ГНСС-батл 2026 в Истре от APEKS GNSS',
    description: 'Полевые испытания и сравнение ГНСС-оборудования на батле 2026 в городе Истра.',
    duration: '3 мин 17 с',
    image: 'https://pic.rtbcdn.ru/video/2026-06-30/37/79/37795c89d3b5086602342f0a96794afa.jpg',
    linkText: 'Смотреть видео',
    videoUrl: 'https://rutube.ru/play/embed/e3aeb384bb42c9c25745f2980fe460b8',
    contactSubject: 'Видео: ГНСС-батл 2026 в Истре',
  },
];

export const HOME_VIDEOS = ALL_VIDEOS.slice(0, 3);

export const DEFAULT_VIDEOS = {
  items: ALL_VIDEOS,
};

export function cloneDefaultVideos() {
  return JSON.parse(JSON.stringify(DEFAULT_VIDEOS));
}

export function mergeVideosWithDefaults(remoteData) {
  const base = cloneDefaultVideos();
  if (!remoteData || typeof remoteData !== 'object' || !Array.isArray(remoteData.items)) {
    return base;
  }
  return {
    items: remoteData.items.filter(Boolean).map((vid, idx) => ({
      id: String(vid.id || `vid-${Date.now()}-${idx}`),
      title: String(vid.title || 'Видеообзор'),
      description: String(vid.description || ''),
      duration: String(vid.duration || ''),
      image: String(vid.image || 'assets/video_preview_lineup.jpg'),
      linkText: String(vid.linkText || 'Смотреть видео'),
      videoUrl: String(vid.videoUrl || ''),
      contactSubject: String(vid.contactSubject || vid.title || 'Видео APEKS'),
    })),
  };
}
