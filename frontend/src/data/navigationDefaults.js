export const DEFAULT_NAVIGATION = {
  items: [
    { id: 'nav-promo', label: 'Акции', url: '/', pageId: '', children: [] },
    { id: 'nav-services', label: 'Услуги', url: '/services', pageId: '', children: [] },
    { id: 'nav-instructions', label: 'Инструкции', url: '/instructions', pageId: '', children: [] },
    { id: 'nav-news', label: 'Новости', url: '/news', pageId: '', children: [] },
    { id: 'nav-partners', label: 'Партнерам', url: '/partners', pageId: '', children: [] },
    { id: 'nav-about', label: 'О компании', url: '/#about', pageId: '', children: [] },
    { id: 'nav-contacts', label: 'Контакты', url: '#contacts', pageId: '', children: [] },
  ],
};

function sanitizeNavChild(child, idx) {
  return {
    id: String(child?.id || `nav-sub-${Date.now()}-${idx}`),
    label: String(child?.label || 'Подпункт'),
    url: String(child?.url || '/'),
    pageId: String(child?.pageId || ''),
  };
}

function sanitizeNavItem(item, idx) {
  const children = Array.isArray(item?.children)
    ? item.children.filter(Boolean).map(sanitizeNavChild)
    : [];
  return {
    id: String(item?.id || `nav-item-${Date.now()}-${idx}`),
    label: String(item?.label || 'Пункт меню'),
    url: String(item?.url || ''),
    pageId: String(item?.pageId || ''),
    children,
  };
}

export function cloneDefaultNavigation() {
  return JSON.parse(JSON.stringify(DEFAULT_NAVIGATION));
}

export function mergeNavigationWithDefaults(remoteData) {
  const base = cloneDefaultNavigation();
  if (!remoteData || typeof remoteData !== 'object') return base;
  if (!Array.isArray(remoteData.items)) return base;
  return {
    items: remoteData.items.filter(Boolean).map(sanitizeNavItem),
  };
}
