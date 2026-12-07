// DOM helpers. Strings are only ever inserted as text nodes, and attribute
// values only through setAttribute, so evidence content cannot become markup.

const SVG = 'http://www.w3.org/2000/svg';

function append(node, children) {
  for (const child of children.flat(Infinity)) {
    if (child === null || child === undefined || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

function apply(node, props) {
  for (const [key, value] of Object.entries(props ?? {})) {
    if (value === null || value === undefined || value === false) continue;
    if (key === 'on') for (const [event, handler] of Object.entries(value)) node.addEventListener(event, handler);
    else if (key === 'style') for (const [name, v] of Object.entries(value)) node.style.setProperty(name, v);
    else if (key === 'href' || key === 'src') { const url = safeUrl(value); if (url) node.setAttribute(key, url); }
    else node.setAttribute(key === 'className' ? 'class' : key, value === true ? '' : String(value));
  }
  return node;
}

export const h = (tag, props, ...children) => append(apply(document.createElement(tag), props), children);
export const s = (tag, props, ...children) => append(apply(document.createElementNS(SVG, tag), props), children);
export const fill = (node, ...children) => { node.replaceChildren(); return append(node, children); };

/** Only https links and same-document fragments are rendered as links. */
export function safeUrl(value) {
  const text = String(value ?? '');
  if (text.startsWith('#')) return text;
  try {
    const url = new URL(text);
    return url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
}

export const link = (url, text) => safeUrl(url)
  ? h('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, text)
  : h('span', null, text);

const paths = {
  play: 'M7 5.5v13l11-6.5z',
  pause: 'M7 5h3.5v14H7zM13.5 5H17v14h-3.5z',
  prev: 'M6 5h2v14H6zM19 5v14L9.5 12z',
  next: 'M16 5h2v14h-2zM5 5v14l9.5-7z',
  sun: 'M12 7a5 5 0 1 0 0 10a5 5 0 0 0 0-10zM12 1.5v3M12 19.5v3M1.5 12h3M19.5 12h3M4.6 4.6l2.1 2.1M17.3 17.3l2.1 2.1M4.6 19.4l2.1-2.1M17.3 6.7l2.1-2.1',
  moon: 'M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11z',
  download: 'M12 3v12m0 0l-5-5m5 5l5-5M4 19h16',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  cross: 'M6.5 6.5l11 11M17.5 6.5l-11 11',
  minus: 'M6 12h12',
  question: 'M9.2 9a3 3 0 1 1 4.3 2.7c-.9.5-1.5 1.1-1.5 2.1v.7M12 18.2v.1',
  delta: 'M12 4.5L20 19H4z',
  copy: 'M9 9h10v10H9zM5 15V5h10',
  expand: 'M8 3H3v5M21 3h-5v5M8 21H3v-5M21 21h-5v-5',
  compress: 'M3 8h5V3M16 3h5v5M3 16h5v5M16 21h5v-5',
};

export function icon(name, label) {
  const filled = ['play', 'pause', 'prev', 'next'].includes(name);
  return s('svg', { viewBox: '0 0 24 24', 'aria-hidden': label ? null : 'true', role: label ? 'img' : null, 'aria-label': label ?? null },
    s('path', { d: paths[name], fill: filled ? 'currentColor' : 'none', stroke: filled ? 'none' : 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
}

export function brandMark() {
  return s('svg', { class: 'brand-mark', viewBox: '0 0 32 32', 'aria-hidden': 'true' },
    s('rect', { x: '1', y: '1', width: '30', height: '30', rx: '8', fill: 'var(--ink)' }),
    s('path', { d: 'M9 9v14', stroke: 'var(--paper)', 'stroke-width': '2.4', 'stroke-linecap': 'round' }),
    s('path', { d: 'M9 16c4 0 5-6 9.5-6M9 16c4 0 5 6 9.5 6', fill: 'none', stroke: 'var(--paper)', 'stroke-width': '2.4', 'stroke-linecap': 'round' }),
    s('circle', { cx: '22', cy: '10', r: '2.6', fill: 'var(--v1)' }),
    s('circle', { cx: '22', cy: '22', r: '2.6', fill: 'var(--v2)' }));
}

export const statusIcon = { passed: 'check', failed: 'cross', intended: 'delta', 'not-applicable': 'minus', 'not-tested': 'question', inconclusive: 'question' };

export function download(name, text, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const anchor = h('a', { download: name });
  anchor.setAttribute('href', url);
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function copyText(text, button) {
  try {
    await navigator.clipboard.writeText(text);
    if (button) { const previous = button.getAttribute('aria-label'); button.setAttribute('aria-label', 'Copied'); setTimeout(() => button.setAttribute('aria-label', previous), 1200); }
  } catch { /* Clipboard access can be denied for file:// pages. */ }
}

export function formatDate(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return `${date.toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' })} UTC`;
}

// Minimal Dart highlighter: comments, strings, numbers, annotations, keywords
// and capitalised type names. It tokenises one line at a time and returns
// text nodes wrapped in spans.
const keywords = new Set('abstract as assert async await base break case catch class const continue covariant default deferred do dynamic else enum export extends extension external factory false final finally for Function get hide if implements import in interface is late library mixin new null on operator part required rethrow return sealed set show static super switch sync this throw true try typedef var void when while with yield'.split(' '));
const tokenPattern = /(\/\/.*$)|('(?:[^'\\]|\\.)*'?|"(?:[^"\\]|\\.)*"?)|(@[A-Za-z_]\w*)|(\b\d[\d_.]*\b)|([A-Za-z_$][\w$]*)/g;

export function highlightDart(line) {
  const parts = [];
  let last = 0;
  for (const match of line.matchAll(tokenPattern)) {
    if (match.index > last) parts.push(line.slice(last, match.index));
    const [text, comment, string, annotation, number, word] = match;
    const cls = comment ? 't-com' : string ? 't-str' : annotation ? 't-ann' : number ? 't-num'
      : keywords.has(word) ? 't-key' : /^_?[A-Z]/.test(word) ? 't-type' : null;
    parts.push(cls ? h('span', { class: cls }, text) : text);
    last = match.index + text.length;
  }
  if (last < line.length) parts.push(line.slice(last));
  return parts;
}
