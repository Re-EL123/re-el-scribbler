// Expanded document features: find/replace, layout, styles, review, references,
// insertions, tracked changes, command discovery and formatting interoperability.

import { refreshIcons } from "../core/ui.js";
import { isButtonDisabled, setButtonDisabled } from "../core/button-disabled.js";

const DEFAULT_LAYOUT = {
  pageSize: "us-letter",
  customWidth: 8.5,
  customHeight: 11,
  orientation: "portrait",
  margins: { top: 1, right: 1, bottom: 1, left: 1 },
  pageColor: "#ffffff",
  pageBorder: false,
  pageBorderColor: "#111827",
  pageBorderWidth: 1,
  theme: "simple",
  watermarkText: "",
  watermarkImage: "",
  watermarkOpacity: 0.15,
  watermarkAngle: -45,
  header: "",
  footer: "",
  pageNumber: "none",
  pageNumberStart: 1,
  pageNumberFormat: "decimal",
  namedStyles: [],
  customThemes: [],
};

const PAGE_SIZES = {
  "us-letter": { name: "US Letter", width: 8.5, height: 11 },
  "us-trade": { name: "US Trade (6 × 9)", width: 6, height: 9 },
  a4: { name: "A4", width: 8.2677, height: 11.6929 },
  a5: { name: "A5", width: 5.8268, height: 8.2677 },
  custom: { name: "Custom", width: 8.5, height: 11 },
};

const THEMES = [
  {
    id: "simple",
    name: "Simple",
    pageColor: "#ffffff",
    textColor: "#111827",
    accent: "#2563eb",
    font: "Inter",
    headingFont: "Inter",
  },
  {
    id: "elegant",
    name: "Elegant",
    pageColor: "#fffdf8",
    textColor: "#1f2937",
    accent: "#7c2d12",
    font: "Garamond",
    headingFont: "Garamond",
  },
  {
    id: "modern",
    name: "Modern",
    pageColor: "#ffffff",
    textColor: "#111827",
    accent: "#0f766e",
    font: "Work Sans",
    headingFont: "Work Sans",
  },
  {
    id: "classic",
    name: "Classic",
    pageColor: "#fffdf5",
    textColor: "#1f2937",
    accent: "#374151",
    font: "Times New Roman",
    headingFont: "Times New Roman",
  },
  {
    id: "book",
    name: "Book",
    pageColor: "#fffdf5",
    textColor: "#1f2937",
    accent: "#4b5563",
    font: "Palatino Linotype",
    headingFont: "Palatino Linotype",
  },
  {
    id: "academic",
    name: "Academic",
    pageColor: "#ffffff",
    textColor: "#111827",
    accent: "#1e3a8a",
    font: "Times New Roman",
    headingFont: "Times New Roman",
  },
  {
    id: "monochrome",
    name: "Monochrome",
    pageColor: "#ffffff",
    textColor: "#111827",
    accent: "#111827",
    font: "Arial",
    headingFont: "Arial",
  },
];

const SYMBOLS = [
  "©",
  "®",
  "™",
  "§",
  "¶",
  "†",
  "‡",
  "•",
  "·",
  "…",
  "–",
  "—",
  "‘",
  "’",
  "“",
  "”",
  "′",
  "″",
  "°",
  "±",
  "×",
  "÷",
  "≤",
  "≥",
  "≠",
  "≈",
  "∞",
  "√",
  "∑",
  "∏",
  "∫",
  "∂",
  "π",
  "α",
  "β",
  "γ",
  "δ",
  "θ",
  "λ",
  "μ",
  "σ",
  "φ",
  "ω",
  "Δ",
  "Ω",
  "Ψ",
  "Φ",
  "Θ",
  "←",
  "→",
  "↑",
  "↓",
  "↔",
  "⇒",
  "⇐",
  "⇔",
  "↗",
  "↘",
  "♥",
  "★",
  "✓",
  "✕",
  "☐",
  "☑",
  "é",
  "è",
  "ê",
  "ë",
  "á",
  "à",
  "â",
  "ä",
  "í",
  "ó",
  "ú",
  "ü",
  "ñ",
  "ç",
  "ø",
  "ß",
];

const SHAPES = [
  "rect", "rounded-rect", "circle", "ellipse", "triangle", "diamond", "pentagon", "hexagon", "octagon",
  "parallelogram", "trapezoid", "star", "star-4", "star-6", "cross", "plus-shape", "frame", "chevron", "banner",
  "arrow", "left-arrow", "up-arrow", "down-arrow", "double-arrow", "line", "callout", "speech-bubble", "cloud",
  "heart", "lightning", "flow-process", "flow-decision", "flow-terminator", "flow-document", "flow-data", "cylinder", "cube",
];

const SHAPE_LABELS = {
  rect: "Rectangle", "rounded-rect": "Rounded rectangle", circle: "Circle", ellipse: "Ellipse", triangle: "Triangle",
  diamond: "Diamond", pentagon: "Pentagon", hexagon: "Hexagon", octagon: "Octagon", parallelogram: "Parallelogram",
  trapezoid: "Trapezoid", star: "5-point star", "star-4": "4-point star", "star-6": "6-point star", cross: "Cross",
  "plus-shape": "Plus", frame: "Frame", chevron: "Chevron", banner: "Banner", arrow: "Right arrow", "left-arrow": "Left arrow",
  "up-arrow": "Up arrow", "down-arrow": "Down arrow", "double-arrow": "Double arrow", line: "Line", callout: "Callout",
  "speech-bubble": "Speech bubble", cloud: "Cloud", heart: "Heart", lightning: "Lightning", "flow-process": "Flow process",
  "flow-decision": "Flow decision", "flow-terminator": "Flow terminator", "flow-document": "Flow document", "flow-data": "Flow data",
  cylinder: "Cylinder", cube: "Cube"
};

function shapeLabel(shape) { return SHAPE_LABELS[shape] || shape.replace(/-/g, " "); }

let selectedShape = "rect";

const CITATION_STYLES = ["apa", "mla", "chicago", "harvard", "ieee"];
const REVIEW_TYPES = ["insertion", "deletion", "formatting"];
const RIBBON_TABS = [
  ["file", "File", "file-text"],
  ["home", "Home", "paint-roller"],
  ["insert", "Insert", "plus"],
  ["draw", "Draw", "pen-tool"],
  ["design", "Design", "palette"],
  ["layout", "Layout", "layout-template"],
  ["references", "References", "book-open"],
  ["mailings", "Mailings", "mail"],
  ["review", "Review", "list-checks"],
  ["view", "View", "eye"],
  ["help", "Help", "circle-help"],
];

let ctx = {};
let currentLayout = structuredCloneSafe(DEFAULT_LAYOUT);
let references = [];
let comments = [];
let revisions = [];
let commandPalette = null;
let commandPaletteReturnFocus = null;
let ribbon = null;
let formatSource = null;
let formatPainterOnce = false;
let trackChanges = false;
let activeDocumentId = null;

function structuredCloneSafe(value) {
  try {
    return structuredClone(value);
  } catch {
    return JSON.parse(JSON.stringify(value));
  }
}

function escapeHtml(value) {
  return String(value ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[c],
  );
}

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function uniqueId(prefix = "id") {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}
function countWords(html) {
  return (
    String(html || "")
      .replace(/<[^>]*>/g, " ")
      .replace(/&nbsp;/g, " ")
      .trim()
      .match(/\S+/g) || []
  ).length;
}
function editor() {
  return document.getElementById("page-content");
}
function projectId() {
  return ctx.projectId;
}
function toast(message, type = "info") {
  ctx.toast?.(message, type);
}
function activeDocId() {
  return activeDocumentId || ctx.getActiveDocumentId?.() || null;
}
function currentProject() {
  return ctx.getProject?.() || {};
}
function currentUserName() {
  return (
    ctx.currentUser?.()?.display_name || ctx.currentUser?.()?.email || "You"
  );
}

function insertAtCursor(html) {
  const target = editor();
  if (!target || isEditorReadOnly()) return;
  target.focus();
  const sel = window.getSelection();
  let range;
  if (!sel || !sel.rangeCount || !target.contains(sel.anchorNode)) {
    range = document.createRange();
    range.selectNodeContents(target);
    range.collapse(false);
    sel?.removeAllRanges();
    sel?.addRange(range);
  } else range = sel.getRangeAt(0);

  const containsBlock = /<(div|p|table|figure|section|nav|h[1-6]|blockquote|pre|ul|ol|aside|hr|figcaption)\b/i.test(html);
  if (containsBlock) {
    // Chromium's insertHTML downgrades block elements inserted inside a
    // paragraph. Split/place block content at a real top-level boundary.
    if (!range.collapsed) range.deleteContents();
    let node = range.startContainer;
    if (node.nodeType === 3) node = node.parentElement;
    let block = node?.closest?.("p,h1,h2,h3,h4,h5,h6,blockquote,pre,li,div,figcaption,section,article") || null;
    const fragment = document.createRange().createContextualFragment(html);
    const insertedNodes = [...fragment.childNodes];
    if (block && !block.classList.contains("page-content")) {
      let topLevel = block;
      while (topLevel.parentNode && topLevel.parentNode !== target) topLevel = topLevel.parentNode;
      const emptyBlock = !block.textContent.trim() && !block.querySelector("img,table,svg,canvas,iframe,video,audio") && /^(<br>|&nbsp;|\s*)?$/i.test(block.innerHTML.trim());
      if (emptyBlock) block.replaceWith(fragment);
      else target.insertBefore(fragment, topLevel.nextSibling);
    } else target.append(fragment);
    const last = insertedNodes.at(-1);
    if (sel && last?.isConnected) {
      const after = document.createRange();
      after.setStartAfter(last);
      after.collapse(true);
      sel.removeAllRanges();
      sel.addRange(after);
    }
  } else {
    if (!range.collapsed) range.deleteContents();
    const fragment = document.createRange().createContextualFragment(html);
    const insertedNodes = [...fragment.childNodes];
    range.insertNode(fragment);
    const last = insertedNodes.at(-1);
    if (sel && last?.isConnected) {
      const after = document.createRange();
      after.setStartAfter(last);
      after.collapse(true);
      sel.removeAllRanges();
      sel.addRange(after);
    }
  }
  changed();
}

function changed() {
  const target = editor();
  if (!target) return;
  refreshDerivedContent({ mutate: true });
  target.dispatchEvent(new Event("input", { bubbles: true }));
  document.dispatchEvent(new Event("selectionchange"));
}

function persistLayout() {
  ctx.markUnsaved?.();
}

function safeUrl(value) {
  return String(value || "").replace(/"/g, "&quot;");
}

function currentBlock() {
  const sel = window.getSelection();
  let node = sel?.anchorNode;
  if (node?.nodeType === 3) node = node.parentElement;
  if (!node || !editor()?.contains(node))
    return editor()?.querySelector("p") || null;
  return (
    node.closest?.("p,h1,h2,h3,h4,h5,h6,blockquote,pre,li,div,figcaption") ||
    node
  );
}

function selectedImage() {
  return (
    document.querySelector(
      "#page-content img.selected, #page-content .selected img",
    ) || currentBlock()?.querySelector("img")
  );
}
function selectedTable() {
  return (
    currentBlock()?.closest?.("table") ||
    document.querySelector("#page-content table.selected") ||
    null
  );
}

function insertedContentNode() {
  const sel = window.getSelection();
  let node = sel?.anchorNode;
  if (node?.nodeType === 3) node = node.parentElement;
  return (
    node?.closest?.(
      "img,table,.media-wrapper,.document-shape,.document-chart,.equation,.document-figure",
    ) || null
  );
}

function getLayout() {
  return currentLayout;
}

function normalizeLayout(value = {}) {
  return {
    ...structuredCloneSafe(DEFAULT_LAYOUT),
    ...(value || {}),
    margins: { ...DEFAULT_LAYOUT.margins, ...((value || {}).margins || {}) },
    namedStyles: Array.isArray(value?.namedStyles) ? value.namedStyles : [],
    customThemes: Array.isArray(value?.customThemes) ? value.customThemes : [],
  };
}

function pageDimensions() {
  const size = PAGE_SIZES[currentLayout.pageSize] || PAGE_SIZES["us-letter"];
  let width =
    currentLayout.pageSize === "custom"
      ? Number(currentLayout.customWidth) || size.width
      : size.width;
  let height =
    currentLayout.pageSize === "custom"
      ? Number(currentLayout.customHeight) || size.height
      : size.height;
  if (currentLayout.orientation === "landscape")
    [width, height] = [height, width];
  return { width, height };
}

function applyLayout() {
  currentLayout = normalizeLayout(currentLayout);
  const page = document.querySelector(".page-canvas");
  if (!page) return;
  const { width, height } = pageDimensions();
  const margins = currentLayout.margins;
  page.style.width = `${width}in`;
  page.style.minHeight = `${height}in`;
  page.style.padding = `${margins.top || 0}in ${margins.right || 0}in ${margins.bottom || 0}in ${margins.left || 0}in`;
  page.style.background = currentLayout.pageColor || "#ffffff";
  page.style.border = currentLayout.pageBorder
    ? `${Number(currentLayout.pageBorderWidth) || 1}px solid ${currentLayout.pageBorderColor || "#111827"}`
    : "";
  page.classList.remove(
    ...[...THEMES, ...(currentLayout.customThemes || [])].map(
      (theme) => `document-theme-${theme.id}`,
    ),
  );
  page.classList.add(`document-theme-${currentLayout.theme || "simple"}`);

  const theme =
    [...THEMES, ...(currentLayout.customThemes || [])].find(
      (item) => item.id === currentLayout.theme,
    ) || THEMES[0];
  page.style.setProperty("--document-accent", theme.accent || "#2563eb");
  page.style.setProperty("--document-text-color", theme.textColor || "#111827");
  page.style.setProperty(
    "--document-font",
    theme.font ? `'${theme.font}', serif` : "Inter, sans-serif",
  );
  page.style.setProperty(
    "--document-heading-font",
    theme.headingFont ? `'${theme.headingFont}', serif` : "Inter, sans-serif",
  );
  page.style.color = theme.textColor || "#111827";
  page.style.fontFamily = theme.font
    ? `'${theme.font}', serif`
    : "Inter, sans-serif";

  let watermark = page.querySelector(":scope > .document-watermark");
  if (!watermark) {
    watermark = document.createElement("div");
    watermark.className = "document-watermark";
    watermark.setAttribute("aria-hidden", "true");
    page.prepend(watermark);
  }
  watermark.textContent = currentLayout.watermarkText || "";
  watermark.style.backgroundImage = currentLayout.watermarkImage
    ? `url("${safeUrl(currentLayout.watermarkImage)}")`
    : "";
  watermark.style.opacity = String(currentLayout.watermarkOpacity ?? 0.15);
  watermark.style.transform = `translate(-50%, -50%) rotate(${Number(currentLayout.watermarkAngle) || 0}deg)`;
  watermark.hidden =
    !currentLayout.watermarkText && !currentLayout.watermarkImage;

  let printHeader = page.querySelector(":scope > .document-print-header");
  if (!printHeader) {
    printHeader = document.createElement("div");
    printHeader.className = "document-print-header";
    printHeader.setAttribute("aria-hidden", "true");
    page.prepend(printHeader);
  }
  let printFooter = page.querySelector(":scope > .document-print-footer");
  if (!printFooter) {
    printFooter = document.createElement("div");
    printFooter.className = "document-print-footer";
    printFooter.setAttribute("aria-hidden", "true");
    page.append(printFooter);
  }
  const replacements = {
    "{title}": currentProject().title || "",
    "{author}": currentProject().author_name || "",
    "{date}": new Date().toLocaleDateString(),
    "{page}": "1",
    "{pages}": "1",
  };
  const replaceTokens = (value) =>
    Object.entries(replacements).reduce(
      (text, [key, replacement]) => text.split(key).join(replacement),
      value || "",
    );
  printHeader.textContent = replaceTokens(currentLayout.header);
  printFooter.textContent = replaceTokens(currentLayout.footer);
  printHeader.hidden = !currentLayout.header;
  printFooter.hidden =
    !currentLayout.footer && currentLayout.pageNumber === "none";

  let pageNumber = printFooter.querySelector(".print-page-number");
  if (!pageNumber) {
    pageNumber = document.createElement("span");
    pageNumber.className = "print-page-number";
    printFooter.append(pageNumber);
  }
  pageNumber.textContent =
    currentLayout.pageNumber === "none"
      ? ""
      : String(currentLayout.pageNumberStart || 1);
  pageNumber.dataset.pageNumberFormat =
    currentLayout.pageNumberFormat || "decimal";
  pageNumber.dataset.pageNumberStart = String(
    currentLayout.pageNumberStart || 1,
  );

  let style = document.getElementById("document-page-style");
  if (!style) {
    style = document.createElement("style");
    style.id = "document-page-style";
    document.head.append(style);
  }
  const margin = `${margins.top || 0}in ${margins.right || 0}in ${margins.bottom || 0}in ${margins.left || 0}in`;
  const numberFormat = currentLayout.pageNumberFormat || "decimal";
  const pageCounter = `counter(page${numberFormat === "decimal" ? "" : `, ${numberFormat}`})`;
  const pagesCounter = `counter(pages${numberFormat === "decimal" ? "" : `, ${numberFormat}`})`;
  const numberContent =
    currentLayout.pageNumber === "page-of-pages"
      ? `${pageCounter} " / " ${pagesCounter}`
      : pageCounter;
  const pageNumberCss =
    currentLayout.pageNumber === "none"
      ? ""
      : `@page { @bottom-${currentLayout.pageNumber.includes("right") ? "right" : currentLayout.pageNumber.includes("left") ? "left" : "center"} { content: ${numberContent}; } }`;
  style.textContent = `
    @page { size: ${width}in ${height}in; margin: ${margin}; }
    ${pageNumberCss}
    @media print {
      body { counter-reset: page ${Math.max(1, Number(currentLayout.pageNumberStart) || 1)}; }
      html, body { background: ${currentLayout.pageColor || "#ffffff"} !important; }
      .page-canvas { width: auto !important; min-height: auto !important; margin: 0 !important; padding: 0 !important; border: 0 !important; box-shadow: none !important; }
      .page-content { color: ${theme.textColor || "#111827"}; }
      .document-print-header { display: ${currentLayout.header ? "block" : "none"}; }
      .document-print-footer { display: ${currentLayout.footer || currentLayout.pageNumber !== "none" ? "block" : "none"}; }
      .document-watermark { display: ${currentLayout.watermarkText || currentLayout.watermarkImage ? "block" : "none"}; }
    }
  `;
}

function updateLayout(key, value) {
  currentLayout[key] = value;
  applyLayout();
  persistLayout();
}

function setField(id, value) {
  const el = document.getElementById(id);
  if (el) el.value = value ?? "";
}
function setChecked(id, value) {
  const el = document.getElementById(id);
  if (el) el.checked = Boolean(value);
}

function syncLayoutControls() {
  setField("page-size", currentLayout.pageSize);
  setField("page-custom-width", currentLayout.customWidth);
  setField("page-custom-height", currentLayout.customHeight);
  setField("page-orientation", currentLayout.orientation);
  setField("margin-top", currentLayout.margins.top);
  setField("margin-right", currentLayout.margins.right);
  setField("margin-bottom", currentLayout.margins.bottom);
  setField("margin-left", currentLayout.margins.left);
  setField("page-color", currentLayout.pageColor || "#ffffff");
  setChecked("page-border", currentLayout.pageBorder);
  setField("page-border-color", currentLayout.pageBorderColor || "#111827");
  setField("page-border-width", currentLayout.pageBorderWidth || 1);
  setField("document-theme", currentLayout.theme);
  setField("watermark-text", currentLayout.watermarkText);
  setField("watermark-image", currentLayout.watermarkImage);
  setField("watermark-opacity", currentLayout.watermarkOpacity);
  setField("watermark-angle", currentLayout.watermarkAngle);
  setField("header-text", currentLayout.header);
  setField("footer-text", currentLayout.footer);
  setField("page-number", currentLayout.pageNumber);
  setField("page-number-start", currentLayout.pageNumberStart);
  setField("page-number-format", currentLayout.pageNumberFormat);
  renderNamedStyles();
  renderThemes();
  // Mirror the original Page inspector as well as the full Layout ribbon.
  setField("inspector-page-size", currentLayout.pageSize);
  for (const side of ["top", "right", "bottom", "left"]) {
    setField(`inspector-margin-${side}`, Math.round((Number(currentLayout.margins[side]) || 0) * 72));
  }
  setChecked("inspector-orientation-portrait", currentLayout.orientation !== "landscape");
  setChecked("inspector-orientation-landscape", currentLayout.orientation === "landscape");
}

function addMargin(name, value) {
  currentLayout.margins[name] = Math.max(0, Number(value) || 0);
  applyLayout();
  persistLayout();
}

function insertBreak(type = "page") {
  if (type === "page")
    insertAtCursor(
      '<div class="page-break" data-page-break><br></div><p><br></p>',
    );
  else if (type === "continuous")
    insertAtCursor(
      '<div class="section-break section-continuous" data-section-break data-break="continuous"><br></div>',
    );
  else if (type === "odd-page")
    insertAtCursor(
      '<div class="section-break section-odd-page" data-section-break data-break="odd-page"><br></div>',
    );
  else if (type === "even-page")
    insertAtCursor(
      '<div class="section-break section-even-page" data-section-break data-break="even-page"><br></div>',
    );
  else
    insertAtCursor(
      '<div class="section-break section-next-page" data-section-break data-break="next-page"><br></div><p><br></p>',
    );
}

function insertSection() {
  const id = uniqueId("section");
  insertAtCursor(
    `<section class="document-section" data-document-section id="${id}"><p><br></p></section>`,
  );
}

function sanitizeCapture(style, keys) {
  return Object.fromEntries(
    keys.filter((key) => style[key]).map((key) => [key, style[key]]),
  );
}

function captureFormatting() {
  if (isEditorReadOnly()) return;
  const block = currentBlock();
  const inlineTarget = document.activeElement; // selection is checked independently
  const sel = window.getSelection();
  let node = sel?.anchorNode;
  if (node?.nodeType === 3) node = node.parentElement;
  const source = node?.closest?.("span,strong,b,em,i,u,s,code,a,font") || block;
  const computed = source ? getComputedStyle(source) : null;
  const keys = [
    "color",
    "backgroundColor",
    "fontFamily",
    "fontSize",
    "fontWeight",
    "fontStyle",
    "textDecoration",
    "letterSpacing",
    "textTransform",
  ];
  formatSource = {
    tag: block?.tagName?.toLowerCase() || "p",
    inline: source ? sanitizeCapture(source.style || {}, keys) : {},
    computed: computed ? sanitizeCapture(computed, keys) : {},
    blockStyle: block
      ? sanitizeCapture(block.style || {}, [
          "textAlign",
          "lineHeight",
          "marginTop",
          "marginBottom",
          "marginLeft",
          "marginRight",
          "textIndent",
          "paddingLeft",
        ])
      : {},
    className: source?.className || "",
  };
  void inlineTarget;
  toast("Formatting captured. Select a destination.", "success");
}

function applyCapturedFormatting() {
  if (isEditorReadOnly()) return;
  const sel = window.getSelection();
  if (!formatSource || !sel?.rangeCount || sel.isCollapsed) {
    toast("Select a destination first.", "warning");
    return;
  }
  const range = sel.getRangeAt(0);
  const wrapper = document.createElement("span");
  Object.assign(wrapper.style, formatSource.inline);
  if (!Object.keys(formatSource.inline).length)
    Object.assign(wrapper.style, formatSource.computed);
  const contents = range.extractContents();
  wrapper.append(contents);
  range.insertNode(wrapper);
  const block = currentBlock();
  if (block) Object.assign(block.style, formatSource.blockStyle || {});
  changed();
  if (!formatPainterOnce) formatSource = null;
}

function pasteClipboard(mode = "text-only") {
  return pasteClipboardMode(mode);
}
async function pasteClipboardMode(mode = "text-only") {
  if (isEditorReadOnly()) return;
  try {
    let html = "";
    let text = "";
    if (navigator.clipboard?.read && mode !== "text-only") {
      const items = await navigator.clipboard.read();
      for (const item of items) {
        if (item.types.includes("text/html"))
          html = await (await item.getType("text/html")).text();
        if (item.types.includes("text/plain"))
          text = await (await item.getType("text/plain")).text();
      }
    } else if (navigator.clipboard?.readText)
      text = await navigator.clipboard.readText();
    if (mode === "text-only")
      insertAtCursor(escapeHtml(text).replace(/\n/g, "<br>"));
    else if (mode === "merge-formatting")
      insertAtCursor(
        stripMergeFormatting(html || escapeHtml(text).replace(/\n/g, "<br>")),
      );
    else if (mode === "match-destination")
      insertAtCursor(
        stripMergeFormatting(
          html || escapeHtml(text).replace(/\n/g, "<br>"),
          true,
        ),
      );
    else insertAtCursor(html || escapeHtml(text).replace(/\n/g, "<br>"));
  } catch (err) {
    if (err?.name === "NotAllowedError" || err?.name === "SecurityError") { clipboardPermissionDenied = true; clipboardPermissionState = "denied"; renderRibbonState(); }
    toast(err.message || "Clipboard access was blocked by your browser.", "error");
  }
}

function stripMergeFormatting(html, matchDestination = false) {
  const doc = new DOMParser().parseFromString(String(html || ""), "text/html");
  doc
    .querySelectorAll("script,style,iframe,object,embed,link,meta")
    .forEach((node) => node.remove());
  doc.querySelectorAll("*").forEach((node) => {
    [...node.attributes].forEach((attr) => {
      if (
        attr.name.startsWith("on") ||
        attr.name === "class" ||
        attr.name === "id"
      )
        node.removeAttribute(attr.name);
      if (attr.name === "style" && matchDestination)
        node.removeAttribute(attr.name);
      if (attr.name === "href" && /^\s*javascript:/i.test(attr.value))
        node.removeAttribute(attr.name);
    });
  });
  if (matchDestination)
    doc.querySelectorAll("[style],font").forEach((node) => {
      node.removeAttribute?.("style");
    });
  return doc.body.innerHTML;
}

function copySelection(action = "copy") {
  if (action === "cut" && isEditorReadOnly()) return false;
  if (!hasSelection()) return false;
  return Boolean(document.execCommand(action));
}
function insertSymbol(symbol) {
  insertAtCursor(escapeHtml(symbol));
}

function renderLatex(latex) {
  let value = escapeHtml(latex || "");
  const greek = {
    alpha: "α",
    beta: "β",
    gamma: "γ",
    delta: "δ",
    theta: "θ",
    lambda: "λ",
    mu: "μ",
    pi: "π",
    sigma: "σ",
    phi: "φ",
    omega: "ω",
    Delta: "Δ",
    Omega: "Ω",
    Psi: "Ψ",
    Phi: "Φ",
    Theta: "Θ",
    sum: "∑",
    int: "∫",
    infty: "∞",
  };
  Object.entries(greek).forEach(([name, symbol]) => {
    value = value.replace(new RegExp(`\\\\${name}\\b`, "g"), symbol);
  });
  value = value.replace(
    /\\frac\{([^{}]+)\}\{([^{}]+)\}/g,
    '<span class="equation-frac"><span>$1</span><span>$2</span></span>',
  );
  value = value.replace(
    /\\sqrt\{([^{}]+)\}/g,
    '<span class="equation-sqrt">√<span>$1</span></span>',
  );
  value = value.replace(
    /\\sqrt\[([^\]]+)\]\{([^{}]+)\}/g,
    '<span class="equation-sqrt"><sup>$1</sup><span>$2</span></span>',
  );
  value = value
    .replace(/\^\{([^{}]+)\}/g, "<sup>$1</sup>")
    .replace(/\^([a-zA-Z0-9])/g, "<sup>$1</sup>");
  value = value
    .replace(/_\{([^{}]+)\}/g, "<sub>$1</sub>")
    .replace(/_([a-zA-Z0-9])/g, "<sub>$1</sub>");
  value = value.replace(/\\(times|cdot)\b/g, (_, op) =>
    op === "times" ? "×" : "·",
  );
  value = value
    .replace(/\\(le|leq)\b/g, "≤")
    .replace(/\\(ge|geq)\b/g, "≥")
    .replace(/\\ne\b/g, "≠");
  return value;
}

function insertEquation(latex, display = true, numbered = false) {
  const id = uniqueId("equation");
  const rendered = renderLatex(latex);
  const caption = numbered
    ? `<span class="equation-caption generated-caption" data-caption-type="equation" data-caption-title="${escapeHtml(latex)}"><span class="caption-label">Equation</span></span>`
    : "";
  if (display)
    insertAtCursor(
      `<div class="equation equation-display" data-equation data-latex="${escapeHtml(latex)}" id="${id}" role="math" aria-label="${escapeHtml(latex)}">${rendered}</div>${caption}`,
    );
  else
    insertAtCursor(
      `<span class="equation equation-inline" data-equation data-latex="${escapeHtml(latex)}" role="math" aria-label="${escapeHtml(latex)}">${rendered}</span>`,
    );
}

