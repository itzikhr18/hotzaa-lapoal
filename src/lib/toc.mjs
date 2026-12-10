/**
 * Build-time table of contents for guide pages.
 *
 * Previously the TOC (<nav id="toc">) was hidden in the HTML and filled in and
 * revealed by client-side JavaScript after load, which pushed the content below
 * it down (layout shift / CLS). This builds the same list while the page is
 * rendered, so the TOC is in the HTML from the start.
 *
 * Rules mirror the old script exactly:
 *  - take the <h2> elements inside the article content (<slot />),
 *  - skip headings inside UI blocks (.not-prose),
 *  - keep an existing id, otherwise assign `section-N` (N = position among the
 *    collected headings, 1-based) and write it onto the heading,
 *  - show the TOC only when there are at least 3 headings.
 */

const VOID_ELEMENTS = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta',
  'param', 'source', 'track', 'wbr',
]);
// Raw-text elements: their content is not markup.
const RAW_TEXT_ELEMENTS = new Set(['script', 'style', 'textarea', 'title']);

const TAG_RE = /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<!DOCTYPE[^>]*>|<\/?[a-zA-Z][^>]*>/gi;

function getAttr(tagText, name) {
  const re = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, 'i');
  const m = tagText.match(re);
  if (!m) return undefined;
  return m[1] ?? m[2] ?? m[3] ?? '';
}

function decodeEntities(text) {
  return text
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(parseInt(d, 10)))
    .replace(/&nbsp;/g, '\u00a0')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function escapeHtml(text) {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeAttr(text) {
  return escapeHtml(text).replace(/"/g, '&quot;');
}

/**
 * @param {string} html rendered HTML of the article content
 * @returns {{ html: string, items: { id: string, text: string }[] }}
 */
export function buildToc(html) {
  const stack = []; // { name, notProse }
  const headings = []; // { afterTagName, tagText, id, raw }
  let current = null;
  let last = 0;
  let m;

  TAG_RE.lastIndex = 0;
  while ((m = TAG_RE.exec(html)) !== null) {
    const token = m[0];
    const tokenStart = m.index;
    const tokenEnd = TAG_RE.lastIndex;
    if (current) current.raw += html.slice(last, tokenStart);
    last = tokenEnd;
    if (token.startsWith('<!')) continue;

    const isClose = token.startsWith('</');
    const name = token.match(/^<\/?\s*([a-zA-Z][^\s/>]*)/)[1].toLowerCase();

    if (isClose) {
      if (current && name === 'h2') {
        headings.push(current);
        current = null;
      }
      for (let i = stack.length - 1; i >= 0; i--) {
        if (stack[i].name === name) {
          stack.length = i;
          break;
        }
      }
      continue;
    }

    const selfClosing = /\/>$/.test(token) || VOID_ELEMENTS.has(name);
    const cls = getAttr(token, 'class') || '';
    const notProse = cls.split(/\s+/).includes('not-prose');

    if (name === 'h2' && !selfClosing) {
      const insideNotProse = notProse || stack.some((e) => e.notProse);
      if (!insideNotProse) {
        current = { afterTagName: tokenStart + 3, tagText: token, id: getAttr(token, 'id'), raw: '' };
      }
    }

    if (!selfClosing) {
      stack.push({ name, notProse });
      if (RAW_TEXT_ELEMENTS.has(name)) {
        const closeRe = new RegExp(`</${name}\\s*>`, 'gi');
        closeRe.lastIndex = TAG_RE.lastIndex;
        const c = closeRe.exec(html);
        if (current) current.raw += html.slice(TAG_RE.lastIndex, c ? c.index : html.length);
        TAG_RE.lastIndex = c ? c.index : html.length;
        last = TAG_RE.lastIndex;
        stack.pop();
      }
    }
  }
  if (current) {
    current.raw += html.slice(last);
    headings.push(current);
  }

  const items = [];
  const inserts = []; // { at, text }
  headings.forEach((h, i) => {
    const id = h.id || `section-${i + 1}`;
    if (!h.id) {
      // add id attribute right after "<h2"
      inserts.push({ at: h.afterTagName, text: ` id="${escapeAttr(id)}"` });
    }
    const text = decodeEntities(h.raw.replace(/<[^>]*>/g, ''));
    items.push({ id, text });
  });

  let result = html;
  inserts.sort((a, b) => b.at - a.at);
  for (const ins of inserts) {
    result = result.slice(0, ins.at) + ins.text + result.slice(ins.at);
  }
  return { html: result, items: items.length >= 3 ? items : [] };
}

