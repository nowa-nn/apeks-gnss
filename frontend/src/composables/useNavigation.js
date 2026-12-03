import { computed } from 'vue';
import { createCmsDocument, useCmsEditor } from './useCmsEditor.js';
import { cloneDefaultNavigation, mergeNavigationWithDefaults } from '../data/navigationDefaults.js';
import { usePages } from './usePages.js';
import { sanitizeHref } from '../utils/sanitize.js';

const navDoc = createCmsDocument('navigation', cloneDefaultNavigation, mergeNavigationWithDefaults);

export function useNavigation() {
  const editor = useCmsEditor();
  const { findPageById, getPagePath } = usePages();

  const navigationItems = computed(() => navDoc.data.value.items || []);

  function resolveNavHref(entry) {
    if (!entry) return '/';
    if (entry.pageId) {
      const page = findPageById(entry.pageId);
      if (page?.slug) return getPagePath(page);
    }
    return sanitizeHref(entry.url, '/');
  }

  function addNavItem(preset = {}) {
    navDoc.data.value.items.push({
      id: `nav-${Date.now()}`,
      label: preset.label || 'Новый пункт',
      url: preset.url || '/',
      pageId: preset.pageId || '',
      children: [],
    });
  }

  function addNavChild(parentItem, preset = {}) {
    if (!parentItem) return;
    if (!Array.isArray(parentItem.children)) {
      parentItem.children = [];
    }
    parentItem.children.push({
      id: `sub-${Date.now()}`,
      label: preset.label || 'Новый подпункт',
      url: preset.url || '/',
      pageId: preset.pageId || '',
    });
  }

  return {
    ...editor,
    navigationData: navDoc.data,
    navigationItems,
    navigationMeta: navDoc.publishedMeta,
    navigationHistory: navDoc.history,
    isNavigationDirty: navDoc.isDirty,
    loadPublicNavigation: navDoc.loadPublic,
    loadAdminNavigation: navDoc.loadAdmin,
    publishNavigation: navDoc.publish,
    rollbackNavigation: navDoc.rollback,
    discardNavigation: navDoc.discard,
    resolveNavHref,
    addNavItem,
    addNavChild,
  };
}