function shapeSvg(shape, fill = "#38bdf8", stroke = "#0f172a", strokeWidth = 4, fillEnabled = true) {
  const f = fillEnabled ? escapeHtml(fill) : "none";
  const s = escapeHtml(stroke);
  const sw = Math.max(0, Number(strokeWidth) || 0);
  const shapes = {
    rect: `<rect x="5" y="15" width="110" height="90" fill="${f}" stroke="${s}" stroke-width="${sw}"/>`,
    "rounded-rect": `<rect x="5" y="15" width="110" height="90" rx="18" fill="${f}" stroke="${s}" stroke-width="${sw}"/>`,
    circle: `<circle cx="60" cy="60" r="50" fill="${f}" stroke="${s}" stroke-width="${sw}"/>`,
    ellipse: `<ellipse cx="60" cy="60" rx="52" ry="42" fill="${f}" stroke="${s}" stroke-width="${sw}"/>`,
    triangle: `<polygon points="60,8 112,108 8,108" fill="${f}" stroke="${s}" stroke-width="${sw}"/>`,
    diamond: `<polygon points="60,5 115,60 60,115 5,60" fill="${f}" stroke="${s}" stroke-width="${sw}"/>`,
    pentagon: `<polygon points="60,5 113,43 93,110 27,110 7,43" fill="${f}" stroke="${s}" stroke-width="${sw}"/>`,
    hexagon: `<polygon points="32,10 88,10 112,60 88,110 32,110 8,60" fill="${f}" stroke="${s}" stroke-width="${sw}"/>`,
    octagon: `<polygon points="40,5 80,5 112,37 112,83 80,115 40,115 8,83 8,37" fill="${f}" stroke="${s}" stroke-width="${sw}"/>`,
    parallelogram: `<polygon points="32,20 112,20 88,100 8,100" fill="${f}" stroke="${s}" stroke-width="${sw}"/>`,
    trapezoid: `<polygon points="32,20 88,20 112,100 8,100" fill="${f}" stroke="${s}" stroke-width="${sw}"/>`,
    star: `<polygon points="60,5 74,43 115,43 82,68 94,108 60,84 26,108 38,68 5,43 46,43" fill="${f}" stroke="${s}" stroke-width="${sw}"/>`,
    "star-4": `<polygon points="60,5 70,48 115,60 70,72 60,115 50,72 5,60 50,48" fill="${f}" stroke="${s}" stroke-width="${sw}"/>`,
    "star-6": `<polygon points="60,5 73,32 103,32 79,49 88,78 60,61 32,78 41,49 17,32 47,32" fill="${f}" stroke="${s}" stroke-width="${sw}"/>`,
    cross: `<path d="M42 5h36v37h37v36H78v37H42V78H5V42h37z" fill="${f}" stroke="${s}" stroke-width="${sw}"/>`,
    "plus-shape": `<path d="M42 5h36v37h37v36H78v37H42V78H5V42h37z" fill="${f}" stroke="${s}" stroke-width="${sw}"/>`,
    frame: `<path d="M5 5h110v110H5zm20 20v70h70V25z" fill="${f}" fill-rule="evenodd" stroke="${s}" stroke-width="${sw}"/>`,
    chevron: `<polygon points="8,8 76,8 112,60 76,112 8,112 44,60" fill="${f}" stroke="${s}" stroke-width="${sw}"/>`,
    banner: `<polygon points="5,20 90,20 112,60 90,100 5,100 20,60" fill="${f}" stroke="${s}" stroke-width="${sw}"/>`,
    arrow: `<path d="M5 45h72V20l38 40-38 40V75H5z" fill="${f}" stroke="${s}" stroke-width="${sw}"/>`,
    "left-arrow": `<path d="M115 45H43V20L5 60l38 40V75h72z" fill="${f}" stroke="${s}" stroke-width="${sw}"/>`,
    "up-arrow": `<path d="M45 115V43H20L60 5l40 38H75v72z" fill="${f}" stroke="${s}" stroke-width="${sw}"/>`,
    "down-arrow": `<path d="M45 5v72H20l40 38 40-38H75V5z" fill="${f}" stroke="${s}" stroke-width="${sw}"/>`,
    "double-arrow": `<path d="M30 45H90V20l30 40-30 40V75H30v25L0 60l30-40z" fill="${f}" stroke="${s}" stroke-width="${sw}"/>`,
    line: `<line x1="8" y1="60" x2="112" y2="60" stroke="${s}" stroke-width="${Math.max(1, sw)}" stroke-linecap="round"/>`,
    callout: `<path d="M8 8h104v72H42l-24 28v-28H8z" fill="${f}" stroke="${s}" stroke-width="${sw}"/>`,
    "speech-bubble": `<path d="M10 12h100v66H48l-24 24v-24H10z" fill="${f}" stroke="${s}" stroke-width="${sw}"/>`,
    cloud: `<path d="M30 95a25 25 0 0 1-3-49A32 32 0 0 1 86 28a25 25 0 0 1 25 29 23 23 0 0 1-14 38z" fill="${f}" stroke="${s}" stroke-width="${sw}"/>`,
    heart: `<path d="M60 104S8 72 8 36a25 25 0 0 1 52-10A25 25 0 0 1 112 36c0 36-52 68-52 68z" fill="${f}" stroke="${s}" stroke-width="${sw}"/>`,
    lightning: `<polygon points="68,5 25,63 51,63 43,115 95,51 67,51 82,5" fill="${f}" stroke="${s}" stroke-width="${sw}"/>`,
    "flow-process": `<rect x="8" y="28" width="104" height="64" rx="3" fill="${f}" stroke="${s}" stroke-width="${sw}"/>`,
    "flow-decision": `<polygon points="60,5 115,60 60,115 5,60" fill="${f}" stroke="${s}" stroke-width="${sw}"/>`,
    "flow-terminator": `<rect x="8" y="30" width="104" height="60" rx="30" fill="${f}" stroke="${s}" stroke-width="${sw}"/>`,
    "flow-document": `<path d="M8 20h104v66c-28 14-48-14-76 0-12 6-20 6-28 4z" fill="${f}" stroke="${s}" stroke-width="${sw}"/>`,
    "flow-data": `<polygon points="24,25 112,25 96,95 8,95" fill="${f}" stroke="${s}" stroke-width="${sw}"/>`,
    cylinder: `<path d="M8 20v72c0 10 24 18 52 18s52-8 52-18V20" fill="${f}" stroke="${s}" stroke-width="${sw}"/><ellipse cx="60" cy="20" rx="52" ry="15" fill="${f}" stroke="${s}" stroke-width="${sw}"/>`,
    cube: `<path d="M30 30l30-20 30 20v50l-30 20-30-20z" fill="${f}" stroke="${s}" stroke-width="${sw}"/><path d="M30 30l30 20 30-20M60 50v50" fill="none" stroke="${s}" stroke-width="${sw}"/>`
  };
  return `<svg viewBox="0 0 120 120" width="120" height="120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${shapes[shape] || shapes.rect}</svg>`;
}

function insertShape(shape = "rect", fill = "#38bdf8", stroke = "#0f172a", options = {}) {
  const safeShape = SHAPES.includes(shape) ? shape : "rect";
  const strokeWidth = Math.max(0, Math.min(24, Number(options.strokeWidth ?? 4) || 0));
  const width = Math.max(8, Math.min(1600, Number(options.width ?? 120) || 120));
  const height = Math.max(8, Math.min(1600, Number(options.height ?? 120) || 120));
  const rotation = Number(options.rotation ?? 0) || 0;
  const opacity = Math.max(0, Math.min(100, Number(options.opacity ?? 100)));
  const fillEnabled = options.fillEnabled ?? true;
  const shadow = options.shadow === "drop" ? "drop-shadow(0 8px 10px rgba(15,23,42,.28))" : options.shadow === "3d" ? "drop-shadow(5px 5px 0 rgba(15,23,42,.22))" : "";
  const label = shapeLabel(safeShape);
  const style = `width:${width}px;height:${height}px;opacity:${opacity / 100};transform:rotate(${rotation}deg);${shadow ? `filter:${shadow};` : ""}`;
  insertAtCursor(
    `<span class="document-shape document-shape-${escapeHtml(safeShape)}" data-shape="${escapeHtml(safeShape)}" data-fill="${escapeHtml(fill)}" data-stroke="${escapeHtml(stroke)}" data-stroke-width="${strokeWidth}" data-fill-enabled="${fillEnabled}" style="${escapeHtml(style)}" role="img" aria-label="${escapeHtml(label)}">${shapeSvg(safeShape, fill, stroke, strokeWidth, fillEnabled)}</span>`,
  );
}

function chartData(raw) {
  const lines = String(raw || "")
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);
  const rows = lines.map((line, index) => {
    const parts = line.includes(",") ? line.split(",") : line.split("\t");
    const label = (parts[0] || `Item ${index + 1}`).trim();
    const value =
      Number(String(parts[1] ?? parts[0] ?? 0).replace(/[^0-9.-]/g, "")) || 0;
    return { label, value };
  });
  return rows.length
    ? rows
    : [
        { label: "A", value: 3 },
        { label: "B", value: 7 },
        { label: "C", value: 5 },
      ];
}

function renderChartSvg(type = "column", rawData = "", title = "Chart") {
  const data = chartData(rawData);
  const width = 640;
  const height = 360;
  const max = Math.max(1, ...data.map((item) => Math.abs(item.value)));
  const palette = [
    "#2563eb",
    "#f59e0b",
    "#10b981",
    "#ef4444",
    "#8b5cf6",
    "#06b6d4",
    "#ec4899",
    "#64748b",
  ];
  const safeTitle = escapeHtml(title);
  let body = "";
  if (type === "pie" || type === "doughnut") {
    const total = Math.max(
      1,
      data.reduce((sum, item) => sum + Math.max(0, item.value), 0),
    );
    let angle = 0;
    body = data
      .map((item, i) => {
        const slice = (Math.max(0, item.value) / total) * Math.PI * 2;
        const x1 = 140 + Math.cos(angle) * 90;
        const y1 = 140 + Math.sin(angle) * 90;
        angle += slice;
        const x2 = 140 + Math.cos(angle) * 90;
        const y2 = 140 + Math.sin(angle) * 90;
        const large = slice > Math.PI ? 1 : 0;
        return `<path d="M140 140 L${x1.toFixed(2)} ${y1.toFixed(2)} A90 90 0 ${large} 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z" fill="${palette[i % palette.length]}"/>`;
      })
      .join("");
    if (type === "doughnut")
      body += '<circle cx="140" cy="140" r="46" fill="white"/>';
    body += data
      .map(
        (item, i) =>
          `<rect x="310" y="${55 + i * 24}" width="12" height="12" fill="${palette[i % palette.length]}"/><text x="328" y="${66 + i * 24}" font-size="12">${escapeHtml(item.label)} ${item.value}</text>`,
      )
      .join("");
  } else if (type === "scatter") {
    body = `<line x1="55" y1="290" x2="590" y2="290" stroke="#64748b"/><line x1="55" y1="290" x2="55" y2="35" stroke="#64748b"/>`;
    body += data
      .map(
        (item, i) =>
          `<circle cx="${55 + (i + 1) * (500 / (data.length + 1))}" cy="${290 - (item.value / max) * 235}" r="6" fill="${palette[0]}"/>`,
      )
      .join("");
  } else {
    const chartW = 500;
    const chartH = 235;
    const gap = 8;
    const barW = Math.max(8, chartW / data.length - gap);
    const base = 290;
    const points = data.map(
      (item, i) =>
        `${55 + i * (chartW / data.length) + barW / 2},${base - (item.value / max) * chartH}`,
    );
    body += `<line x1="55" y1="${base}" x2="585" y2="${base}" stroke="#64748b"/><line x1="55" y1="35" x2="55" y2="${base}" stroke="#64748b"/>`;
    if (type === "line" || type === "area") {
      const d = `M${points.join(" L")}`;
      body +=
        type === "area"
          ? `<path d="${d} L585,${base} L55,${base} Z" fill="${palette[0]}33" stroke="${palette[0]}"/>`
          : `<polyline points="${points.join(" ")}" fill="none" stroke="${palette[0]}" stroke-width="4"/>`;
    } else
      body += data
        .map(
          (item, i) =>
            `<rect x="${55 + i * (chartW / data.length) + gap / 2}" y="${base - (item.value / max) * chartH}" width="${barW}" height="${(item.value / max) * chartH}" fill="${palette[i % palette.length]}"/>`,
        )
        .join("");
    body += data
      .map(
        (item, i) =>
          `<text x="${55 + i * (chartW / data.length) + barW / 2}" y="315" text-anchor="middle" font-size="11">${escapeHtml(item.label.slice(0, 14))}</text><text x="${55 + i * (chartW / data.length) + barW / 2}" y="${base - (item.value / max) * chartH - 5}" text-anchor="middle" font-size="10">${item.value}</text>`,
      )
      .join("");
  }
  return `<svg viewBox="0 0 ${width} ${height}" width="100%" height="320" role="img" aria-label="${safeTitle}"><title>${safeTitle}</title><text x="55" y="24" font-size="16" font-weight="700">${safeTitle}</text>${body}</svg>`;
}

function insertChart(type, rawData, title) {
  const id = uniqueId("chart");
  insertAtCursor(
    `<figure class="document-chart document-figure" data-chart-type="${escapeHtml(type)}" data-chart-data="${escapeHtml(rawData)}" data-chart-title="${escapeHtml(title)}" id="${id}">${renderChartSvg(type, rawData, title)}</figure>`,
  );
}

function refreshCharts() {
  document
    .querySelectorAll("#page-content .document-chart")
    .forEach((chart) => {
      const caption = chart
        .querySelector(".figure-caption,.generated-caption")
        ?.cloneNode(true);
      chart.innerHTML = renderChartSvg(
        chart.dataset.chartType || "column",
        chart.dataset.chartData || "",
        chart.dataset.chartTitle || "Chart",
      );
      if (caption) chart.append(caption);
    });
}

function renderNotesPanel() {
  /* notes are rendered in refreshNotes */
}

function noteTypeLabel(type) {
  return type === "endnote" ? "Endnotes" : "Footnotes";
}

function refreshNotes(type = "footnote") {
  const target = editor();
  if (!target) return;
  const prefix = type === "endnote" ? "en" : "fn";
  const refs = [
    ...target.querySelectorAll(`.note-ref[data-note-type="${type}"]`),
  ];
  let list = target.querySelector(`.document-notes[data-notes="${type}"]`);
  const oldContents = new Map(
    [...(list?.querySelectorAll(".note") || [])].map((note) => [
      note.dataset.noteId,
      note.querySelector(".note-text")?.textContent || "",
    ]),
  );
  list?.remove();
  if (!refs.length) return;
  list = document.createElement("section");
  list.className = `document-notes document-${type}s`;
  list.dataset.notes = type;
  list.innerHTML = `<h2>${noteTypeLabel(type)}</h2><ol></ol>`;
  const ol = list.querySelector("ol");
  refs.forEach((ref, index) => {
    const n = index + 1;
    const noteId = `${prefix}-${n}`;
    const refId = `${prefix}ref-${n}`;
    const content =
      oldContents.get(ref.dataset.noteId) ||
      oldContents.get(noteId) ||
      ref.dataset.noteContent ||
      ref.querySelector("a")?.title ||
      "";
    ref.dataset.noteId = noteId;
    ref.id = refId;
    const anchor = ref.querySelector("a") || document.createElement("a");
    anchor.href = `#${noteId}`;
    anchor.textContent = String(n);
    anchor.removeAttribute("title");
    if (!anchor.parentNode) ref.append(anchor);
    ref.innerHTML = `<a href="#${noteId}">${n}</a>`;
    ref.id = refId;
    const li = document.createElement("li");
    li.className = "note";
    li.id = noteId;
    li.dataset.noteId = noteId;
    li.innerHTML = `<span class="note-text">${escapeHtml(content)}</span> <a class="note-back" href="#${refId}" aria-label="Back to reference">↩</a>`;
    ol.append(li);
  });
  target.append(list);
}

function insertNote(type, content) {
  const id = uniqueId(type === "endnote" ? "endnote" : "footnote");
  insertAtCursor(
    `<span class="note-ref" data-note-type="${type === "endnote" ? "endnote" : "footnote"}" data-note-id="${id}" data-note-content="${escapeHtml(content)}"><a href="#${id}">1</a></span>`,
  );
  refreshNotes(type === "endnote" ? "endnote" : "footnote");
  changed();
}

function refreshCaptions() {
  const target = editor();
  if (!target) return;
  const types = ["figure", "table", "equation"];
  types.forEach((type) => {
    const captions = [
      ...target.querySelectorAll(
        `.${type}-caption, .generated-caption[data-caption-type="${type}"]`,
      ),
    ].filter(
      (caption) =>
        caption.dataset.captionType === type ||
        caption.classList.contains(`${type}-caption`),
    );
    captions.forEach((caption, index) => {
      let title = caption.dataset.captionTitle;
      if (title == null)
        title =
          caption.querySelector(".caption-text")?.textContent ||
          caption.textContent
            .replace(/^(Figure|Table|Equation)\s+\d+[:.\- ]*/i, "")
            .trim();
      title = title || "";
      caption.dataset.captionTitle = title;
      caption.dataset.captionType = type;
      caption.dataset.refId =
        caption.id || caption.dataset.refId || uniqueId(type);
      caption.id = caption.dataset.refId;
      const prefix =
        type === "figure" ? "Figure" : type === "table" ? "Table" : "Equation";
      caption.innerHTML = `<strong class="caption-label">${prefix} ${index + 1}</strong> <span class="caption-text">${escapeHtml(title)}</span>`;
    });
  });
}

function insertCaption(type = "figure", title = "Caption") {
  const id = uniqueId(type);
  const captionTag = type === "figure" ? "figcaption" : "p";
  const safeType =
    type === "table" ? "table" : type === "equation" ? "equation" : "figure";
  const markup = `<${captionTag} class="${safeType}-caption generated-caption" data-caption-type="${safeType}" data-caption-title="${escapeHtml(title)}" id="${id}"><strong class="caption-label">${safeType} 1</strong> <span class="caption-text">${escapeHtml(title)}</span></${captionTag}>`;
  const selected = insertedContentNode();
  let wrapper =
    selected?.closest?.(
      ".media-wrapper.image-wrapper,.document-chart,.document-figure",
    ) || null;
  if (type === "table")
    wrapper =
      selected?.closest?.("table")?.closest?.(".media-wrapper") ||
      selected?.closest?.("table") ||
      null;
  if (wrapper?.tagName === "TABLE") {
    const p = document.createElement("p");
    p.className = "table-caption generated-caption";
    p.dataset.captionType = "table";
    p.dataset.captionTitle = title;
    p.id = id;
    p.textContent = title;
    wrapper.parentNode?.insertBefore(p, wrapper);
  } else if (wrapper) {
    const node = document.createElement(captionTag);
    node.outerHTML = markup;
    wrapper.append(document.createRange().createContextualFragment(markup));
  } else insertAtCursor(markup);
  refreshCaptions();
  changed();
}

function crossReferenceTargets() {
  refreshCaptions();
  refreshNotes("footnote");
  refreshNotes("endnote");
  const target = editor();
  if (!target) return [];
  const blocks = [...target.querySelectorAll("h1,h2,h3,h4,h5,h6")]
    .filter((node) => !node.closest(".generated-toc"))
    .map((node, i) => {
      node.id ||= uniqueId("heading");
      return {
        id: node.id,
        label: `${"—".repeat(0)}${node.textContent.trim() || `Heading ${i + 1}`}`,
        type: "heading",
      };
    });
  const captions = [...target.querySelectorAll(".generated-caption[id]")].map(
    (node) => ({
      id: node.id,
      label: node.textContent.trim(),
      type: node.dataset.captionType || "caption",
    }),
  );
  const bookmarks = [...target.querySelectorAll(".bookmark[id]")].map(
    (node) => ({
      id: node.id,
      label: node.dataset.bookmark || node.id,
      type: "bookmark",
    }),
  );
  const notes = [...target.querySelectorAll(".note[id]")].map((node) => ({
    id: node.id,
    label: node.textContent.trim().slice(0, 60),
    type: "note",
  }));
  return [...blocks, ...captions, ...bookmarks, ...notes];
}

function insertCrossReference(targetId, label = "") {
  const target = crossReferenceTargets().find((item) => item.id === targetId);
  if (!target) return;
  insertAtCursor(
    `<a class="cross-reference" href="#${escapeHtml(target.id)}" data-ref-target="${escapeHtml(target.id)}">${escapeHtml(label || target.label)}</a>`,
  );
}
function insertBookmark(name) {
  const id = uniqueId("bookmark");
  insertAtCursor(
    `<span class="bookmark" id="${id}" data-bookmark="${escapeHtml(name || id)}">${escapeHtml(name || "Bookmark")}</span>`,
  );
}

function refreshToc() {
  const target = editor();
  if (!target) return;
  const headings = [...target.querySelectorAll("h1,h2,h3,h4,h5,h6")].filter(
    (node) => !node.closest(".generated-toc,.document-notes"),
  );
  let toc = target.querySelector(".generated-toc");
  if (!toc) return;
  headings.forEach((heading, index) => {
    heading.id ||= uniqueId("section");
    void index;
  });
  const levels = headings.map((heading) => Number(heading.tagName[1]) || 1);
  const baseLevel = Math.min(...levels, 1);
  toc.innerHTML = `<h2>Contents</h2><ol>${headings.map((heading) => `<li class="toc-level-${(Number(heading.tagName[1]) || 1) - baseLevel + 1}"><a href="#${heading.id}">${escapeHtml(heading.textContent.trim())}</a></li>`).join("")}</ol>`;
}

function insertToc() {
  const sel = window.getSelection();
  let node = sel?.anchorNode;
  if (node?.nodeType === 3) node = node.parentElement;
  const existing = editor()?.querySelector(".generated-toc");
  if (existing) {
    refreshToc();
    return;
  }
  insertAtCursor(
    '<nav class="generated-toc" data-toc><h2>Contents</h2><ol></ol></nav><p><br></p>',
  );
  refreshToc();
  changed();
  void node;
}

function insertTableOfFigures(type = "figure") {
  const items = [...(editor()?.querySelectorAll(`.${type}-caption`) || [])];
  const html = `<nav class="generated-table-of-figures" data-tof-type="${type}"><h2>${type === "table" ? "Tables" : type === "equation" ? "Equations" : "Figures"}</h2><ol>${items.map((item) => `<li><a href="#${item.id}">${escapeHtml(item.textContent)}</a></li>`).join("")}</ol></nav>`;
  insertAtCursor(html);
  changed();
}

function insertIndexEntry(term) {
  insertAtCursor(
    `<span class="index-entry" data-index="${escapeHtml(term)}">${escapeHtml(term)}</span>`,
  );
}
function insertIndex() {
  const terms = [
    ...new Set(
      [...(editor()?.querySelectorAll(".index-entry") || [])]
        .map((node) => node.dataset.index || node.textContent.trim())
        .filter(Boolean),
    ),
  ].sort((a, b) => a.localeCompare(b));
  insertAtCursor(
    `<nav class="generated-index"><h2>Index</h2><ol>${terms.map((term) => `<li>${escapeHtml(term)}</li>`).join("")}</ol></nav>`,
  );
  changed();
}

function authorsText(authors) {
  if (Array.isArray(authors)) return authors.join(", ");
  return String(authors || "Unknown author");
}
function referenceAuthors(ref) {
  return authorsText(ref.authors || ref.metadata?.authors || []);
}
function citationLabel(ref, index, style = "apa") {
  const authors = referenceAuthors(ref);
  const year = ref.publication_year || ref.metadata?.year || "n.d.";
  const title = ref.title || "Untitled";
  const publisher = ref.publisher || "";
  if (style === "ieee")
    return `[${index + 1}] ${authors}, “${title},”${publisher ? ` ${publisher},` : ""} ${year}.`;
  if (style === "mla")
    return `${authors}. <em>${escapeHtml(title)}</em>. ${publisher ? `${escapeHtml(publisher)}, ` : ""}${year}.`;
  if (style === "chicago")
    return `${authors}. <em>${escapeHtml(title)}</em>. ${publisher ? `${escapeHtml(publisher)}, ` : ""}${year}.`;
  if (style === "harvard")
    return `${authors} (${year}) <em>${escapeHtml(title)}</em>. ${publisher ? `${escapeHtml(publisher)}.` : ""}`;
  return `${authors} (${year}). <em>${escapeHtml(title)}</em>.${publisher ? ` ${escapeHtml(publisher)}.` : ""}`;
}

function insertCitation(refId) {
  const index = references.findIndex((ref) => ref.id === refId);
  if (index < 0) return;
  insertAtCursor(
    `<a class="citation-ref" href="#reference-${refId}" data-reference-id="${escapeHtml(refId)}" id="${uniqueId("cite")}">[${index + 1}]</a>`,
  );
}
function insertBibliography() {
  const style =
    document.getElementById("citation-style")?.value ||
    references[0]?.citation_style ||
    "apa";
  const body = references
    .map(
      (ref, i) =>
        `<li id="reference-${escapeHtml(ref.id)}">${citationLabel(ref, i, style)}</li>`,
    )
    .join("");
  insertAtCursor(
    `<section class="bibliography generated-bibliography" data-bibliography><h2>Bibliography</h2><ol>${body}</ol></section><p><br></p>`,
  );
  changed();
}

function renderReferences() {
  const host = document.getElementById("reference-list");
  if (!host) return;
  host.innerHTML = references.length
    ? references
        .map(
          (ref) =>
            `<article class="reference-card" data-reference-id="${escapeHtml(ref.id)}"><strong>${escapeHtml(ref.title)}</strong><small>${escapeHtml(referenceAuthors(ref))} · ${escapeHtml(ref.publication_year || "n.d.")}</small><div class="reference-actions"><button type="button" data-ref-action="insert" data-id="${escapeHtml(ref.id)}">Cite</button><button type="button" data-ref-action="delete" data-id="${escapeHtml(ref.id)}">Delete</button></div></article>`,
        )
        .join("")
    : '<p class="inspector-hint">No references yet.</p>';
  renderRibbonState();
}

async function loadReferences() {
  if (!projectId()) return;
  try {
    const data = await ctx.api(`/projects/${projectId()}/references`);
    references = data.references || [];
    renderReferences();
  } catch (err) {
    toast(err.message || "Could not load references", "error");
  }
}
async function addReference() {
  const title = document.getElementById("reference-title")?.value.trim();
  if (!title) {
    toast("A reference title is required.", "warning");
    return;
  }
  const authors = (document.getElementById("reference-authors")?.value || "")
    .split(/[;,]/)
    .map((x) => x.trim())
    .filter(Boolean);
  const yearValue = document.getElementById("reference-year")?.value;
  const publisher = document
    .getElementById("reference-publisher")
    ?.value.trim();
  const body = {
    title,
    authors,
    publication_year: yearValue ? Number(yearValue) : null,
    publisher,
    citation_style: document.getElementById("citation-style")?.value || "apa",
    metadata: {
      type: document.getElementById("reference-type")?.value || "book",
    },
  };
  try {
    await ctx.api(`/projects/${projectId()}/references`, {
      method: "POST",
      body,
    });
    [
      "reference-title",
      "reference-authors",
      "reference-year",
      "reference-publisher",
    ].forEach((id) => setField(id, ""));
    await loadReferences();
    toast("Reference added.", "success");
  } catch (err) {
    toast(err.message, "error");
  }
}
async function deleteReference(id) {
  try {
    await ctx.api(`/projects/${projectId()}/references`, {
      method: "DELETE",
      params: { id },
    });
    await loadReferences();
  } catch (err) {
    toast(err.message, "error");
  }
}

function commentAnchorFor(id, quote = "") {
  return `<span class="comment-anchor" data-comment-id="${id}" title="${escapeHtml(quote)}"></span>`;
}
function selectedHtml() {
  const sel = window.getSelection();
  if (!sel?.rangeCount || sel.isCollapsed) return "";
  const frag = sel.getRangeAt(0).cloneContents();
  const host = document.createElement("div");
  host.append(frag);
  return host.innerHTML;
}
function insertCommentAnchor(id, quote) {
  const target = editor();
  if (!target) return;
  target.focus();
  const sel = window.getSelection();
  if (!sel?.rangeCount || !target.contains(sel.anchorNode)) return;
  const range = sel.getRangeAt(0);
  const anchor = document.createElement("span");
  anchor.className = "comment-anchor";
  anchor.dataset.commentId = id;
  anchor.title = quote;
  if (range.collapsed) {
    anchor.classList.add("comment-point");
    anchor.textContent = "";
    range.insertNode(anchor);
  } else {
    try {
      range.surroundContents(anchor);
    } catch {
      const contents = range.extractContents();
      anchor.append(contents);
      range.insertNode(anchor);
    }
  }
  changed();
  void commentAnchorFor;
}

function renderComments() {
  const host = document.getElementById("comment-list");
  if (!host) return;
  const docId = activeDocId();
  const visible = comments.filter(
    (comment) => !docId || comment.document_id === docId,
  );
  const showResolved = document.getElementById(
    "comments-show-resolved",
  )?.checked;
  const filtered = showResolved
    ? visible
    : visible.filter((comment) => comment.status !== "resolved");
  host.innerHTML = filtered.length
    ? filtered
        .map((comment) => {
          const data = comment.anchor_data || {};
          const replies = Array.isArray(data.replies) ? data.replies : [];
          return `<article class="comment-card ${comment.status === "resolved" ? "resolved" : ""}" data-comment-card="${escapeHtml(comment.id)}"><blockquote>${escapeHtml(data.quote || data.selected_text || "Document comment")}</blockquote><p>${escapeHtml(comment.content)}</p><small>${escapeHtml(data.author_name || comment.author_name || "You")} · ${new Date(comment.created_at || Date.now()).toLocaleString()}</small>${replies.map((reply) => `<div class="comment-reply"><strong>${escapeHtml(reply.author_name || "You")}</strong><p>${escapeHtml(reply.content)}</p></div>`).join("")}<div class="comment-reply-form"><input type="text" class="comment-reply-input" placeholder="Reply..."><button type="button" data-comment-action="reply" data-id="${escapeHtml(comment.id)}">Reply</button></div><div class="comment-actions"><button type="button" data-comment-action="resolve" data-id="${escapeHtml(comment.id)}">${comment.status === "resolved" ? "Reopen" : "Resolve"}</button><button type="button" data-comment-action="edit" data-id="${escapeHtml(comment.id)}">Edit</button><button type="button" data-comment-action="delete" data-id="${escapeHtml(comment.id)}">Delete</button><button type="button" data-comment-action="goto" data-id="${escapeHtml(comment.id)}">Go to</button></div></article>`;
        })
        .join("")
    : '<p class="inspector-hint">No comments in this view.</p>';
  renderRibbonState();
}

