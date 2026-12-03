const SAFE_PROTOCOLS = new Set(['http:', 'https:', 'tel:', 'mailto:']);

export const RESERVED_PAGE_SLUGS = new Set([
  '',
  'catalog',
  'products',
  'product',
  'checkout',
  'checkout-full',
  'privacy',
  'offer',
  'oferta',
  'terms',
  'shop-terms.php',
  'services',
  'uslugi',
  'service',
  'instructions',
  'manuals',
  'instrukcii',
  'downloads',
  'partners',
  'partneram',
  'dealers',
  'news',
  'novosti',
  'videos',
  'video',
  'page',
  'pages',
  'page-template',
  'template',
  'custom-page',
  'assets',
  'static',
  'admin',
  'api',
  'docs',
  'index.html',
]);

const RU_TRANSLIT = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z',
  и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r',
  с: 's', т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'shch',
  ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya',
};

export function slugifyPageName(raw) {
  const cleaned = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/^\/+|\/+$/g, '');
  let transliterated = '';
  for (const ch of cleaned) {
    transliterated += Object.prototype.hasOwnProperty.call(RU_TRANSLIT, ch) ? RU_TRANSLIT[ch] : ch;
  }
  return transliterated
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^[-_]+|[-_]+$/g, '')
    .slice(0, 64);
}

export function isReservedPageSlug(slug) {
  return RESERVED_PAGE_SLUGS.has(String(slug || '').trim().toLowerCase());
}

export function sanitizeHref(raw, fallback = '/') {
  const str = String(raw || '').trim();
  if (!str) return fallback;
  const compact = str.replace(/[\u0000-\u0020]+/g, '');
  if (!compact) return fallback;

  if (compact.startsWith('#') || (compact.startsWith('/') && !compact.startsWith('//'))) {
    return str;
  }

  try {
    const parsed = new URL(compact, 'https://apeksgnss.ru');
    if (SAFE_PROTOCOLS.has(parsed.protocol)) {
      return str;
    }
  } catch {
    return fallback;
  }
  return fallback;
}

export function isExternalHref(raw) {
  const safe = sanitizeHref(raw, '');
  return /^https?:\/\//i.test(safe);
}

export function sanitizeEmbedVideoUrl(raw) {
  const str = String(raw || '').trim();
  if (!str) return '';
  try {
    const url = new URL(str);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return '';

    if (url.hostname.includes('rutube.ru')) {
      const m = url.pathname.match(/\/(?:video|play\/embed)\/([a-zA-Z0-9_-]+)/);
      if (m?.[1]) return `https://rutube.ru/play/embed/${m[1]}`;
    }

    if (url.hostname === 'youtu.be') {
      const id = url.pathname.replace(/^\/+/, '').split('/')[0];
      if (id) return `https://www.youtube.com/embed/${id}`;
    }

    if (url.hostname.includes('youtube.com')) {
      const v = url.searchParams.get('v');
      if (v) return `https://www.youtube.com/embed/${v}`;
      if (url.pathname.startsWith('/embed/')) return url.toString();
    }

    return url.toString();
  } catch {
    return '';
  }
}

const ALLOWED_HTML_TAGS = new Set(['P', 'BR', 'STRONG', 'B', 'EM', 'I', 'UL', 'OL', 'LI', 'BLOCKQUOTE', 'H3', 'H4']);

export function sanitizeRichTextHtml(raw) {
  const str = String(raw || '');
  if (!str) return '';
  if (typeof DOMParser === 'undefined') {
    return str.replace(/<[^>]*>/g, '');
  }
  const doc = new DOMParser().parseFromString(str, 'text/html');

  function cleanNode(node) {
    if (node.nodeType === 3) {
      return document.createTextNode(node.textContent || '');
    }
    if (node.nodeType !== 1) return null;

    const tag = node.tagName.toUpperCase();
    if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'IFRAME' || tag === 'SVG' || tag === 'OBJECT' || tag === 'EMBED') {
      return null;
    }

    const fragment = document.createDocumentFragment();
    for (const child of Array.from(node.childNodes)) {
      const cleaned = cleanNode(child);
      if (cleaned) fragment.appendChild(cleaned);
    }

    if (!ALLOWED_HTML_TAGS.has(tag)) {
      return fragment;
    }

    const el = document.createElement(tag.toLowerCase());
    if (tag === 'BLOCKQUOTE') {
      el.className = 'my-4 p-4 border-l-4 border-brand bg-[#F8FAFC] rounded-r-lg text-neutral-dark italic';
    } else if (tag === 'P') {
      el.className = 'mb-3 leading-relaxed';
    } else if (tag === 'UL') {
      el.className = 'list-disc pl-5 mb-3 space-y-1';
    } else if (tag === 'OL') {
      el.className = 'list-decimal pl-5 mb-3 space-y-1';
    }
    el.appendChild(fragment);
    return el;
  }

  const container = document.createElement('div');
  for (const child of Array.from(doc.body.childNodes)) {
    const cleaned = cleanNode(child);
    if (cleaned) container.appendChild(cleaned);
  }
  return container.innerHTML;
}
