import { toast } from './toast.js';
import { isButtonDisabled, setButtonDisabled } from './button-disabled.js';

let panelApi = null;

export function showAssistantResult(action, res, text) {
  return panelApi?.showAssistantResult(action, res, text);
}

export function initSelectionBubble(root, apiFn) {
  if (!root) return;

  const bubble = document.createElement('div');
  bubble.className = 'selection-bubble';
  bubble.innerHTML = `
    <button class="bubble-btn" data-act="rephrase">Rephrase</button>
    <button class="bubble-btn" data-act="expand">Expand</button>
    <button class="bubble-btn" data-act="shorten">Shorten</button>
    <button class="bubble-btn" data-act="tone">Formal</button>
    <button class="bubble-btn" data-act="casual">Casual</button>
    <button class="bubble-btn" data-act="continue">Continue</button>
    <button class="bubble-btn" data-act="fix">Fix</button>
    <button class="bubble-btn" data-act="tools">AI Tools</button>
  `;
  document.body.appendChild(bubble);

  const panel = document.createElement('div');
  panel.className = 'selection-panel';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'AI suggestion');
  panel.innerHTML = `
    <div class="sp-header" data-panel-handle>
      <span class="sp-title">AI suggestion</span>
      <span class="sp-dock-controls">
        <button type="button" data-act="dock-left" title="Dock left">◧</button>
        <button type="button" data-act="dock-right" title="Dock right">◨</button>
        <button type="button" data-act="dock-bottom" title="Dock bottom">▤</button>
        <button type="button" data-act="float" title="Float panel">⤢</button>
      </span>
      <button type="button" class="icon-btn" data-act="close" aria-label="Close">&times;</button>
    </div>
    <div class="sp-status" data-status role="status" aria-live="polite" hidden></div>
    <div class="sp-original">
      <span class="sp-label">Original</span>
      <div class="sp-original-text" data-original></div>
    </div>
    <div class="sp-ai-tools" aria-label="Specialized AI tools">
      <button type="button" data-ai-tool="proofread">Proofread</button>
      <button type="button" data-ai-tool="clarity">Clarity</button>
      <button type="button" data-ai-tool="tone">Tone</button>
      <button type="button" data-ai-tool="humanize">Humanizer</button>
      <button type="button" data-ai-tool="ai_detector">AI Detector</button>
      <button type="button" data-ai-tool="reactions">Reader Reactions</button>
      <button type="button" data-ai-tool="citations">Citations</button>
    </div>
    <div class="sp-structured" data-structured hidden></div>
    <label class="sp-label" for="ai-result">Suggestion — edit freely</label>
    <textarea id="ai-result" placeholder="AI suggestion..."></textarea>
    <div class="sp-refine">
      <input id="ai-instruction" type="text" placeholder="Tell the AI what to change...">
      <button type="button" class="btn btn-secondary" data-act="refine">Refine</button>
    </div>
    <div class="sp-chips" aria-label="Quick changes">
      <button type="button" data-act="formal">More formal</button>
      <button type="button" data-act="casual">More casual</button>
      <button type="button" data-act="concise">Shorter</button>
      <button type="button" data-act="expand">Expand</button>
      <button type="button" data-act="friendly">Friendlier</button>
      <button type="button" data-act="professional">Professional</button>
      <button type="button" data-act="simplify">Simpler</button>
    </div>
    <div class="sp-tools">
      <button type="button" class="btn btn-secondary" data-act="variants">Show variants</button>
      <button type="button" class="btn btn-secondary" data-act="undo" disabled>Undo</button>
      <button type="button" class="btn btn-secondary" data-act="reset">Reset original</button>
    </div>
    <div class="sp-variants" data-variants aria-live="polite"></div>
    <div class="selection-actions">
      <button type="button" class="btn btn-secondary" data-act="discard">Discard</button>
      <button type="button" class="btn btn-secondary" data-act="copy">Copy</button>
      <button type="button" class="btn btn-secondary" data-act="insert">Insert below</button>
      <button type="button" class="btn btn-primary" data-act="apply">Apply</button>
    </div>
  `;
  document.body.appendChild(panel);

  let selectedText = '';
  let originalText = '';
  let range = null;
  let suggestionHistory = [];

  const resultEl = panel.querySelector('#ai-result');
  const instructionEl = panel.querySelector('#ai-instruction');
  const originalEl = panel.querySelector('[data-original]');
  const statusEl = panel.querySelector('[data-status]');
  const variantsEl = panel.querySelector('[data-variants]');
  const undoBtn = panel.querySelector('[data-act="undo"]');
  const structuredEl = panel.querySelector('[data-structured]');
  let lastStructured = null;
  let lastAction = '';
  const PANEL_KEY = 'scribbler.aiPanel';
  let panelPos = null;
  let panelDrag = null;

  try {
    const saved = JSON.parse(localStorage.getItem(PANEL_KEY) || 'null');
    if (saved?.pos) panelPos = saved.pos;
    if (saved?.dock) panel.dataset.dock = saved.dock;
  } catch { /* ignore */ }

  function savePanelPrefs() {
    try {
      localStorage.setItem(PANEL_KEY, JSON.stringify({ pos: panelPos, dock: panel.dataset.dock || '' }));
    } catch { /* ignore */ }
  }

  function setDock(mode) {
    if (mode === 'float') delete panel.dataset.dock;
    else panel.dataset.dock = mode;
    panel.style.left = '';
    panel.style.top = '';
    savePanelPrefs();
    setStatus(mode === 'float' ? 'Panel floating.' : `Panel docked ${mode}.`);
  }

  function wirePanelDrag() {
    const handle = panel.querySelector('[data-panel-handle]');
    if (!handle) return;
    handle.addEventListener('pointerdown', (event) => {
      if (event.target.closest('button') || panel.dataset.dock) return;
      event.preventDefault();
      panelDrag = {
        startX: event.clientX,
        startY: event.clientY,
        left: panel.offsetLeft,
        top: panel.offsetTop
      };
      panel.classList.add('panel-dragging');
      try { handle.setPointerCapture?.(event.pointerId); } catch { /* ignore */ }
    });
    handle.addEventListener('pointermove', (event) => {
      if (!panelDrag) return;
      const left = panelDrag.left + (event.clientX - panelDrag.startX);
      const top = panelDrag.top + (event.clientY - panelDrag.startY);
      panel.style.left = `${Math.max(0, Math.min(left, window.innerWidth - 120))}px`;
      panel.style.top = `${Math.max(0, Math.min(top, window.innerHeight - 60))}px`;
    });
    const stop = () => {
      if (!panelDrag) return;
      panelPos = { left: panel.offsetLeft, top: panel.offsetTop };
      panelDrag = null;
      panel.classList.remove('panel-dragging');
      savePanelPrefs();
    };
    handle.addEventListener('pointerup', stop);
    handle.addEventListener('pointercancel', stop);
  }
  wirePanelDrag();

  function getSelectionRange() {
    const sel = window.getSelection();
    if (sel.rangeCount > 0 && sel.toString().trim()) {
      return { text: sel.toString(), range: sel.getRangeAt(0) };
    }
    return null;
  }

  function showBubble(rect) {
    bubble.style.left = (rect.left + rect.width / 2 - bubble.offsetWidth / 2) + 'px';
    bubble.style.top = (rect.top - bubble.offsetHeight - 8) + 'px';
    bubble.classList.add('show');
  }

  function hideBubble() { bubble.classList.remove('show'); }

  function showPanel(rect, text, original) {
    originalText = original ?? originalText;
    originalEl.textContent = originalText;
    suggestionHistory = [];
    setSuggestion(text, { push: false });
    instructionEl.value = '';
    setStatus('');
    clearVariants();
    clearStructured();
    panel.classList.add('show');
    placePanel(rect);
  }

  function placePanel(rect) {
    if (panel.dataset.dock) { panel.style.left = ''; panel.style.top = ''; return; }
    if (panelPos) {
      panel.style.left = `${panelPos.left}px`;
      panel.style.top = `${panelPos.top}px`;
      return;
    }
    const pw = panel.offsetWidth || 460;
    const ph = panel.offsetHeight || 320;
    let left = rect.left || 8;
    let top = (rect.bottom || rect.top || 0) + 8;
    if (left + pw > window.innerWidth - 8) left = window.innerWidth - pw - 8;
    if (top + ph > window.innerHeight - 8) top = Math.max(8, (rect.top || 0) - ph - 8);
    panel.style.left = Math.max(8, left) + 'px';
    panel.style.top = Math.max(8, top) + 'px';
    panelPos = { left: panel.offsetLeft, top: panel.offsetTop };
  }

  function hidePanel() { panel.classList.remove('show'); }

  function setStatus(message, type = '') {
    statusEl.textContent = message || '';
    statusEl.hidden = !message;
    statusEl.classList.toggle('sp-status-error', type === 'error');
  }

  function setLoading(loading, message) {
    panel.classList.toggle('sp-loading', loading);
    panel.querySelectorAll('button').forEach((button) => {
      if (button.dataset.act === 'close') { setButtonDisabled(button, false); return; }
      if (loading) {
        if (!button.disabled && button.dataset.selectionLoadingDisabled !== 'true') button.dataset.selectionLoadingDisabled = 'true';
        setButtonDisabled(button, true);
      } else if (button.dataset.selectionLoadingDisabled === 'true') {
        delete button.dataset.selectionLoadingDisabled; setButtonDisabled(button, false);
      }
      if (!loading && button.dataset.act === 'undo') setButtonDisabled(button, suggestionHistory.length === 0);
    });
    if (loading) setStatus(message || 'Working...');
    document.dispatchEvent(new Event('selectionchange'));
  }

  function syncUndo() { setButtonDisabled(undoBtn, suggestionHistory.length === 0); }

  function setSuggestion(text, { push = true } = {}) {
    if (push) suggestionHistory.push(resultEl.value);
    resultEl.value = String(text ?? '');
    syncUndo();
  }

  function currentSuggestion() { return resultEl.value; }

  function clearVariants() { variantsEl.innerHTML = ''; }

  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }

  async function callAIRaw(prompt, payload = {}, { action = 'rephrase' } = {}) {
    if (!apiFn) throw new Error('AI assistant is not available');
    return await apiFn({
      action,
      prompt,
      context: typeof payload === 'string' ? payload : payload.context || '',
      current: typeof payload === 'string' ? '' : payload.current || ''
    });
  }

  async function callAI(prompt, payload = {}, { silent = false, action = 'rephrase' } = {}) {
    try {
      const res = await callAIRaw(prompt, payload, { action });
      const value = res?.result ?? res?.message ?? '';
      return typeof value === 'string' ? value.trim() : value;
    } catch (err) {
      if (!silent) toast(err.message || 'AI failed', 'error');
      throw err;
    }
  }

  async function refine(instruction) {
    const trimmed = instruction.trim();
    if (!trimmed) {
      setStatus('Tell the AI what to change first.', 'error');
      instructionEl.focus();
      return;
    }
    const current = currentSuggestion().trim() || originalText;
    setLoading(true, 'Refining...');
    try {
      const text = await callAI(`Refine the current suggestion according to this instruction: ${trimmed}`, {
        context: originalText,
        current
      });
      if (!text) throw new Error('AI returned an empty suggestion');
      setSuggestion(text, { push: true });
      setStatus('Suggestion updated.');
      clearVariants();
    } catch (err) {
      setStatus(err.message || 'Could not refine', 'error');
    } finally {
      setLoading(false);
    }
  }

  const QUICK_ACTIONS = {
    formal: 'Make it more formal.',
    casual: 'Make it more casual.',
    concise: 'Make it shorter while preserving meaning.',
    expand: 'Expand with relevant detail, keeping the tone consistent.',
    friendly: 'Make it friendlier and warmer.',
    professional: 'Make it professional and readable.',
    simplify: 'Simplify the wording.'
  };

  async function showVariants() {
    const base = currentSuggestion().trim() || originalText;
    const specs = [
      { label: 'More formal', instruction: 'Rewrite in a more formal tone.' },
      { label: 'More casual', instruction: 'Rewrite in a more casual tone.' },
      { label: 'Shorter', instruction: 'Make it shorter while preserving meaning.' }
    ];
    setLoading(true, 'Generating variants...');
    try {
      const results = await Promise.allSettled(specs.map((spec) =>
        callAI(`${spec.instruction} Return only the revised text.`, { context: originalText, current: base }, { silent: true })
      ));
      const variants = results
        .map((result, index) => result.status === 'fulfilled'
          ? { label: specs[index].label, text: result.value.trim() }
          : null)
        .filter((item) => item && item.text);
      if (!variants.length) throw new Error('Could not generate variants');
      renderVariants(variants);
      setStatus(`${variants.length} variant${variants.length === 1 ? '' : 's'} ready — click one to use it.`);
    } catch (err) {
      setStatus(err.message || 'Could not generate variants', 'error');
    } finally {
      setLoading(false);
    }
  }

  function renderVariants(variants) {
    clearVariants();
    variants.forEach((variant) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'sp-variant';
      button.textContent = variant.label;
      button.title = variant.text;
      const preview = document.createElement('span');
      preview.className = 'sp-variant-preview';
      preview.textContent = variant.text;
      button.appendChild(preview);
      button.addEventListener('click', () => {
        setSuggestion(variant.text, { push: true });
        setStatus('Variant applied to the suggestion.');
      });
      variantsEl.appendChild(button);
    });
  }

  function clearStructured() {
    lastStructured = null;
    lastAction = '';
    if (structuredEl) { structuredEl.hidden = true; structuredEl.innerHTML = ''; }
  }

  function renderStructured(action, res) {
    if (!structuredEl) return;
    const data = res?.result || {};
    lastStructured = res;
    lastAction = action;
    structuredEl.hidden = false;
    let html = '';

    if (action === 'proofread' || action === 'clarity') {
      const score = data.score != null ? `<div class="sp-score">Clarity ${escapeHtml(data.score)}/100</div>` : '';
      const text = data.corrected || data.concise || '';
      const issues = (data.issues || []).map((item) => `
        <div class="sp-issue">
          <strong>${escapeHtml(item.type || item.reason || 'Suggestion')}</strong>
          <span class="sp-strike">${escapeHtml(item.original || '')}</span>
          <span class="sp-arrow">→</span>
          <span class="sp-fix">${escapeHtml(item.replacement || '')}</span>
          ${item.message ? `<small>${escapeHtml(item.message)}</small>` : ''}
        </div>`).join('');
      html = `${score}${issues || '<p class="sp-muted">No issues found.</p>'}
        ${text ? `<button type="button" class="sp-use" data-use-text>${action === 'clarity' ? 'Use concise version' : 'Apply all fixes'}</button>` : ''}`;
    } else if (action === 'tone') {
      const alternatives = (data.alternatives || []).map((item) =>
        `<button type="button" class="sp-alternative" data-use-text="${escapeHtml(item.text || '')}"><strong>${escapeHtml(item.tone || 'Alternative')}</strong></button>`
      ).join('');
      html = `<div class="sp-tone"><span class="sp-tone-label">Detected tone</span><strong>${escapeHtml(data.tone || 'unknown')}</strong>
        ${data.confidence != null ? `<small>${escapeHtml(data.confidence)}% confidence</small>` : ''}</div>
        ${(data.traits || []).length ? `<div class="sp-tags">${data.traits.map((t) => `<span>${escapeHtml(t)}</span>`).join('')}</div>` : ''}
        <div class="sp-alternatives">${alternatives}</div>`;
    } else if (action === 'ai_detector') {
      html = `<div class="sp-score">Human-likeness ${escapeHtml(data.score ?? 0)}/100 <small>${escapeHtml(data.verdict || '')}</small></div>
        ${(data.signals || []).map((s) => `<p class="sp-muted">• ${escapeHtml(s)}</p>`).join('')}
        ${data.rewritten ? `<button type="button" class="sp-use" data-use-text="${escapeHtml(data.rewritten)}">Use natural rewrite</button>` : ''}`;
    } else if (action === 'reactions') {
      html = `<div class="sp-reactions">${(data.reactions || []).map((item) => `
        <div class="sp-reaction"><strong>${escapeHtml(item.reader || 'Reader')}</strong><span>${escapeHtml(item.reaction || '')}</span><small>${escapeHtml(item.reason || '')}</small></div>`).join('')}</div>
        ${data.summary ? `<p class="sp-muted">${escapeHtml(data.summary)}</p>` : ''}`;
    } else if (action === 'citations') {
      html = `<div class="sp-reactions">${(data.claims || []).map((item) => `
        <div class="sp-reaction"><strong>${escapeHtml(item.text || 'Claim')}</strong><span>${escapeHtml(item.suggestion || '')}</span></div>`).join('')}</div>
        ${(data.checks || []).map((c) => `<p class="sp-muted">• ${escapeHtml(c)}</p>`).join('')}
        ${data.note ? `<p class="sp-muted">${escapeHtml(data.note)}</p>` : ''}`;
    }
    structuredEl.innerHTML = html || '<p class="sp-muted">No structured result.</p>';
    structuredEl.querySelectorAll('[data-use-text]').forEach((button) => {
      button.addEventListener('click', () => {
        resultEl.value = button.dataset.useText || '';
        setStatus('Applied to the suggestion. Review and click Apply when ready.');
      });
    });
    const useAll = structuredEl.querySelector('[data-use-text]:not([data-use-text="" i])') || structuredEl.querySelector('.sp-use');
    if (useAll && !useAll.dataset.useText && (data.corrected || data.concise)) {
      useAll.addEventListener('click', () => { resultEl.value = data.corrected || data.concise || ''; });
    }
  }

  const TOOL_LABELS = {
    proofread: 'Proofreading', clarity: 'Checking clarity', tone: 'Detecting tone',
    humanize: 'Humanizing', ai_detector: 'Checking AI patterns', reactions: 'Predicting reactions',
    citations: 'Checking citations'
  };

  async function runTool(tool) {
    const source = originalText || currentSuggestion();
    if (!source.trim()) { setStatus('Select some text first.', 'error'); return; }
    setLoading(true, `${TOOL_LABELS[tool] || tool}...`);
    try {
      const res = await callAIRaw('', { context: source, current: currentSuggestion() === source ? '' : currentSuggestion() }, { action: tool });
      if (tool === 'humanize') {
        const text = String(res?.message || res?.result || '').trim();
        setSuggestion(text, { push: true });
        clearStructured();
        setStatus('Humanized. Review and apply when ready.');
      } else {
        renderStructured(tool, res);
        setStatus(`${TOOL_LABELS[tool] || tool} complete.`);
      }
    } catch (err) {
      setStatus(err.message || 'AI tool failed', 'error');
    } finally {
      setLoading(false);
    }
  }

  async function copySuggestion() {
    const text = currentSuggestion();
    if (!text.trim()) return;
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard API unavailable');
      await navigator.clipboard.writeText(text);
      toast('Copied.', 'success');
    } catch {
      const previous = resultEl.value;
      resultEl.value = text;
      resultEl.select();
      document.execCommand('copy');
      resultEl.value = previous;
      toast('Copied.', 'success');
    }
  }

  function applySuggestion(insertBelow) {
    const text = currentSuggestion();
    if (!text.trim() || !range) return;
    const target = insertBelow ? range.cloneRange() : range;
    target.collapse(false);
    if (!insertBelow) target.deleteContents();
    const node = document.createTextNode(text);
    target.insertNode(node);
    if (insertBelow) target.insertNode(document.createElement('br'));
    const sel = window.getSelection();
    sel.removeAllRanges();
    const nr = document.createRange();
    nr.setStartAfter(node);
    nr.collapse(true);
    sel.addRange(nr);
    root.dispatchEvent(new Event('input', { bubbles: true }));
    hidePanel();
  }

  const ACTION_PROMPTS = {
    rephrase: 'Rephrase clearly and naturally:',
    expand: 'Expand with relevant detail, keep tone consistent:',
    shorten: 'Shorten while preserving meaning:',
    tone: 'Adjust tone to be more formal and readable:',
    casual: 'Adjust tone to be more casual and readable:',
    continue: 'Continue from where this ends:',
    fix: 'Fix grammar, clarity, punctuation:'
  };

  root.addEventListener('mouseup', () => {
    setTimeout(() => {
      const s = getSelectionRange();
      if (s && s.text.trim().length > 0) {
        selectedText = s.text;
        range = s.range;
        showBubble(range.getBoundingClientRect());
        hidePanel();
      } else {
        hideBubble();
      }
    }, 10);
  });

  bubble.addEventListener('click', async (e) => {
    const btn = e.target.closest('.bubble-btn');
    if (!btn) return;
    const act = btn.dataset.act;
    const prompt = ACTION_PROMPTS[act] || 'Rephrase clearly and naturally:';
    hideBubble();
    const rect = range?.getBoundingClientRect() || { left: 8, bottom: window.innerHeight / 2 };
    // Open instantly so the user gets feedback while the request is in flight.
    showPanel(rect, '', selectedText);
    resultEl.placeholder = 'Generating suggestion...';
    setLoading(true, 'Generating...');
    try {
      const res = await callAI(prompt, { context: selectedText });
      if (!res) throw new Error('AI returned an empty suggestion');
      setSuggestion(res, { push: false });
      setStatus('');
    } catch (err) {
      setSuggestion(selectedText, { push: false });
      setStatus(err.message || 'AI failed. You can edit manually or retry.', 'error');
    } finally {
      resultEl.placeholder = 'AI suggestion...';
      setLoading(false);
    }
  });

  panel.addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (!btn || isButtonDisabled(btn)) return;
    const act = btn.dataset.act;
    if (act?.startsWith('dock-')) return setDock(act.slice(5));
    if (act === 'float') return setDock('float');
    if (btn.dataset.aiTool) return runTool(btn.dataset.aiTool);
    if (act === 'close' || act === 'discard') return hidePanel();
    if (act === 'tools') {
      const rect = range?.getBoundingClientRect() || { left: 8, bottom: window.innerHeight / 2 };
      showPanel(rect, currentSuggestion() || selectedText, selectedText);
      setStatus('Choose a specialized tool above.');
      return;
    }
    if (act === 'apply') return applySuggestion(false);
    if (act === 'insert') return applySuggestion(true);
    if (act === 'copy') return copySuggestion();
    if (act === 'refine') return refine(instructionEl.value);
    if (act === 'variants') return showVariants();
    if (act === 'undo') {
      const previous = suggestionHistory.pop();
      if (previous != null) resultEl.value = previous;
      syncUndo();
      setStatus('Reverted last change.');
      return;
    }
    if (act === 'reset') {
      setSuggestion(originalText, { push: true });
      setStatus('Restored the original text.');
      clearVariants();
      return;
    }
    if (QUICK_ACTIONS[act]) return refine(QUICK_ACTIONS[act]);
  });

  function showAssistantResult(action, res, text) {
    const rect = range?.getBoundingClientRect() || { left: 8, bottom: window.innerHeight / 2 };
    hideBubble();
    showPanel(rect, text || res?.message || selectedText, selectedText || text || '');
    renderStructured(action, res);
  }

  instructionEl.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      refine(instructionEl.value);
    }
  });

  panelApi = { showAssistantResult };
}
