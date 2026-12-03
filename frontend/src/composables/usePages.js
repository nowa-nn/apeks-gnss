import { computed } from 'vue';
import { createCmsDocument, useCmsEditor } from './useCmsEditor.js';
import { cloneDefaultPages, mergePagesWithDefaults } from '../data/pagesDefaults.js';
import { isReservedPageSlug, slugifyPageName } from '../utils/sanitize.js';

const pagesDoc = createCmsDocument('pages', cloneDefaultPages, mergePagesWithDefaults);

export function usePages() {
  const editor = useCmsEditor();
  const customPages = computed(() => pagesDoc.data.value.items || []);
  const publishedPages = computed(() =>
    customPages.value.filter((p) => p.published !== false)
  );

  function findPageBySlug(slug, includeUnpublished = false) {
    const clean = String(slug || '').trim().toLowerCase().replace(/^\/+|\/+$/g, '');
    if (!clean) return null;
    const list = includeUnpublished ? customPages.value : publishedPages.value;
    return list.find((p) => String(p.slug || '').trim().toLowerCase() === clean) || null;
  }

  function findPageById(id) {
    if (!id) return null;
    return customPages.value.find((p) => p.id === id) || null;
  }

  function makeUniqueSlug(rawSlug, excludePageId = '') {
    let base = slugifyPageName(rawSlug) || `stranitsa-${Date.now().toString().slice(-4)}`;
    if (isReservedPageSlug(base)) {
      base = `${base}-info`;
    }
    const taken = new Set(
      customPages.value
        .filter((p) => p.id !== excludePageId)
        .map((p) => String(p.slug || '').toLowerCase())
    );
    let candidate = base;
    let suffix = 2;
    while (taken.has(candidate) || isReservedPageSlug(candidate)) {
      candidate = `${base}-${suffix}`;
      suffix += 1;
    }
    return candidate;
  }

  function createPageFromTemplate({ title, slug, subtitle = '' }) {
    const finalTitle = String(title || '').trim() || 'Новая страница';
    const finalSlug = makeUniqueSlug(slug || finalTitle);
    const id = `page-${Date.now()}`;
    const page = {
      id,
      title: finalTitle,
      subtitle: String(subtitle || '').trim(),
      slug: finalSlug,
      published: true,
      blocks: [
        {
          id: `blk-${Date.now()}-1`,
          type: 'heading',
          text: finalTitle,
          subtitle: '',
        },
        {
          id: `blk-${Date.now()}-2`,
          type: 'text',
          heading: '',
          content: 'Добавьте основной текст, технические сведения или описание для этой страницы.',
          quote: '',
        },
      ],
    };
    pagesDoc.data.value.items.push(page);
    return page;
  }

  function deleteCustomPage(pageId) {
    const idx = pagesDoc.data.value.items.findIndex((p) => p.id === pageId);
    if (idx >= 0) {
      pagesDoc.data.value.items.splice(idx, 1);
    }
  }

  function getPagePath(page) {
    if (!page?.slug) return '/page-template';
    return `/${String(page.slug).replace(/^\/+/, '')}`;
  }

  return {
    ...editor,
    pagesData: pagesDoc.data,
    customPages,
    publishedPages,
    pagesMeta: pagesDoc.publishedMeta,
    pagesHistory: pagesDoc.history,
    isPagesDirty: pagesDoc.isDirty,
    isPagesLoaded: pagesDoc.isLoaded,
    isPagesLoading: pagesDoc.isLoading,
    loadPublicPages: pagesDoc.loadPublic,
    loadAdminPages: pagesDoc.loadAdmin,
    publishPages: pagesDoc.publish,
    rollbackPages: pagesDoc.rollback,
    discardPages: pagesDoc.discard,
    findPageBySlug,
    findPageById,
    makeUniqueSlug,
    createPageFromTemplate,
    deleteCustomPage,
    getPagePath,
  };
}