async function loadComments() {
  if (!projectId()) return;
  try {
    const params = {};
    if (activeDocId()) params.document_id = activeDocId();
    const data = await ctx.api(`/projects/${projectId()}/comments`, { params });
    comments = data.comments || [];
    renderComments();
  } catch (err) {
    toast(err.message || "Could not load comments", "error");
  }
}
async function addComment() {
  if (isEditorReadOnly()) return;
  const input = document.getElementById("comment-input");
  const content = input?.value.trim();
  if (!content) {
    toast("Enter a comment first.", "warning");
    return;
  }
  const docId = activeDocId();
  if (!docId) {
    toast("Open a chapter first.", "warning");
    return;
  }
  const sel = window.getSelection();
  const quote = (sel?.toString() || "").slice(0, 500);
  const id = uniqueId("comment");
  const anchorData = {
    quote,
    selected_text: quote,
    author_name: currentUserName(),
    replies: [],
    source: "web",
  };
  insertCommentAnchor(id, quote); // insert temporary anchor id, replace after server responds
  let temporary = editor()?.querySelector(`[data-comment-id="${id}"]`);
  try {
    const data = await ctx.api(`/projects/${projectId()}/comments`, {
      method: "POST",
      body: { document_id: docId, content, anchor_data: anchorData },
    });
    const serverId = data.comment?.id || id;
    if (temporary) {
      temporary.dataset.commentId = serverId;
    }
    if (input) input.value = "";
    await loadComments();
    changed();
  } catch (err) {
    temporary?.replaceWith(...(temporary.childNodes || []));
    toast(err.message || "Could not add comment", "error");
  }
}
async function updateComment(id, patch) {
  try {
    await ctx.api(`/projects/${projectId()}/comments`, {
      method: "PATCH",
      body: { id, ...patch },
    });
    await loadComments();
  } catch (err) {
    toast(err.message || "Could not update comment", "error");
  }
}
async function deleteComment(id) {
  try {
    await ctx.api(`/projects/${projectId()}/comments`, {
      method: "DELETE",
      params: { id },
    });
    const anchor = editor()?.querySelector(`[data-comment-id="${id}"]`);
    if (anchor) {
      const parent = anchor.parentNode;
      while (anchor.firstChild) parent.insertBefore(anchor.firstChild, anchor);
      parent.removeChild(anchor);
      parent.normalize();
      changed();
    }
    await loadComments();
  } catch (err) {
    toast(err.message || "Could not delete comment", "error");
  }
}
async function replyComment(id, content) {
  const comment = comments.find((item) => item.id === id);
  if (!comment || !content.trim()) return;
  const data = comment.anchor_data || {};
  const replies = Array.isArray(data.replies) ? data.replies : [];
  replies.push({
    id: uniqueId("reply"),
    content: content.trim().slice(0, 4000),
    author_name: currentUserName(),
    created_at: new Date().toISOString(),
  });
  await updateComment(id, { anchor_data: { ...data, replies } });
}

function renderReview() {
  const host = document.getElementById("review-change-list");
  if (!host) return;
  const changes = [...(editor()?.querySelectorAll("[data-change]") || [])];
  host.innerHTML = changes.length
    ? changes
        .map(
          (node, i) =>
            `<article class="review-change" data-change-index="${i}"><strong>${escapeHtml(node.dataset.change || "change")}</strong><small>${escapeHtml(node.dataset.author || "")} · ${escapeHtml(node.dataset.time || "")}</small><p>${escapeHtml(node.textContent.slice(0, 180))}</p><button type="button" data-change-action="accept" data-id="${escapeHtml(node.dataset.changeId)}">Accept</button><button type="button" data-change-action="reject" data-id="${escapeHtml(node.dataset.changeId)}">Reject</button></article>`,
        )
        .join("")
    : '<p class="inspector-hint">No tracked changes.</p>';
  renderRibbonState();
}

function unwrapNode(node) {
  const parent = node.parentNode;
  if (!parent) return;
  while (node.firstChild) parent.insertBefore(node.firstChild, node);
  parent.removeChild(node);
  parent.normalize();
}
function restoreFragment(html) {
  const frag = document.createRange().createContextualFragment(html || "");
  return frag;
}

function acceptChange(node, action = "accept") {
  if (isEditorReadOnly()) return;
  if (!node) return;
  const type = node.dataset.change || "insertion";
  if (action === "accept") {
    if (type === "deletion") node.remove();
    else unwrapNode(node);
  } else {
    if (type === "insertion") node.remove();
    else if (type === "deletion") unwrapNode(node);
    else {
      const original = node.dataset.originalHtml;
      if (original != null) {
        const frag = restoreFragment(original);
        node.replaceWith(frag);
      } else unwrapNode(node);
    }
  }
  changed();
  renderReview();
}
function acceptAllChanges(action = "accept", root = editor()) {
  [...(root?.querySelectorAll("[data-change]") || [])].forEach((node) => {
    if (node.isConnected) acceptChange(node, action);
  });
}

function insertTrackedText(text) {
  const target = editor();
  if (!target) return;
  const sel = window.getSelection();
  if (!sel?.rangeCount) return;
  let range = sel.getRangeAt(0);
  const id = uniqueId("change");
  let insertionAnchor = null;
  if (!range.collapsed) {
    const original = document.createElement("del");
    original.className = "track-deletion";
    original.dataset.change = "deletion";
    original.dataset.changeId = uniqueId("change");
    original.dataset.author = currentUserName();
    original.dataset.time = new Date().toISOString();
    original.append(range.extractContents());
    range.insertNode(original);
    insertionAnchor = original;
  }
  const ins = document.createElement("ins");
  ins.className = "track-insertion";
  ins.dataset.change = "insertion";
  ins.dataset.changeId = id;
  ins.dataset.author = currentUserName();
  ins.dataset.time = new Date().toISOString();
  ins.textContent = text;
  if (insertionAnchor) {
    const after = document.createRange();
    after.setStartAfter(insertionAnchor);
    after.collapse(true);
    sel.removeAllRanges();
    sel.addRange(after);
    range = after;
  }
  range.insertNode(ins);
  range = document.createRange();
  range.setStartAfter(ins);
  range.collapse(true);
  sel.removeAllRanges();
  sel.addRange(range);
  changed();
}

function insertTrackedHtml(html) {
  const sel = window.getSelection();
  if (!sel?.rangeCount) return;
  let range = sel.getRangeAt(0);
  const original = range.cloneContents();
  void original;
  const ins = document.createElement("ins");
  ins.className = "track-insertion";
  ins.dataset.change = "insertion";
  ins.dataset.changeId = uniqueId("change");
  ins.dataset.author = currentUserName();
  ins.dataset.time = new Date().toISOString();
  ins.append(restoreFragment(stripMergeFormatting(html, true)));
  if (!range.collapsed) {
    const deleted = document.createElement("del");
    deleted.className = "track-deletion";
    deleted.dataset.change = "deletion";
    deleted.dataset.changeId = uniqueId("change");
    deleted.dataset.author = currentUserName();
    deleted.dataset.time = new Date().toISOString();
    deleted.append(range.extractContents());
    range.insertNode(deleted);
    range = document.createRange();
    range.setStartAfter(deleted);
    range.collapse(true);
  }
  range.insertNode(ins);
  range = document.createRange();
  range.setStartAfter(ins);
  range.collapse(true);
  sel.removeAllRanges();
  sel.addRange(range);
  changed();
}

function markDeletion(direction = "backward") {
  const sel = window.getSelection();
  if (!sel?.rangeCount) return;
  let range = sel.getRangeAt(0);
  if (!range.collapsed) {
    const del = document.createElement("del");
    del.className = "track-deletion";
    del.dataset.change = "deletion";
    del.dataset.changeId = uniqueId("change");
    del.dataset.author = currentUserName();
    del.dataset.time = new Date().toISOString();
    del.append(range.extractContents());
    range.insertNode(del);
    changed();
    return;
  }
  const node = range.startContainer;
  if (node.nodeType !== 3) return;
  const offset = range.startOffset;
  if (direction === "backward" && offset > 0) {
    range.setStart(node, offset - 1);
    range.setEnd(node, offset);
  } else if (direction === "forward" && offset < node.length) {
    range.setStart(node, offset);
    range.setEnd(node, offset + 1);
  } else return;
  const del = document.createElement("del");
  del.className = "track-deletion";
  del.dataset.change = "deletion";
  del.dataset.changeId = uniqueId("change");
  del.dataset.author = currentUserName();
  del.dataset.time = new Date().toISOString();
  del.append(range.extractContents());
  range.insertNode(del);
  range = document.createRange();
  range.setStartAfter(del);
  range.collapse(true);
  sel.removeAllRanges();
  sel.addRange(range);
  changed();
}

function applyTrackedFormatting(command, value = null) {
  if (isEditorReadOnly()) return;
  const target = editor();
  if (!target) return;
  const sel = window.getSelection();
  if (!sel?.rangeCount || sel.isCollapsed) return;
  const range = sel.getRangeAt(0);
  const original = document.createElement("div");
  original.append(range.cloneContents());
  const wrapper = document.createElement("span");
  wrapper.className = "track-formatting";
  wrapper.dataset.change = "formatting";
  wrapper.dataset.format = command;
  wrapper.dataset.changeId = uniqueId("change");
  wrapper.dataset.author = currentUserName();
  wrapper.dataset.time = new Date().toISOString();
  wrapper.dataset.originalHtml = original.innerHTML;
  wrapper.append(range.extractContents());
  range.insertNode(wrapper);
  const inner = document.createRange();
  inner.selectNodeContents(wrapper);
  sel.removeAllRanges();
  sel.addRange(inner);
  document.execCommand(command, false, value);
  changed();
}

function renderAccessibility() {
  const host = document.getElementById("accessibility-results");
  if (!host) return;
  const target = editor();
  if (!target) return;
  const issues = [];
  const add = (type, message, node) =>
    issues.push({
      type,
      message,
      snippet:
        node?.outerHTML?.slice(0, 120) ||
        node?.textContent?.slice(0, 120) ||
        "",
    });
  target.querySelectorAll("img").forEach((img) => {
    if (!img.hasAttribute("alt"))
      add("image-alt", "Image has no alt attribute.", img);
    else if (!img.alt.trim() && img.dataset.decorative !== "true")
      add(
        "image-alt",
        "Image alt is empty; confirm it is decorative or add a description.",
        img,
      );
  });
  const headings = [...target.querySelectorAll("h1,h2,h3,h4,h5,h6")];
  let previous = 0;
  headings.forEach((heading) => {
    const level = Number(heading.tagName[1]);
    if (!heading.textContent.trim())
      add("empty-heading", "Heading is empty.", heading);
    if (previous && level > previous + 1)
      add(
        "heading-order",
        `Heading level jumps from H${previous} to H${level}.`,
        heading,
      );
    previous = level;
  });
  if (!headings.length) add("heading", "No heading found.", target);
  target.querySelectorAll("a").forEach((a) => {
    const text = (
      a.textContent ||
      a.querySelector("img")?.alt ||
      a.getAttribute("aria-label") ||
      ""
    ).trim();
    if (!text) add("link-name", "Link has no accessible name.", a);
    if (!a.getAttribute("href"))
      add("link-href", "Link has no destination.", a);
    else if (/^javascript:/i.test(a.href))
      add("link-href", "JavaScript links are unsafe.", a);
    if (/^(click here|here|read more|more|link)$/i.test(text))
      add("link-text", `Vague link text: “${text}”.`, a);
    if (a.target === "_blank" && !/noopener/i.test(a.rel))
      add("link-rel", 'New-tab link should include rel="noopener".', a);
  });
  target.querySelectorAll("table").forEach((table) => {
    if (!table.querySelector("th"))
      add("table-header", "Table has no header cells.", table);
    if (!table.querySelector("caption"))
      add("table-caption", "Table has no caption.", table);
    table.querySelectorAll("th").forEach((th) => {
      if (!th.getAttribute("scope") && !th.id)
        add("table-scope", "Header cell should have scope or id.", th);
    });
  });
  target.querySelectorAll("iframe,embed,object,video,audio").forEach((node) => {
    if (!node.getAttribute("title") && !node.getAttribute("aria-label"))
      add("media-title", "Embedded media needs a title or label.", node);
  });
  [...target.querySelectorAll("*[id]")].forEach((node, i, all) => {
    if (all.findIndex((other) => other.id === node.id) !== i)
      add("duplicate-id", `Duplicate id: ${node.id}.`, node);
  });
  target.querySelectorAll("p,li,h1,h2,h3,h4,h5,h6").forEach((node) => {
    const style = getComputedStyle(node);
    const size = parseFloat(style.fontSize) || 0;
    if (size && size < 12) add("font-size", "Text may be too small.", node);
    if (style.textAlign === "justify")
      add("justified-text", "Justified text can reduce readability.", node);
    if (parseFloat(style.lineHeight) / size < 1.2)
      add("line-height", "Line height may be too tight.", node);
  });
  // WCAG contrast checks for elements with an explicit foreground colour.
  target
    .querySelectorAll("p,li,h1,h2,h3,h4,h5,h6,span,a,td,th")
    .forEach((node) => {
      if (!node.textContent.trim()) return;
      const style = getComputedStyle(node);
      const fg = cssRgb(style.color);
      if (!fg) return;
      let bg = cssRgb(style.backgroundColor);
      if (!bg) {
        let parent = node.parentElement;
        while (parent && parent !== target) {
          const pb = cssRgb(getComputedStyle(parent).backgroundColor);
          if (pb) {
            bg = pb;
            break;
          }
          parent = parent.parentElement;
        }
      }
      bg ||= [255, 255, 255];
      const ratio = contrastRatio(fg, bg);
      const large =
        parseFloat(style.fontSize) >= 24 ||
        (parseFloat(style.fontSize) >= 18.66 &&
          Number(style.fontWeight) >= 700);
      if (ratio < (large ? 3 : 4.5))
        add(
          "contrast",
          `Contrast ${ratio.toFixed(2)}:1; needs ${large ? 3 : 4.5}:1.`,
          node,
        );
    });
  if (!document.documentElement.lang)
    add(
      "document-language",
      "Document language is missing.",
      document.documentElement,
    );
  if (!currentProject().title)
    add("document-title", "Document title is missing.", target);
  host.innerHTML = issues.length
    ? `<p><strong>${issues.length} issue${issues.length === 1 ? "" : "s"}</strong></p><ul>${issues.map((issue) => `<li class="accessibility-issue" data-type="${issue.type}"><strong>${escapeHtml(issue.type)}</strong> ${escapeHtml(issue.message)}<code>${escapeHtml(issue.snippet)}</code></li>`).join("")}</ul>`
    : '<p class="accessibility-pass">No issues found by automated checks. Manual review is still required.</p>';
}

