export const DEFAULT_PAGES = {
  items: [],
};

function normalizeBlock(block, idx) {
  const type = String(block?.type || 'text');
  const id = String(block?.id || `block-${Date.now()}-${idx}`);

  if (type === 'heading') {
    return {
      id,
      type: 'heading',
      text: String(block?.text || block?.heading || 'Заголовок раздела'),
      subtitle: String(block?.subtitle || ''),
    };
  }
  if (type === 'image') {
    return {
      id,
      type: 'image',
      src: String(block?.src || block?.image || 'assets/banner-1-2-1.webp'),
      alt: String(block?.alt || ''),
      caption: String(block?.caption || ''),
    };
  }
  if (type === 'gallery') {
    const items = Array.isArray(block?.items)
      ? block.items.map((img, i) => ({
          id: String(img?.id || `gal-${Date.now()}-${i}`),
          src: String(img?.src || ''),
          alt: String(img?.alt || ''),
          caption: String(img?.caption || ''),
        }))
      : [];
    return {
      id,
      type: 'gallery',
      heading: String(block?.heading || ''),
      items,
    };
  }
  if (type === 'downloads') {
    const files = Array.isArray(block?.files)
      ? block.files.map((f, i) => ({
          id: String(f?.id || `file-${Date.now()}-${i}`),
          name: String(f?.name || 'Файл'),
          format: String(f?.format || 'PDF'),
          size: String(f?.size || ''),
          url: String(f?.url || ''),
          filename: String(f?.filename || ''),
        }))
      : [];
    return {
      id,
      type: 'downloads',
      heading: String(block?.heading || 'Файлы для скачивания'),
      description: String(block?.description || ''),
      files,
    };
  }
  if (type === 'video') {
    return {
      id,
      type: 'video',
      heading: String(block?.heading || ''),
      title: String(block?.title || ''),
      description: String(block?.description || ''),
      poster: String(block?.poster || ''),
      videoUrl: String(block?.videoUrl || ''),
      caption: String(block?.caption || ''),
    };
  }
  return {
    id,
    type: 'text',
    heading: String(block?.heading || ''),
    content: String(block?.content || ''),
    quote: String(block?.quote || ''),
  };
}

function normalizePage(page, idx) {
  return {
    id: String(page?.id || `page-${Date.now()}-${idx}`),
    title: String(page?.title || 'Новая страница'),
    subtitle: String(page?.subtitle || ''),
    slug: String(page?.slug || `page-${idx + 1}`),
    published: page?.published !== false,
    blocks: Array.isArray(page?.blocks) ? page.blocks.filter(Boolean).map(normalizeBlock) : [],
  };
}

export function cloneDefaultPages() {
  return JSON.parse(JSON.stringify(DEFAULT_PAGES));
}

export function mergePagesWithDefaults(remoteData) {
  const base = cloneDefaultPages();
  if (!remoteData || typeof remoteData !== 'object') return base;
  if (!Array.isArray(remoteData.items)) return base;
  return {
    items: remoteData.items.filter(Boolean).map(normalizePage),
  };
}
