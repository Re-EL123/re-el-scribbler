// Shared export formatting helpers. Pure functions where possible so output is
// consistent for HTML, TXT, Markdown and (via html-to-docx-lite) DOCX.

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[c]));
}

function parseFragment(html) {
  if (typeof document === 'undefined') {
    return { body: null };
  }
  const parser = new DOMParser();
  const doc = parser.parseFromString(String(html || ''), 'text/html');
  doc.querySelectorAll('script, style, noscript').forEach((node) => node.remove());
  return doc;
}

function decodeEntities(text) {
  if (typeof document === 'undefined') {
    return text
      .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ');
  }
  const el = document.createElement('textarea');
  el.innerHTML = text;
  return el.value;
}

export function htmlToPlainText(html) {
  let source = String(html || '');
  if (!source.trim()) return '';
  // Normalize block-level tags to newlines before stripping tags.
  source = source
    .replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<\s*\/(p|div|h[1-6]|li|tr|blockquote|pre|section|article|table|ul|ol)\s*>/gi, '\n')
    .replace(/<\s*(p|div|h[1-6]|blockquote|pre|section|article|table|ul|ol)\b[^>]*>/gi, '\n')
    .replace(/<\s*li\b[^>]*>/gi, '\n• ')
    .replace(/<\s*\/(td|th)\s*>/gi, '\t')
    .replace(/<\s*td\b[^>]*>/gi, '')
    .replace(/<\s*th\b[^>]*>/gi, '')
    .replace(/<\s*\/tr\s*>/gi, '\n')
    .replace(/<\s*hr\s*\/?>/gi, '\n---\n')
    .replace(/<[^>]*>/g, '');
  return decodeEntities(source)
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function stripHtml(html) {
  return htmlToPlainText(html).replace(/\s+/g, ' ').trim();
}

/* ---------- Markdown ---------- */

function mdInline(node) {
  if (node.nodeType === 3) return node.nodeValue.replace(/\s+/g, ' ');
  if (node.nodeType !== 1) return '';
  const tag = node.nodeName.toLowerCase();
  const inner = [...node.childNodes].map(mdInline).join('');
  switch (tag) {
    case 'strong':
    case 'b':
      return `**${inner.trim()}**`;
    case 'em':
    case 'i':
      return `*${inner.trim()}*`;
    case 'u':
      return inner; // Markdown has no underline; keep text
    case 's':
    case 'del':
    case 'strike':
      return `~~${inner.trim()}~~`;
    case 'code':
      return `\`${inner.replace(/`/g, '\\`')}\``;
    case 'a': {
      const href = node.getAttribute('href') || '';
      return href ? `[${inner.trim() || href}](${href})` : inner;
    }
    case 'br':
      return '  \n';
    case 'sub':
    case 'sup':
      return inner;
    default:
      return inner;
  }
}

function mdTable(node) {
  const rows = [...node.querySelectorAll('tr')].map((tr) =>
    [...tr.querySelectorAll('th, td')].map((cell) => mdInline(cell).trim().replace(/\|/g, '\\|'))
  );
  if (!rows.length) return '';
  const width = Math.max(...rows.map((row) => row.length));
  const pad = (row) => Array.from({ length: width }, (_, i) => row[i] || '');
  const header = pad(rows[0]);
  const body = rows.slice(1).map(pad);
  const lines = [
    `| ${header.join(' | ')} |`,
    `| ${header.map(() => '---').join(' | ')} |`,
    ...body.map((row) => `| ${row.join(' | ')} |`)
  ];
  return lines.join('\n');
}