function cssRgb(value) {
  try {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    const context = canvas.getContext("2d");
    if (!context) return null;
    context.fillStyle = "#000";
    context.fillStyle = value;
    const output = context.fillStyle;
    if (output.startsWith("#"))
      return [1, 3, 5].map((i) => parseInt(output.slice(i, i + 2), 16));
    const match = output.match(
      /rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?/,
    );
    if (!match) return null;
    if (match[4] !== undefined && Number(match[4]) === 0) return null;
    return match.slice(1, 4).map(Number);
  } catch {
    return null;
  }
}
function luminance(rgb) {
  const values = rgb.map((n) => {
    const v = n / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return values[0] * 0.2126 + values[1] * 0.7152 + values[2] * 0.0722;
}
function contrastRatio(a, b) {
  const l1 = luminance(a);
  const l2 = luminance(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

async function renderVersionHistory() {
  const host = document.getElementById("version-list");
  if (!host || !projectId() || !activeDocId()) return;
  try {
    const params = { document_id: activeDocId() };
    const data = await ctx.api(`/projects/${projectId()}/revisions`, {
      params,
    });
    revisions = data.revisions || [];
    host.innerHTML = revisions.length
      ? revisions
          .map(
            (revision) =>
              `<article class="version-card"><strong>${escapeHtml(revision.label || `Revision ${revision.revision}`)}</strong><small>${new Date(revision.created_at || Date.now()).toLocaleString()} · revision ${revision.revision}</small><button type="button" data-version-action="restore" data-id="${escapeHtml(revision.id)}">Restore</button></article>`,
          )
          .join("")
      : '<p class="inspector-hint">No saved versions yet.</p>';
    renderRibbonState();
  } catch (err) {
    toast(err.message || "Could not load versions", "error");
    renderRibbonState();
  }
}
async function createVersion(label = "") {
  if (!projectId() || !activeDocId()) return;
  try {
    ctx.markUnsaved?.();
    await ctx.save?.();
    await ctx.api(`/projects/${projectId()}/revisions`, {
      method: "POST",
      body: {
        document_id: activeDocId(),
        label: label || `Snapshot ${new Date().toLocaleString()}`,
      },
    });
    await renderVersionHistory();
    toast("Version saved.", "success");
  } catch (err) {
    toast(err.message || "Could not save version", "error");
  }
}
async function restoreVersion(id) {
  if (!projectId() || !id) return;
  try {
    // Preserve currently rendered edits, then let the server restore + back up atomically.
    ctx.markUnsaved?.();
    await ctx.save?.();
    await ctx.api(`/projects/${projectId()}/revisions`, {
      method: "PATCH",
      body: { id, restore: true },
    });
    window.location.reload();
  } catch (err) {
    toast(err.message || "Could not restore version", "error");
  }
}

async function wordCount(scope = "chapter") {
  const target = editor();
  let chapterHtml = target?.innerHTML || "";
  let count = 0;
  if (scope === "selection") {
    const sel = window.getSelection();
    count = sel?.toString().trim().match(/\S+/g)?.length || 0;
  } else if (scope === "chapter") {
    count = countWords(chapterHtml);
  } else if (scope === "book") {
    if (projectId()) {
      const data = await ctx.api(`/projects/${projectId()}/documents`);
      const docs = data.documents || [];
      let html = "";
      for (const doc of docs) {
        const full = await ctx.api(`/projects/${projectId()}/documents`, {
          params: { id: doc.id },
        });
        html += (full.document?.content_json?.html || "") + " ";
      }
      count = countWords(html);
    }
  }
  const output = document.getElementById("review-word-count");
  if (output) output.textContent = String(count);
  return count;
}

function renderNamedStyles() {
  const host = document.getElementById("named-style-list");
  if (!host) return;
  const styles = currentLayout.namedStyles || [];
  host.innerHTML = styles.length
    ? styles
        .map(
          (style) =>
            `<button type="button" class="named-style-card" data-style-action="apply" data-id="${escapeHtml(style.id)}"><strong>${escapeHtml(style.name)}</strong><small>${escapeHtml(style.tag || "p")}</small></button>`,
        )
        .join("")
    : '<p class="inspector-hint">No custom styles.</p>';
  const select = document.getElementById("named-style-select");
  if (select) {
    select.innerHTML =
      '<option value="">Choose named style…</option>' +
      styles
        .map(
          (style) =>
            `<option value="${escapeHtml(style.id)}">${escapeHtml(style.name)}</option>`,
        )
        .join("");
  }
  renderRibbonState();
}
function renderThemes() {
  const host = document.getElementById("theme-list");
  if (!host) return;
  const themes = [...THEMES, ...(currentLayout.customThemes || [])];
  host.innerHTML = themes
    .map(
      (theme) =>
        `<button type="button" class="theme-card ${currentLayout.theme === theme.id ? "active" : ""}" data-theme-id="${escapeHtml(theme.id)}"><span class="theme-swatch" style="background:${escapeHtml(theme.pageColor || "#fff")};color:${escapeHtml(theme.accent || "#000")}">Aa</span><strong>${escapeHtml(theme.name)}</strong></button>`,
    )
    .join("");
  renderRibbonState();
}
function applyNamedStyle(id, modify = false) {
  if (isEditorReadOnly()) return;
  const style = (currentLayout.namedStyles || []).find(
    (item) => item.id === id,
  );
  if (!style) return;
  let block = currentBlock();
  if (!block) return;
  if (style.tag && block.tagName.toLowerCase() !== style.tag) {
    document.execCommand("formatBlock", false, style.tag);
    block = currentBlock();
  }
  if (block) {
    if (!modify) {
      block.style.cssText = "";
    }
    Object.assign(block.style, style.css || {});
    block.classList.add("named-style");
    block.dataset.namedStyle = style.id;
    if (!modify) {
    }
  }
  changed();
}
function createNamedStyle(name) {
  const block = currentBlock();
  if (!name) return;
  const css = {};
  if (block) {
    [
      "color",
      "backgroundColor",
      "fontFamily",
      "fontSize",
      "fontWeight",
      "fontStyle",
      "textDecoration",
      "textAlign",
      "lineHeight",
      "marginTop",
      "marginBottom",
      "marginLeft",
      "marginRight",
      "textIndent",
      "paddingLeft",
      "letterSpacing",
    ].forEach((key) => {
      if (block.style?.[key]) css[key] = block.style[key];
    });
  }
  const style = {
    id: uniqueId("style"),
    name: name.slice(0, 120),
    tag: block?.tagName?.toLowerCase() || "p",
    css,
  };
  currentLayout.namedStyles.push(style);
  applyLayout();
  persistLayout();
  renderNamedStyles();
  applyNamedStyle(style.id);
}
function modifyNamedStyle(id) {
  const style = (currentLayout.namedStyles || []).find(
    (item) => item.id === id,
  );
  if (!style) return;
  const block = currentBlock();
  if (!block) return;
  const css = {};
  [
    "color",
    "backgroundColor",
    "fontFamily",
    "fontSize",
    "fontWeight",
    "fontStyle",
    "textDecoration",
    "textAlign",
    "lineHeight",
    "marginTop",
    "marginBottom",
    "marginLeft",
    "marginRight",
    "textIndent",
    "paddingLeft",
    "letterSpacing",
  ].forEach((key) => {
    if (block.style?.[key]) css[key] = block.style[key];
  });
  style.css = css;
  style.tag = block.tagName.toLowerCase();
  persistLayout();
  renderNamedStyles();
}
function resetNamedStyle(id) {
  const style = (currentLayout.namedStyles || []).find(
    (item) => item.id === id,
  );
  if (!style) return;
  style.css = {};
  persistLayout();
  renderNamedStyles();
}
function deleteNamedStyle(id) {
  currentLayout.namedStyles = (currentLayout.namedStyles || []).filter(
    (item) => item.id !== id,
  );
  editor()
    ?.querySelectorAll(`[data-named-style="${id}"]`)
    .forEach((node) => node.classList.remove("named-style"));
  applyLayout();
  persistLayout();
  renderNamedStyles();
}

function applyParagraphSpacing() {
  const blocks = selectedBlocks();
  for (const block of blocks) {
    const set = (id, prop, unit = "px") => {
      const raw = document.getElementById(id)?.value;
      if (raw !== "" && raw != null)
        block.style[prop] =
          Number(raw) >= 0 ? `${Number(raw)}${unit}` : block.style[prop];
    };
    set("space-before", "marginTop");
    set("space-after", "marginBottom");
    set("left-indent", "marginLeft");
    set("right-indent", "marginRight");
    set("first-line-indent", "textIndent");
    set("paragraph-line-height", "lineHeight", "");
    const hanging = document.getElementById("hanging-indent")?.checked;
    if (hanging) {
      const left = Number(document.getElementById("left-indent")?.value) || 0;
      block.style.marginLeft = `${Math.max(left, 12)}px`;
      block.style.textIndent = `${-(Number(document.getElementById("first-line-indent")?.value) || 12)}px`;
    }
  }
  changed();
}
function selectedBlocks() {
  const target = editor();
  if (!target) return [];
  const sel = window.getSelection();
  if (!sel?.rangeCount) return currentBlock() ? [currentBlock()] : [];
  const range = sel.getRangeAt(0);
  if (range.collapsed) return currentBlock() ? [currentBlock()] : [];
  return [
    ...target.querySelectorAll("p,h1,h2,h3,h4,h5,h6,blockquote,pre,li,div"),
  ].filter((node) => range.intersectsNode(node));
}
function applyLineSpacing(value) {
  const numeric =
    { single: 1, 1.5: 1.5, double: 2, 1.15: 1.15 }[value] ||
    Number(value) ||
    1.8;
  for (const block of selectedBlocks())
    block.style.lineHeight = String(numeric);
  changed();
}

function mountReview() {
  /* panel is injected in mountExpansion */
}

const BUTTON_ICONS = {
  // Home
  "format-painter": "paint-roller", "format-painter-lock": "lock", "copy-btn": "copy", "cut-btn": "scissors", "paste-btn": "clipboard-paste",
  // Insert
  "insert-shape-btn": "shapes", "insert-equation": "sigma", "insert-chart": "chart-column", "insert-page-number": "hash",
  "insert-page-count": "hash", "insert-page-number-caption": "hash", "insert-header": "layout-template", "insert-footer": "layout-template",
  "apply-image-alt": "image", "image-decorative": "check", "insert-image-caption": "image", "apply-object-wrapping": "align-left",
  "insert-figure-caption": "image", "word-import": "upload", "paste-special": "clipboard", "insert-symbol": "smile",
  // Design
  "apply-accent-color": "palette", "create-theme": "palette", "delete-theme": "trash-2", "reset-theme": "rotate-ccw",
  "create-named-style": "type", "apply-named-style": "check", "modify-named-style": "pencil", "reset-named-style": "rotate-ccw",
  "delete-named-style": "trash-2", "apply-paragraph-spacing": "align-left", "apply-line-spacing": "align-left",
  // Layout
  "insert-section": "layout-template", "insert-page-break": "separator-horizontal", "page-break": "separator-horizontal",
  // References
  "insert-toc": "list", "refresh-toc": "refresh-cw", "insert-footnote": "sigma", "insert-endnote": "sigma",
  "insert-caption-figure": "image", "insert-caption-table": "table", "insert-caption-equation": "sigma",
  "insert-table-of-figures": "image", "insert-table-of-tables": "table", "insert-table-of-equations": "sigma",
  "insert-bookmark": "bookmark", "insert-cross-ref": "link", "refresh-cross-refs": "refresh-cw",
  "insert-bibliography": "book-open", "insert-citation": "quote", "add-reference": "plus", "refresh-references": "refresh-cw",
  "insert-index-entry": "list", "insert-index": "list",
  // Review
  "track-changes-toggle": "pencil", "update-word-count": "type", "add-comment": "message-square",
  "accept-change": "check", "reject-change": "x", "accept-all-changes": "check", "reject-all-changes": "x",
  "save-version": "save", "refresh-versions": "refresh-cw", "run-accessibility": "shield-check",
  // View
  "view-print-layout": "file-text", "view-read-mode": "eye", "view-web-layout": "layout-dashboard", "view-draft": "type",
  "view-outline": "list", "view-navigation": "panel-left", "view-ruler": "align-left", "view-split": "columns-3",
  "view-new-window": "maximize-2", "zoom-out": "minus", "zoom-in": "plus", "zoom-100": "check", "zoom-page-width": "maximize-2",
  "zoom-one-page": "square", "zoom-two-pages": "columns-3",
  // Draw + contextual
  "open-drawing": "pen-tool", "open-whiteboards-expansion": "shapes", "open-quick-draw-expansion": "paint-roller",
  "open-image-editor-expansion": "wand-sparkles", "open-table-editor-expansion": "table-properties",
  // File
  "file-new": "book-plus", "file-open": "folder-open", "file-save": "save", "file-save-as": "save", "file-print": "printer",
  "file-export": "download", "file-options": "settings",
  // Mailings
  "insert-merge-field": "plus", "preview-recipient": "eye", "finish-mail-merge": "check",
  // Help
  "help-shortcuts": "keyboard", "help-guide": "book-open", "help-support": "circle-help", "help-feedback": "message-square",
  // Find & Replace
  "replace-btn": "replace", "replace-all-btn": "replace-all", "replace-all-book-btn": "replace-all",
  "search-prev": "chevron-left", "search-next": "chevron-right", "search-close": "x", "search-btn": "search"
};

const KEYWORD_ICONS = [
  ["format-painter", "paint-roller"], ["copy", "copy"], ["cut", "scissors"], ["paste", "clipboard-paste"],
  ["comment", "message-square"], ["reply", "message-square"], ["resolve", "check"], ["delete", "trash-2"], ["remove", "trash-2"],
  ["accept", "check"], ["reject", "x"], ["apply", "check"], ["insert", "plus"], ["add", "plus"], ["create", "plus"],
  ["refresh", "refresh-cw"], ["update", "refresh-cw"], ["restore", "rotate-ccw"], ["reset", "rotate-ccw"],
  ["edit", "pencil"], ["modify", "pencil"], ["rename", "pencil"], ["save", "save"], ["export", "download"], ["print", "printer"],
  ["table", "table"], ["chart", "chart-column"], ["image", "image"], ["picture", "image"], ["shape", "shapes"], ["symbol", "smile"],
  ["footnote", "sigma"], ["endnote", "sigma"], ["citation", "quote"], ["reference", "link"], ["bookmark", "bookmark"],
  ["caption", "image"], ["page", "file-text"], ["section", "layout-template"], ["break", "separator-horizontal"],
  ["theme", "palette"], ["style", "type"], ["spacing", "align-left"], ["indent", "align-left"], ["margin", "align-left"],
  ["orientation", "layout-template"], ["layout", "layout-template"], ["accessibility", "shield-check"], ["word count", "type"],
  ["zoom", "maximize-2"], ["view", "eye"], ["navigation", "panel-left"], ["help", "circle-help"], ["shortcut", "keyboard"]
];

let scheduledRibbonIcons = false;
let ribbonIconObserver = null;

function iconNameForButton(button) {
  if (BUTTON_ICONS[button.id]) return BUTTON_ICONS[button.id];
  const dataTab = button.dataset.ribbonTab;
  const tab = RIBBON_TABS.find(([id]) => id === dataTab);
  if (tab?.[2]) return tab[2];
  if (dataTab === "image") return "image"; if (dataTab === "table") return "table";
  if (button.dataset.changeAction === "accept") return "check"; if (button.dataset.changeAction === "reject") return "x";
  if (button.dataset.refAction === "insert") return "quote"; if (button.dataset.refAction === "delete") return "trash-2";
  if (button.dataset.versionAction === "restore") return "rotate-ccw"; if (button.dataset.styleAction === "apply") return "check";
  if (button.dataset.themeId) return "palette"; if (button.dataset.navHeading) return "list"; if (button.dataset.break) return "separator-horizontal";
  const haystack = `${button.id || ""} ${button.textContent || ""} ${button.title || ""} ${button.getAttribute("aria-label") || ""}`.toLowerCase();
  return KEYWORD_ICONS.find(([needle]) => haystack.includes(needle))?.[1] || "sparkles";
}

function enhanceRibbonButtons(root = document) {
  const selector = ".formatting-toolbar button,.ribbon-tabs button,.expansion-panel button,.editor-topbar button,.properties-inspector button,.editor-statusbar button";
  const buttons = root.matches?.("button") ? [root, ...root.querySelectorAll(selector)] : [...(root.querySelectorAll?.(selector) || [])];
  buttons.forEach((button) => {
    const hasIcon = Boolean(button.querySelector("svg,i[data-lucide]"));
    if (!hasIcon && !button.classList.contains("symbol-btn") && !button.classList.contains("theme-card") && !button.classList.contains("crop-handle") && !button.classList.contains("command-result")) {
      const icon = document.createElement("i");
      icon.dataset.lucide = iconNameForButton(button);
      icon.setAttribute("aria-hidden", "true");
      icon.className = "button-leading-icon";
      button.prepend(icon);
      button.classList.add("btn-with-icon");
    }
    if (button.closest(".formatting-toolbar") && !button.querySelector(".btn-label") && !button.textContent.trim()) {
      const label = button.getAttribute("aria-label") || button.title || button.id.replace(/-btn$/, "").replace(/-/g, " ");
      if (label) { const span = document.createElement("span"); span.className = "btn-label"; span.textContent = label; button.append(span); button.classList.add("btn-with-icon"); }
    }
    if (!button.getAttribute("aria-label") && button.title) button.setAttribute("aria-label", button.title);
  });
  refreshIcons(root);
}

function scheduleRibbonIcons() {
  if (scheduledRibbonIcons) return;
  scheduledRibbonIcons = true;
  requestAnimationFrame(() => { scheduledRibbonIcons = false; enhanceRibbonButtons(); enhanceRibbonGroups(); });
}

function observeRibbonIcons() {
  if (ribbonIconObserver || typeof MutationObserver === "undefined") return;
  ribbonIconObserver = new MutationObserver(scheduleRibbonIcons);
  ribbonIconObserver.observe(document.body, { childList: true, subtree: true });
}

function makeRibbonGroup(label, extraClass = "") {
  const group = document.createElement("div");
  group.className = `ribbon-group ${extraClass}`.trim();
  group.setAttribute("role", "group");
  group.setAttribute("aria-label", label);
  const caption = document.createElement("span");
  caption.className = "ribbon-group-label";
  caption.textContent = label;
  return { group, caption };
}

function inferHomeGroupLabel(group) {
  if (group.querySelector("#font-family,#font-size")) return "Font";
  if (group.querySelector("#bold-btn,#italic-btn,#underline-btn,#sub-btn,#sup-btn")) return "Font";
  if (group.querySelector("#format-painter")) return "Format Painter";
  if (group.querySelector("#copy-btn")) return "Clipboard";
  if (group.querySelector("#toolbar-text-color")) return "Color";
  if (group.querySelector("#clear-format-btn")) return "Clear formatting";
  if (group.querySelector("#link-btn")) return "Links";
  if (group.querySelector("#align-left,#align-center,#align-right,#align-justify,#indent-btn,#outdent-btn")) return "Paragraph";
  if (group.querySelector("#bullets,#numbers")) return "Lists";
  if (group.querySelector("#text-style")) return "Styles";
  if (group.querySelector("#insert-image,#insert-drawing,#insert-table")) return "Insert";
  if (group.querySelector("#strike-btn,#code-btn")) return "Text effects";
  return "Tools";
}

function insertRibbonDividers(container, childClass = "ribbon-group") {
  [...container.querySelectorAll(":scope > .toolbar-divider,:scope > .ribbon-divider")].forEach((node) => node.remove());
  const groups = [...container.children].filter((child) => child.classList.contains(childClass));
  groups.forEach((group, index) => {
    if (index === 0) return;
    const divider = document.createElement("span");
    divider.className = "ribbon-divider";
    divider.setAttribute("role", "separator");
    divider.setAttribute("aria-orientation", "vertical");
    container.insertBefore(divider, group);
  });
}

function convertToolbarGroup(group, label) {
  if (group.classList.contains("ribbon-group-content") || group.parentElement?.classList.contains("ribbon-group")) return;
  const { group: outer, caption } = makeRibbonGroup(label);
  group.replaceWith(outer);
  group.classList.add("ribbon-group-content");
  outer.append(group, caption);
}

function inferPanelGroupLabel(element, panelName) {
  const explicit = element.dataset.groupLabel || element.getAttribute("aria-label") || element.querySelector("legend")?.textContent;
  if (explicit) return explicit.trim();
  const id = `${element.id || ""} ${element.className || ""}`.toLowerCase();
  const text = (element.textContent || "").toLowerCase().slice(0, 100);
  if (id.includes("shape-gallery")) return "Shapes";
  if (id.includes("symbol")) return "Symbols";
  if (id.includes("equation")) return "Equations";
  if (id.includes("chart")) return "Charts";
  if (id.includes("image")) return "Picture";
  if (id.includes("table")) return "Tables";
  if (id.includes("comment")) return "Comments";
  if (id.includes("change")) return "Tracked changes";
  if (id.includes("version")) return "Version history";
  if (id.includes("accessibility")) return "Accessibility";
  if (id.includes("reference") || id.includes("citation") || id.includes("bibliography")) return "Citations & references";
  if (id.includes("margin") || id.includes("page") || id.includes("orientation")) return "Page setup";
  if (text.includes("margin")) return "Margins";
  if (text.includes("break")) return "Breaks";
  if (text.includes("header") || text.includes("footer")) return "Headers & footers";
  if (text.includes("page number")) return "Page numbers";
  return panelName ? `${panelName[0].toUpperCase()}${panelName.slice(1)} tools` : "Tools";
}

function convertPanelChild(child, label) {
  if (!child || child.classList?.contains("ribbon-group") || child.tagName === "H4" || child.tagName === "P" && child.classList.contains("inspector-hint")) return;
  const { group, caption } = makeRibbonGroup(label);
  child.replaceWith(group);
  group.insertBefore(child, caption);
}

function enhanceExpansionPanelGroups(section) {
  if (!section || section.querySelector(":scope > .ribbon-group")) return;
  const panelName = section.dataset.panel || "";
  const children = [...section.children];
  const panelTitle = children[0]?.tagName === "H4" ? children.shift()?.textContent || panelName : panelName;
  const output = [];
  let chunk = { label: null, nodes: [] };
  const flush = () => {
    if (!chunk.nodes.length) return;
    const inferred = chunk.label || inferPanelGroupLabel(chunk.nodes[0], panelName || panelTitle);
    const { group, caption } = makeRibbonGroup(inferred);
    chunk.nodes.forEach((node) => group.append(node));
    group.append(caption);
    output.push(group); chunk = { label: null, nodes: [] };
  };
  children.forEach((child) => {
    if (child.tagName === "H4") { flush(); chunk.label = child.textContent.trim() || panelTitle; return; }
    if (child.matches(".expansion-grid,.view-buttons,.reference-buttons,.file-buttons,.review-filter,.find-replace-controls,.shape-gallery-panel,fieldset,.margin-grid,.comment-card,.review-change")) {
      // Recognized containers are already natural chunks; don't merge unrelated controls.
      flush(); chunk.nodes.push(child); flush(); return;
    }
    chunk.nodes.push(child);
  });
  flush();
  const title = document.createElement("h4"); title.className = "panel-title"; title.textContent = panelTitle || "";
  section.replaceChildren(title, ...output);
}

function enhanceRibbonGroups() {
  const formatting = document.querySelector(".formatting-toolbar");
  if (formatting) {
    [...formatting.querySelectorAll(":scope > .toolbar-group")].forEach((group) => convertToolbarGroup(group, inferHomeGroupLabel(group)));
    insertRibbonDividers(formatting);
  }
  document.querySelectorAll(".expansion-panel .expansion-section").forEach((section) => enhanceExpansionPanelGroups(section));
  document.querySelectorAll(".expansion-panel .expansion-section > .ribbon-group").forEach((group) => insertRibbonDividers(group.parentElement));
}

const SCREEN_TIPS = {
  "format-painter": ["Format Painter", "", "Capture formatting from a selection, then apply it to another selection."],
  "format-painter-lock": ["Keep", "", "Keep Format Painter active for repeated applications."],
  "copy-btn": ["Copy", "Ctrl/Cmd+C", "Copy the current selection."],
  "cut-btn": ["Cut", "Ctrl/Cmd+X", "Cut the current selection to the clipboard."],
  "paste-btn": ["Paste", "Ctrl/Cmd+V", "Paste at the insertion point."],
  "paste-split-toggle": ["Paste options", "", "Choose source formatting, merged formatting, destination matching, or text only."],
  "bold-btn": ["Bold", "Ctrl/Cmd+B", "Make selected text bold."],
  "italic-btn": ["Italic", "Ctrl/Cmd+I", "Italicize selected text."],
  "underline-btn": ["Underline", "Ctrl/Cmd+U", "Underline selected text."],
  "strike-btn": ["Strikethrough", "Ctrl/Cmd+Shift+X", "Draw a line through selected text."],
  "code-btn": ["Inline Code", "", "Format selected text as inline code."],
  "sub-btn": ["Subscript", "", "Move selected text below the baseline."],
  "sup-btn": ["Superscript", "", "Move selected text above the baseline."],
  "link-btn": ["Insert Link", "Ctrl/Cmd+K", "Create or edit a hyperlink."],
  "toolbar-text-color": ["Text Colour", "", "Choose a colour for selected text."],
  "toolbar-highlight-color": ["Highlight Colour", "", "Choose a background highlight colour."],
  "clear-format-btn": ["Clear Formatting", "", "Remove inline and block formatting from the selection."],
  "outdent-btn": ["Decrease Indent", "", "Reduce indentation."],
  "indent-btn": ["Increase Indent", "", "Increase indentation."],
  "text-style": ["Styles", "", "Apply a paragraph or character style."],
  "align-left": ["Align Left", "", "Align selected paragraphs left."],
  "align-center": ["Align Center", "", "Center selected paragraphs."],
  "align-right": ["Align Right", "", "Align selected paragraphs right."],
  "align-justify": ["Justify", "", "Justify selected paragraphs."],
  "bullets": ["Bullets", "", "Start a bulleted list."],
  "numbers": ["Numbers", "", "Start a numbered list."],
  "insert-image": ["Insert Image", "", "Insert or upload an image."],
  "insert-drawing": ["Drawing", "", "Insert a quick drawing."],
  "insert-table": ["Table", "", "Insert a table."],
  "insert-shape-btn": ["Insert Shape", "", "Insert the selected real SVG shape."],
  "insert-chart": ["Insert Chart", "", "Create a chart from table-style data."],
  "insert-equation": ["Insert Equation", "", "Insert a rendered equation."],
  "insert-toc": ["Table of Contents", "", "Insert an automatically generated contents list."],
  "add-comment": ["Add Comment", "", "Attach a review comment to selected content."],
  "track-changes-toggle": ["Track Changes", "", "Mark insertions, deletions, and formatting changes."],
  "accept-change": ["Accept", "", "Accept the current tracked change."],
  "reject-change": ["Reject", "", "Reject the current tracked change."],
  "accept-all-changes": ["Accept All", "", "Accept all tracked changes in this chapter."],
  "reject-all-changes": ["Reject All", "", "Reject all tracked changes in this chapter."],
  "proofread-status": ["Spelling & Grammar", "", "Check grammar, spelling, clarity, and punctuation."],
  "proofread-split-toggle": ["Proofreading options", "", "Choose proofread, grammar, spelling, or clarity checks."]
};

function applyScreenTips(root = document) {
  const buttons = [...(root.querySelectorAll?.(".formatting-toolbar button,.ribbon-tabs button,.expansion-panel button,.editor-topbar button,.properties-inspector button,.editor-statusbar button") || [])];
  buttons.forEach((button) => {
    const id = button.id;
    const inferredLabel = button.getAttribute("aria-label") || button.title || button.textContent.trim().replace(/\s+/g, " ").slice(0, 80) || "Command";
    const tip = SCREEN_TIPS[id] || [inferredLabel, button.getAttribute("aria-keyshortcuts") || "", button.title || `Use ${inferredLabel}.`];
    const [name, shortcut = "", description = ""] = tip;
    const shortcutText = shortcut ? `Shortcut: ${shortcut}` : "";
    const screenTip = [name, shortcutText, description].filter(Boolean).join("\n");
    button.dataset.screenTip = screenTip;
    button.title = screenTip;
    if (!button.getAttribute("aria-label") && !button.textContent.trim()) button.setAttribute("aria-label", name);
  });
}

function isEditorReadOnly() {
  const target = editor();
  return Boolean(
    document.body?.classList.contains("view-read-mode") ||
    document.body?.classList.contains("protected-view") ||
    target?.getAttribute("contenteditable") === "false" ||
    target?.getAttribute("aria-readonly") === "true"
  );
}

function nodeWithinEditor(node) {
  const target = editor();
  if (!target || !node) return false;
  if (node === target) return true;
  const element = node.nodeType === 1 ? node : node.parentElement;
  return Boolean(element && (element === target || target.contains(element)));
}

function hasSelection() {
  const selection = window.getSelection();
  if (!selection?.rangeCount || selection.isCollapsed) return false;
  const range = selection.getRangeAt(0);
  if (range.collapsed) return false;
  if (nodeWithinEditor(range.commonAncestorContainer)) return true;
  return nodeWithinEditor(range.startContainer) && nodeWithinEditor(range.endContainer);
}

function hasInsertionPoint() {
  const target = editor();
  if (!target) return false;
  if (document.activeElement === target) return true;
  const selection = window.getSelection();
  if (!selection?.rangeCount) return false;
  const range = selection.getRangeAt(0);
  return nodeWithinEditor(range.startContainer) && nodeWithinEditor(range.endContainer);
}

function strictCurrentBlock() {
  const target = editor();
  const selection = window.getSelection();
  let node = selection?.anchorNode || document.activeElement;
  if (node?.nodeType === 3) node = node.parentElement;
  if (!node || node === target || !nodeWithinEditor(node)) return null;
  const block = node.closest?.("p,h1,h2,h3,h4,h5,h6,blockquote,pre,li,td,th,div,figcaption") || null;
  return block && block !== target && target?.contains(block) ? block : null;
}

function hasImage() {
  const target = editor();
  if (!target) return false;
  const selection = window.getSelection();
  let node = selection?.anchorNode || document.activeElement;
  if (node?.nodeType === 3) node = node.parentElement;
  return Boolean(
    node?.closest?.("img") && target.contains(node.closest("img")) ||
    document.querySelector("#page-content img.selected,#page-content .media-wrapper.selected img,#page-content .selected img") ||
    (document.activeElement?.tagName === "IMG" && target.contains(document.activeElement))
  );
}

function hasTable() {
  const target = editor();
  if (!target) return false;
  const selection = window.getSelection();
  let node = selection?.anchorNode || document.activeElement;
  if (node?.nodeType === 3) node = node.parentElement;
  return Boolean(
    node?.closest?.("table") && target.contains(node.closest("table")) ||
    document.querySelector("#page-content table.selected,#page-content .media-wrapper.selected table") ||
    strictCurrentBlock()?.closest?.("table")
  );
}

function hasChanges() { return Boolean(editor()?.querySelector("[data-change]")); }

const NON_EDITING_BUTTON_IDS = new Set([
  "copy-btn", "search-btn", "search-prev", "search-next", "search-close", "replace-input",
  "view-print-layout", "view-read-mode", "view-web-layout", "view-draft", "view-outline", "view-navigation", "view-ruler", "view-split", "view-new-window",
  "zoom-out", "zoom-in", "zoom-100", "zoom-page-width", "zoom-one-page", "zoom-two-pages", "zoom-range",
  "print", "print-btn", "file-print", "export", "export-btn", "file-export", "preview", "preview-btn", "preview-print", "preview-download",
  "file-new", "file-open", "file-save", "file-save-as", "file-options", "editor-new-book-btn",
  "help-shortcuts", "help-guide", "help-support", "help-feedback", "shortcuts-btn",
  "image-editor-cancel", "image-editor-close", "table-editor-cancel", "table-create-cancel", "quick-close", "image-crop-cancel",
  "run-accessibility", "update-word-count", "refresh-versions", "refresh-references", "refresh-recipients",
  "proofread-status", "proofread-split-toggle", "proofread-spell-check", "proofread-grammar-check", "proofread-full-check", "proofread-clarity", "spell-toggle-btn",
  "ribbon-collapse", "ribbon-display-options", "ribbon-customize", "ribbon-customization-close", "ribbon-reset", "ribbon-show-all",
  "document-navigation", "nav-heading", "render-document-navigation",
]);
const NON_EDITING_BUTTON_CLASSES = ["nav-heading", "nav-item", "chapter-item", "wb-board-item", "toast-close", "modal-close"];
const EDITING_BUTTON_IDS = new Set([
  "format-painter", "format-painter-lock", "cut-btn", "paste-btn", "paste-split-toggle", "paste-special",
  "bold-btn", "italic-btn", "underline-btn", "strike-btn", "code-btn", "sub-btn", "sup-btn", "link-btn", "clear-format-btn", "outdent-btn", "indent-btn",
  "align-left", "align-center", "align-right", "align-justify", "bullets", "numbers", "insert-image", "insert-drawing", "insert-table",
  "insert-shape-btn", "apply-shape-style", "insert-chart", "insert-equation", "insert-symbol", "insert-page-number", "insert-page-count", "insert-page-number-caption",
  "insert-header", "insert-footer", "apply-image-alt", "image-decorative", "insert-image-caption", "apply-object-wrapping", "insert-figure-caption", "word-import",
  "insert-toc", "refresh-toc", "refresh-cross-refs", "insert-footnote", "insert-endnote", "insert-caption-figure", "insert-caption-table", "insert-caption-equation", "insert-table-of-figures", "insert-table-of-tables", "insert-table-of-equations",
  "insert-bookmark", "insert-cross-ref", "insert-citation", "add-reference", "delete-reference", "insert-bibliography", "insert-index-entry", "insert-index",
  "create-named-style", "apply-named-style", "modify-named-style", "reset-named-style", "delete-named-style", "apply-paragraph-spacing", "apply-line-spacing", "apply-accent-color",
  "create-theme", "delete-theme", "reset-theme", "document-theme", "page-color", "document-accent-color",
  "add-comment", "track-changes-toggle", "accept-change", "reject-change", "accept-all-changes", "reject-all-changes", "save-version", "restore",
  "insert-merge-field", "preview-recipient", "finish-mail-merge", "insert-section", "insert-shape", "insert-image-caption", "insert-figure-caption",
  "image-insert-url", "draw-insert", "draw-clear", "open-drawing", "open-quick-draw-expansion", "open-whiteboards-expansion", "open-image-editor-expansion", "open-table-editor-expansion",
]);
const EDITING_DATA_ATTRIBUTES = ["data-paste-mode", "data-break", "data-style-preview", "data-preview-color", "data-preview-highlight", "data-style-action", "data-theme-id", "data-shape", "data-symbol", "data-change-action", "data-comment-action", "data-version-action", "data-ref-action"];

function isEditingButton(button) {
  if (!button) return false;
  const id = button.id || "";
  if (NON_EDITING_BUTTON_IDS.has(id)) return false;
  if (id === "copy-btn" || id === "view-read-mode" || id === "view-print-layout") return false;
  if (id.startsWith("view-") || id.startsWith("file-") || id.startsWith("help-") || id.startsWith("zoom-") || id.startsWith("print") || id.startsWith("export")) return false;
  if (NON_EDITING_BUTTON_CLASSES.some((className) => button.classList?.contains(className))) return false;
  if (button.classList?.contains("dialog-box-launcher")) return true;
  if (button.hasAttribute?.("data-wb-tool") || button.hasAttribute?.("data-quick-tool")) return true;
  if (button.classList?.contains("bubble-btn") || button.classList?.contains("sp-use") || button.classList?.contains("sp-alternative") || button.classList?.contains("sp-variant")) {
    const act = button.dataset.act || ""; return !["close", "dock-left", "dock-right", "dock-bottom", "float", "tools"].includes(act);
  }
  if (button.classList?.contains("formatting-toolbar")) return true;
  if (button.closest?.(".formatting-toolbar")) return true;
  if (button.classList?.contains("media-action") || button.classList?.contains("media-handle")) return true;
  if (button.classList?.contains("style-gallery-item") || button.classList?.contains("color-swatch") || button.classList?.contains("theme-card") || button.classList?.contains("named-style-card") || button.classList?.contains("shape-gallery-item") || button.classList?.contains("symbol-btn")) return true;
  if (EDITING_BUTTON_IDS.has(id)) return true;
  if (id.startsWith("insert-") || id.startsWith("apply-") || id.startsWith("create-") || id.startsWith("delete-") || id.startsWith("reset-") || id.startsWith("modify-") || id.startsWith("replace-") || id.startsWith("image-") || id.startsWith("table-")) return true;
  if (EDITING_DATA_ATTRIBUTES.some((attribute) => button.hasAttribute?.(attribute))) {
    const commentAction = button.getAttribute("data-comment-action");
    const versionAction = button.getAttribute("data-version-action");
    const refAction = button.getAttribute("data-ref-action");
    const changeAction = button.getAttribute("data-change-action");
    if (commentAction === "goto") return false;
    if (versionAction === null && refAction === null && changeAction === null) return true;
    if (commentAction) return !["goto"].includes(commentAction);
    if (versionAction) return versionAction === "restore";
    if (refAction) return refAction === "insert" || refAction === "delete";
    if (changeAction) return changeAction === "accept" || changeAction === "reject";
    return true;
  }
  return false;
}

function contextualDisabled(button, context) {
  const id = button.id || "";
  const insertion = context.hasInsertionPoint;
  const selection = context.hasSelection;
  const target = context.render;
  const formattingInsertionCommands = new Set([
    "bold-btn", "italic-btn", "underline-btn", "strike-btn", "code-btn", "sub-btn", "sup-btn", "link-btn", "clear-format-btn",
    "outdent-btn", "indent-btn", "align-left", "align-center", "align-right", "align-justify", "bullets", "numbers",
  ]);
  if (id === "copy-btn") return !selection;
  if (id === "cut-btn") return !selection;
  if (id === "paste-btn" || id === "paste-split-toggle" || id === "paste-special" || button.hasAttribute?.("data-paste-mode")) return !insertion || !context.clipboardAvailable || context.clipboardPermissionDenied;
  if (id === "format-painter") return !target || (!insertion && !context.formatSource);
  if (id === "format-painter-lock") return !target || (!insertion && !context.formatSource);
  if (id === "clear-format-btn") return !insertion;
  if (formattingInsertionCommands.has(id)) return !insertion;
  if (id === "outdent-btn" && insertion && !context.inList) {
    const block = context.currentBlock;
    const indented = Boolean(block?.style?.marginLeft || block?.style?.paddingLeft || block?.style?.textIndent);
    if (!indented) return true;
  }
  if (button.classList?.contains("formatting-toolbar")) return !target;
  if (button.classList?.contains("style-gallery-item") || button.classList?.contains("color-swatch") || button.classList?.contains("symbol-btn") || button.classList?.contains("named-style-card")) return !insertion;
  if (button.classList?.contains("shape-gallery-item")) return !target;
  if (button.classList?.contains("theme-card")) return !target;
  if (id === "insert-shape-btn" || id === "insert-chart" || id === "insert-equation" || id === "insert-image" || id === "insert-drawing" || id === "insert-table") return !target;
  if (id === "apply-shape-style") return !findSelectedShape();
  if (id === "apply-image-alt" || id === "image-decorative" || id === "apply-object-wrapping" || id === "image-edit-btn") return !context.hasImage;
  if (id === "insert-image-caption" || id === "insert-figure-caption") return !context.hasImage;
  if (id === "table-edit-btn") return !(context.inTable || context.hasTable);
  if (id === "image-resize") return !context.hasImage; // component-level checks dimensions as well
  if (id === "add-comment") return !insertion || !(document.getElementById("comment-input")?.value || "").trim();
  if (button.getAttribute?.("data-comment-action") === "reply") return !(button.parentElement?.querySelector(".comment-reply-input")?.value || "").trim();
  if (id === "accept-change" || id === "reject-change" || id === "accept-all-changes" || id === "reject-all-changes" || button.hasAttribute?.("data-change-action")) return !context.hasChanges;
  if (id === "insert-citation" || id === "insert-bibliography") return !insertion;
  if (id === "apply-named-style" || id === "modify-named-style" || id === "reset-named-style" || id === "delete-named-style") return !(document.getElementById("named-style-select")?.value || "");
  if (id === "delete-theme") { const currentTheme = document.getElementById("document-theme")?.value || currentLayout.theme; return !(currentLayout.customThemes || []).some((theme) => theme.id === currentTheme); }
  if (id === "insert-bookmark" || id === "insert-cross-ref" || id === "insert-index-entry") return !insertion;
  return false;
}

const renderDisabledState = new WeakMap();
const readOnlyFormState = new WeakMap();

function updateRenderDisabled(button, contextual = false, protectedView = false) {
  if (!button) return;
  const renderOwned = button.dataset?.ribbonRenderDisabled === "true";
  const protectedOwned = button.dataset?.protectedViewDisabled === "true";
  let state = renderDisabledState.get(button);
  if (!state) { state = { appDisabled: Boolean(button.disabled) && !renderOwned && !protectedOwned }; renderDisabledState.set(button, state); }
  if (!renderOwned && !protectedOwned) state.appDisabled = Boolean(button.disabled);
  const nextDisabled = Boolean(state.appDisabled || contextual || protectedView);
  setButtonDisabled(button, nextDisabled);
  if (button.dataset) {
    if (contextual) button.dataset.ribbonRenderDisabled = "true"; else delete button.dataset.ribbonRenderDisabled;
    if (protectedView) button.dataset.protectedViewDisabled = "true"; else delete button.dataset.protectedViewDisabled;
  }
  return button;
}

function setProtectedDisabled(button, disabled, contextual = false) { return updateRenderDisabled(button, contextual, Boolean(disabled)); }

function syncRenderedReadOnlyControls(readOnly) {
  const controls = [...document.querySelectorAll(".formatting-toolbar input,.formatting-toolbar select,.formatting-toolbar textarea,.properties-inspector input,.properties-inspector select,.properties-inspector textarea")];
  controls.forEach((control) => {
    if (readOnly) {
      if (!readOnlyFormState.has(control)) readOnlyFormState.set(control, Boolean(control.disabled));
      control.disabled = true; control.setAttribute("aria-disabled", "true");
    } else if (readOnlyFormState.has(control)) {
      control.disabled = readOnlyFormState.get(control); control.removeAttribute("aria-disabled"); readOnlyFormState.delete(control);
      if (!control.disabled) control.setAttribute("aria-disabled", "false");
    }
  });
}

let clipboardPermissionState = "unknown";
let clipboardPermissionDenied = false;

function clipboardAvailable() { return Boolean(navigator.clipboard?.readText || navigator.clipboard?.read); }

async function syncClipboardPermission() {
  if (!navigator.permissions?.query || !clipboardAvailable()) return;
  try {
    const status = await navigator.permissions.query({ name: "clipboard-read" });
    clipboardPermissionState = status.state;
    clipboardPermissionDenied = status.state === "denied";
    status.onchange = () => { clipboardPermissionState = status.state; clipboardPermissionDenied = status.state === "denied"; renderRibbonState(); };
    renderRibbonState();
  } catch { /* permission query not supported for this browser */ }
}

function renderRibbonState() {
  const target = editor();
  const readOnly = isEditorReadOnly();
  const currentBlock = strictCurrentBlock();
  const context = {
    render: Boolean(target),
    readOnly,
    hasSelection: hasSelection(),
    hasInsertionPoint: hasInsertionPoint(),
    currentBlock,
    inList: Boolean(currentBlock?.closest?.("ul,ol,li")),
    inTable: Boolean(currentBlock?.closest?.("table,td,th") || hasTable()),
    hasImage: hasImage(),
    hasTable: hasTable(),
    hasChanges: hasChanges(),
    formatSource: Boolean(formatSource),
    formatPainterOnce,
    history: Boolean(document.getElementById("undo-btn") || document.getElementById("redo-btn")),
    protectedView: document.body?.classList.contains("protected-view"),
    clipboardAvailable: clipboardAvailable(),
    clipboardPermissionDenied: clipboardPermissionDenied || clipboardPermissionState === "denied",
  };
  syncRenderedReadOnlyControls(readOnly);
  const buttons = [...document.querySelectorAll("button,[role=\"button\"]")];
  buttons.forEach((button) => {
    if (button.classList?.contains("command-result")) {
      const command = commandPaletteCommands[Number(button.dataset.commandIndex)] || null;
      const requiresEditing = commandRequiresEditing(command);
      updateRenderDisabled(button, !command, readOnly && requiresEditing);
      return;
    }
    const findReplaceDisabled = (() => {
      const id = button.id || "";
      const hasMatches = Boolean(editor()?.querySelector("mark.search-hit"));
      const query = Boolean((document.getElementById("search-input")?.value || "").trim());
      if (id === "search-prev" || id === "search-next") return !hasMatches;
      if (id === "replace-btn") return !hasMatches;
      if (id === "replace-all-btn") return !query || !hasMatches;
      if (id === "replace-all-book-btn") return !query || !projectId();
      return null;
    })();
    updateRenderDisabled(button, contextualDisabled(button, context) || findReplaceDisabled === true, readOnly && isEditingButton(button));
  });

  // Merged split controls reflect their children without owning their child state.
  document.querySelectorAll(".split-button,.media-inline-toolbar").forEach((container) => {
    const childButtons = [...container.querySelectorAll("button,[role=\"button\"]")];
    const disabled = childButtons.length ? childButtons.every((child) => isButtonDisabled(child)) : readOnly;
    container.classList?.toggle("is-disabled", disabled); container.classList?.toggle("disabled", disabled); container.classList?.toggle("inactive", disabled); container.setAttribute("aria-disabled", String(disabled));
  });

  document.querySelectorAll(".media-handle").forEach((handle) => {
    updateRenderDisabled(handle, false, readOnly);
  });

  const formatPainter = document.getElementById("format-painter");
  if (formatPainter) formatPainter.setAttribute("aria-pressed", String(Boolean(formatSource)));
  const painterKeep = document.getElementById("format-painter-lock");
  if (painterKeep) painterKeep.setAttribute("aria-pressed", String(Boolean(formatSource && formatPainterOnce)));

  // Disabled controls cannot leave stale live-preview artifacts behind.
  if (readOnly && canvasPreviewSnapshot) cancelCanvasPreview();

  if (document.body?.classList.contains("keytips-visible") && !keytipsRebuilding) showKeyTips();
  document.dispatchEvent(new Event("render-ribbon-state"));
}

function renderScreenTips(root = document) { applyScreenTips(root); }
function renderKeyTips() { showKeyTips(); }


function prepareGroupDropdowns(root = document) {
  const groups = [...(root.querySelectorAll?.(".formatting-toolbar .ribbon-group") || [])];
  groups.forEach((group) => {
    if (group.querySelector(".ribbon-group-menu-btn")) return;
    const content = group.querySelector(".ribbon-group-content");
    if (!content) return;
    const label = group.querySelector(".ribbon-group-label")?.textContent || group.getAttribute("aria-label") || "Commands";
    const button = document.createElement("button");
    button.type = "button";
    button.className = "ribbon-group-menu-btn";
    button.title = `${label} commands`;
    button.setAttribute("aria-label", `${label} commands`);
    button.setAttribute("aria-expanded", "false");
    button.innerHTML = `<i data-lucide="ellipsis" aria-hidden="true"></i><span class="group-menu-label">${escapeHtml(label)}</span>`;
    button.addEventListener("click", (event) => {
      event.stopPropagation();
      const open = !group.classList.contains("group-open");
      document.querySelectorAll(".formatting-toolbar .ribbon-group.group-open").forEach((item) => { item.classList.remove("group-open"); item.querySelector(".ribbon-group-menu-btn")?.setAttribute("aria-expanded", "false"); });
      group.classList.toggle("group-open", open); button.setAttribute("aria-expanded", String(open));
    });
    group.insertBefore(button, content);
  });
}

function updateRibbonDensity() {
  const width = window.innerWidth || document.documentElement.clientWidth || 1200;
  document.body.classList.toggle("ribbon-compact", width <= 1150);
  document.body.classList.toggle("ribbon-icon-only", width <= 900);
  document.body.classList.toggle("ribbon-group-dropdowns", width <= 760);
  document.body.classList.toggle("ribbon-touch-mode", document.body.classList.contains("touch-mode"));
  if (width > 760) document.querySelectorAll(".formatting-toolbar .ribbon-group.group-open").forEach((group) => group.classList.remove("group-open"));
}

const KEYTIP_CHARS = "1234567890ABCDEFGHIJKLMNOPQRSTUVWXYZ";
let keytipsRebuilding = false;

function showKeyTips() {
  keytipsRebuilding = true;
  try {
    renderRibbonState(); renderScreenTips();
    document.querySelectorAll(".keytip").forEach((badge) => badge.remove());
    const buttons = [...document.querySelectorAll(".ribbon-tabs [data-ribbon-tab],.formatting-toolbar button,.expansion-panel button")].filter((button) => !button.hidden && !isButtonDisabled(button));
    let index = 0;
    buttons.forEach((button) => {
      const key = KEYTIP_CHARS[index % KEYTIP_CHARS.length]; index += 1; button.dataset.keytip = key;
      const badge = document.createElement("span"); badge.className = "keytip"; badge.setAttribute("aria-hidden", "true"); badge.textContent = key; badge.hidden = false; button.append(badge);
    });
    document.body.classList.add("keytips-visible");
  } finally { keytipsRebuilding = false; }
}

function hideKeyTips() { document.body.classList.remove("keytips-visible"); }

function setupRibbonPatterns() {
  applyScreenTips(); prepareGroupDropdowns(); renderRibbonState(); updateRibbonDensity(); syncClipboardPermission();
  document.addEventListener("click", () => document.querySelectorAll(".formatting-toolbar .ribbon-group.group-open").forEach((group) => { group.classList.remove("group-open"); group.querySelector(".ribbon-group-menu-btn")?.setAttribute("aria-expanded", "false"); }));
  window.addEventListener("resize", updateRibbonDensity);
  // KeyTips remain open until a key is pressed or Escape dismisses them.
}

function queryCommandStateSafe(command) { try { return Boolean(document.queryCommandState(command)); } catch { return false; } }
function queryCommandValueSafe(command) { try { return document.queryCommandValue(command) || ""; } catch { return ""; } }

function injectRibbonDialogs() {
  if (document.getElementById("ribbon-dialog")) return;
  const modal = document.createElement("div");
  modal.id = "ribbon-dialog"; modal.className = "modal ribbon-dialog"; modal.style.display = "none"; modal.setAttribute("aria-hidden", "true"); modal.setAttribute("role", "dialog"); modal.setAttribute("aria-modal", "true");
  modal.innerHTML = `<div class="modal-backdrop" data-close="ribbon-dialog"></div><div class="modal-content"><div class="modal-header"><h2 id="ribbon-dialog-title">Formatting</h2><button type="button" class="modal-close" data-close="ribbon-dialog" aria-label="Close"><i data-lucide="x"></i></button></div><div class="modal-body" id="ribbon-dialog-body"></div></div>`;
  document.body.append(modal); modal.querySelectorAll("[data-close]").forEach((button) => button.addEventListener("click", closeRibbonDialog));
}

function closeRibbonDialog() { const modal = document.getElementById("ribbon-dialog"); if (!modal) return; modal.style.display = "none"; modal.setAttribute("aria-hidden", "true"); }
function openRibbonDialog(type = "font") { showRibbonDialog(type); }

function showRibbonDialog(type = "font") {
  injectRibbonDialogs();
  const modal = document.getElementById("ribbon-dialog"); const body = document.getElementById("ribbon-dialog-body"); const title = document.getElementById("ribbon-dialog-title"); if (!modal || !body) return;
  if (type === "paragraph") renderParagraphDialog(body); else if (type === "styles") renderStylesDialog(body); else renderFontDialog(body);
  if (title) title.textContent = type === "paragraph" ? "Paragraph" : type === "styles" ? "Styles" : "Font";
  modal.style.display = "flex"; modal.removeAttribute("aria-hidden"); refreshIcons(modal); body.querySelector("input,select,button")?.focus();
}

function renderFontDialog(body) {
  const fontSource = document.getElementById("font-family");
  const currentFont = queryCommandValueSafe("fontName").split(",")[0].replace(/['\"]/g, "").trim();
  const currentSize = document.getElementById("text-size")?.value || document.getElementById("font-size")?.value || "12";
  const currentColor = document.getElementById("toolbar-text-color")?.value || document.getElementById("text-color")?.value || "#111827";
  body.innerHTML = `
    <form id="font-dialog-form" class="expansion-section">
      <label>Font family<select id="font-dialog-family">${fontSource?.innerHTML || '<option value="Inter">Inter</option>'}</select></label>
      <label>Font size<input id="font-dialog-size" type="number" min="6" max="144" value="${escapeHtml(currentSize)}"></label>
      <label>Text colour<input id="font-dialog-color" type="color" value="${escapeHtml(currentColor)}"></label>
      <fieldset><legend>Font style</legend><label class="check"><input type="checkbox" id="font-dialog-bold" ${queryCommandStateSafe("bold") ? "checked" : ""}> Bold</label><label class="check"><input type="checkbox" id="font-dialog-italic" ${queryCommandStateSafe("italic") ? "checked" : ""}> Italic</label><label class="check"><input type="checkbox" id="font-dialog-underline" ${queryCommandStateSafe("underline") ? "checked" : ""}> Underline</label><label class="check"><input type="checkbox" id="font-dialog-strike" ${queryCommandStateSafe("strikeThrough") ? "checked" : ""}> Strikethrough</label></fieldset>
      <div class="modal-actions"><button type="button" id="font-dialog-clear">Clear formatting</button><button type="submit">Apply</button></div>
    </form>`;
  const family = document.getElementById("font-dialog-family"); if (family && currentFont) { const match = [...family.options].find((option) => option.value.toLowerCase() === currentFont.toLowerCase()); if (match) family.value = match.value; }
  document.getElementById("font-dialog-clear")?.addEventListener("click", () => { document.getElementById("clear-format-btn")?.click(); closeRibbonDialog(); });
  document.getElementById("font-dialog-form")?.addEventListener("submit", (event) => { event.preventDefault(); applyFontDialog(); });
}

function setFormattingCommand(command, wanted) { if (queryCommandStateSafe(command) !== wanted) document.execCommand(command); }
function applyFontDialog() {
  const family = document.getElementById("font-dialog-family"); const toolbarFamily = document.getElementById("font-family"); if (family && toolbarFamily) { toolbarFamily.value = family.value; toolbarFamily.dispatchEvent(new Event("change", { bubbles: true })); }
  const size = Number(document.getElementById("font-dialog-size")?.value) || 12; const inspectorSize = document.getElementById("text-size"); if (inspectorSize) { inspectorSize.value = String(size); inspectorSize.dispatchEvent(new Event("change", { bubbles: true })); }
  const color = document.getElementById("font-dialog-color")?.value; const toolbarColor = document.getElementById("toolbar-text-color"); if (color && toolbarColor) { toolbarColor.value = color; toolbarColor.dispatchEvent(new Event("change", { bubbles: true })); }
  setFormattingCommand("bold", document.getElementById("font-dialog-bold")?.checked || false); setFormattingCommand("italic", document.getElementById("font-dialog-italic")?.checked || false); setFormattingCommand("underline", document.getElementById("font-dialog-underline")?.checked || false); setFormattingCommand("strikeThrough", document.getElementById("font-dialog-strike")?.checked || false); changed(); closeRibbonDialog();
}

function renderParagraphDialog(body) {
  const read = (id, fallback = "0") => document.getElementById(id)?.value || fallback;
  body.innerHTML = `
    <form id="paragraph-dialog-form" class="expansion-section">
      <label>Alignment<select id="paragraph-dialog-align"><option value="justifyLeft">Left</option><option value="justifyCenter">Center</option><option value="justifyRight">Right</option><option value="justifyFull">Justified</option></select></label>
      <div class="margin-grid"><label>Space before<input id="paragraph-dialog-space-before" type="number" min="0" value="${escapeHtml(read("space-before"))}"></label><label>Space after<input id="paragraph-dialog-space-after" type="number" min="0" value="${escapeHtml(read("space-after", "8"))}"></label><label>Left indent<input id="paragraph-dialog-left-indent" type="number" min="0" value="${escapeHtml(read("left-indent"))}"></label><label>Right indent<input id="paragraph-dialog-right-indent" type="number" min="0" value="${escapeHtml(read("right-indent"))}"></label><label>First-line indent<input id="paragraph-dialog-first-line-indent" type="number" value="${escapeHtml(read("first-line-indent"))}"></label><label>Line height<input id="paragraph-dialog-line-height" type="number" min="0.8" max="3" step="0.05" value="${escapeHtml(read("paragraph-line-height", "1.8"))}"></label></div>
      <label class="check"><input type="checkbox" id="paragraph-dialog-hanging" ${document.getElementById("hanging-indent")?.checked ? "checked" : ""}> Hanging indent</label>
      <div class="modal-actions"><button type="submit">Apply</button></div>
    </form>`;
  document.getElementById("paragraph-dialog-form")?.addEventListener("submit", (event) => { event.preventDefault(); applyParagraphDialog(); });
}

function copyDialogValue(from, to) { const source = document.getElementById(from); const target = document.getElementById(to); if (source && target) target.value = source.value; }
function applyParagraphDialog() {
  const align = document.getElementById("paragraph-dialog-align")?.value || "justifyLeft"; document.execCommand(align);
  copyDialogValue("paragraph-dialog-space-before", "space-before"); copyDialogValue("paragraph-dialog-space-after", "space-after"); copyDialogValue("paragraph-dialog-left-indent", "left-indent"); copyDialogValue("paragraph-dialog-right-indent", "right-indent"); copyDialogValue("paragraph-dialog-first-line-indent", "first-line-indent"); copyDialogValue("paragraph-dialog-line-height", "paragraph-line-height");
  const hanging = document.getElementById("hanging-indent"); if (hanging) hanging.checked = document.getElementById("paragraph-dialog-hanging")?.checked || false;
  applyParagraphSpacing(); closeRibbonDialog();
}

function renderStylesDialog(body) { renderNamedStyles(); body.innerHTML = `<div class="expansion-section"><p>Apply, create, modify, reset, or remove named styles.</p><select id="dialog-named-style">${[...(document.getElementById("named-style-select")?.options || [])].map((option) => `<option value="${escapeHtml(option.value)}">${escapeHtml(option.textContent)}</option>`).join("")}</select><button type="button" id="dialog-apply-style">Apply named style</button><button type="button" id="dialog-open-named-styles">Named Styles pane</button></div>`; document.getElementById("dialog-apply-style")?.addEventListener("click", () => { const value = document.getElementById("dialog-named-style")?.value; if (value) applyNamedStyle(value); closeRibbonDialog(); }); document.getElementById("dialog-open-named-styles")?.addEventListener("click", () => { selectRibbonTab("design"); closeRibbonDialog(); }); }

function addRibbonDialogLaunchers() {
  document.querySelectorAll(".formatting-toolbar .ribbon-group").forEach((group) => {
    if (group.querySelector(".dialog-box-launcher")) return;
    const label = group.querySelector(".ribbon-group-label")?.textContent || "";
    let type = ""; if (label === "Font") type = "font"; if (label === "Paragraph") type = "paragraph"; if (label === "Styles") type = "styles";
    if (!type) return;
    const button = document.createElement("button"); button.type = "button"; button.className = "dialog-box-launcher"; button.title = `${label} settings`; button.setAttribute("aria-label", `${label} settings`); button.innerHTML = '<i data-lucide="chevron-down" aria-hidden="true"></i>'; button.addEventListener("click", (event) => { event.stopPropagation(); showRibbonDialog(type); }); group.append(button);
  });
}

function openTaskPane(type = "styles") {
  if (type === "navigation") { document.getElementById("view-navigation")?.click(); document.getElementById("document-navigation")?.removeAttribute("hidden"); return; }
  document.querySelector(".properties-inspector")?.removeAttribute("hidden"); document.querySelector('.inspector-tab[data-tab="text"]')?.click(); selectRibbonTab("design"); document.getElementById("named-style-name")?.focus();
}

let canvasPreviewSnapshot = null;
let themePreviewOriginal = null;

function captureCanvasSnapshot() {
  const target = editor(); if (!target) return null;
  const sel = window.getSelection(); let range = null;
  if (sel?.rangeCount && target.contains(sel.anchorNode)) range = sel.getRangeAt(0).cloneRange();
  return { html: target.innerHTML, range };
}

function restoreCanvasSnapshot(snapshot) {
  const target = editor(); if (!target || !snapshot) return;
  target.innerHTML = snapshot.html;
  const sel = window.getSelection(); if (!sel) return; sel.removeAllRanges();
  const range = snapshot.range; if (!range) return;
  const startConnected = range.startContainer === target || target.contains(range.startContainer); const endConnected = range.endContainer === target || target.contains(range.endContainer);
  if (startConnected && endConnected) { try { sel.addRange(range.cloneRange()); } catch { /* range changed */ } }
}

function startCanvasPreview(mutate) {
  const target = editor(); if (!target) return;
  if (!canvasPreviewSnapshot) canvasPreviewSnapshot = captureCanvasSnapshot(); else restoreCanvasSnapshot(canvasPreviewSnapshot);
  mutate();
}

function cancelCanvasPreview() { if (!canvasPreviewSnapshot) return; restoreCanvasSnapshot(canvasPreviewSnapshot); canvasPreviewSnapshot = null; }
function commitCanvasPreview(mutate) { const snapshot = canvasPreviewSnapshot; if (snapshot) { restoreCanvasSnapshot(snapshot); canvasPreviewSnapshot = null; } mutate(); changed(); }

function applyBlockStylePreview(value) {
  const map = { normal:"p", h1:"h1", h2:"h2", h3:"h3", h4:"h4", h5:"h5", h6:"h6", quote:"blockquote", title:"p", subtitle:"p", body:"p", emphasis:"p", strong:"p", "intense-quote":"blockquote", "list-paragraph":"p", caption:"p" };
  document.execCommand("formatBlock", false, map[value] || "p");
  let block = currentBlock(); if (!block) return;
  ["caption","title","subtitle","body","emphasis","strong","intense-quote","list-paragraph","named-style"].forEach((name) => block.classList.remove(name)); if (value !== "normal" && value !== map[value]) block.classList.add(value); if (value === "caption") block.classList.add("caption");
}

function renderStyleGallery() {
  const style = document.getElementById("text-style"); if (!style) return;
  let host = document.querySelector(".formatting-toolbar .style-gallery");
  if (!host) { const group = [...document.querySelectorAll(".formatting-toolbar .ribbon-group")].find((item) => item.querySelector("#text-style")); if (!group) return; host = document.createElement("div"); host.className = "style-gallery"; const anchor = group.querySelector(".dialog-box-launcher"); if (anchor) anchor.before(host); else group.append(host); }
  host.innerHTML = [...style.options].map((option) => `<button type="button" class="style-gallery-item" data-style-preview="${escapeHtml(option.value)}" title="${escapeHtml(option.textContent)}">${escapeHtml(option.textContent)}</button>`).join("");
  host.querySelectorAll("[data-style-preview]").forEach((button) => {
    const value = button.dataset.stylePreview || "normal";
    button.addEventListener("mouseenter", () => startCanvasPreview(() => applyBlockStylePreview(value)));
    button.addEventListener("mouseleave", cancelCanvasPreview);
    button.addEventListener("focus", () => startCanvasPreview(() => applyBlockStylePreview(value))); button.addEventListener("blur", cancelCanvasPreview);
    button.addEventListener("click", (event) => { event.preventDefault(); commitCanvasPreview(() => { style.value = value; style.dispatchEvent(new Event("change", { bubbles: true })); }); });
  });
  renderRibbonState();
}

const LIVE_PREVIEW_COLORS = ["#111827", "#374151", "#6b7280", "#dc2626", "#ea580c", "#d97706", "#059669", "#0284c7", "#2563eb", "#7c3aed", "#db2777", "#ffffff", "#f3f4f6", "#fef3c7", "#dbeafe", "#dcfce7", "#fee2e2", "#fce7f3"];

function renderColorGallery() {
  let host = document.querySelector(".formatting-toolbar .color-gallery");
  if (!host) { const group = [...document.querySelectorAll(".formatting-toolbar .ribbon-group")].find((item) => item.querySelector("#toolbar-text-color")); if (!group) return; host = document.createElement("div"); host.className = "color-gallery"; const anchor = group.querySelector(".dialog-box-launcher"); if (anchor) anchor.before(host); else group.append(host); }
  host.innerHTML = LIVE_PREVIEW_COLORS.map((color) => `<button type="button" class="color-swatch" data-preview-color="${color}" style="--swatch:${color}" title="${color}" aria-label="Text colour ${color}"></button>`).join("") + LIVE_PREVIEW_COLORS.map((color) => `<button type="button" class="color-swatch highlight-swatch" data-preview-highlight="${color}" style="--swatch:${color}" title="Highlight ${color}" aria-label="Highlight colour ${color}"></button>`).join("");
  host.querySelectorAll("[data-preview-color],[data-preview-highlight]").forEach((button) => {
    const color = button.dataset.previewColor || button.dataset.previewHighlight || "#111827"; const command = button.hasAttribute("data-preview-highlight") ? "hiliteColor" : "foreColor";
    button.addEventListener("mouseenter", () => startCanvasPreview(() => { document.execCommand("styleWithCSS", false, true); document.execCommand(command, false, color); }));
    button.addEventListener("mouseleave", cancelCanvasPreview); button.addEventListener("focus", () => startCanvasPreview(() => document.execCommand(command, false, color))); button.addEventListener("blur", cancelCanvasPreview);
    button.addEventListener("click", (event) => { event.preventDefault(); commitCanvasPreview(() => { document.execCommand("styleWithCSS", false, true); document.execCommand(command, false, color); }); });
  });
  renderRibbonState();
}

function setupLivePreview() { renderStyleGallery(); renderColorGallery(); }

function mountExpansion() {
  injectTabs();
  injectFormattingControls();
  injectInsertPanel();
  injectDesignPanel();
  injectLayoutPanel();
  injectReferencesPanel();
  injectReviewPanel();
  injectViewPanel();
  injectFilePanel();
  injectHelpPanel();
  injectCommandPalette();
  injectMailingsPanel();
  injectDrawPanel();
  injectContextualPanels();
  wireOriginalPageControls();
  enhanceRibbonButtons();
  enhanceRibbonGroups();
  scheduleRibbonIcons();
  injectRibbonDialogs();
  addRibbonDialogLaunchers();
  injectProofreadSplitButton();
  setupRibbonPatterns();
  setupLivePreview();
  syncEditorContentEditable();
  renderRibbonState();
  if (typeof MutationObserver !== "undefined") {
    const readOnlyObserver = new MutationObserver(() => { syncEditorContentEditable(); renderRibbonState(); });
    readOnlyObserver.observe(document.body, { attributes: true, attributeFilter: ["class"] });
  }
}

function wireOriginalPageControls() {
  document.getElementById("inspector-page-size")?.addEventListener("change", (event) => {
    updateLayout("pageSize", event.target.value);
    syncLayoutControls();
  });
  for (const side of ["top", "right", "bottom", "left"]) {
    document.getElementById(`inspector-margin-${side}`)?.addEventListener("input", (event) => {
      addMargin(side, (Number(event.target.value) || 0) / 72);
      syncLayoutControls();
    });
  }
  document.getElementById("inspector-orientation-portrait")?.addEventListener("change", () => updateLayout("orientation", "portrait"));
  document.getElementById("inspector-orientation-landscape")?.addEventListener("change", () => updateLayout("orientation", "landscape"));
}

function injectTabs() {
  if (document.querySelector(".ribbon-tabs")) return;
  const formatting = document.querySelector(".formatting-toolbar");
  if (!formatting) return;
  const tabs = document.createElement("div");
  tabs.className = "ribbon-tabs";
  tabs.setAttribute("role", "tablist");
  tabs.innerHTML =
    RIBBON_TABS.map(
      ([id, label, icon], i) =>
        `<button type="button" role="tab" data-ribbon-tab="${id}" class="${i === 1 ? "active" : ""}" aria-selected="${i === 1}"><i data-lucide="${icon}" aria-hidden="true"></i><span>${label}</span></button>`,
    ).join("") +
    `<button type="button" role="tab" data-ribbon-tab="image" class="contextual-image" hidden aria-selected="false"><i data-lucide="image" aria-hidden="true"></i><span>Picture Format</span></button>
     <button type="button" role="tab" data-ribbon-tab="table" class="contextual-table" hidden aria-selected="false"><i data-lucide="table" aria-hidden="true"></i><span>Table Design</span></button>
     <button type="button" id="ribbon-collapse" title="Collapse or expand ribbon"><i data-lucide="chevron-down" aria-hidden="true"></i></button><button type="button" id="ribbon-customize" title="Customize ribbon"><i data-lucide="settings" aria-hidden="true"></i></button>`;
  const displayOptionsButton = document.createElement("button");
  displayOptionsButton.type = "button";
  displayOptionsButton.id = "ribbon-display-options";
  displayOptionsButton.title = "Ribbon Display Options (Ctrl+F1)";
  displayOptionsButton.setAttribute("aria-label", "Ribbon Display Options");
  displayOptionsButton.innerHTML = '<i data-lucide="sliders-horizontal" aria-hidden="true"></i>';
  tabs.insertBefore(displayOptionsButton, tabs.querySelector("#ribbon-collapse"));

  const displayMenu = document.createElement("div");
  displayMenu.id = "ribbon-display-menu";
  displayMenu.className = "ribbon-display-menu";
  displayMenu.hidden = true;
  displayMenu.innerHTML = `
    <h4>Ribbon Display Options</h4>
    <label><input type="radio" name="ribbon-display-mode" value="always" checked> Always show Ribbon</label>
    <label><input type="radio" name="ribbon-display-mode" value="tabs-only"> Show tabs only</label>
    <label><input type="radio" name="ribbon-display-mode" value="full-screen"> Full-screen mode</label>
    <hr><h4>Spacing</h4>
    <label><input type="checkbox" id="ribbon-touch-mode"> Touch Mode</label>
    <p class="inspector-hint">Increase spacing for finger taps. Ctrl+F1 toggles tabs-only.</p>`;
  tabs.append(displayMenu);
  formatting.parentNode.insertBefore(tabs, formatting);
  ribbon = tabs;
  const panel = document.createElement("div");
  panel.className = "expansion-panel";
  panel.id = "expansion-panel";
  formatting.parentNode.insertBefore(panel, formatting.nextSibling);
  tabs.addEventListener("click", (e) => {
    const button = e.target.closest("[data-ribbon-tab]");
    if (!button) return;
    selectRibbonTab(button.dataset.ribbonTab);
  });
  document.getElementById("ribbon-collapse")?.addEventListener("click", () => {
    let mode = "always";
    try { mode = localStorage.getItem("scribbler.ribbon.displayMode") || "always"; } catch { /* ignore */ }
    applyRibbonDisplayMode(mode === "always" ? "tabs-only" : "always");
  });
  document.getElementById("ribbon-display-options")?.addEventListener("click", (event) => {
    event.stopPropagation(); const menu = document.getElementById("ribbon-display-menu"); if (!menu) return; menu.hidden = !menu.hidden; syncRibbonDisplayOptions();
  });
  document.querySelectorAll('[name="ribbon-display-mode"]').forEach((input) => input.addEventListener("change", () => { if (input.checked) applyRibbonDisplayMode(input.value); }));
  document.getElementById("ribbon-touch-mode")?.addEventListener("change", (event) => applyTouchMode(event.target.checked));
  document.addEventListener("click", (event) => { if (!event.target.closest?.("#ribbon-display-options,#ribbon-display-menu")) document.getElementById("ribbon-display-menu")?.setAttribute("hidden", ""); });
  document.getElementById("ribbon-customize")?.addEventListener("click", showRibbonCustomization);
  let savedMode = "always";
  try { savedMode = localStorage.getItem("scribbler.ribbon.displayMode") || (localStorage.getItem("scribbler.ribbon.collapsed") === "1" ? "tabs-only" : "always"); } catch { /* ignore */ }
  let touchMode = false; try { touchMode = localStorage.getItem("scribbler.ribbon.touchMode") === "1"; } catch { /* ignore */ }
  applyRibbonDisplayMode(savedMode); applyTouchMode(touchMode); syncRibbonDisplayOptions();
}

function syncRibbonDisplayOptions() {
  let mode = "always";
  try { mode = localStorage.getItem("scribbler.ribbon.displayMode") || (localStorage.getItem("scribbler.ribbon.collapsed") === "1" ? "tabs-only" : "always"); } catch { /* ignore */ }
  document.querySelectorAll('[name="ribbon-display-mode"]').forEach((input) => { input.checked = input.value === mode; });
  setChecked("ribbon-touch-mode", document.body.classList.contains("touch-mode"));
  const collapse = document.getElementById("ribbon-collapse"); if (collapse) collapse.setAttribute("aria-expanded", String(mode === "always" || mode === "full-screen"));
}

function applyRibbonDisplayMode(mode = "always") {
  const nextMode = ["always", "tabs-only", "full-screen"].includes(mode) ? mode : "always";
  const fullScreen = nextMode === "full-screen";
  document.body.classList.toggle("ribbon-collapsed", nextMode !== "always");
  document.body.classList.toggle("ribbon-full-screen", fullScreen);
  document.body.classList.toggle("zen", fullScreen);
  try {
    localStorage.setItem("scribbler.ribbon.displayMode", nextMode);
    localStorage.setItem("scribbler.ribbon.collapsed", nextMode === "always" ? "0" : "1");
    localStorage.setItem("scribbler.zen", fullScreen ? "1" : "0");
  } catch { /* ignore */ }
  const zenButton = document.getElementById("zen-btn"); if (zenButton) zenButton.setAttribute("aria-pressed", String(fullScreen));
  syncRibbonDisplayOptions(); updateRibbonDensity(); renderRibbonState();
  if (fullScreen) document.documentElement.requestFullscreen?.().catch?.(() => {});
  else if (document.fullscreenElement) document.exitFullscreen?.().catch?.(() => {});
}

function applyTouchMode(enabled) {
  document.body.classList.toggle("touch-mode", enabled); document.body.classList.toggle("ribbon-touch-mode", enabled);
  try { localStorage.setItem("scribbler.ribbon.touchMode", enabled ? "1" : "0"); } catch { /* ignore */ }
  updateRibbonDensity(); syncRibbonDisplayOptions();
}

function renderContextualTabs(event) {
  const eventTarget =
    event?.target?.nodeType === 1 && editor()?.contains(event.target)
      ? event.target
      : null;
  const selectedImage = Boolean(
    eventTarget?.closest?.("img") ||
    eventTarget?.matches?.("img") ||
    eventTarget?.closest?.(".media-wrapper")?.querySelector?.("img") ||
    document.querySelector("#page-content .media-wrapper.selected img,#page-content img.selected,#page-content .media-wrapper.selected .media[src]") ||
    insertedContentNode()?.matches?.("img") ||
    insertedContentNode()?.querySelector?.("img")
  );
  const selectedTable = Boolean(
    eventTarget?.closest?.("table") ||
    document.querySelector("#page-content table.selected,#page-content .media-wrapper.selected table") ||
    currentBlock()?.closest?.("table") ||
    insertedContentNode()?.closest?.("table")
  );
  const imageTab = document.querySelector(".contextual-image");
  const tableTab = document.querySelector(".contextual-table");
  if (imageTab) imageTab.hidden = !selectedImage;
  if (tableTab) tableTab.hidden = !selectedTable;
  const active = document.querySelector("[data-ribbon-tab].active")?.dataset.ribbonTab;
  if (active === "image" && !selectedImage) selectRibbonTab("home");
  if (active === "table" && !selectedTable) selectRibbonTab("home");
  renderRibbonState();
}

function selectRibbonTab(name) {
  document.querySelectorAll("[data-ribbon-tab]").forEach((button) => {
    const active = button.dataset.ribbonTab === name;
    button.classList.toggle("active", active);
    button.setAttribute("aria-selected", String(active));
  });
  document
    .querySelectorAll(".expansion-panel [data-panel]")
    .forEach((panel) => {
      panel.hidden = panel.dataset.panel !== name;
    });
  document.querySelectorAll("[data-panel]").forEach((panel) => {
    if (panel.closest(".expansion-panel"))
      panel.hidden = panel.dataset.panel !== name;
  });
  const home = name === "home";
  document
    .querySelector(".formatting-toolbar")
    ?.classList.toggle(
      "ribbon-home-hidden",
      !home && !document.body.classList.contains("ribbon-show-all"),
    );
  renderRibbonState();
}
function injectPanel(name, title, body, extraClass = "") {
  const panel = document.createElement("section");
  panel.dataset.panel = name;
  panel.className = `expansion-section ${extraClass}`;
  panel.hidden = name !== "home";
  panel.innerHTML = `<h4>${title}</h4>${body}`;
  document.getElementById("expansion-panel")?.append(panel);
  return panel;
}

function injectFormattingControls() {
  const formatting = document.querySelector(".formatting-toolbar");
  if (!formatting) return;
  // Extend the existing style menu without removing its current values.
  const style = document.getElementById("text-style");
  if (style) {
    const extras = [
      ["title", "Title"],
      ["subtitle", "Subtitle"],
      ["body", "Body"],
      ["emphasis", "Emphasis"],
      ["strong", "Strong"],
      ["intense-quote", "Intense Quote"],
      ["list-paragraph", "List Paragraph"],
      ["h5", "Heading 5"],
      ["h6", "Heading 6"],
    ];
    for (const [value, label] of extras) {
      if (![...style.options].some((option) => option.value === value)) {
        const option = document.createElement("option");
        option.value = value;
        option.textContent = label;
        style.append(option);
      }
    }
  }
  const group = document.createElement("div");
  group.className = "toolbar-group expansion-format-group";
  group.innerHTML = `
    <button type="button" class="toolbar-btn btn-with-icon" id="format-painter" title="Capture and apply formatting" aria-label="Format Painter" aria-pressed="false"><i data-lucide="paint-roller" aria-hidden="true"></i><span class="btn-label">Format Painter</span></button>
    <button type="button" class="toolbar-btn btn-with-icon" id="format-painter-lock" title="Apply captured formatting repeatedly" aria-label="Keep Format Painter active"><i data-lucide="lock" aria-hidden="true"></i><span class="btn-label">Keep</span></button>
  `;
  const clipboardGroup = document.createElement("div");
  clipboardGroup.className = "toolbar-group expansion-clipboard-group";
  clipboardGroup.innerHTML = `
    <button type="button" class="toolbar-btn btn-with-icon" id="copy-btn" title="Copy selection" aria-label="Copy" aria-keyshortcuts="Control+C Meta+C"><i data-lucide="copy" aria-hidden="true"></i><span class="btn-label">Copy</span></button>
    <button type="button" class="toolbar-btn btn-with-icon" id="cut-btn" title="Cut selection" aria-label="Cut" aria-keyshortcuts="Control+X Meta+X"><i data-lucide="scissors" aria-hidden="true"></i><span class="btn-label">Cut</span></button>
    <div class="split-button">
      <button type="button" class="toolbar-btn btn-with-icon" id="paste-btn" title="Paste from clipboard" aria-label="Paste" aria-keyshortcuts="Control+V Meta+V"><i data-lucide="clipboard-paste" aria-hidden="true"></i><span class="btn-label">Paste</span></button>
      <button type="button" class="split-toggle" id="paste-split-toggle" title="Paste options" aria-label="Paste options" aria-expanded="false" aria-controls="paste-split-menu"><i data-lucide="chevron-down" aria-hidden="true"></i></button>
      <div class="split-menu" id="paste-split-menu" hidden><button type="button" data-paste-mode="keep-source">Keep Source Formatting</button><button type="button" data-paste-mode="merge-formatting">Merge Formatting</button><button type="button" data-paste-mode="match-destination">Match Destination</button><button type="button" data-paste-mode="text-only">Keep Text Only</button></div>
    </div>
  `;
  formatting.append(group, clipboardGroup);
  [group, clipboardGroup].forEach((section) => section.querySelectorAll("button").forEach((button) => button.addEventListener("mousedown", (event) => event.preventDefault())));
  refreshIcons(group); refreshIcons(clipboardGroup);
  document.getElementById("format-painter")?.addEventListener("click", () => {
    if (isEditorReadOnly()) return;
    if (formatSource && formatPainterOnce) { formatSource = null; formatPainterOnce = false; }
    else if (formatSource && selectionInEditorNonEmpty()) { applyCapturedFormatting(); }
    else if (formatSource) { formatSource = null; formatPainterOnce = false; }
    else { captureFormatting(); formatPainterOnce = false; }
    renderRibbonState();
  });
  document
    .getElementById("format-painter-lock")
    ?.addEventListener("click", () => {
      if (isEditorReadOnly()) return;
      captureFormatting();
      formatPainterOnce = true;
      renderRibbonState();
    });
  document
    .getElementById("copy-btn")
    ?.addEventListener("click", () => copySelection("copy"));
  document.getElementById("cut-btn")?.addEventListener("click", () => {
    if (copySelection("cut")) changed();
  });
  document.getElementById("paste-btn")?.addEventListener("click", () => pasteClipboardMode("text-only"));
  document.getElementById("paste-split-toggle")?.addEventListener("click", (event) => {
    event.stopPropagation(); const menu = document.getElementById("paste-split-menu"); if (!menu) return; menu.hidden = !menu.hidden; event.currentTarget.setAttribute("aria-expanded", String(!menu.hidden));
  });
  document.querySelectorAll("[data-paste-mode]").forEach((button) => button.addEventListener("click", () => { pasteClipboardMode(button.dataset.pasteMode || "text-only"); document.getElementById("paste-split-menu")?.setAttribute("hidden", ""); document.getElementById("paste-split-toggle")?.setAttribute("aria-expanded", "false"); }));
  // Only paste automatically if a format-painter source is waiting.
  document.addEventListener(
    "mouseup",
    (event) => {
      if (event.target?.closest?.(".formatting-toolbar,.expansion-panel,.editor-topbar,.properties-inspector,.ribbon-tabs")) return;
      if (formatSource && selectionInEditorNonEmpty()) {
        applyCapturedFormatting();
        document
          .getElementById("format-painter")
          ?.setAttribute("aria-pressed", String(Boolean(formatSource)));
      }
    },
    true,
  ); // capture phase checks destination before toolbar mousedown
}

function selectionInEditorNonEmpty() {
  const sel = window.getSelection();
  const target = editor();
  return Boolean(
    sel?.rangeCount && !sel.isCollapsed && target?.contains(sel.anchorNode),
  );
}

function injectInsertPanel() {
  injectPanel(
    "insert",
    "Insert",
    `
  <section class="shape-gallery-panel" aria-label="Shape gallery">
    <input type="hidden" id="insert-shape" value="rect">
    <div class="shape-gallery-tools expansion-grid">
      <label>Search shapes<input id="shape-search" type="search" placeholder="Rectangle, arrow, cloud…"></label>
      <label>Fill<input type="color" id="shape-fill" value="#38bdf8"></label>
      <label class="check"><input type="checkbox" id="shape-fill-enabled" checked> Fill shape</label>
      <label>Stroke<input type="color" id="shape-stroke" value="#0f172a"></label>
      <label>Stroke width<input id="shape-stroke-width" type="number" min="0" max="24" step="0.5" value="4"></label>
      <label>Width (px)<input id="shape-width" type="number" min="8" max="1600" value="120"></label>
      <label>Height (px)<input id="shape-height" type="number" min="8" max="1600" value="120"></label>
      <label>Rotation°<input id="shape-rotation" type="number" min="-360" max="360" value="0"></label>
      <label>Opacity<input id="shape-opacity" type="range" min="0" max="100" value="100"></label>
      <label>Shadow<select id="shape-shadow"><option value="none">None</option><option value="drop">Drop shadow</option><option value="3d">3D shadow</option></select></label>
    </div>
    <div id="shape-gallery" class="shape-gallery" aria-label="Choose a shape"></div>
    <div class="shape-gallery-actions"><button type="button" id="insert-shape-btn" class="btn-primary"><i data-lucide="plus"></i> Insert selected shape</button><button type="button" id="apply-shape-style">Apply style to selected shape</button></div>
  </section>
  <h4>Symbols</h4><div class="expansion-grid"><label>Symbol<input id="symbol-search" placeholder="Search symbols"></label><div class="symbol-grid" id="symbol-grid"></div></div>
  <h4>Equations</h4><div class="expansion-grid"><label>Equation (LaTeX subset)<textarea id="equation-latex" rows="3">x^2 + y^2 = z^2</textarea></label><label class="check"><input type="checkbox" id="equation-display" checked> Display equation</label><label class="check"><input type="checkbox" id="equation-numbered"> Numbered</label><button type="button" id="insert-equation">Insert equation</button><div id="equation-preview" class="equation-preview"></div></div>
  <h4>Charts</h4><div class="expansion-grid"><label>Chart type<select id="chart-type"><option value="column">Column</option><option value="bar">Bar</option><option value="line">Line</option><option value="area">Area</option><option value="pie">Pie</option><option value="doughnut">Doughnut</option><option value="scatter">Scatter</option></select></label><label>Title<input id="chart-title" value="Chart"></label><label>Data (Label,Value per line)<textarea id="chart-data" rows="4">A,3\nB,7\nC,5</textarea></label><button type="button" id="insert-chart">Insert chart</button></div>
  <h4>Page Fields & Headers</h4><div class="expansion-grid"><label>Page number<button type="button" id="insert-page-number">Page number</button></label><button type="button" id="insert-page-count">Page count</button><button type="button" id="insert-page-number-caption">Insert page number field</button><button type="button" id="insert-header">Insert header</button><button type="button" id="insert-footer">Insert footer</button></div>
  <h4>Picture</h4><div class="expansion-grid"><label>Image alt text<input id="image-alt" placeholder="Describe image"></label><label>Image title<input id="image-title"></label><button type="button" id="apply-image-alt">Apply alt text</button><button type="button" id="image-decorative">Mark decorative</button><label>Caption<input id="image-caption" placeholder="Figure caption"></label><button type="button" id="insert-image-caption">Insert image caption</button><label>Wrapping<select id="object-wrapping"><option value="inline">In line with text</option><option value="left">Float left</option><option value="right">Float right</option><option value="center">Centered block</option><option value="full">Full width</option><option value="behind">Behind text</option><option value="front">In front of text</option><option value="square">Square wrapping</option><option value="tight">Tight wrapping</option></select></label><button type="button" id="apply-object-wrapping">Apply wrapping</button><button type="button" id="insert-figure-caption">Insert caption</button></div>
  <h4>Word Documents</h4><div class="expansion-grid"><label>Word document<input type="file" id="word-import-file" accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"></label><label>Import mode<select id="word-import-mode"><option value="insert">Insert at cursor</option><option value="replace">Replace current chapter</option></select></label><button type="button" id="word-import">Import DOCX</button></div>
  <h4>Paste</h4><div class="expansion-grid"><label>Paste special<select id="paste-special-mode"><option value="keep-source">Keep source formatting</option><option value="merge-formatting">Merge formatting</option><option value="match-destination">Match destination</option><option value="text-only">Keep text only</option></select></label><button type="button" id="paste-special">Paste special</button></div>`,
  );
  wireInsertPanel();
}
function renderShapeGallery(filter = "") {
  const host = document.getElementById("shape-gallery");
  if (!host) return;
  const query = String(filter || "").trim().toLowerCase();
  const shapes = SHAPES.filter((shape) => !query || `${shape} ${shapeLabel(shape)}`.toLowerCase().includes(query));
  host.innerHTML = shapes.length ? shapes.map((shape) => `
    <button type="button" class="shape-gallery-item ${selectedShape === shape ? "active" : ""}" data-shape="${escapeHtml(shape)}" title="${escapeHtml(shapeLabel(shape))}" aria-label="${escapeHtml(shapeLabel(shape))}" aria-pressed="${selectedShape === shape}">
      ${shapeSvg(shape, "#dbeafe", "#1e3a8a", 3, true)}
      <span>${escapeHtml(shapeLabel(shape))}</span>
    </button>`).join("") : '<p class="shape-gallery-empty">No shapes match. Try “arrow”, “star”, or “flow”.</p>';
  host.querySelectorAll("[data-shape]").forEach((button) => button.addEventListener("click", () => {
    selectedShape = button.dataset.shape;
    const hidden = document.getElementById("insert-shape");
    if (hidden) hidden.value = selectedShape;
    renderShapeGallery(document.getElementById("shape-search")?.value || "");
  }));
  renderRibbonState();
}

function findSelectedShape() {
  const sel = window.getSelection();
  let node = sel?.anchorNode;
  if (node?.nodeType === 3) node = node.parentElement;
  return node?.closest?.(".document-shape") || document.querySelector("#page-content .document-shape.selected") || insertedContentNode()?.closest?.(".document-shape") || null;
}

function applyShapeStyle() {
  if (isEditorReadOnly()) return;
  const shape = findSelectedShape();
  if (!shape) { toast("Select a shape first.", "warning"); return; }
  const kind = shape.dataset.shape || "rect";
  const fill = document.getElementById("shape-fill")?.value || "#38bdf8";
  const stroke = document.getElementById("shape-stroke")?.value || "#0f172a";
  const strokeWidth = Math.max(0, Number(document.getElementById("shape-stroke-width")?.value) || 0);
  const fillEnabled = document.getElementById("shape-fill-enabled")?.checked ?? true;
  const width = Math.max(8, Number(document.getElementById("shape-width")?.value) || 120);
  const height = Math.max(8, Number(document.getElementById("shape-height")?.value) || 120);
  const rotation = Number(document.getElementById("shape-rotation")?.value) || 0;
  const opacity = Math.max(0, Math.min(100, Number(document.getElementById("shape-opacity")?.value) || 0));
  const shadowValue = document.getElementById("shape-shadow")?.value || "none";
  const shadow = shadowValue === "drop" ? "drop-shadow(0 8px 10px rgba(15,23,42,.28))" : shadowValue === "3d" ? "drop-shadow(5px 5px 0 rgba(15,23,42,.22))" : "";
  shape.innerHTML = shapeSvg(kind, fill, stroke, strokeWidth, fillEnabled);
  shape.style.width = `${width}px`; shape.style.height = `${height}px`; shape.style.opacity = String(opacity / 100); shape.style.transform = `rotate(${rotation}deg)`; shape.style.filter = shadow;
  shape.dataset.fill = fill; shape.dataset.stroke = stroke; shape.dataset.strokeWidth = String(strokeWidth); shape.dataset.fillEnabled = String(fillEnabled);
  changed();
}

function renderSymbols(filter = "") {
  const host = document.getElementById("symbol-grid");
  if (!host) return;
  const q = filter.toLowerCase();
  host.innerHTML = SYMBOLS.filter(
    (symbol) => !q || symbol.toLowerCase().includes(q),
  )
    .map(
      (symbol) =>
        `<button type="button" class="symbol-btn" data-symbol="${escapeHtml(symbol)}">${escapeHtml(symbol)}</button>`,
    )
    .join("");
  host
    .querySelectorAll("[data-symbol]")
    .forEach((button) =>
      button.addEventListener("click", () =>
        insertSymbol(button.dataset.symbol),
      ),
    );
  renderRibbonState();
}
function wireInsertPanel() {
  renderSymbols();
  renderShapeGallery();
  document.getElementById("symbol-search")?.addEventListener("input", (e) => renderSymbols(e.target.value));
  document.getElementById("shape-search")?.addEventListener("input", (e) => renderShapeGallery(e.target.value));
  document.getElementById("insert-shape-btn")?.addEventListener("click", () =>
    insertShape(
      document.getElementById("insert-shape")?.value || selectedShape || "rect",
      document.getElementById("shape-fill")?.value || "#38bdf8",
      document.getElementById("shape-stroke")?.value || "#0f172a",
      {
        strokeWidth: Number(document.getElementById("shape-stroke-width")?.value ?? 4),
        width: Number(document.getElementById("shape-width")?.value) || 120,
        height: Number(document.getElementById("shape-height")?.value) || 120,
        rotation: Number(document.getElementById("shape-rotation")?.value) || 0,
        opacity: Number(document.getElementById("shape-opacity")?.value ?? 100),
        fillEnabled: document.getElementById("shape-fill-enabled")?.checked ?? true,
        shadow: document.getElementById("shape-shadow")?.value || "none"
      },
    ),
  );
  document.getElementById("apply-shape-style")?.addEventListener("click", applyShapeStyle);
  document
    .getElementById("insert-equation")
    ?.addEventListener("click", () =>
      insertEquation(
        document.getElementById("equation-latex")?.value || "",
        document.getElementById("equation-display")?.checked ?? true,
        document.getElementById("equation-numbered")?.checked ?? false,
      ),
    );
  document.getElementById("equation-latex")?.addEventListener("input", (e) => {
    const preview = document.getElementById("equation-preview");
    if (preview) preview.innerHTML = renderLatex(e.target.value);
  });
  document
    .getElementById("insert-chart")
    ?.addEventListener("click", () =>
      insertChart(
        document.getElementById("chart-type")?.value || "column",
        document.getElementById("chart-data")?.value || "",
        document.getElementById("chart-title")?.value || "Chart",
      ),
    );
  document
    .getElementById("insert-page-number")
    ?.addEventListener("click", () =>
      insertAtCursor(
        '<span class="page-number-field" data-page-number="current">1</span>',
      ),
    );
  document
    .getElementById("insert-page-count")
    ?.addEventListener("click", () =>
      insertAtCursor(
        '<span class="page-count-field" data-page-count="pages">1</span>',
      ),
    );
  document
    .getElementById("insert-page-number-caption")
    ?.addEventListener("click", () =>
      insertAtCursor(
        '<span class="page-number-field" data-page-number="current">1</span>',
      ),
    );
  document.getElementById("insert-header")?.addEventListener("click", () => {
    document.querySelector('.inspector-tab[data-tab="page"]')?.click();
    document.getElementById("header-text")?.focus();
  });
  document.getElementById("insert-footer")?.addEventListener("click", () => {
    document.querySelector('.inspector-tab[data-tab="page"]')?.click();
    document.getElementById("footer-text")?.focus();
  });
  document
    .getElementById("apply-image-alt")
    ?.addEventListener("click", applyImageMetadata);
  document.getElementById("image-decorative")?.addEventListener("click", () => {
    const img = findSelectedImage();
    if (img) {
      img.alt = "";
      img.dataset.decorative = "true";
      img.setAttribute("aria-hidden", "true");
      changed();
    }
  });
  document
    .getElementById("insert-image-caption")
    ?.addEventListener("click", () =>
      insertCaption(
        "figure",
        document.getElementById("image-caption")?.value || "Caption",
      ),
    );
  document
    .getElementById("insert-figure-caption")
    ?.addEventListener("click", () =>
      insertCaption(
        "figure",
        document.getElementById("image-caption")?.value || "Caption",
      ),
    );
  document
    .getElementById("apply-object-wrapping")
    ?.addEventListener("click", () =>
      applyObjectWrapping(
        document.getElementById("object-wrapping")?.value || "inline",
      ),
    );
  document.getElementById("paste-special")?.addEventListener("click", () => {
    const mode =
      document.getElementById("paste-special-mode")?.value || "text-only";
    pasteClipboardMode(
      mode === "keep-source"
        ? "keep-source"
        : mode === "merge-formatting"
          ? "merge-formatting"
          : mode === "match-destination"
            ? "match-destination"
            : "text-only",
    );
  });
  document.getElementById("word-import")?.addEventListener("click", importDocx);
}

function findSelectedImage() {
  return (
    document.querySelector("#page-content .media-wrapper.selected img") ||
    document.querySelector("#page-content img.selected") ||
    [...(editor()?.querySelectorAll("img") || [])].at(-1) ||
    null
  );
}
function applyImageMetadata() {
  const img = findSelectedImage();
  if (!img) {
    toast("Select an image first.", "warning");
    return;
  }
  const alt = document.getElementById("image-alt")?.value.trim();
  const title = document.getElementById("image-title")?.value.trim();
  if (alt != null) {
    img.alt = alt;
    img.dataset.decorative = "false";
    img.removeAttribute("aria-hidden");
  }
  if (title != null) img.title = title;
  changed();
}
function applyObjectWrapping(mode = "inline") {
  const node =
    insertedContentNode() ||
    findSelectedImage()?.closest?.(".media-wrapper") ||
    findSelectedImage();
  if (!node) return;
  node.classList.remove(
    "wrap-left",
    "wrap-right",
    "wrap-center",
    "wrap-full",
    "wrap-behind",
    "wrap-front",
    "wrap-square",
    "wrap-tight",
    "wrapping-left",
    "wrapping-right",
    "wrapping-center",
    "wrapping-full",
    "wrapping-behind",
    "wrapping-front",
    "wrapping-square",
    "wrapping-tight",
  );
  if (mode !== "inline") node.classList.add(`wrap-${mode}`);
  node.dataset.wrapping = mode;
  changed();
}

function loadScript(src) {
  return new Promise((resolve, reject) => {
    if (document.querySelector(`script[src="${src}"]`)) {
      resolve();
      return;
    }
    const script = document.createElement("script");
    script.src = src;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Could not load DOCX importer."));
    document.head.append(script);
  });
}
async function importDocx() {
  const input = document.getElementById("word-import-file");
  const file = input?.files?.[0];
  if (!file) {
    toast("Choose a DOCX file.", "warning");
    return;
  }
  try {
    if (!window.mammoth) {
      const src = new URL(
        "../../vendor/mammoth.browser.min.js",
        import.meta.url,
      ).href;
      await loadScript(src);
    }
    const arrayBuffer = await file.arrayBuffer();
    const result = await window.mammoth.convertToHtml(
      { arrayBuffer },
      {
        convertImage: window.mammoth.images.dataUri,
        styleMap: [
          "p[style-name='Title'] => h1:fresh",
          "p[style-name='Subtitle'] => h2:fresh",
          "p[style-name='Caption'] => p.caption:fresh",
        ],
      },
    );
    let html = result.value || "";
    if (document.getElementById("word-import-mode")?.value === "replace") {
      const target = editor();
      if (target) {
        target.innerHTML = html;
        changed();
      }
    } else insertAtCursor(html);
    if (result.messages?.length)
      console.info("DOCX import notes:", result.messages);
    toast("Word document imported.", "success");
    if (input) input.value = "";
  } catch (err) {
    toast(err.message || "Could not import DOCX", "error");
  }
}

function injectDesignPanel() {
  injectPanel(
    "design",
    "Design",
    `
  <h4>Document Theme</h4><label>Document theme<select id="document-theme">${THEMES.map((theme) => `<option value="${theme.id}">${theme.name}</option>`).join("")}</select></label><div id="theme-list" class="theme-list"></div><button type="button" id="create-theme">Create custom theme</button><button type="button" id="delete-theme">Delete selected custom theme</button><button type="button" id="reset-theme">Reset document theme</button>
  <h4>Page Background</h4><div class="expansion-grid"><label>Page color<input type="color" id="page-color" value="#ffffff"></label><label>Accent color<input type="color" id="document-accent-color" value="#2563eb"></label><button type="button" id="apply-accent-color">Apply accent</button></div>
  <h4>Watermark</h4><div class="expansion-grid"><label>Watermark text<input id="watermark-text"></label><label>Watermark image URL<input id="watermark-image" type="url"></label><label>Opacity<input id="watermark-opacity" type="range" min="0" max="1" step="0.05"></label><label>Angle<input id="watermark-angle" type="number" min="-180" max="180"></label></div>
  <h4>Page Border</h4><div class="expansion-grid"><label class="check"><input type="checkbox" id="page-border"> Page border</label><label>Border color<input type="color" id="page-border-color" value="#111827"></label><label>Border width<input type="number" id="page-border-width" min="0.5" max="12" step="0.5"></label></div>
  <h4>Named Styles</h4><label>Style name<input id="named-style-name"></label><button type="button" id="create-named-style">Create from current</button><select id="named-style-select"></select><div class="view-buttons"><button type="button" id="apply-named-style">Apply</button><button type="button" id="modify-named-style">Modify</button><button type="button" id="reset-named-style">Reset</button><button type="button" id="delete-named-style">Delete</button></div><div id="named-style-list"></div>
  <h4>Paragraph Spacing & Indentation</h4><div class="margin-grid"><label>Space before<input id="space-before" type="number" min="0" value="0"></label><label>Space after<input id="space-after" type="number" min="0" value="0"></label><label>Left indent<input id="left-indent" type="number" min="0" value="0"></label><label>Right indent<input id="right-indent" type="number" min="0" value="0"></label><label>First-line indent<input id="first-line-indent" type="number" value="0"></label><label>Line height<input id="paragraph-line-height" type="number" min="0.8" max="3" step="0.05" value="1.8"></label></div><label class="check"><input type="checkbox" id="hanging-indent"> Hanging indent</label><button type="button" id="apply-paragraph-spacing">Apply paragraph spacing</button><label>Line spacing<select id="line-spacing-preset"><option value="single">Single</option><option value="1.15">1.15</option><option value="1.5">1.5</option><option value="double">Double</option></select></label><button type="button" id="apply-line-spacing">Apply line spacing</button>`,
  );
  wireDesignPanel();
}
function wireDesignPanel() {
  document
    .getElementById("document-theme")
    ?.addEventListener("change", (e) => updateLayout("theme", e.target.value));
  document
    .getElementById("page-color")
    ?.addEventListener("input", (e) =>
      updateLayout("pageColor", e.target.value),
    );
  document
    .getElementById("document-accent-color")
    ?.addEventListener("input", (e) => {
      let theme = (currentLayout.customThemes || []).find(
        (item) => item.id === currentLayout.theme,
      );
      if (theme) {
        theme.accent = e.target.value;
      } else {
        const base =
          THEMES.find((item) => item.id === currentLayout.theme) || THEMES[0];
        const custom = {
          ...base,
          id: uniqueId("theme"),
          name: `${base.name} custom`,
          accent: e.target.value,
        };
        currentLayout.customThemes.push(custom);
        currentLayout.theme = custom.id;
        document
          .getElementById("document-theme")
          ?.append(
            Object.assign(document.createElement("option"), {
              value: custom.id,
              textContent: custom.name,
            }),
          );
        document.getElementById("document-theme").value = custom.id;
      }
      applyLayout();
      persistLayout();
    });
  document
    .getElementById("apply-accent-color")
    ?.addEventListener("click", () =>
      document
        .getElementById("document-accent-color")
        ?.dispatchEvent(new Event("input", { bubbles: true })),
    );
  document
    .getElementById("watermark-text")
    ?.addEventListener("input", (e) =>
      updateLayout("watermarkText", e.target.value),
    );
  document
    .getElementById("watermark-image")
    ?.addEventListener("input", (e) =>
      updateLayout("watermarkImage", e.target.value),
    );
  document
    .getElementById("watermark-opacity")
    ?.addEventListener("input", (e) =>
      updateLayout("watermarkOpacity", Number(e.target.value) || 0),
    );
  document
    .getElementById("watermark-angle")
    ?.addEventListener("input", (e) =>
      updateLayout("watermarkAngle", Number(e.target.value) || 0),
    );
  document
    .getElementById("page-border")
    ?.addEventListener("change", (e) =>
      updateLayout("pageBorder", e.target.checked),
    );
  document
    .getElementById("page-border-color")
    ?.addEventListener("input", (e) =>
      updateLayout("pageBorderColor", e.target.value),
    );
  document
    .getElementById("page-border-width")
    ?.addEventListener("input", (e) =>
      updateLayout("pageBorderWidth", Number(e.target.value) || 1),
    );
  document.getElementById("create-theme")?.addEventListener("click", () => {
    const name = window.prompt("Custom theme name:", "My theme");
    if (!name) return;
    const base =
      THEMES.find((item) => item.id === currentLayout.theme) || THEMES[0];
    const custom = { ...base, id: uniqueId("theme"), name: name.slice(0, 120) };
    currentLayout.customThemes.push(custom);
    currentLayout.theme = custom.id;
    applyLayout();
    persistLayout();
    syncLayoutControls();
  });
  document.getElementById("delete-theme")?.addEventListener("click", () => {
    currentLayout.customThemes = (currentLayout.customThemes || []).filter(
      (item) => item.id !== currentLayout.theme,
    );
    currentLayout.theme = "simple";
    applyLayout();
    persistLayout();
    syncLayoutControls();
  });
  const themeList = document.getElementById("theme-list");
  themeList?.addEventListener("mouseover", (event) => { const button = event.target.closest("[data-theme-id]"); if (!button) return; if (themePreviewOriginal === null) themePreviewOriginal = currentLayout.theme; currentLayout.theme = button.dataset.themeId; applyLayout(); });
  themeList?.addEventListener("mouseout", (event) => { if (!event.target.closest("[data-theme-id]") || event.relatedTarget?.closest?.("[data-theme-id]")) return; if (themePreviewOriginal !== null) { currentLayout.theme = themePreviewOriginal; themePreviewOriginal = null; applyLayout(); } });
  themeList?.addEventListener("focusin", (event) => { const button = event.target.closest("[data-theme-id]"); if (!button) return; if (themePreviewOriginal === null) themePreviewOriginal = currentLayout.theme; currentLayout.theme = button.dataset.themeId; applyLayout(); });
  themeList?.addEventListener("focusout", (event) => { if (!event.target.closest("[data-theme-id]")) return; if (themePreviewOriginal !== null) { currentLayout.theme = themePreviewOriginal; themePreviewOriginal = null; applyLayout(); } });
  themeList?.addEventListener("click", (e) => {
    const button = e.target.closest("[data-theme-id]");
    if (!button) return;
    themePreviewOriginal = null; updateLayout("theme", button.dataset.themeId);
  });
  document.getElementById("reset-theme")?.addEventListener("click", () => {
    currentLayout.theme = "simple";
    applyLayout();
    persistLayout();
    syncLayoutControls();
  });
  document.getElementById("create-named-style")?.addEventListener("click", () => {
    createNamedStyle(document.getElementById("named-style-name")?.value.trim() || "Custom style");
  });
  document.getElementById("apply-named-style")?.addEventListener("click", () => {
    applyNamedStyle(document.getElementById("named-style-select")?.value);
  });
  document.getElementById("modify-named-style")?.addEventListener("click", () => {
    modifyNamedStyle(document.getElementById("named-style-select")?.value);
  });
  document.getElementById("reset-named-style")?.addEventListener("click", () => {
    resetNamedStyle(document.getElementById("named-style-select")?.value);
  });
  document.getElementById("delete-named-style")?.addEventListener("click", () => {
    deleteNamedStyle(document.getElementById("named-style-select")?.value);
  });
  document.getElementById("named-style-list")?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-style-action]");
    if (button?.dataset.styleAction === "apply") applyNamedStyle(button.dataset.id);
  });
  document.getElementById("apply-paragraph-spacing")?.addEventListener("click", applyParagraphSpacing);
  document.getElementById("apply-line-spacing")?.addEventListener("click", () => {
    applyLineSpacing(document.getElementById("line-spacing-preset")?.value || "single");
  });
}

function injectLayoutPanel() {
  injectPanel(
    "layout",
    "Layout",
    `
  <h4>Page Setup</h4><label>Page size<select id="page-size">${Object.entries(PAGE_SIZES).map(([value, size]) => `<option value="${value}">${size.name}</option>`).join("")}</select></label><div id="custom-page-size" class="expansion-grid"><label>Width (in)<input id="page-custom-width" type="number" min="1" max="50" step="0.1"></label><label>Height (in)<input id="page-custom-height" type="number" min="1" max="50" step="0.1"></label></div>
  <label>Orientation<select id="page-orientation"><option value="portrait">Portrait</option><option value="landscape">Landscape</option></select></label>
  <fieldset><legend>Margins (inches)</legend><div class="margin-grid"><label>Top<input id="margin-top" type="number" min="0" max="5" step="0.05"></label><label>Right<input id="margin-right" type="number" min="0" max="5" step="0.05"></label><label>Bottom<input id="margin-bottom" type="number" min="0" max="5" step="0.05"></label><label>Left<input id="margin-left" type="number" min="0" max="5" step="0.05"></label></div></fieldset>
  <h4>Breaks</h4><div class="expansion-grid"><button type="button" data-break="page">Page break</button><button type="button" data-break="next-page">Section: next page</button><button type="button" data-break="continuous">Section: continuous</button><button type="button" data-break="odd-page">Section: odd page</button><button type="button" data-break="even-page">Section: even page</button><button type="button" id="insert-section">Insert section</button></div>
  <h4>Headers &amp; Footers</h4><div class="expansion-grid"><label>Header<textarea id="header-text" rows="2" placeholder="{title} {author} {date}"></textarea></label><label>Footer<textarea id="footer-text" rows="2"></textarea></label><label>Page numbering<select id="page-number"><option value="none">None</option><option value="page">Page number</option><option value="page-of-pages">Page X of Y</option><option value="page-right">Page number right</option><option value="page-left">Page number left</option><option value="page-center">Page number center</option></select></label><label>Start at<input id="page-number-start" type="number" min="1"></label><label>Number format<select id="page-number-format"><option value="decimal">1, 2, 3</option><option value="lower-roman">i, ii, iii</option><option value="upper-roman">I, II, III</option><option value="lower-alpha">a, b, c</option><option value="upper-alpha">A, B, C</option></select></label></div>
  <p class="inspector-hint">Use {title}, {author}, {date}, {page}, and {pages} in headers/footers. Page numbering support varies by browser print engine.</p>`,
  );
  wireLayoutPanel();
}
function wireLayoutPanel() {
  document.getElementById("page-size")?.addEventListener("change", (e) => {
    updateLayout("pageSize", e.target.value);
    syncLayoutControls();
  });
  document
    .getElementById("page-custom-width")
    ?.addEventListener("input", (e) =>
      updateLayout("customWidth", Number(e.target.value) || 1),
    );
  document
    .getElementById("page-custom-height")
    ?.addEventListener("input", (e) =>
      updateLayout("customHeight", Number(e.target.value) || 1),
    );
  document
    .getElementById("page-orientation")
    ?.addEventListener("change", (e) =>
      updateLayout("orientation", e.target.value),
    );
  ["top", "right", "bottom", "left"].forEach((side) =>
    document
      .getElementById(`margin-${side}`)
      ?.addEventListener("input", (e) => addMargin(side, e.target.value)),
  );
  document
    .querySelectorAll("[data-break]")
    .forEach((button) =>
      button.addEventListener("click", () => insertBreak(button.dataset.break)),
    );
  document
    .getElementById("insert-section")
    ?.addEventListener("click", insertSection);
  document
    .getElementById("header-text")
    ?.addEventListener("input", (e) => updateLayout("header", e.target.value));
  document
    .getElementById("footer-text")
    ?.addEventListener("input", (e) => updateLayout("footer", e.target.value));
  document
    .getElementById("page-number")
    ?.addEventListener("change", (e) =>
      updateLayout("pageNumber", e.target.value),
    );
  document
    .getElementById("page-number-start")
    ?.addEventListener("input", (e) =>
      updateLayout("pageNumberStart", Number(e.target.value) || 1),
    );
  document
    .getElementById("page-number-format")
    ?.addEventListener("change", (e) =>
      updateLayout("pageNumberFormat", e.target.value),
    );
}

function injectReferencesPanel() {
  injectPanel(
    "references",
    "References",
    `
  <div class="reference-buttons"><button type="button" id="insert-toc">Table of Contents</button><button type="button" id="refresh-toc">Update Contents</button><button type="button" id="insert-footnote">Footnote</button><button type="button" id="insert-endnote">Endnote</button><button type="button" id="insert-caption-figure">Figure Caption</button><button type="button" id="insert-caption-table">Table Caption</button><button type="button" id="insert-caption-equation">Equation Caption</button><button type="button" id="insert-table-of-figures">Table of Figures</button><button type="button" id="insert-table-of-tables">Table of Tables</button><button type="button" id="insert-table-of-equations">Table of Equations</button></div>
  <label>Note text<textarea id="note-text" rows="2"></textarea></label><label>Caption text<input id="caption-text" placeholder="Caption"></label>
  <h4>Bookmarks & Cross References</h4><label>Bookmark name<input id="bookmark-name"></label><button type="button" id="insert-bookmark">Insert bookmark</button><label>Reference target<select id="cross-ref-target"></select></label><label>Displayed text<input id="cross-ref-label"></label><button type="button" id="insert-cross-ref">Insert cross-reference</button><button type="button" id="refresh-cross-refs">Refresh references</button>
  <h4>Citations & Bibliography</h4><label>Style<select id="citation-style">${CITATION_STYLES.map((style) => `<option value="${style}">${style.toUpperCase()}</option>`).join("")}</select></label><button type="button" id="insert-bibliography">Bibliography</button><button type="button" id="insert-citation">Cite selected</button><div id="reference-list"></div>
  <div class="expansion-grid"><label>Type<select id="reference-type"><option value="book">Book</option><option value="article">Article</option><option value="website">Website</option><option value="report">Report</option><option value="chapter">Chapter</option><option value="other">Other</option></select></label><label>Title<input id="reference-title"></label><label>Authors (comma or semicolon separated)<input id="reference-authors"></label><label>Year<input id="reference-year" type="number"></label><label>Publisher<input id="reference-publisher"></label><button type="button" id="add-reference">Add reference</button><button type="button" id="refresh-references">Refresh</button></div>
  <h4>Index</h4><label>Index term<input id="index-term"></label><button type="button" id="insert-index-entry">Mark entry</button><button type="button" id="insert-index">Insert index</button>`,
  );
  wireReferencesPanel();
}
function refreshCrossReferenceTargets() {
  const select = document.getElementById("cross-ref-target");
  if (!select) return;
  const targets = crossReferenceTargets();
  select.innerHTML = targets
    .map(
      (target) =>
        `<option value="${escapeHtml(target.id)}">${escapeHtml(target.type)}: ${escapeHtml(target.label)}</option>`,
    )
    .join("");
}
function wireReferencesPanel() {
  document.getElementById("insert-toc")?.addEventListener("click", insertToc);
  document.getElementById("refresh-toc")?.addEventListener("click", () => {
    refreshToc();
    changed();
  });
  document
    .getElementById("insert-footnote")
    ?.addEventListener("click", () =>
      insertNote("footnote", document.getElementById("note-text")?.value || ""),
    );
  document
    .getElementById("insert-endnote")
    ?.addEventListener("click", () =>
      insertNote("endnote", document.getElementById("note-text")?.value || ""),
    );
  document
    .getElementById("insert-caption-figure")
    ?.addEventListener("click", () =>
      insertCaption(
        "figure",
        document.getElementById("caption-text")?.value || "Caption",
      ),
    );
  document
    .getElementById("insert-caption-table")
    ?.addEventListener("click", () =>
      insertCaption(
        "table",
        document.getElementById("caption-text")?.value || "Caption",
      ),
    );
  document
    .getElementById("insert-caption-equation")
    ?.addEventListener("click", () =>
      insertCaption(
        "equation",
        document.getElementById("caption-text")?.value || "Caption",
      ),
    );
  document
    .getElementById("insert-table-of-figures")
    ?.addEventListener("click", () => insertTableOfFigures("figure"));
  document
    .getElementById("insert-table-of-tables")
    ?.addEventListener("click", () => insertTableOfFigures("table"));
  document
    .getElementById("insert-table-of-equations")
    ?.addEventListener("click", () => insertTableOfFigures("equation"));
  document
    .getElementById("insert-bookmark")
    ?.addEventListener("click", () =>
      insertBookmark(document.getElementById("bookmark-name")?.value || ""),
    );
  document
    .getElementById("insert-cross-ref")
    ?.addEventListener("click", () =>
      insertCrossReference(
        document.getElementById("cross-ref-target")?.value,
        document.getElementById("cross-ref-label")?.value || "",
      ),
    );
  document
    .getElementById("refresh-cross-refs")
    ?.addEventListener("click", () => {
      refreshCaptions();
      refreshNotes("footnote");
      refreshNotes("endnote");
      refreshToc();
      changed();
    });
  document
    .getElementById("insert-citation")
    ?.addEventListener("click", () =>
      insertCitation(
        document.getElementById("cross-ref-target")?.value || references[0]?.id,
      ),
    );
  document
    .getElementById("insert-bibliography")
    ?.addEventListener("click", insertBibliography);
  document
    .getElementById("add-reference")
    ?.addEventListener("click", addReference);
  document
    .getElementById("refresh-references")
    ?.addEventListener("click", loadReferences);
  document.getElementById("citation-style")?.addEventListener("change", (e) => {
    if (references[0]) {
      /* style used when inserting generated bibliography */
    }
    void e;
  });
  document.getElementById("reference-list")?.addEventListener("click", (e) => {
    const button = e.target.closest("[data-ref-action]");
    if (!button) return;
    if (button.dataset.refAction === "insert")
      insertCitation(button.dataset.id);
    else if (button.dataset.refAction === "delete")
      deleteReference(button.dataset.id);
  });
  document
    .getElementById("insert-index-entry")
    ?.addEventListener("click", () =>
      insertIndexEntry(
        document.getElementById("index-term")?.value || "Index term",
      ),
    );
  document
    .getElementById("insert-index")
    ?.addEventListener("click", insertIndex);
}

function injectReviewPanel() {
  injectPanel(
    "review",
    "Review",
    `
  <label class="check"><input type="checkbox" id="track-changes-toggle"> Track Changes</label><div class="review-stats"><span>Word count: <strong id="review-word-count">0</strong></span></div><label>Scope<select id="word-count-scope"><option value="chapter">Current chapter</option><option value="selection">Selection</option><option value="book">Entire book</option></select></label><button type="button" id="update-word-count">Update word count</button>
  <h4>Comments</h4><label>Comment<textarea id="comment-input" rows="3"></textarea></label><button type="button" id="add-comment">Add comment</button><label class="check"><input type="checkbox" id="comments-show-resolved"> Show resolved</label><div id="comment-list"></div>
  <h4>Tracked Changes</h4><div class="review-filter"><button type="button" id="accept-change">Accept current</button><button type="button" id="reject-change">Reject current</button><button type="button" id="accept-all-changes">Accept all</button><button type="button" id="reject-all-changes">Reject all</button></div><div id="review-change-list"></div>
  <h4>Version History</h4><label>Label<input id="version-label"></label><button type="button" id="save-version">Save version</button><button type="button" id="refresh-versions">Refresh</button><div id="version-list"></div>
  <h4>Accessibility Check</h4><button type="button" id="run-accessibility">Run checks</button><div id="accessibility-results"></div>`,
  );
  wireReviewPanel();
}
function currentChange() {
  const sel = window.getSelection();
  let node = sel?.anchorNode;
  if (node?.nodeType === 3) node = node.parentElement;
  return (
    node?.closest?.("[data-change]") ||
    editor()?.querySelector("[data-change]") ||
    null
  );
}
function wireReviewPanel() {
  document
    .getElementById("track-changes-toggle")
    ?.addEventListener("change", (e) => {
      trackChanges = e.target.checked;
      document.body.classList.toggle("track-changes", trackChanges);
    });
  document
    .getElementById("update-word-count")
    ?.addEventListener("click", () =>
      wordCount(
        document.getElementById("word-count-scope")?.value || "chapter",
      ),
    );
  document.getElementById("add-comment")?.addEventListener("click", addComment);
  document
    .getElementById("comments-show-resolved")
    ?.addEventListener("change", renderComments);
  document.getElementById("comment-list")?.addEventListener("click", (e) => {
    const button = e.target.closest("[data-comment-action]");
    if (!button) return;
    const id = button.dataset.id;
    const action = button.dataset.commentAction;
    if (action === "reply") {
      const input = button.parentElement?.querySelector(".comment-reply-input");
      replyComment(id, input?.value || "");
    } else if (action === "resolve") {
      const comment = comments.find((item) => item.id === id);
      updateComment(id, {
        status: comment?.status === "resolved" ? "open" : "resolved",
      });
    } else if (action === "edit") {
      const comment = comments.find((item) => item.id === id);
      const content = window.prompt("Edit comment:", comment?.content || "");
      if (content?.trim()) updateComment(id, { content: content.trim() });
    } else if (action === "delete") {
      if (window.confirm("Delete this comment?")) deleteComment(id);
    } else if (action === "goto") {
      editor()
        ?.querySelector(`[data-comment-id="${id}"]`)
        ?.scrollIntoView({ block: "center" });
    }
  });
  document
    .getElementById("accept-change")
    ?.addEventListener("click", () => acceptChange(currentChange(), "accept"));
  document
    .getElementById("reject-change")
    ?.addEventListener("click", () => acceptChange(currentChange(), "reject"));
  document
    .getElementById("accept-all-changes")
    ?.addEventListener("click", () => acceptAllChanges("accept"));
  document
    .getElementById("reject-all-changes")
    ?.addEventListener("click", () => acceptAllChanges("reject"));
  document
    .getElementById("review-change-list")
    ?.addEventListener("click", (e) => {
      const button = e.target.closest("[data-change-action]");
      if (!button) return;
      const node = editor()?.querySelector(
        `[data-change-id="${button.dataset.id}"]`,
      );
      acceptChange(node, button.dataset.changeAction);
    });
  document
    .getElementById("save-version")
    ?.addEventListener("click", () =>
      createVersion(document.getElementById("version-label")?.value || ""),
    );
  document
    .getElementById("refresh-versions")
    ?.addEventListener("click", renderVersionHistory);
  document
    .getElementById("run-accessibility")
    ?.addEventListener("click", renderAccessibility);
  renderVersionHistory();
}

function injectViewPanel() {
  injectPanel(
    "view",
    "View",
    `
  <h4>Document Views</h4><div class="view-buttons"><button type="button" id="view-print-layout" class="active">Print Layout</button><button type="button" id="view-read-mode">Read Mode</button><button type="button" id="view-web-layout">Web Layout</button><button type="button" id="view-draft">Draft</button><button type="button" id="view-outline">Outline</button><button type="button" id="view-navigation">Navigation Pane</button><button type="button" id="view-ruler">Ruler</button><button type="button" id="view-split">Split</button><button type="button" id="view-new-window">New Window</button></div>
  <h4>Zoom</h4><label>Zoom<input type="range" id="zoom-range" min="50" max="200" step="10" value="100"><output id="zoom-output">100%</output></label><div class="view-buttons"><button type="button" id="zoom-out">−</button><button type="button" id="zoom-in">+</button><button type="button" id="zoom-100">100%</button><button type="button" id="zoom-page-width">Page width</button><button type="button" id="zoom-one-page">One page</button><button type="button" id="zoom-two-pages">Two pages</button></div><h4>Navigation</h4><div id="document-navigation" class="document-navigation" hidden></div>`,
  );
  wireViewPanel();
}
let zoomLevel = 100;
function setZoom(value) {
  zoomLevel = Math.max(50, Math.min(300, Number(value) || 100));
  const page = document.querySelector(".page-canvas");
  if (page) page.style.transform = `scale(${zoomLevel / 100})`;
  page?.style.setProperty("transform-origin", "top center");
  setField("zoom-range", zoomLevel);
  const output = document.getElementById("zoom-output");
  if (output) output.textContent = `${zoomLevel}%`;
}
function renderDocumentNavigation() {
  const host = document.getElementById("document-navigation");
  if (!host) return;
  const target = editor();
  const headings = [...(target?.querySelectorAll("h1,h2,h3,h4,h5,h6") || [])];
  host.innerHTML =
    headings
      .map(
        (heading) =>
          `<button type="button" class="nav-heading level-${heading.tagName[1]}" data-nav-heading="${escapeHtml(heading.id)}">${escapeHtml(heading.textContent)}</button>`,
      )
      .join("") || "<p>No headings.</p>";
}
function syncEditorContentEditable() {
  const target = editor();
  if (!target) return;
  const readOnly = document.body.classList.contains("view-read-mode") || document.body.classList.contains("protected-view");
  target.setAttribute("contenteditable", readOnly ? "false" : "true");
  target.setAttribute("aria-readonly", String(readOnly));
  // Keep native contenteditable and rendered commands in sync.
}

function setProtectedView(enabled) {
  document.body.classList.toggle("protected-view", Boolean(enabled));
  syncEditorContentEditable(); renderRibbonState();
  return Boolean(enabled);
}

function setViewMode(mode) {
  document.body.classList.remove(
    "view-print-layout", "view-read-mode", "view-web-layout", "view-draft", "view-outline", "view-split",
  );
  document.body.classList.add(`view-${mode}`);
  document.querySelectorAll(".view-buttons button").forEach((button) => button.classList.remove("active"));
  document.getElementById(`view-${mode}`)?.classList.add("active");
  syncEditorContentEditable();
  if (mode === "outline") renderDocumentNavigation();
  if (mode === "navigation") renderDocumentNavigation();
  renderRibbonState();
}
function wireViewPanel() {
  document
    .getElementById("view-print-layout")
    ?.addEventListener("click", () => setViewMode("print-layout"));
  document
    .getElementById("view-read-mode")
    ?.addEventListener("click", () => setViewMode("read-mode"));
  document
    .getElementById("view-web-layout")
    ?.addEventListener("click", () => setViewMode("web-layout"));
  document
    .getElementById("view-draft")
    ?.addEventListener("click", () => setViewMode("draft"));
  document
    .getElementById("view-outline")
    ?.addEventListener("click", () => setViewMode("outline"));
  document.getElementById("view-navigation")?.addEventListener("click", () => {
    document.getElementById("document-navigation")?.removeAttribute("hidden");
    renderDocumentNavigation();
    document.getElementById("view-navigation")?.classList.add("active");
  });
  document
    .getElementById("document-navigation")
    ?.addEventListener("click", (e) => {
      const button = e.target.closest("[data-nav-heading]");
      if (!button) return;
      if (!button.dataset.navHeading) {
        renderDocumentNavigation();
        return;
      }
      editor()
        ?.querySelector(`#${CSS.escape(button.dataset.navHeading)}`)
        ?.scrollIntoView({ block: "center" });
    });
  document.getElementById("view-ruler")?.addEventListener("click", () => {
    document.body.classList.toggle("view-ruler");
    document
      .getElementById("view-ruler")
      ?.classList.toggle(
        "active",
        document.body.classList.contains("view-ruler"),
      );
  });
  document
    .getElementById("view-split")
    ?.addEventListener("click", () => setViewMode("split"));
  document
    .getElementById("view-new-window")
    ?.addEventListener("click", () =>
      window.open(location.href, "_blank", "noopener"),
    );
  document
    .getElementById("zoom-range")
    ?.addEventListener("input", (e) => setZoom(e.target.value));
  document
    .getElementById("zoom-out")
    ?.addEventListener("click", () => setZoom(zoomLevel - 10));
  document
    .getElementById("zoom-in")
    ?.addEventListener("click", () => setZoom(zoomLevel + 10));
  document
    .getElementById("zoom-100")
    ?.addEventListener("click", () => setZoom(100));
  document
    .getElementById("zoom-page-width")
    ?.addEventListener("click", () => setZoom(100));
  document
    .getElementById("zoom-one-page")
    ?.addEventListener("click", () => setZoom(75));
  document
    .getElementById("zoom-two-pages")
    ?.addEventListener("click", () => setZoom(50));
}

function injectFilePanel() {
  injectPanel(
    "file",
    "File",
    `
  <h4>Document &amp; Project</h4><div class="file-buttons"><button type="button" id="file-new">New Book</button><button type="button" id="file-open">Open</button><button type="button" id="file-save">Save</button><button type="button" id="file-save-as">Save As</button><button type="button" id="file-print">Print</button><button type="button" id="file-export">Export</button><button type="button" id="file-options">Options</button></div><p class="inspector-hint">Save As creates a snapshot version; project copying is available from the dashboard.</p>`,
  );
  document
    .getElementById("file-new")
    ?.addEventListener("click", () =>
      document.getElementById("editor-new-book-btn")?.click(),
    );
  document.getElementById("file-open")?.addEventListener("click", () => {
    location.href = "dashboard.html#my-books";
  });
  document
    .getElementById("file-save")
    ?.addEventListener("click", () =>
      document.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "s",
          ctrlKey: true,
          bubbles: true,
          cancelable: true,
        }),
      ),
    );
  document
    .getElementById("file-save-as")
    ?.addEventListener("click", () => createVersion("Save As snapshot"));
  document
    .getElementById("file-print")
    ?.addEventListener("click", () =>
      document.getElementById("preview-btn")?.click(),
    );
  document
    .getElementById("file-export")
    ?.addEventListener("click", () =>
      document.getElementById("export-btn")?.click(),
    );
  document.getElementById("file-options")?.addEventListener("click", () => {
    document.getElementById("shortcuts-btn")?.click();
  });
}
function injectHelpPanel() {
  injectPanel(
    "help",
    "Help",
    `<h4>Support &amp; Training</h4><p>Search commands or open help.</p><div class="view-buttons"><button type="button" id="help-shortcuts">Shortcuts</button><button type="button" id="help-guide">Training & Guide</button><button type="button" id="help-support">Support</button><button type="button" id="help-feedback">Feedback</button></div>`,
  );
  document
    .getElementById("help-shortcuts")
    ?.addEventListener("click", () =>
      document.getElementById("shortcuts-btn")?.click(),
    );
  document.getElementById("help-guide")?.addEventListener("click", () => {
    location.href = "dashboard.html#help";
  });
  document.getElementById("help-support")?.addEventListener("click", () => {
    window.location.href = "mailto:support@example.com";
  });
  document.getElementById("help-feedback")?.addEventListener("click", () => {
    window.location.href =
      "mailto:support@example.com?subject=Re-EL%20Scribbler%20Feedback";
  });
}
function injectMailingsPanel() {
  injectPanel(
    "mailings",
    "Mailings",
    `<h4>Recipients</h4><label>Recipients (CSV: name,email per line)<textarea id="merge-recipients" rows="5"></textarea></label><label>Recipient field<select id="merge-field"><option value="name">name</option><option value="email">email</option></select></label><h4>Insert &amp; Finish</h4><div class="view-buttons"><button type="button" id="insert-merge-field">Insert merge field</button><button type="button" id="preview-recipient">Preview recipient</button><button type="button" id="finish-mail-merge">Finish &amp; merge preview</button></div><p class="inspector-hint">CSV recipients are processed in this browser; no email is sent.</p>`,
  );
  document
    .getElementById("insert-merge-field")
    ?.addEventListener("click", () =>
      insertAtCursor(
        `<span class="merge-field" data-merge-field="${escapeHtml(document.getElementById("merge-field")?.value || "name")}">{{${escapeHtml(document.getElementById("merge-field")?.value || "name")}}}</span>`,
      ),
    );
  document
    .getElementById("preview-recipient")
    ?.addEventListener("click", previewMergeRecipient);
  document
    .getElementById("finish-mail-merge")
    ?.addEventListener("click", previewMergeRecipient);
}
function previewMergeRecipient() {
  const raw = document.getElementById("merge-recipients")?.value.trim();
  if (!raw) return;
  const lines = raw.split(/\n+/).filter(Boolean);
  if (lines.length < 1) return;
  const headers = lines[0].split(",").map((h) => h.trim());
  const values = (lines[1] || lines[0]).split(",").map((v) => v.trim());
  const record = Object.fromEntries(
    headers.map((h, i) => [h, values[i] || ""]),
  );
  const source = editor()?.innerHTML || "";
  const preview = source.replace(
    /\{\{(\w+)\}\}|<span class="merge-field"[^>]*data-merge-field="(\w+)"[^>]*>.*?<\/span>/g,
    (_, a, b) => escapeHtml(record[a || b] || ""),
  );
  const w = window.open("", "_blank");
  if (w) {
    w.document.write(`<html><body>${preview}</body></html>`);
    w.document.close();
  }
}
function injectProofreadSplitButton() {
  const button = document.getElementById("proofread-status"); if (!button || button.closest(".split-button")) return;
  const wrapper = document.createElement("span"); wrapper.className = "split-button proofread-split-button"; button.replaceWith(wrapper); wrapper.append(button);
  const toggle = document.createElement("button"); toggle.type = "button"; toggle.className = "split-toggle"; toggle.id = "proofread-split-toggle"; toggle.title = "Proofreading options"; toggle.setAttribute("aria-label", "Proofreading options"); toggle.setAttribute("aria-expanded", "false"); toggle.setAttribute("aria-controls", "proofread-split-menu"); toggle.innerHTML = '<i data-lucide="chevron-down" aria-hidden="true"></i>'; wrapper.append(toggle);
  const menu = document.createElement("span"); menu.className = "split-menu"; menu.id = "proofread-split-menu"; menu.hidden = true; menu.innerHTML = `<button type="button" id="proofread-spell-check">Spell check</button><button type="button" id="proofread-grammar-check">Grammar check</button><button type="button" id="proofread-full-check">Spelling &amp; Grammar</button><button type="button" id="proofread-clarity">Clarity</button>`; wrapper.append(menu);
  toggle.addEventListener("click", (event) => { event.stopPropagation(); menu.hidden = !menu.hidden; toggle.setAttribute("aria-expanded", String(!menu.hidden)); });
  document.getElementById("proofread-spell-check")?.addEventListener("click", () => document.getElementById("spell-toggle-btn")?.click());
  document.getElementById("proofread-grammar-check")?.addEventListener("click", () => button.click()); document.getElementById("proofread-full-check")?.addEventListener("click", () => button.click()); document.getElementById("proofread-clarity")?.addEventListener("click", () => button.click());
}

