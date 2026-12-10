// Minimal but valid DOCX generator (ZIP store + WordprocessingML).
// No external dependencies. Runs in the browser.

function escapeXml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/* ---------- ZIP (store, no compression) ---------- */

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes) {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function makeZip(files) {
  const encoder = new TextEncoder();
  const chunks = [];
  const central = [];
  let offset = 0;

  for (const file of files) {
    const nameBytes = encoder.encode(file.name);
    const dataBytes = typeof file.data === 'string' ? encoder.encode(file.data) : file.data;
    const crc = crc32(dataBytes);

    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0, true);
    local.setUint16(8, 0, true); // stored
    local.setUint16(10, 0, true);
    local.setUint16(12, 0, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, dataBytes.length, true);
    local.setUint32(22, dataBytes.length, true);
    local.setUint16(26, nameBytes.length, true);
    local.setUint16(28, 0, true);
    chunks.push(local, nameBytes, dataBytes);

    const centralHeader = new DataView(new ArrayBuffer(46));
    centralHeader.setUint32(0, 0x02014b50, true);
    centralHeader.setUint16(4, 20, true);
    centralHeader.setUint16(6, 20, true);
    centralHeader.setUint16(8, 0, true);
    centralHeader.setUint16(10, 0, true);
    centralHeader.setUint16(12, 0, true);
    centralHeader.setUint16(14, 0, true);
    centralHeader.setUint32(16, crc, true);
    centralHeader.setUint32(20, dataBytes.length, true);
    centralHeader.setUint32(24, dataBytes.length, true);
    centralHeader.setUint16(28, nameBytes.length, true);
    centralHeader.setUint16(30, 0, true);
    centralHeader.setUint16(32, 0, true);
    centralHeader.setUint16(34, 0, true);
    centralHeader.setUint16(36, 0, true);
    centralHeader.setUint32(38, 0, true);
    centralHeader.setUint32(42, offset, true);
    central.push(centralHeader, nameBytes);

    offset += 30 + nameBytes.length + dataBytes.length;
  }

  const centralStart = offset;
  let centralSize = 0;
  for (const part of central) centralSize += part.byteLength ?? part.length;

  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(4, 0, true);
  end.setUint16(6, 0, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, centralSize, true);
  end.setUint32(16, centralStart, true);
  end.setUint16(20, 0, true);

  return new Blob([...chunks, ...central, end], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
}

/* ---------- HTML -> WordprocessingML ---------- */

function inlineXml(node, props = {}) {
  if (node.nodeType === 3) {
    return `<w:r>${rPrXml(props)}<w:t xml:space="preserve">${escapeXml(node.nodeValue)}</w:t></w:r>`;
  }
  if (node.nodeType !== 1) return '';
  const tag = node.nodeName.toLowerCase();
  const style = node.style || {};
  const styledProps = {
    ...props,
    color: style.color || props.color,
    backgroundColor: style.backgroundColor || props.backgroundColor,
    fontFamily: style.fontFamily || props.fontFamily,
    fontSize: style.fontSize || props.fontSize,
    bold: props.bold || tag === 'strong' || tag === 'b' || style.fontWeight === 'bold' || Number(style.fontWeight) >= 600,
    italic: props.italic || tag === 'em' || tag === 'i' || style.fontStyle === 'italic',
    underline: props.underline || tag === 'u' || String(style.textDecoration || '').includes('underline'),
    strike: props.strike || tag === 's' || tag === 'strike' || tag === 'del' || String(style.textDecoration || '').includes('line-through')
  };
  if (node.classList?.contains('track-deletion')) styledProps.strike = true;
  if (node.classList?.contains('track-insertion')) styledProps.underline = true;
  switch (tag) {
    case 'br':
      return `<w:r>${rPrXml(styledProps)}<w:br/></w:r>`;
    case 'strong':
    case 'b':
    case 'em':
    case 'i':
    case 'u':
    case 's':
    case 'del':
    case 'strike':
    case 'code':
    case 'a':
    case 'span':
    case 'font':
    case 'mark':
      return [...node.childNodes].map((child) => inlineXml(child, { ...styledProps, ...(tag === 'code' ? { code: true } : {}), ...(tag === 'sub' ? { vertAlign: 'subscript' } : {}), ...(tag === 'sup' ? { vertAlign: 'superscript' } : {}) })).join('');
    case 'sub':
      return [...node.childNodes].map((child) => inlineXml(child, { ...styledProps, vertAlign: 'subscript' })).join('');
    case 'sup':
      return [...node.childNodes].map((child) => inlineXml(child, { ...styledProps, vertAlign: 'superscript' })).join('');
    default:
      return [...node.childNodes].map((child) => inlineXml(child, styledProps)).join('');
  }
}

function colorHex(value) {
  const raw = String(value || '').trim();
  if (/^#[0-9a-f]{6}$/i.test(raw)) return raw.slice(1).toUpperCase();
  if (/^#[0-9a-f]{3}$/i.test(raw)) return [...raw.slice(1)].map((c) => c + c).join('').toUpperCase();
  const match = raw.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/i);
  if (match) return match.slice(1, 4).map((n) => Math.max(0, Math.min(255, Number(n))).toString(16).padStart(2, '0')).join('').toUpperCase();
  return '';
}

function styleValue(style, name) { return style?.getPropertyValue?.(name) || style?.[name] || ''; }

function rPrXml(props) {
  const parts = [];
  if (props.bold) parts.push('<w:b/>');
  if (props.italic) parts.push('<w:i/>');
  if (props.underline) parts.push('<w:u w:val="single"/>');
  if (props.strike) parts.push('<w:strike/>');
  if (props.code) parts.push('<w:rFonts w:ascii="Courier New" w:hAnsi="Courier New"/><w:sz w:val="20"/>');
  if (props.vertAlign) parts.push(`<w:vertAlign w:val="${props.vertAlign}"/>`);
  const color = colorHex(props.color); if (color) parts.push(`<w:color w:val="${color}"/>`);
  const highlightColor = colorHex(props.backgroundColor); if (highlightColor) parts.push(`<w:shd w:val="clear" w:color="auto" w:fill="${highlightColor}"/>`);
  if (props.fontFamily) {
    const font = String(props.fontFamily).split(',')[0].trim().replace(/^['"]|['"]$/g, '');
    if (font) parts.push(`<w:rFonts w:ascii="${escapeXml(font)}" w:hAnsi="${escapeXml(font)}" w:cs="${escapeXml(font)}"/>`);
  }
  if (props.fontSize) {
    const fontSizeValue = String(props.fontSize); const px = parseFloat(fontSizeValue); const pt = fontSizeValue.endsWith('pt') ? px : px * 0.75;
    if (Number.isFinite(pt) && pt > 0) { const halfPoints = Math.round(pt * 2); parts.push(`<w:sz w:val="${halfPoints}"/><w:szCs w:val="${halfPoints}"/>`); }
  }
  return parts.length ? `<w:rPr>${parts.join('')}</w:rPr>` : '';
}

function paragraph(inner, pPr = '') {
  return `<w:p>${pPr}${inner}</w:p>`;
}

function cssLengthTwips(value, fallback = 0) {
  if (value == null || value === '') return fallback;
  const match = String(value).trim().match(/^(-?[\d.]+)(px|pt|in|cm|mm|em|rem)?$/);
  if (!match) return fallback;
  const number = Number(match[1]) || 0; const unit = match[2] || 'px';
  const px = unit === 'in' ? number * 96 : unit === 'cm' ? number * 37.8 : unit === 'mm' ? number * 3.78 : unit === 'pt' ? number * 4 / 3 : unit === 'em' || unit === 'rem' ? number * 16 : number;
  return Math.round(px * 15); // 1440 twips/inch ÷ 96 px/inch
}

function paragraphPropsXml(node, styleName = '', extra = '') {
  const style = node.style || {}; const parts = []; const pStyle = styleName || (node.classList?.contains('caption') ? 'Caption' : node.classList?.contains('title') ? 'Title' : node.classList?.contains('subtitle') ? 'Subtitle' : node.classList?.contains('list-paragraph') ? 'ListParagraph' : '');
  if (pStyle) parts.push(`<w:pStyle w:val="${escapeXml(pStyle)}"/>`);
  if (extra) parts.push(extra);
  const alignment = style.textAlign || node.getAttribute?.('align') || '';
  const jc = { left:'left', center:'center', right:'right', justify:'both', start:'left', end:'right' }[alignment];
  if (jc) parts.push(`<w:jc w:val="${jc}"/>`);
  const spacing = []; const before = cssLengthTwips(style.marginTop); const after = cssLengthTwips(style.marginBottom); const lineHeight = parseFloat(style.lineHeight);
  if (before) spacing.push(`w:before="${before}"`); if (after) spacing.push(`w:after="${after}"`);
  if (Number.isFinite(lineHeight) && lineHeight > 0) spacing.push(`w:line="${Math.round(lineHeight * 240)}" w:lineRule="auto"`);
  if (spacing.length) parts.push(`<w:spacing ${spacing.join(' ')}/>`);
  const indentation = []; const left = cssLengthTwips(style.marginLeft); const right = cssLengthTwips(style.marginRight); const first = cssLengthTwips(style.textIndent);
  if (left) indentation.push(`w:left="${left}"`); if (right) indentation.push(`w:right="${right}"`);
  if (first > 0) indentation.push(`w:firstLine="${first}"`); if (first < 0) indentation.push(`w:hanging="${Math.abs(first)}"`);
  if (indentation.length) parts.push(`<w:ind ${indentation.join(' ')}/>`);
  return parts.length ? `<w:pPr>${parts.join('')}</w:pPr>` : '';
}

function blockXml(node) {
  const tag = node.nodeName.toLowerCase();
  const inner = [...node.childNodes].map((child) => inlineXml(child)).join('');
  if (node.classList?.contains('page-break') || node.classList?.contains('section-break')) return '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
  if (tag === 'p' || tag === 'div' || tag === 'section' || tag === 'article' || tag === 'figure' || tag === 'figcaption') {
    if (!inner.trim() && tag !== 'figcaption') return '';
    return paragraph(inner, paragraphPropsXml(node));
  }
  if (/^h[1-6]$/.test(tag)) {
    const level = Math.min(Number(tag[1]), 6);
    return paragraph(inner, paragraphPropsXml(node, `Heading${level}`));
  }
  if (tag === 'blockquote') return paragraph(inner, paragraphPropsXml(node, 'IntenseQuote'));
  if (tag === 'pre') {
    return paragraph(escapeXml(node.textContent.replace(/\s+$/g, '')).split('\n').map((line) => `<w:r><w:t xml:space="preserve">${line}</w:t></w:r><w:r><w:br/></w:r>`).join(''), paragraphPropsXml(node, 'CodeBlock'));
  }
  if (tag === 'hr') return '<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="E5E7EB"/></w:pBdr></w:pPr></w:p>';
  if (tag === 'ul' || tag === 'ol') {
    const ordered = tag === 'ol';
    return [...node.children].filter((child) => child.nodeName.toLowerCase() === 'li').map((li) => {
      const text = [...li.childNodes].filter((child) => !/^(UL|OL)$/.test(child.nodeName)).map((child) => inlineXml(child)).join('');
      return paragraph(text, paragraphPropsXml(li, 'ListParagraph', `<w:numPr><w:ilvl w:val="0"/><w:numId w:val="${ordered ? 2 : 1}"/></w:numPr>`));
    }).join('');
  }
  if (tag === 'li') return paragraph(inner, paragraphPropsXml(node, 'ListParagraph', '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr>'));
  if (tag === 'table') return tableXml(node);
  return [...node.childNodes].map(blockXml).filter(Boolean).join('');
}

function tableXml(table) {
  const rows = [...table.querySelectorAll('tr')];
  if (!rows.length) return '';
  const cells = (tr) => [...tr.querySelectorAll('th, td')];
  const cellXml = (cell) => `<w:tc><w:tcPr><w:tcW w:w="0" w:type="auto"/></w:tcPr>${paragraph([...cell.childNodes].map((c) => inlineXml(c)).join('') || '<w:r><w:t xml:space="preserve"> </w:t></w:r>')}</w:tc>`;
  const body = rows.map((tr) => `<w:tr>${cells(tr).map(cellXml).join('')}</w:tr>`).join('');
  return `<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblBorders><w:top w:val="single" w:sz="4" w:color="CBD5E1"/><w:left w:val="single" w:sz="4" w:color="CBD5E1"/><w:bottom w:val="single" w:sz="4" w:color="CBD5E1"/><w:right w:val="single" w:sz="4" w:color="CBD5E1"/><w:insideH w:val="single" w:sz="4" w:color="CBD5E1"/><w:insideV w:val="single" w:sz="4" w:color="CBD5E1"/></w:tblBorders></w:tblPr>${body}</w:tbl>`;
}

function htmlToWordML(html) {
  let bodyNodes;
  if (typeof document !== 'undefined') {
    const doc = new DOMParser().parseFromString(String(html || ''), 'text/html');
    doc.querySelectorAll('script, style, noscript').forEach((node) => node.remove());
    bodyNodes = [...doc.body.childNodes];
  } else {
    // Fallback without DOM: split on block tags.
    bodyNodes = null;
  }
  if (bodyNodes) return bodyNodes.map(blockXml).filter(Boolean).join('');
  // Very small fallback.
  return `<w:p><w:r><w:t xml:space="preserve">${escapeXml(String(html || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim())}</w:t></w:r></w:p>`;
}

const STYLES_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:style w:type="paragraph" w:styleId="Normal"><w:name w:val="Normal"/></w:style>
  <w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:before="240" w:after="120"/></w:pPr><w:rPr><w:b/><w:sz w:val="32"/></w:rPr></w:style>
  <w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:before="200" w:after="100"/></w:pPr><w:rPr><w:b/><w:sz w:val="28"/></w:rPr></w:style>
  <w:style w:type="paragraph" w:styleId="Heading3"><w:name w:val="heading 3"/><w:basedOn w:val="Normal"/><w:rPr><w:b/><w:sz w:val="24"/></w:rPr></w:style>
  <w:style w:type="paragraph" w:styleId="Heading4"><w:name w:val="heading 4"/><w:basedOn w:val="Normal"/><w:rPr><w:b/><w:sz w:val="22"/></w:rPr></w:style>
  <w:style w:type="paragraph" w:styleId="Heading5"><w:name w:val="heading 5"/><w:basedOn w:val="Normal"/><w:rPr><w:b/></w:rPr></w:style>
  <w:style w:type="paragraph" w:styleId="Heading6"><w:name w:val="heading 6"/><w:basedOn w:val="Normal"/><w:rPr><w:b/><w:i/></w:rPr></w:style>
  <w:style w:type="paragraph" w:styleId="IntenseQuote"><w:name w:val="Intense Quote"/><w:pPr><w:ind w:left="720"/></w:pPr><w:rPr><w:i/><w:color w:val="4B5563"/></w:rPr></w:style>
  <w:style w:type="paragraph" w:styleId="CodeBlock"><w:name w:val="Code Block"/><w:pPr><w:shd w:val="clear" w:color="auto" w:fill="F3F4F6"/></w:pPr><w:rPr><w:rFonts w:ascii="Courier New" w:hAnsi="Courier New"/></w:rPr></w:style>
  <w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="240"/><w:jc w:val="center"/></w:pPr><w:rPr><w:b/><w:sz w:val="56"/></w:rPr></w:style>
  <w:style w:type="paragraph" w:styleId="Subtitle"><w:name w:val="Subtitle"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="240"/><w:jc w:val="center"/></w:pPr><w:rPr><w:i/><w:sz w:val="28"/><w:color w:val="4B5563"/></w:rPr></w:style>
  <w:style w:type="paragraph" w:styleId="Caption"><w:name w:val="Caption"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:before="120" w:after="120"/></w:pPr><w:rPr><w:i/><w:sz w:val="18"/><w:color w:val="4B5563"/></w:rPr></w:style>
  <w:style w:type="paragraph" w:styleId="ListParagraph"><w:name w:val="List Paragraph"/><w:basedOn w:val="Normal"/></w:style>
</w:styles>`;

const NUMBERING_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/><w:lvlJc w:val="left"/></w:lvl></w:abstractNum>
  <w:abstractNum w:abstractNumId="1"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/><w:lvlJc w:val="left"/></w:lvl></w:abstractNum>
  <w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>
  <w:num w:numId="2"><w:abstractNumId w:val="1"/></w:num>
</w:numbering>`;

const CONTENT_TYPES_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
  <Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/>
  <Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/>
  <Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
  <Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>
</Types>`;

const ROOT_RELS_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>
</Relationships>`;

const DOC_RELS_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/>
</Relationships>`;

const SETTINGS_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:settings xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:defaultTabStop w:val="720"/></w:settings>`;

export function htmlToDocxBlob(html, title = 'Document') {
  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <w:body>
    ${htmlToWordML(html)}
    <w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr>
  </w:body>
</w:document>`;

  const coreXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/">
  <dc:title>${escapeXml(title)}</dc:title><dc:creator>Re-EL Scribbler</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">${new Date().toISOString()}</dcterms:created>
</cp:coreProperties>`;

  const appXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Re-EL Scribbler</Application></Properties>`;

  return makeZip([
    { name: '[Content_Types].xml', data: CONTENT_TYPES_XML },
    { name: '_rels/.rels', data: ROOT_RELS_XML },
    { name: 'word/document.xml', data: documentXml },
    { name: 'word/styles.xml', data: STYLES_XML },
    { name: 'word/numbering.xml', data: NUMBERING_XML },
    { name: 'word/settings.xml', data: SETTINGS_XML },
    { name: 'word/_rels/document.xml.rels', data: DOC_RELS_XML },
    { name: 'docProps/core.xml', data: coreXml },
    { name: 'docProps/app.xml', data: appXml }
  ]);
}