export function htmlToMarkdown(html) {
  const doc = parseFragment(html);
  const body = doc.body;
  if (!body) return htmlToPlainText(html);
  const blocks = [];

  const walk = (node, listStack = []) => {
    if (node.nodeType === 3) return;
    const tag = node.nodeName.toLowerCase();
    if (tag === 'script' || tag === 'style') return;
    if (tag === 'p' || tag === 'div') {
      const text = [...node.childNodes].map(mdInline).join('').trim();
      if (text) blocks.push(text);
      return;
    }
    if (/^h[1-6]$/.test(tag)) {
      const level = Number(tag[1]);
      const text = [...node.childNodes].map(mdInline).join('').trim();
      blocks.push(`${'#'.repeat(level)} ${text}`);
      return;
    }
    if (tag === 'blockquote') {
      const text = [...node.childNodes].map(mdInline).join('').trim();
      blocks.push(text.split('\n').map((line) => `> ${line}`).join('\n'));
      return;
    }
    if (tag === 'pre') {
      const code = node.textContent.replace(/\s+$/g, '');
      blocks.push(`\`\`\`\n${code}\n\`\`\``);
      return;
    }
    if (tag === 'hr') {
      blocks.push('---');
      return;
    }
    if (tag === 'ul' || tag === 'ol') {
      const items = [...node.children].filter((child) => child.nodeName.toLowerCase() === 'li');
      const ordered = tag === 'ol';
      const lines = items.map((li, index) => {
        const marker = ordered ? `${index + 1}.` : '-';
        return `${'  '.repeat(listStack.length)}${marker} ${[...li.childNodes].map(mdInline).join('').trim()}`;
      });
      blocks.push(lines.join('\n'));
      return;
    }
    if (tag === 'table') {
      const table = mdTable(node);
      if (table) blocks.push(table);
      return;
    }
    [...node.childNodes].forEach((child) => walk(child, listStack));
  };

  [...body.childNodes].forEach((node) => walk(node, []));
  return blocks.join('\n\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

/* ---------- Full standalone HTML ---------- */

export function buildFullHtml({
  title,
  author,
  subtitle,
  body,
  language = 'en',
  generatedAt = new Date().toISOString(),
  publisher = '',
  edition = '',
  publicationYear = null,
  isbn = ''
}) {
  const safeTitle = escapeHtml(title || 'Untitled');
  const safeAuthor = escapeHtml(author || '');
  const safeSubtitle = escapeHtml(subtitle || '');
  const safePublisher = escapeHtml(publisher || '');
  const safeEdition = escapeHtml(edition || '');
  const safeIsbn = escapeHtml(isbn || '');
  const safeYear = publicationYear ? escapeHtml(String(publicationYear)) : '';
  return `<!DOCTYPE html>
<html lang="${escapeHtml(language || 'en')}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="generator" content="Re-EL Scribbler">
  <meta name="date" content="${escapeHtml(generatedAt)}">
  ${safeAuthor ? `<meta name="author" content="${safeAuthor}">` : ''}
  ${safePublisher ? `<meta name="citation_publisher" content="${safePublisher}">` : ''}
  ${safeYear ? `<meta name="citation_publication_date" content="${safeYear}">` : ''}
  ${safeIsbn ? `<meta name="citation_isbn" content="${safeIsbn}">` : ''}
  <title>${safeTitle}</title>
  <style>
    :root { color-scheme: light; }
    body { font-family: Georgia, 'Times New Roman', serif; max-width: 42rem; margin: 2rem auto; padding: 0 1rem; line-height: 1.8; color: #111827; }
    h1, h2, h3, h4 { line-height: 1.25; color: #111827; }
    img { max-width: 100%; height: auto; page-break-inside: avoid; }
    table { border-collapse: collapse; width: 100%; margin: 1rem 0; page-break-inside: avoid; }
    th, td { border: 1px solid #cbd5e1; padding: 0.4rem 0.6rem; text-align: left; vertical-align: top; }
    th { background: #f1f5f9; }
    pre { background: #f3f4f6; padding: 0.75rem; border-radius: 6px; overflow-x: auto; white-space: pre-wrap; }
    code { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
    blockquote { border-left: 3px solid #cbd5e1; margin: 1rem 0; padding-left: 1rem; color: #4b5563; }
    hr { border: 0; border-top: 1px solid #e5e7eb; margin: 1.5rem 0; }
    .title-page { text-align: center; margin: 3rem 0; }
    .page-break { page-break-after: always; break-after: page; }
    .section-title { break-before: page; }
    @page { margin: 1in; }
    @media print { body { margin: 0; color: #000; } a { color: #000; text-decoration: none; } }
  </style>
</head>
<body>
  <section class="title-page">
    <h1>${safeTitle}</h1>
    ${safeSubtitle ? `<p><em>${safeSubtitle}</em></p>` : ''}
    ${safeAuthor ? `<p><em>by ${safeAuthor}</em></p>` : ''}
    ${safePublisher ? `<p>${safePublisher}</p>` : ''}
    ${[safeEdition, safeYear].filter(Boolean).join(' · ') ? `<p>${[safeEdition, safeYear].filter(Boolean).join(' · ')}</p>` : ''}
    ${safeIsbn ? `<p>ISBN ${safeIsbn}</p>` : ''}
  </section>
  ${body || ''}
</body>
</html>`;
}