function injectDrawPanel() {
  injectPanel(
    "draw",
    "Draw",
    `<h4>Drawing Surfaces</h4><p>Digital pen, highlighter, shapes, and eraser tools are available in Drawing and Whiteboards.</p><div class="view-buttons"><button type="button" id="open-drawing">Drawing</button><button type="button" id="open-whiteboards-expansion">Whiteboards</button><button type="button" id="open-quick-draw-expansion">Quick Draw</button></div>`,
  );
  document.getElementById("open-drawing")?.addEventListener("click", () => {
    document.querySelector('.inspector-tab[data-tab="drawing"]')?.click();
  });
  document
    .getElementById("open-whiteboards-expansion")
    ?.addEventListener("click", () =>
      document.getElementById("editor-nav-whiteboards")?.click(),
    );
  document
    .getElementById("open-quick-draw-expansion")
    ?.addEventListener("click", () =>
      document.getElementById("insert-drawing")?.click(),
    );
}
function injectContextualPanels() {
  injectPanel(
    "image",
    "Picture Format",
    `<h4>Picture Tools</h4><p>Image insertion, alt text, crop, perspective, shape, shadows, filters, wrapping, resize, and captions are available here.</p><div class="view-buttons"><button type="button" id="open-image-editor-expansion">Open Image Editor</button></div>`,
  );
  document
    .getElementById("open-image-editor-expansion")
    ?.addEventListener("click", () =>
      document.getElementById("image-edit-btn")?.click(),
    );
  injectPanel(
    "table",
    "Table Design",
    `<h4>Table Tools</h4><p>Table rows, columns, cells, merge/split, header, fill, alignment, and formatting.</p><div class="view-buttons"><button type="button" id="open-table-editor-expansion">Open Table Editor</button></div>`,
  );
  document
    .getElementById("open-table-editor-expansion")
    ?.addEventListener("click", () =>
      document.getElementById("table-edit-btn")?.click(),
    );
}

