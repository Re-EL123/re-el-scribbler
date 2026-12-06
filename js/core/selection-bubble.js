import { toast } from './toast.js';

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
  `;
  document.body.appendChild(bubble);

  const panel = document.createElement('div');
  panel.className = 'selection-panel';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'AI suggestion');
  panel.innerHTML = `
    <div class="sp-header">
      <span class="sp-title">AI suggestion</span>
      <button type="button" class="icon-btn" data-act="close" aria-label="Close">&times;</button>
    </div>
    <div class="sp-status" data-status role="status" aria-live="polite" hidden></div>
    <div class="sp-original">
      <span class="sp-label">Original</span>
      <div class="sp-original-text" data-original></div>
    </div>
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
    panel.classList.add('show');
    placePanel(rect);
  }

  function placePanel(rect) {
    const pw = panel.offsetWidth || 460;
    const ph = panel.offsetHeight || 320;
    let left = rect.left || 8;
    let top = (rect.bottom || rect.top || 0) + 8;
    if (left + pw > window.innerWidth - 8) left = window.innerWidth - pw - 8;
    if (top + ph > window.innerHeight - 8) top = Math.max(8, (rect.top || 0) - ph - 8);
    panel.style.left = Math.max(8, left) + 'px';
    panel.style.top = Math.max(8, top) + 'px';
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
      if (button.dataset.act === 'close') return;
      button.disabled = loading || (button.dataset.act === 'undo' && !suggestionHistory.length);
    });
    if (loading) setStatus(message || 'Working...');
  }

  function syncUndo() {
    undoBtn.disabled = suggestionHistory.length === 0;
  }

  function setSuggestion(text, { push = true } = {}) {
    if (push) suggestionHistory.push(resultEl.value);
    resultEl.value = String(text ?? '');
    syncUndo();
  }

  function currentSuggestion() { return resultEl.value; }

  function clearVariants() { variantsEl.innerHTML = ''; }

  async function requestAI(prompt, selected) {
    if (!apiFn) throw new Error('AI assistant is not available');
    const res = await apiFn({ prompt, context: selected });
    const text = res?.result || res?.message || '';
    return String(text).trim();
  }

  async function callAI(prompt, selected, { silent = false } = {}) {
    try {
      return await requestAI(prompt, selected);
    } catch (err) {
      if (!silent) toast(err.message || 'AI failed', 'error');
      throw err;
    }
  }

  function buildRefinePrompt(instruction, current) {
    return `Refine the current suggestion according to the user's instruction. Return only the revised text, no explanation.\n\nOriginal selected text:\n${originalText}\n\nCurrent suggestion:\n${current}\n\nUser instruction:\n${instruction}`;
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
      const text = await callAI(buildRefinePrompt(trimmed, current), originalText);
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
        callAI(`${spec.instruction} Return only the revised text.\n\nCurrent text:\n${base}`, originalText, { silent: true })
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
    setLoading(true, 'Generating...');
    try {
      const res = await callAI(`${prompt}\n\n${selectedText}`, selectedText);
      if (!res) throw new Error('AI returned an empty suggestion');
      const s2 = getSelectionRange();
      const rect = range?.getBoundingClientRect() || s2?.range?.getBoundingClientRect() || { left: 8, bottom: window.innerHeight / 2 };
      showPanel(rect, res, selectedText);
    } catch (err) {
      // error already toasted; reopen with original text so user can try again
      const rect = range?.getBoundingClientRect() || { left: 8, bottom: window.innerHeight / 2 };
      showPanel(rect, selectedText, selectedText);
      setStatus(err.message || 'AI failed. You can edit manually or retry.', 'error');
    } finally {
      setLoading(false);
    }
  });

  panel.addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (!btn || btn.disabled) return;
    const act = btn.dataset.act;
    if (act === 'close' || act === 'discard') return hidePanel();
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

  instructionEl.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      refine(instructionEl.value);
    }
  });
}