function commandList() {
  return [
    {
      label: "Bold",
      keywords: "formatting strong",
      run: () => document.getElementById("bold-btn")?.click(),
    },
    {
      label: "Italic",
      keywords: "formatting emphasis",
      run: () => document.getElementById("italic-btn")?.click(),
    },
    {
      label: "Underline",
      run: () => document.getElementById("underline-btn")?.click(),
    },
    {
      label: "Clear Formatting",
      run: () => document.getElementById("clear-format-btn")?.click(),
    },
    {
      label: "Insert Table",
      keywords: "grid",
      run: () => document.getElementById("insert-table")?.click(),
    },
    {
      label: "Insert Image",
      keywords: "picture photo",
      run: () => document.getElementById("insert-image")?.click(),
    },
    {
      label: "Insert Drawing",
      keywords: "pen",
      run: () => document.getElementById("insert-drawing")?.click(),
    },
    {
      label: "Insert Link",
      keywords: "hyperlink url",
      run: () => document.getElementById("link-btn")?.click(),
    },
    {
      label: "Insert Symbol",
      keywords: "special character",
      run: () => selectRibbonTab("insert"),
    },
    {
      label: "Insert Equation",
      keywords: "math latex",
      run: () => selectRibbonTab("insert"),
    },
    {
      label: "Insert Chart",
      keywords: "graph column bar pie",
      run: () => selectRibbonTab("insert"),
    },
    {
      label: "Insert Shape",
      keywords: "geometry",
      run: () => selectRibbonTab("insert"),
    },
    {
      label: "Page Size",
      keywords: "layout margins",
      run: () => selectRibbonTab("layout"),
    },
    {
      label: "Page Margins",
      run: () => selectRibbonTab("layout"),
    },
    { label: "Page Orientation", run: () => selectRibbonTab("layout") },
    { label: "Page Break", run: () => insertBreak("page") },
    { label: "Section Break", run: () => insertBreak("next-page") },
    {
      label: "Document Styles",
      keywords: "named headings",
      run: () => selectRibbonTab("design"),
    },
    { label: "Styles Task Pane", keywords: "styles launcher pane", run: () => openTaskPane("styles") },
    { label: "Navigation Task Pane", keywords: "navigation pane document headings", run: () => openTaskPane("navigation") },
    {
      label: "Named Styles",
      run: () => {
        selectRibbonTab("design");
      },
    },
    {
      label: "Track Changes",
      keywords: "review revision",
      run: () => {
        selectRibbonTab("review");
        document.getElementById("track-changes-toggle")?.click();
      },
    },
    {
      label: "Add Comment",
      keywords: "review note",
      run: () => {
        selectRibbonTab("review");
        document.getElementById("comment-input")?.focus();
      },
    },
    { label: "Accept All Changes", run: () => acceptAllChanges("accept") },
    { label: "Reject All Changes", run: () => acceptAllChanges("reject") },
    {
      label: "Version History",
      keywords: "restore snapshot",
      run: () => {
        selectRibbonTab("review");
        renderVersionHistory();
      },
    },
    {
      label: "Word Count",
      keywords: "statistics",
      run: () => {
        selectRibbonTab("review");
        wordCount("chapter");
      },
    },
    {
      label: "Entire Book Word Count",
      keywords: "statistics",
      run: () => {
        selectRibbonTab("review");
        wordCount("book");
        document
          .getElementById("word-count-scope")
          ?.setAttribute("value", "book");
      },
    },
    {
      label: "Accessibility Check",
      keywords: "a11y",
      run: () => {
        selectRibbonTab("review");
        renderAccessibility();
      },
    },
    {
      label: "Table of Contents",
      keywords: "toc references",
      run: () => insertToc(),
    },
    {
      label: "Insert Footnote",
      run: () => insertNote("footnote", ""),
    },
    {
      label: "Insert Endnote",
      run: () => insertNote("endnote", ""),
    },
    {
      label: "Insert Citation",
      keywords: "bibliography references",
      run: () => {
        selectRibbonTab("references");
        if (references[0]) insertCitation(references[0].id);
      },
    },
    {
      label: "Add Reference",
      keywords: "bibliography source",
      run: () => {
        selectRibbonTab("references");
        document.getElementById("reference-title")?.focus();
      },
    },
    { label: "Insert Caption", run: () => insertCaption("figure", "Caption") },
    {
      label: "Cross Reference",
      run: () => {
        selectRibbonTab("references");
        refreshCrossReferenceTargets();
      },
    },
    {
      label: "Insert Bookmark",
      run: () => {
        selectRibbonTab("references");
        document.getElementById("bookmark-name")?.focus();
      },
    },
    { label: "Insert Index", run: () => insertIndex() },
    {
      label: "Document Theme",
      keywords: "design colors fonts",
      run: () => selectRibbonTab("design"),
    },
    {
      label: "Watermark",
      run: () => {
        selectRibbonTab("design");
        document.getElementById("watermark-text")?.focus();
      },
    },
    {
      label: "Headers",
      keywords: "page header",
      run: () => {
        selectRibbonTab("layout");
        document.getElementById("header-text")?.focus();
      },
    },
    {
      label: "Footers",
      keywords: "page footer",
      run: () => {
        selectRibbonTab("layout");
        document.getElementById("footer-text")?.focus();
      },
    },
    {
      label: "Page Numbers",
      run: () => {
        selectRibbonTab("layout");
        document.getElementById("page-number")?.focus();
      },
    },
    {
      label: "Format Painter",
      run: () => document.getElementById("format-painter")?.click(),
    },
    {
      label: "Paste Special",
      run: () => {
        selectRibbonTab("insert");
        document.getElementById("paste-special")?.click();
      },
    },
    {
      label: "Import Word DOCX",
      keywords: "open document",
      run: () => {
        selectRibbonTab("insert");
        document.getElementById("word-import-file")?.click();
      },
    },
    {
      label: "Export Word DOCX",
      keywords: "download word",
      run: () => {
        document.getElementById("export-btn")?.click();
      },
    },
    { label: "Zoom In", run: () => setZoom(zoomLevel + 10) },
    { label: "Zoom Out", run: () => setZoom(zoomLevel - 10) },
    { label: "Read Mode", run: () => setViewMode("read-mode") },
    { label: "Print Layout", run: () => setViewMode("print-layout") },
    {
      label: "Ribbon Customize",
      keywords: "hide tabs commands",
      run: showRibbonCustomization,
    },
    {
      label: "Mail Merge",
      keywords: "mailings recipients letters labels envelopes",
      run: () => selectRibbonTab("mailings"),
    },
    {
      label: "Find Replace",
      keywords: "search replace",
      run: () => document.getElementById("search-btn")?.click(),
    },
    {
      label: "Spell Check",
      keywords: "grammar proofread",
      run: () => document.getElementById("proofread-status")?.click(),
    },
  ];
}
function injectCommandPalette() {
  const modal = document.createElement("div");
  modal.id = "command-palette";
  modal.className = "modal command-palette";
  modal.style.display = "none";
  modal.setAttribute("aria-hidden", "true");
  modal.setAttribute("role", "dialog");
  modal.setAttribute("aria-modal", "true");
  modal.setAttribute("aria-labelledby", "command-palette-title");
  modal.innerHTML = `<div class="modal-backdrop" data-close="command-palette"></div><div class="modal-content"><h2 id="command-palette-title">Tell Me / Commands</h2><input id="command-palette-input" type="search" placeholder="Type a command…" autocomplete="off"><div id="command-palette-results"></div><p class="inspector-hint">Ctrl/Cmd + Shift + P · Alt + Q</p></div>`;
  document.body.append(modal);
  commandPalette = modal;
  const commandInput = document.getElementById("command-palette-input");
  commandInput?.addEventListener("input", renderCommands);
  commandInput?.addEventListener("keydown", (event) => {
    if (event.key === "ArrowDown") { event.preventDefault(); setCommandPaletteActive(commandPaletteActive + 1); }
    else if (event.key === "ArrowUp") { event.preventDefault(); setCommandPaletteActive(commandPaletteActive - 1); }
    else if (event.key === "Home") { event.preventDefault(); setCommandPaletteActive(0); }
    else if (event.key === "End") { event.preventDefault(); setCommandPaletteActive(commandPaletteCommands.length - 1); }
    else if (event.key === "Enter" && commandPaletteCommands.length) { event.preventDefault(); event.stopPropagation(); runCommand(commandPaletteCommands[commandPaletteActive]); }
  });
  document
    .querySelector('[data-close="command-palette"]')
    ?.addEventListener("click", closeCommandPalette);
  document
    .querySelector('[data-close="command-palette"]')
    ?.setAttribute("data-close", "command-palette");
}
let commandPaletteCommands = [];
let commandPaletteActive = 0;

function iconNameForCommand(command) {
  const text = `${command?.label || ""} ${command?.keywords || ""}`.toLowerCase();
  return KEYWORD_ICONS.find(([needle]) => text.includes(needle))?.[1] || "sparkles";
}

function setCommandPaletteActive(index) {
  if (!commandPaletteCommands.length) return;
  commandPaletteActive = Math.max(0, Math.min(index, commandPaletteCommands.length - 1));
  const input = document.getElementById("command-palette-input");
  input?.setAttribute("aria-activedescendant", `command-palette-result-${commandPaletteActive}`);
  document.querySelectorAll(".command-result").forEach((button, i) => {
    const active = i === commandPaletteActive;
    button.classList.toggle("active", active);
    button.setAttribute("aria-selected", String(active));
    if (active) button.scrollIntoView({ block: "nearest" });
  });
}

async function runCommand(command) {
  if (!command) return;
  if (isEditorReadOnly() && commandRequiresEditing(command)) { renderRibbonState(); return; }
  try { await command.run(); } catch (err) { toast(err?.message || "Command failed", "error"); }
  try {
    const previous = JSON.parse(localStorage.getItem("scribbler.recentCommands") || "[]");
    localStorage.setItem("scribbler.recentCommands", JSON.stringify([command.label, ...previous.filter((item) => item !== command.label)].slice(0, 12)));
  } catch { /* storage unavailable */ }
  closeCommandPalette();
}

function commandRequiresEditing(command) {
  if (!command) return false;
  if (command.requiresEditing === true) return true;
  if (command.requiresEditing === false) return false;
  const label = String(command.label || "").toLowerCase().trim();
  const alwaysAvailable = new Set([
    "document styles", "styles task pane", "navigation task pane", "named styles", "version history", "word count", "entire book word count",
    "accessibility check", "document theme", "cross reference", "add reference", "ribbon customize", "find replace", "spell check", "read mode", "print layout", "zoom in", "zoom out", "export word docx",
  ]);
  if (alwaysAvailable.has(label)) return false;
  const editing = new Set([
    "bold", "italic", "underline", "clear formatting", "insert table", "insert image", "insert drawing", "insert link", "insert symbol", "insert equation", "insert chart", "insert shape",
    "page size", "page margins", "page orientation", "page break", "section break", "track changes", "add comment", "accept all changes", "reject all changes",
    "table of contents", "insert footnote", "insert endnote", "insert citation", "insert caption", "insert bookmark", "insert index", "watermark", "headers", "footers", "page numbers",
    "format painter", "paste special", "import word docx", "insert section", "insert-caption", "insert-shape",
  ]);
  if (editing.has(label)) return true;
  return label.startsWith("insert ") || label.startsWith("add ");
}

function renderCommands() {
  const host = document.getElementById("command-palette-results");
  if (!host) return;
  const query = (document.getElementById("command-palette-input")?.value || "").toLowerCase().trim();
  const commands = commandList().filter((command) => !query || `${command.label} ${command.keywords || ""}`.toLowerCase().includes(query));
  let recent = [];
  try { recent = JSON.parse(localStorage.getItem("scribbler.recentCommands") || "[]"); } catch { /* ignore */ }
  const ordered = query ? commands : [...commands].sort((a, b) => {
    const ai = recent.indexOf(a.label); const bi = recent.indexOf(b.label);
    if (ai === -1 && bi === -1) return 0; if (ai === -1) return 1; if (bi === -1) return -1; return ai - bi;
  });
  commandPaletteCommands = ordered.slice(0, 80);
  commandPaletteActive = 0;
  host.innerHTML = commandPaletteCommands.length ? commandPaletteCommands.map((command, i) => `
    <button type="button" class="command-result" id="command-palette-result-${i}" role="option" aria-selected="${i === 0}" data-command-index="${i}">
      <span class="command-result-heading"><i data-lucide="${iconNameForCommand(command)}" aria-hidden="true"></i><span>${escapeHtml(command.label)}</span></span><small>${escapeHtml(command.keywords || "")}${recent.includes(command.label) && !query ? " · recent" : ""}</small>
    </button>`).join("") : '<p class="command-palette-empty">No matching commands. Try another word.</p>';
  host.setAttribute("role", "listbox");
  const input = document.getElementById("command-palette-input");
  input?.setAttribute("role", "combobox");
  input?.setAttribute("aria-controls", "command-palette-results");
  input?.setAttribute("aria-expanded", "true");
  host.querySelectorAll("[data-command-index]").forEach((button) => button.addEventListener("click", () => runCommand(commandPaletteCommands[Number(button.dataset.commandIndex)])));
  if (commandPaletteCommands.length) setCommandPaletteActive(0);
  else input?.removeAttribute("aria-activedescendant");
  renderRibbonState();
}
function openCommandPalette() {
  if (!commandPalette) return;
  commandPaletteReturnFocus = document.activeElement;
  commandPalette.style.display = "flex";
  commandPalette.removeAttribute("aria-hidden");
  renderCommands();
  document.getElementById("command-palette-input")?.focus();
  document.getElementById("command-palette-input")?.select();
}
function closeCommandPalette() {
  if (!commandPalette) return;
  commandPalette.style.display = "none";
  commandPalette.setAttribute("aria-hidden", "true");
  document.getElementById("command-palette-input")?.setAttribute("aria-expanded", "false");
  const returnFocus = commandPaletteReturnFocus;
  commandPaletteReturnFocus = null;
  const anotherModalOpen = [...document.querySelectorAll(".modal")].some((modal) => modal !== commandPalette && modal.style.display === "flex");
  if (returnFocus?.isConnected && !anotherModalOpen) returnFocus.focus();
}
function showRibbonCustomization() {
  let modal = document.getElementById("ribbon-customization");
  if (!modal) {
    modal = document.createElement("div");
    modal.id = "ribbon-customization";
    modal.className = "modal";
    modal.style.display = "none";
    modal.innerHTML = `
      <div class="modal-content">
        <h2>Customize Ribbon</h2>
        <div id="ribbon-customization-list"></div>
        <button type="button" id="ribbon-reset">Reset</button>
        <button type="button" id="ribbon-customization-close">Close</button>
      </div>`;
    document.body.append(modal);
    document.getElementById("ribbon-reset")?.addEventListener("click", () => {
      localStorage.removeItem("scribbler.ribbon.hiddenTabs");
      applyRibbonCustomization();
    });
    document
      .getElementById("ribbon-customization-close")
      ?.addEventListener("click", () => {
        modal.style.display = "none";
      });
  }

  let hidden = [];
  try {
    hidden = JSON.parse(
      localStorage.getItem("scribbler.ribbon.hiddenTabs") || "[]",
    );
  } catch {
    /* ignore */
  }
  document.getElementById("ribbon-customization-list").innerHTML =
    RIBBON_TABS.map(
      ([id, label]) => `
    <label class="check"><input type="checkbox" data-ribbon-show="${id}" ${hidden.includes(id) ? "" : "checked"}> ${label}</label>
  `,
    ).join("") +
    `
    <label class="check"><input type="checkbox" id="ribbon-show-all" ${document.body.classList.contains("ribbon-show-all") ? "checked" : ""}> Keep commands on all tabs</label>
  `;

  document.querySelectorAll("[data-ribbon-show]").forEach((input) => {
    input.addEventListener("change", () => {
      const hiddenNow = [...document.querySelectorAll("[data-ribbon-show]")]
        .filter((item) => !item.checked)
        .map((item) => item.dataset.ribbonShow);
      localStorage.setItem(
        "scribbler.ribbon.hiddenTabs",
        JSON.stringify(hiddenNow),
      );
      applyRibbonCustomization();
    });
  });
  document
    .getElementById("ribbon-show-all")
    ?.addEventListener("change", (event) => {
      document.body.classList.toggle("ribbon-show-all", event.target.checked);
      localStorage.setItem(
        "scribbler.ribbon.showAll",
        event.target.checked ? "1" : "0",
      );
    });
  modal.style.display = "flex";
}

function applyRibbonCustomization() {
  let hidden = [];
  try {
    hidden = JSON.parse(
      localStorage.getItem("scribbler.ribbon.hiddenTabs") || "[]",
    );
  } catch {
    /* ignore */
  }
  const standardTabs = new Set(RIBBON_TABS.map(([id]) => id));
  document.querySelectorAll("[data-ribbon-tab]").forEach((button) => {
    if (!button.hasAttribute("data-ribbon-tab")) return;
    const id = button.dataset.ribbonTab;
    if (standardTabs.has(id)) button.hidden = hidden.includes(id);
  });
  renderContextualTabs();
  if (localStorage.getItem("scribbler.ribbon.showAll") === "1")
    document.body.classList.add("ribbon-show-all");
}

export function initEditorExpansion(options = {}) {
  ctx = {
    ...options,
    api: options.apiFn || options.api,
    toast:
      options.toast ||
      ((message, type) => console[type === "error" ? "error" : "log"](message)),
  };
  currentLayout = normalizeLayout(options.layout || currentLayout);
  mountExpansion();
  observeRibbonIcons();
  syncLayoutControls();
  applyLayout();
  renderThemes();
  renderNamedStyles();
  applyRibbonCustomization();
  selectRibbonTab("home");
  loadReferences();
  loadComments();
  renderReview();
  renderAccessibility();
  const target = editor();
  if (target) {
    target.addEventListener("beforeinput", handleTrackedBeforeInput);
    target.addEventListener("input", () => {
      refreshDerivedContent({ mutate: false });
      renderReview();
    });
    target.addEventListener("click", (e) => {
      const anchor = e.target.closest?.(".comment-anchor");
      if (anchor) {
        const card = document.querySelector(
          `[data-comment-card="${anchor.dataset.commentId}"]`,
        );
        if (card) {
          selectRibbonTab("review");
          card.scrollIntoView({ block: "center" });
        }
      }
    });
  }
  document.addEventListener("keydown", handleExpansionShortcuts, true);
  document.addEventListener("click", handleTrackedFormattingClicks, true);
  document.addEventListener("mouseup", rememberSelectionForExpansion);
  document.addEventListener("click", renderContextualTabs);
  document.addEventListener("click", renderRibbonState);
  document.addEventListener("keyup", renderContextualTabs);
  document.addEventListener("keyup", renderRibbonState);
  document.addEventListener("mouseup", renderRibbonState);
  document.addEventListener("selectionchange", renderContextualTabs);
  document.addEventListener("selectionchange", renderRibbonState);
  window.addEventListener("beforeunload", () => persistLayout());
  // Extend find/replace controls without removing controller search.
  injectFindReplaceControls();
}

function rememberSelectionForExpansion() {
  renderContextualTabs();
}

function injectFindReplaceControls() {
  const bar = document.getElementById("search-bar");
  if (!bar || document.getElementById("find-match-case")) return;
  const wrap = document.createElement("div");
  wrap.className = "find-replace-controls";
  wrap.innerHTML = `<input type="text" id="replace-input" class="search-input" placeholder="Replace with..."><label class="check"><input type="checkbox" id="find-match-case"> Match case</label><label class="check"><input type="checkbox" id="find-whole-word"> Whole word</label><label>Scope<select id="find-scope"><option value="chapter">Current chapter</option><option value="book">Entire book</option></select></label><button type="button" id="replace-btn">Replace current</button><button type="button" id="replace-all-btn">Replace all</button><button type="button" id="replace-all-book-btn">Replace all in book</button>`;
  bar.append(wrap);
  ["find-match-case", "find-whole-word"].forEach((id) =>
    document
      .getElementById(id)
      ?.addEventListener("change", () =>
        document
          .getElementById("search-input")
          ?.dispatchEvent(new Event("input", { bubbles: true })),
      ),
  );
  document
    .getElementById("replace-btn")
    ?.addEventListener("click", replaceCurrent);
  document
    .getElementById("replace-all-btn")
    ?.addEventListener("click", () => replaceAll("chapter"));
  document
    .getElementById("replace-all-book-btn")
    ?.addEventListener("click", () => replaceAll("book"));
  document.getElementById("find-scope")?.addEventListener("change", (e) => {
    if (e.target.value === "book") searchBook();
    else
      document
        .getElementById("search-input")
        ?.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

function findOptions() {
  return {
    matchCase: document.getElementById("find-match-case")?.checked || false,
    wholeWord: document.getElementById("find-whole-word")?.checked || false,
  };
}
function searchRegex(query, global = true) {
  if (!query) return null;
  const escaped = escapeRegExp(query);
  const whole = document.getElementById("find-whole-word")?.checked || false;
  const matchCase =
    document.getElementById("find-match-case")?.checked || false;
  return new RegExp(
    whole ? `\\b${escaped}\\b` : escaped,
    `${global ? "g" : ""}${matchCase ? "" : "i"}`,
  );
}
function replaceCurrent() {
  if (isEditorReadOnly()) return;
  const replacement = document.getElementById("replace-input")?.value || "";
  const marks = [...(editor()?.querySelectorAll("mark.search-hit") || [])];
  let mark =
    marks.find((item) => item.classList.contains("current")) || marks[0];
  if (!mark) {
    toast("No match selected.", "warning");
    return;
  }
  const parent = mark.parentNode;
  parent.insertBefore(document.createTextNode(replacement), mark);
  mark.remove();
  parent.normalize();
  changed();
  document
    .getElementById("search-input")
    ?.dispatchEvent(new Event("input", { bubbles: true }));
}
async function replaceAll(scope = "chapter") {
  if (isEditorReadOnly()) return;
  if (scope === "book") return replaceAllBook();
  const query = document.getElementById("search-input")?.value || "";
  if (!query) return;
  const replacement = document.getElementById("replace-input")?.value || "";
  unwrapSearchMarks();
  const root = editor();
  if (!root) return;
  replaceInRoot(root, query, replacement);
  changed();
  document.getElementById("search-count").textContent = "0/0";
  toast("Replacements complete.", "success");
}
function unwrapSearchMarks(root = editor()) {
  [...(root?.querySelectorAll("mark.search-hit") || [])].forEach((mark) => {
    const parent = mark.parentNode;
    if (!parent) return;
    while (mark.firstChild) parent.insertBefore(mark.firstChild, mark);
    parent.removeChild(mark);
    parent.normalize();
  });
}
function replaceInRoot(root, query, replacement) {
  const regex = searchRegex(query, true);
  if (!regex) return 0;
  let replacements = 0;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes = [];
  let node;
  while (walker.nextNode()) nodes.push(walker.currentNode);
  for (const textNode of nodes) {
    if (!textNode.nodeValue) continue;
    const value = textNode.nodeValue;
    regex.lastIndex = 0;
    if (!regex.test(value)) continue;
    regex.lastIndex = 0;
    const replacementText = value.replace(regex, () => {
      replacements++;
      return replacement;
    });
    if (replacementText !== value) textNode.nodeValue = replacementText;
  }
  return replacements;
}
function replaceInHtml(html, query, replacement) {
  const doc = new DOMParser().parseFromString(String(html || ""), "text/html");
  doc.querySelectorAll("script,style").forEach((node) => node.remove());
  unwrapSearchMarks(doc.body);
  replaceInRoot(doc.body, query, replacement);
  unwrapSearchMarks(doc.body);
  return doc.body.innerHTML;
}
async function replaceAllBook() {
  if (isEditorReadOnly()) return;
  const query = document.getElementById("search-input")?.value || "";
  if (!query || !projectId()) return;
  const replacement = document.getElementById("replace-input")?.value || "";
  try {
    const list = await ctx.api(`/projects/${projectId()}/documents`);
    for (const doc of list.documents || []) {
      const full = await ctx.api(`/projects/${projectId()}/documents`, {
        params: { id: doc.id },
      });
      const current = full.document;
      if (!current) continue;
      const oldHtml = current.content_json?.html || "";
      let html = oldHtml;
      if (doc.id === activeDocId()) {
        html = editor()?.innerHTML || oldHtml;
      }
      html = replaceInHtml(html, query, replacement);
      if (html === oldHtml && doc.id !== activeDocId()) continue;
      if (doc.id === activeDocId()) {
        unwrapSearchMarks();
        if (editor()) editor().innerHTML = html;
        changed();
      } else {
        await ctx.api(`/projects/${projectId()}/documents`, {
          method: "PATCH",
          body: {
            id: doc.id,
            content_json: { ...(current.content_json || {}), html },
            expected_revision: current.revision,
          },
        });
      }
    }
    toast("Entire-book replacements complete.", "success");
  } catch (err) {
    toast(err.message || "Could not replace across book", "error");
  }
}
async function searchBook() {
  const query = document.getElementById("search-input")?.value || "";
  if (!query || !projectId()) return;
  const regex = searchRegex(query, true);
  if (!regex) return;
  try {
    const list = await ctx.api(`/projects/${projectId()}/documents`);
    const matches = [];
    for (const doc of list.documents || []) {
      const full = await ctx.api(`/projects/${projectId()}/documents`, {
        params: { id: doc.id },
      });
      const html = full.document?.content_json?.html || "";
      const doc2 = new DOMParser().parseFromString(html, "text/html");
      regex.lastIndex = 0;
      const count = (doc2.body.textContent.match(regex) || []).length;
      if (count) matches.push({ doc, count });
    }
    const host = document.getElementById("command-palette-results");
    /* reuse search output */ const output =
      document.getElementById("search-count");
    if (output)
      output.textContent = `${matches.reduce((sum, item) => sum + item.count, 0)} in ${matches.length} chapters`;
    toast(
      matches.map((item) => `${item.doc.title}: ${item.count}`).join("\n") ||
        "No matches in book.",
      "info",
    );
  } catch (err) {
    toast(err.message || "Could not search book", "error");
  }
}
function replaceInRootWithOptions(root, query, replacement, options = {}) {
  void options;
  return replaceInRoot(root, query, replacement);
}
function handleExpansionShortcuts(event) {
  const key = event.key?.toLowerCase();
  const modifier = event.ctrlKey || event.metaKey;
  const readOnlyBlocked = isEditorReadOnly() && (
    (modifier && ['x', 'v', 'z', 'y', 'k', 'b', 'i', 'u'].includes(key)) ||
    (modifier && event.shiftKey && key === 'x') || key === 'delete' || key === 'backspace'
  );
  if (readOnlyBlocked) { event.preventDefault(); event.stopPropagation(); event.stopImmediatePropagation(); return; }
  if (event.ctrlKey && !event.metaKey && key === "f1") {
    event.preventDefault(); event.stopPropagation(); event.stopImmediatePropagation();
    let mode = "always"; try { mode = localStorage.getItem("scribbler.ribbon.displayMode") || "always"; } catch { /* ignore */ }
    applyRibbonDisplayMode(mode === "always" ? "tabs-only" : "always"); return;
  }
  if (event.key === "Alt" && !event.ctrlKey && !event.metaKey && !event.shiftKey) { event.preventDefault(); showKeyTips(); return; }
  if (key === "escape") { hideKeyTips(); if (document.body.classList.contains("ribbon-full-screen")) { applyRibbonDisplayMode("always"); } }
  if (trackChanges && !isEditorReadOnly() && modifier && editor()?.contains(event.target)) {
    const trackedCommands = { b: "bold", i: "italic", u: "underline" };
    let command = trackedCommands[key];
    if (event.shiftKey && key === "x") command = "strikeThrough";
    if (command) {
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      applyTrackedFormatting(command);
      return;
    }
  }
  if (modifier && event.shiftKey && key === "p") {
    event.preventDefault();
    event.stopPropagation();
    openCommandPalette();
    return;
  }
  if (event.altKey && key === "q") {
    event.preventDefault();
    event.stopPropagation();
    openCommandPalette(); hideKeyTips();
    return;
  }
  if (event.altKey && !event.ctrlKey && !event.metaKey && key?.length === 1 && document.body.classList.contains("keytips-visible")) {
    const keytip = [...document.querySelectorAll(".keytip")].find((item) => item.textContent.toLowerCase() === key);
    const target = keytip?.parentElement;
    if (target) { event.preventDefault(); event.stopPropagation(); event.stopImmediatePropagation(); target.click(); hideKeyTips(); return; }
  }
  if (key === "escape" && commandPalette?.style.display === "flex") {
    event.preventDefault();
    event.stopPropagation();
    closeCommandPalette();
    return;
  }
  if (modifier && event.shiftKey && key === "p") {
    event.preventDefault();
  }
}

function handleTrackedBeforeInput(event) {
  if (isEditorReadOnly()) { event.preventDefault(); event.stopPropagation(); return; }
  if (!trackChanges) return;
  const inputType = event.inputType || "";
  const sel = window.getSelection();
  if (!sel?.rangeCount || !editor()?.contains(sel.anchorNode)) return;
  if (
    inputType === "insertText" ||
    inputType === "insertReplacementText" ||
    inputType === "insertFromPaste" ||
    inputType === "insertFromDrop"
  ) {
    let text = event.data || "";
    let html = event.dataTransfer?.getData("text/html") || "";
    if (!text && event.dataTransfer)
      text = event.dataTransfer.getData("text/plain") || "";
    if (!text && !html) return;
    event.preventDefault();
    event.stopPropagation();
    if (html && (inputType === "insertFromPaste" || inputType === "insertFromDrop")) insertTrackedHtml(html);
    else insertTrackedText(text);
  } else if (
    inputType === "deleteContentBackward" ||
    inputType === "deleteContentForward"
  ) {
    event.preventDefault();
    event.stopPropagation();
    markDeletion(
      inputType === "deleteContentBackward" ? "backward" : "forward",
    );
  } else if (inputType === "deleteByCut" || inputType === "deleteByDrag") {
    event.preventDefault();
    event.stopPropagation();
    markDeletion(sel.isCollapsed ? "backward" : "forward");
  }
}
function handleTrackedFormattingClicks(event) {
  if (!trackChanges) return;
  const button = event.target.closest?.("button");
  if (!button) return;
  if (isEditorReadOnly() || isButtonDisabled(button)) { event.preventDefault(); event.stopPropagation(); event.stopImmediatePropagation(); return; }
  const commands = {
    "bold-btn": "bold",
    "italic-btn": "italic",
    "underline-btn": "underline",
    "strike-btn": "strikeThrough",
    "sub-btn": "subscript",
    "sup-btn": "superscript",
  };
  const command = commands[button.id];
  if (!command) return;
  event.preventDefault();
  event.stopPropagation();
  event.stopImmediatePropagation();
  applyTrackedFormatting(command);
}
function refreshDerivedContent({ mutate = false } = {}) {
  if (!mutate) {
    renderReview();
    return;
  }
  refreshCaptions();
  refreshNotes("footnote");
  refreshNotes("endnote");
  refreshToc();
  refreshCharts();
  renderDocumentNavigation();
  renderReview();
} // Caption scanning keeps generated numbers current.
function renderReviewIfPresent() {
  renderReview();
}

export function loadDocument(doc) {
  activeDocumentId = doc?.id || null;
  currentLayout = normalizeLayout(doc?.layout_json || {});
  syncLayoutControls();
  applyLayout();
  renderNamedStyles();
  renderThemes();
  loadComments();
  loadReferences();
  renderVersionHistory();
  renderReview();
  renderAccessibility();
}

export {
  applyLineSpacing,
  getLayout,
  insertBreak,
  insertCaption,
  insertChart,
  insertCrossReference,
  insertEquation,
  insertFootnoteFallback,
  insertShape,
  insertSymbol,
  renderAccessibility,
  renderReviewIfPresent,
  renderRibbonState,
  setProtectedView,
  syncEditorContentEditable,
};
function insertFootnoteFallback() {
  insertNote("footnote", "");
}
