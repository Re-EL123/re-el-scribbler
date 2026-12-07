import { CONFIG } from '../config.js';
import { api, ApiError } from '../core/api.js';
import { requireAuth, wireSignOut, currentUser } from '../core/guard.js';
import { signOut, setDisplayName, getSessionExpiry } from '../auth/auth-service.js';
import { initUI, refreshIcons, markReady } from '../core/ui.js';
import { toast } from '../core/toast.js';
import { validateBookForm, validateDisplayName, BOOK_LIMITS } from '../utils/validation.js';

const PREFS_KEY = 'scribbler.dashboard.prefs';
const MAX_IMPORT_BYTES = 10 * 1024 * 1024;
const IMPORT_RE = /\.(json|html?|txt|md)$/i;

const state = {
  projects: [],
  filter: 'all',
  view: 'grid',
  search: '',
  sort: 'recent',
  loading: false,
  error: null,
  recentDocs: [],
  recentSearch: '',
  recentSort: 'recent',
  recentLoaded: false,
  recentLoading: false,
  assets: [],
  assetSearch: '',
  assetType: 'all',
  assetsLoaded: false,
  assetsLoading: false,
  trashProjects: [],
  trashLoaded: false,
  trashLoading: false,
  trashSearch: '',
  templateFilter: 'all',
  documentBook: 'all',
  helpSearch: '',
  prefs: { view: 'grid', compact: false, progress: true },
  profileLoaded: false
};

const VIEW_BY_HASH = {
  '#overview': 'overview',
  '#my-books': 'books',
  '#recent': 'recent',
  '#templates': 'templates',
  '#assets': 'assets',
  '#trash': 'trash',
  '#settings': 'settings',
  '#help': 'help'
};

const HASH_BY_VIEW = Object.fromEntries(
  Object.entries(VIEW_BY_HASH).map(([hash, view]) => [view, hash])
);

const STATUS_LABELS = {
  in_progress: 'In Progress',
  draft: 'Draft Complete',
  review: 'Ready for Review',
  published: 'Published',
  archived: 'Archived'
};

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[c]));
}

function formatDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

function formatBytes(bytes) {
  if (!bytes) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function loadPrefs() {
  try {
    const prefs = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}');
    if (['all', ...Object.keys(STATUS_LABELS)].includes(prefs.filter)) state.filter = prefs.filter;
    if (['grid', 'list'].includes(prefs.view)) state.view = prefs.view;
    if (['recent', 'title', 'words', 'created'].includes(prefs.sort)) state.sort = prefs.sort;
    if (['grid', 'list'].includes(prefs.view)) state.prefs.view = prefs.view;
    state.prefs.compact = Boolean(prefs.compact);
    state.prefs.progress = prefs.progress !== false;
  } catch {
    /* ignore invalid preferences */
  }
  applyPrefs();
}

function applyPrefs() {
  document.body.classList.toggle('compact-cards', state.prefs.compact);
  document.body.classList.toggle('hide-progress', !state.prefs.progress);
}

function savePrefs() {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify({
      filter: state.filter,
      view: state.view,
      sort: state.sort,
      compact: state.prefs.compact,
      progress: state.prefs.progress
    }));
  } catch {
    /* storage may be unavailable */
  }
}

/* ---------- Cards & lists ---------- */

function projectCard(project) {
  const status = project.status || 'in_progress';
  const words = Number(project.word_count) || 0;
  const target = Number(project.target_word_count) || 0;
  const progress = target > 0 ? Math.min(100, Math.round((words / target) * 100)) : null;
  const id = escapeHtml(project.id);
  const title = escapeHtml(project.title);
  return `
    <article class="project-card" data-id="${id}" role="link" tabindex="0" aria-label="Open ${title} in the editor">
      <div class="project-card-actions">
        <button type="button" class="card-menu-button" data-card-menu="${id}" aria-label="Actions for ${title}" aria-expanded="false"><i data-lucide="ellipsis" aria-hidden="true"></i></button>
        <div class="card-menu" data-menu-for="${id}" hidden>
          <button type="button" data-card-action="open" data-id="${id}"><i data-lucide="book-open" aria-hidden="true"></i> Open in editor</button>
          <button type="button" data-card-action="details" data-id="${id}"><i data-lucide="pencil" aria-hidden="true"></i> Book details</button>
          <button type="button" data-card-action="duplicate" data-id="${id}"><i data-lucide="copy" aria-hidden="true"></i> Duplicate book</button>
          <button type="button" class="danger" data-card-action="trash" data-id="${id}"><i data-lucide="trash-2" aria-hidden="true"></i> Move to trash</button>
        </div>
      </div>
      <div class="project-card-body">
        <span class="project-status status-${escapeHtml(status)}">${escapeHtml(STATUS_LABELS[status] || 'In Progress')}</span>
        <h3 class="project-card-title">${title}</h3>
        <p class="project-card-author">${escapeHtml(project.author_name || '')}</p>
        <div class="project-card-meta">
          <span><i data-lucide="file-text" aria-hidden="true"></i> ${words.toLocaleString()} words</span>
          <span><i data-lucide="calendar-days" aria-hidden="true"></i> ${formatDate(project.updated_at)}</span>
        </div>
        ${progress != null ? `
          <div class="project-progress" role="progressbar" aria-valuenow="${progress}" aria-valuemin="0" aria-valuemax="100" aria-label="Writing progress">
            <div class="project-progress-bar" style="width:${progress}%"></div>
          </div>
          <span class="progress-caption">${progress}% of ${target.toLocaleString()} words</span>
        ` : ''}
        <button type="button" class="project-open" data-open="${id}">Open book <i data-lucide="arrow-right" aria-hidden="true"></i></button>
      </div>
    </article>
  `;
}

function closeCardMenus() {
  document.querySelectorAll('.card-menu').forEach((menu) => {
    menu.hidden = true;
  });
  document.querySelectorAll('[data-card-menu]').forEach((button) => {
    button.setAttribute('aria-expanded', 'false');
  });
}

async function runCardAction(action, id) {
  const project = state.projects.find((p) => p.id === id);
  if (action === 'open') {
    location.href = `editor.html?projectId=${encodeURIComponent(id)}`;
    return;
  }
  if (action === 'details') {
    openBookModal(project);
    return;
  }
  if (action === 'duplicate') {
    try {
      await api(`/projects/${id}?duplicate=true`, { method: 'POST' });
      toast('Book duplicated.', 'success');
      state.projects = [];
      state.recentLoaded = false;
      state.assetsLoaded = false;
      await loadProjects();
    } catch (err) {
      toast(err.message || 'Could not duplicate the book', 'error');
    }
    return;
  }
  if (action === 'trash') {
    confirmAction({
      title: 'Move book to recycle bin?',
      message: `“${project?.title || 'This book'}” will be moved to the recycle bin. You can restore it later.`,
      confirmLabel: 'Move to Bin',
      onConfirm: async () => {
        await api(`/projects/${id}`, { method: 'DELETE' });
        toast('Book moved to recycle bin.', 'success');
        state.projects = [];
        state.recentLoaded = false;
        state.assetsLoaded = false;
        await Promise.all([loadProjects(), loadTrash()]);
      }
    });
  }
}

function wireCards(container) {
  const open = (id) => {
    location.href = `editor.html?projectId=${encodeURIComponent(id)}`;
  };
  container.querySelectorAll('.project-card[data-id]').forEach((card) => {
    card.addEventListener('click', () => open(card.dataset.id));
    card.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        open(card.dataset.id);
      }
    });
  });
  container.querySelectorAll('[data-open]').forEach((button) => {
    button.addEventListener('click', (event) => {
      event.stopPropagation();
      open(button.dataset.open);
    });
  });
  container.querySelectorAll('[data-card-menu]').forEach((button) => {
    button.addEventListener('click', (event) => {
      event.stopPropagation();
      const menu = container.querySelector(`[data-menu-for="${button.dataset.cardMenu}"]`);
      const wasOpen = menu && !menu.hidden;
      closeCardMenus();
      if (menu && !wasOpen) {
        menu.hidden = false;
        button.setAttribute('aria-expanded', 'true');
      }
    });
  });
  container.querySelectorAll('[data-card-action]').forEach((button) => {
    button.addEventListener('click', (event) => {
      event.stopPropagation();
      closeCardMenus();
      runCardAction(button.dataset.cardAction, button.dataset.id);
    });
  });
}

function emptyState({ icon = 'book-plus', title, message = '', actionLabel = '', actionIcon = 'plus', retry = false, retryAction = 'projects' }) {
  return `
    <div class="project-card empty-state">
      <i data-lucide="${icon}" aria-hidden="true"></i>
      <p>${escapeHtml(title)}</p>
      ${message ? `<small>${escapeHtml(message)}</small>` : ''}
      ${actionLabel ? `<button type="button" class="btn btn-primary btn-with-icon" data-empty-action${retry ? ` data-retry="${retryAction}"` : ''}><i data-lucide="${actionIcon}" aria-hidden="true"></i>${escapeHtml(actionLabel)}</button>` : ''}
    </div>
  `;
}

function renderEmpty(container, options) {
  container.innerHTML = emptyState(options);
  refreshIcons(container);
  const button = container.querySelector('[data-empty-action]');
  if (!button) return;
  button.addEventListener('click', () => {
    const retry = button.dataset.retry;
    if (retry === 'recent') loadRecentDocs();
    else if (retry === 'assets') loadAssets();
    else if (retry === 'trash') loadTrash();
    else if (retry) loadProjects();
    else openWizard();
  });
}

function filteredProjects() {
  let projects = [...state.projects];
  if (state.filter !== 'all') projects = projects.filter((p) => p.status === state.filter);
  if (state.search) {
    const query = state.search;
    projects = projects.filter((p) =>
      [p.title, p.author_name, p.subtitle, p.description]
        .some((value) => String(value || '').toLowerCase().includes(query))
    );
  }
  const byRecent = (a, b) => new Date(b.updated_at || 0) - new Date(a.updated_at || 0);
  if (state.sort === 'title') {
    projects.sort((a, b) => String(a.title || '').localeCompare(String(b.title || '')));
  } else if (state.sort === 'words') {
    projects.sort((a, b) => (Number(b.word_count) || 0) - (Number(a.word_count) || 0));
  } else if (state.sort === 'created') {
    projects.sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
  } else {
    projects.sort(byRecent);
  }
  return projects;
}

function render() {
  const listEl = document.getElementById('projects-list');
  const recentEl = document.getElementById('recent-preview-list');
  const countEl = document.getElementById('project-count');
  if (!listEl || !recentEl) return;

  listEl.classList.toggle('view-list', state.view === 'list');
  const filtered = filteredProjects();
  if (countEl) {
    const narrowed = state.search || state.filter !== 'all';
    countEl.textContent = narrowed
      ? `Showing ${filtered.length} of ${state.projects.length} ${state.projects.length === 1 ? 'book' : 'books'}`
      : `${state.projects.length} ${state.projects.length === 1 ? 'book' : 'books'} in your library`;
  }

  if (filtered.length === 0) {
    renderEmpty(listEl, {
      icon: state.projects.length ? 'search' : 'book-plus',
      title: state.projects.length ? 'No books match your filters' : 'Your library is empty',
      message: state.projects.length ? 'Try a different search or status filter.' : 'Create your first book to start writing.',
      actionLabel: state.projects.length ? '' : 'Create Your First Book',
      actionIcon: 'book-plus'
    });
  } else {
    listEl.innerHTML = filtered.map(projectCard).join('');
    wireCards(listEl);
    refreshIcons(listEl);
  }

  const recent = [...state.projects]
    .sort((a, b) => new Date(b.updated_at || 0) - new Date(a.updated_at || 0))
    .slice(0, 3);
  if (recent.length === 0) {
    renderEmpty(recentEl, {
      icon: 'book-open',
      title: 'No recent projects',
      message: 'Books you open will appear here for quick access.'
    });
  } else {
    recentEl.innerHTML = recent.map(projectCard).join('');
    wireCards(recentEl);
    refreshIcons(recentEl);
  }
}

function updateStats() {
  const words = state.projects.reduce((sum, p) => sum + (Number(p.word_count) || 0), 0);
  const published = state.projects.filter((p) => p.status === 'published').length;
  const values = {
    'stat-books': state.projects.length,
    'stat-words': words,
    'stat-published': published
  };
  Object.entries(values).forEach(([id, value]) => {
    const el = document.getElementById(id);
    if (el) el.textContent = typeof value === 'number' ? value.toLocaleString() : value;
  });
  const accountBooks = document.getElementById('account-books');
  if (accountBooks) accountBooks.textContent = String(state.projects.length);
}

async function loadProjects() {
  if (state.loading) return;
  state.loading = true;
  state.error = null;
  const listEl = document.getElementById('projects-list');
  const recentEl = document.getElementById('recent-preview-list');
  const countEl = document.getElementById('project-count');
  const skeleton = '<div class="skeleton-card"><div class="skeleton skeleton-line"></div><div class="skeleton skeleton-line md"></div><div class="skeleton skeleton-line xs"></div></div>';
  if (listEl) listEl.innerHTML = skeleton.repeat(3);
  if (recentEl) recentEl.innerHTML = skeleton.repeat(3);
  if (countEl) countEl.textContent = 'Loading your books...';

  try {
    const data = await api('/projects');
    state.projects = data.projects || [];
    render();
    updateStats();
  } catch (err) {
    state.error = err;
    const apiMissing = err?.status === 404;
    const message = err?.message || 'Could not load your books';
    if (listEl) {
      renderEmpty(listEl, {
        icon: 'circle-alert',
        title: apiMissing ? 'API unavailable from this origin' : message,
        message: apiMissing
          ? 'Run the app with “npm run dev” (Vercel dev), or deploy it to Vercel so /api routes are served.'
          : 'Check your connection and try again.',
        actionLabel: apiMissing ? '' : 'Try Again',
        actionIcon: 'loader-circle',
        retry: !apiMissing
      });
    }
    if (recentEl) renderEmpty(recentEl, {
      icon: 'circle-alert',
      title: apiMissing ? 'Recent books unavailable' : 'Could not load recent books'
    });
    if (countEl) countEl.textContent = '';
    if (!apiMissing) toast(message, 'error');
  } finally {
    state.loading = false;
    markReady();
  }
}

/* ---------- View switching ---------- */

function showView(hash, focus = true) {
  const name = VIEW_BY_HASH[hash] || 'overview';
  document.querySelectorAll('.dashboard-view').forEach((view) => {
    view.hidden = view.dataset.view !== name;
  });
  setActiveNav(hash);
  const view = document.getElementById(`view-${name}`);
  if (view) {
    refreshIcons(view);
    const heading = view.querySelector('h1, h2');
    if (heading) {
      heading.setAttribute('tabindex', '-1');
      // Focusing while stylesheets are still loading forces a layout pass.
      // Only move focus for user-driven navigation, never on initial load.
      if (focus && document.readyState === 'complete') heading.focus({ preventScroll: true });
    }
  }
  if (name === 'recent') loadRecentDocs();
  if (name === 'assets') loadAssets();
  if (name === 'trash') loadTrash();
  if (name === 'settings') loadProfile();
}

function goToView(name) {
  const hash = HASH_BY_VIEW[name] || '#overview';
  if (location.hash === hash) showView(hash);
  else location.hash = hash;
}

function renderSkeletons(container, count = 3) {
  if (!container) return;
  container.innerHTML = '<div class="skeleton-card"><div class="skeleton skeleton-line"></div><div class="skeleton skeleton-line md"></div><div class="skeleton skeleton-line xs"></div></div>'.repeat(count);
}

/* ---------- Recent documents ---------- */

function openDocument(projectId, docId) {
  location.href = `editor.html?projectId=${encodeURIComponent(projectId)}&docId=${encodeURIComponent(docId)}`;
}

function recentDocumentCard(doc) {
  const projectId = escapeHtml(doc.project_id);
  const docId = escapeHtml(doc.id);
  return `
    <article class="project-card" data-project="${projectId}" data-doc="${docId}" role="link" tabindex="0" aria-label="Open ${escapeHtml(doc.title)}">
      <div class="project-card-actions">
        <button type="button" class="card-menu-button" data-doc-menu="${docId}" aria-label="Actions for ${escapeHtml(doc.title)}" aria-expanded="false"><i data-lucide="ellipsis" aria-hidden="true"></i></button>
        <div class="card-menu" data-doc-menu-for="${docId}" hidden>
          <button type="button" data-doc-action="open" data-project="${projectId}" data-doc="${docId}"><i data-lucide="book-open" aria-hidden="true"></i> Open document</button>
          <button type="button" data-doc-action="rename" data-project="${projectId}" data-doc="${docId}"><i data-lucide="pencil" aria-hidden="true"></i> Rename</button>
          <button type="button" class="danger" data-doc-action="delete" data-project="${projectId}" data-doc="${docId}"><i data-lucide="trash-2" aria-hidden="true"></i> Delete document</button>
        </div>
      </div>
      <div class="project-card-body">
        <span class="project-status">Document</span>
        <h3 class="project-card-title">${escapeHtml(doc.title)}</h3>
        <p class="project-card-author">${escapeHtml(doc.project_title)}</p>
        <div class="project-card-meta">
          <span><i data-lucide="file-text" aria-hidden="true"></i> ${(doc.word_count || 0).toLocaleString()} words</span>
          <span><i data-lucide="calendar-days" aria-hidden="true"></i> ${formatDate(doc.updated_at)}</span>
        </div>
        <button type="button" class="project-open" data-open-doc="${docId}" data-project="${projectId}">Open document <i data-lucide="arrow-right" aria-hidden="true"></i></button>
      </div>
    </article>
  `;
}

function closeDocMenus() {
  document.querySelectorAll('[data-doc-menu-for]').forEach((menu) => { menu.hidden = true; });
  document.querySelectorAll('[data-doc-menu]').forEach((button) => button.setAttribute('aria-expanded', 'false'));
}

function runDocAction(action, projectId, docId) {
  const doc = state.recentDocs.find((d) => d.id === docId);
  if (action === 'open') return openDocument(projectId, docId);
  if (action === 'rename') return openDocumentModal(projectId, docId, doc?.title || '');
  if (action === 'delete') {
    confirmAction({
      title: 'Delete this document?',
      message: `“${doc?.title || 'This document'}” will be permanently deleted from the book.`,
      confirmLabel: 'Delete Document',
      onConfirm: async () => {
        await api(`/projects/${projectId}/documents`, { method: 'DELETE', params: { id: docId } });
        toast('Document deleted.', 'success');
        state.recentLoaded = false;
        await loadRecentDocs();
      }
    });
  }
}

function wireDocCards(container) {
  const open = (card) => openDocument(card.dataset.project, card.dataset.doc);
  container.querySelectorAll('.project-card[data-doc]').forEach((card) => {
    card.addEventListener('click', () => open(card));
    card.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        open(card);
      }
    });
  });
  container.querySelectorAll('[data-open-doc]').forEach((button) => {
    button.addEventListener('click', (event) => {
      event.stopPropagation();
      openDocument(button.dataset.project, button.dataset.openDoc);
    });
  });
  container.querySelectorAll('[data-doc-menu]').forEach((button) => {
    button.addEventListener('click', (event) => {
      event.stopPropagation();
      const menu = container.querySelector(`[data-doc-menu-for="${button.dataset.docMenu}"]`);
      const wasOpen = menu && !menu.hidden;
      closeDocMenus();
      if (menu && !wasOpen) {
        menu.hidden = false;
        button.setAttribute('aria-expanded', 'true');
      }
    });
  });
  container.querySelectorAll('[data-doc-action]').forEach((button) => {
    button.addEventListener('click', (event) => {
      event.stopPropagation();
      closeDocMenus();
      runDocAction(button.dataset.docAction, button.dataset.project, button.dataset.doc);
    });
  });
}

function openDocumentModal(projectId, docId, title) {
  const form = document.getElementById('document-form');
  document.getElementById('document-edit-project').value = projectId;
  document.getElementById('document-edit-id').value = docId;
  document.getElementById('document-edit-title').value = title;
  setFieldError(form, 'title', []);
  setFormStatus(form, '', null);
  setButtonLoading(form.querySelector('[data-submit-button]'), false, document.getElementById('document-save-label'), 'Saving...', 'Save title');
  openModal('document-modal');
  document.getElementById('document-edit-title').focus();
  document.getElementById('document-edit-title').select();
}

function wireDocumentModal() {
  const form = document.getElementById('document-form');
  const input = document.getElementById('document-edit-title');
  const button = form.querySelector('[data-submit-button]');
  const label = document.getElementById('document-save-label');

  const check = () => {
    const errors = input.value.trim() ? [] : ['Document title is required.'];
    setFieldError(form, 'title', errors);
    return errors;
  };
  input.addEventListener('input', () => {
    if (input.getAttribute('aria-invalid') === 'true') check();
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (check().length) {
      input.focus();
      return;
    }
    const projectId = document.getElementById('document-edit-project').value;
    const docId = document.getElementById('document-edit-id').value;
    setFormStatus(form, 'Saving document...', 'loading');
    setButtonLoading(button, true, label, 'Saving...', 'Save title');
    try {
      const data = await api(`/projects/${projectId}/documents`, {
        method: 'PATCH',
        body: { id: docId, title: input.value.trim() }
      });
      const doc = state.recentDocs.find((d) => d.id === docId);
      if (doc) doc.title = data.document.title;
      setFormStatus(form, 'Document renamed.', 'success');
      toast('Document renamed.', 'success');
      renderRecentDocs();
      window.setTimeout(() => closeModal('document-modal'), 500);
    } catch (err) {
      setFormStatus(form, err.message || 'Could not rename the document', 'error');
      toast(err.message || 'Could not rename the document', 'error');
    } finally {
      setButtonLoading(button, false, label, 'Saving...', 'Save title');
    }
  });
}

function renderRecentDocs() {
  const list = document.getElementById('document-list');
  const countEl = document.getElementById('document-count');
  if (!list) return;
  const bookSelect = document.getElementById('document-book');
  if (bookSelect) {
    const books = [...new Map(state.recentDocs.map((doc) => [doc.project_id, doc.project_title])).entries()];
    bookSelect.innerHTML = `<option value="all">All books</option>${books
      .map(([id, title]) => `<option value="${escapeHtml(id)}">${escapeHtml(title)}</option>`)
      .join('')}`;
    bookSelect.value = books.some(([id]) => id === state.documentBook) ? state.documentBook : 'all';
    state.documentBook = bookSelect.value;
  }

  let docs = [...state.recentDocs];
  if (state.documentBook !== 'all') docs = docs.filter((doc) => doc.project_id === state.documentBook);
  if (state.recentSearch) {
    const query = state.recentSearch;
    docs = docs.filter((doc) =>
      [doc.title, doc.project_title].some((value) => String(value || '').toLowerCase().includes(query))
    );
  }
  if (state.recentSort === 'title') {
    docs.sort((a, b) => String(a.title || '').localeCompare(String(b.title || '')));
  } else if (state.recentSort === 'words') {
    docs.sort((a, b) => (Number(b.word_count) || 0) - (Number(a.word_count) || 0));
  } else if (state.recentSort === 'book') {
    docs.sort((a, b) => String(a.project_title || '').localeCompare(String(b.project_title || '')));
  } else {
    docs.sort((a, b) => new Date(b.updated_at || 0) - new Date(a.updated_at || 0));
  }
  if (countEl) {
    const narrowed = Boolean(state.recentSearch) || state.documentBook !== 'all';
    countEl.textContent = narrowed
      ? `Showing ${docs.length} of ${state.recentDocs.length} documents`
      : `${state.recentDocs.length} recently edited ${state.recentDocs.length === 1 ? 'document' : 'documents'}`;
  }
  if (!docs.length) {
    renderEmpty(list, {
      icon: state.recentDocs.length ? 'search' : 'file-text',
      title: state.recentDocs.length ? 'No documents match your search' : 'No documents yet',
      message: state.recentDocs.length ? 'Try a different search.' : 'Chapters you edit will appear here.'
    });
    return;
  }
  list.innerHTML = docs.map(recentDocumentCard).join('');
  wireDocCards(list);
  refreshIcons(list);
}

async function loadRecentDocs() {
  if (state.recentLoading) return;
  state.recentLoading = true;
  state.recentLoaded = true;
  const list = document.getElementById('document-list');
  const countEl = document.getElementById('document-count');
  renderSkeletons(list);
  if (countEl) countEl.textContent = 'Loading recent documents...';
  try {
    if (CONFIG.FEATURES.recent) {
      const data = await api('/meta?resource=recent');
      state.recentDocs = data.documents || [];
    } else {
      const data = await api('/projects');
      const projects = data.projects || [];
      const results = await Promise.allSettled(projects.map((project) => api(`/projects/${project.id}/documents`)));
      state.recentDocs = results
        .flatMap((result, index) => result.status === 'fulfilled'
          ? (result.value.documents || []).map((doc) => ({ ...doc, project_title: projects[index].title }))
          : [])
        .sort((a, b) => new Date(b.updated_at || 0) - new Date(a.updated_at || 0))
        .slice(0, 50);
    }
    renderRecentDocs();
  } catch (err) {
    // Fallback for deployments that do not have /api/recent yet: build the
    // list from each project's documents endpoint, which has always existed.
    try {
      const data = await api('/projects');
      const projects = data.projects || [];
      const results = await Promise.allSettled(projects.map((project) => api(`/projects/${project.id}/documents`)));
      state.recentDocs = results
        .flatMap((result, index) => result.status === 'fulfilled'
          ? (result.value.documents || []).map((doc) => ({ ...doc, project_title: projects[index].title }))
          : [])
        .sort((a, b) => new Date(b.updated_at || 0) - new Date(a.updated_at || 0))
        .slice(0, 50);
      renderRecentDocs();
    } catch (fallbackError) {
      const message = err?.message || 'Could not load recent documents';
      renderEmpty(list, {
        icon: 'circle-alert',
        title: message,
        message: 'Check your connection and try again.',
        actionLabel: 'Try Again',
        actionIcon: 'rotate-ccw',
        retry: true,
        retryAction: 'recent'
      });
      if (countEl) countEl.textContent = '';
      toast(message, 'error');
    }
  } finally {
    state.recentLoading = false;
  }
}

function wireRecentDocs() {
  const input = document.getElementById('document-search');
  const clear = document.getElementById('document-search-clear');
  const sort = document.getElementById('document-sort');
  if (!input || !clear || !sort) return;
  input.addEventListener('input', () => {
    state.recentSearch = input.value.trim().toLowerCase();
    clear.hidden = !input.value;
    if (state.recentLoaded) renderRecentDocs();
  });
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && input.value) {
      input.value = '';
      state.recentSearch = '';
      clear.hidden = true;
      renderRecentDocs();
    }
  });
  clear.addEventListener('click', () => {
    input.value = '';
    state.recentSearch = '';
    clear.hidden = true;
    renderRecentDocs();
    input.focus();
  });
  sort.addEventListener('change', () => {
    state.recentSort = sort.value;
    renderRecentDocs();
  });
  const book = document.getElementById('document-book');
  if (book) book.addEventListener('change', () => {
    state.documentBook = book.value;
    renderRecentDocs();
  });
}

/* ---------- Asset library ---------- */

function isImageAsset(asset) {
  return /^image\//i.test(asset.mime_type || '') || /\.(png|jpe?g|gif|webp|svg|avif)$/i.test(asset.file_name || '');
}

function assetCard(asset) {
  const icon = isImageAsset(asset) ? 'image' : 'file-text';
  const id = escapeHtml(asset.id);
  return `
    <article class="asset-card" data-asset="${id}" data-asset-project="${escapeHtml(asset.project_id)}">
      <div class="project-card-actions">
        <button type="button" class="card-menu-button" data-asset-menu="${id}" aria-label="Actions for ${escapeHtml(asset.file_name)}" aria-expanded="false"><i data-lucide="ellipsis" aria-hidden="true"></i></button>
        <div class="card-menu" data-asset-menu-for="${id}" hidden>
          <button type="button" data-asset-action="details" data-id="${id}"><i data-lucide="eye" aria-hidden="true"></i> View details</button>
          <button type="button" class="danger" data-asset-action="delete" data-id="${id}"><i data-lucide="trash-2" aria-hidden="true"></i> Delete asset</button>
        </div>
      </div>
      <div class="asset-thumb"><i data-lucide="${icon}" aria-hidden="true"></i></div>
      <span class="asset-name">${escapeHtml(asset.file_name)}</span>
      <span class="asset-meta">${escapeHtml(asset.mime_type || 'File')} · ${formatBytes(asset.file_size)}</span>
      <span class="asset-book">${escapeHtml(asset.project_title || '')}</span>
    </article>
  `;
}

function closeAssetMenus() {
  document.querySelectorAll('[data-asset-menu-for]').forEach((menu) => { menu.hidden = true; });
  document.querySelectorAll('[data-asset-menu]').forEach((button) => button.setAttribute('aria-expanded', 'false'));
}

function openAssetDetail(asset) {
  if (!asset) return;
  const preview = /^data:image\//i.test(asset.storage_path || '')
    ? `<img src="${escapeHtml(asset.storage_path)}" alt="${escapeHtml(asset.alt_text || asset.file_name)}">`
    : `<i data-lucide="${isImageAsset(asset) ? 'image' : 'file-text'}" aria-hidden="true"></i>`;
  openPanel(
    'Asset details',
    `<div class="detail-preview">${preview}</div>
     <div class="detail-grid">
       <div class="detail-item"><span>File</span><strong>${escapeHtml(asset.file_name)}</strong></div>
       <div class="detail-item"><span>Book</span><strong>${escapeHtml(asset.project_title || '')}</strong></div>
       <div class="detail-item"><span>Type</span><strong>${escapeHtml(asset.mime_type || 'File')}</strong></div>
       <div class="detail-item"><span>Size</span><strong>${formatBytes(asset.file_size)}</strong></div>
       <div class="detail-item"><span>Alt text</span><strong>${escapeHtml(asset.alt_text || '—')}</strong></div>
       <div class="detail-item"><span>Added</span><strong>${formatDate(asset.created_at)}</strong></div>
     </div>`,
    (body) => {
      const img = body.querySelector('.detail-preview img');
      if (img) img.style.maxWidth = '100%';
    }
  );
}

function runAssetAction(action, id) {
  const asset = state.assets.find((item) => item.id === id);
  if (action === 'details') return openAssetDetail(asset);
  if (action === 'delete') {
    confirmAction({
      title: 'Delete this asset?',
      message: `“${asset?.file_name || 'This asset'}” will be removed from the library.`,
      confirmLabel: 'Delete Asset',
      onConfirm: async () => {
        await api(`/projects/${asset.project_id}/assets`, { method: 'DELETE', params: { id: asset.id } });
        toast('Asset deleted.', 'success');
        await loadAssets();
      }
    });
  }
}

function wireAssetCards(container) {
  container.querySelectorAll('[data-asset-menu]').forEach((button) => {
    button.addEventListener('click', (event) => {
      event.stopPropagation();
      const menu = container.querySelector(`[data-asset-menu-for="${button.dataset.assetMenu}"]`);
      const wasOpen = menu && !menu.hidden;
      closeAssetMenus();
      if (menu && !wasOpen) {
        menu.hidden = false;
        button.setAttribute('aria-expanded', 'true');
      }
    });
  });
  container.querySelectorAll('[data-asset-action]').forEach((button) => {
    button.addEventListener('click', (event) => {
      event.stopPropagation();
      closeAssetMenus();
      runAssetAction(button.dataset.assetAction, button.dataset.id);
    });
  });
}

function readFileAsDataURL(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Could not read that file.'));
    reader.readAsDataURL(file);
  });
}

function renderAssets() {
  const list = document.getElementById('asset-list');
  const countEl = document.getElementById('asset-count');
  if (!list) return;
  let assets = [...state.assets];
  if (state.assetSearch) {
    const query = state.assetSearch;
    assets = assets.filter((asset) =>
      [asset.file_name, asset.project_title, asset.mime_type]
        .some((value) => String(value || '').toLowerCase().includes(query))
    );
  }
  if (state.assetType !== 'all') {
    assets = assets.filter((asset) => isImageAsset(asset) === (state.assetType === 'image'));
  }
  assets.sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
  const narrowed = Boolean(state.assetSearch) || state.assetType !== 'all';
  if (countEl) {
    countEl.textContent = narrowed
      ? `Showing ${assets.length} of ${state.assets.length} assets`
      : `${state.assets.length} ${state.assets.length === 1 ? 'asset' : 'assets'} across your books`;
  }
  if (!assets.length) {
    renderEmpty(list, {
      icon: state.assets.length ? 'search' : 'image',
      title: state.assets.length ? 'No assets match your filters' : 'No assets yet',
      message: state.assets.length ? 'Try another search or file type.' : 'Images you add in the editor will show up here.'
    });
    return;
  }
  list.innerHTML = assets.map(assetCard).join('');
  wireAssetCards(list);
  refreshIcons(list);
}

async function loadAssets() {
  if (state.assetsLoading) return;
  state.assetsLoading = true;
  state.assetsLoaded = true;
  const list = document.getElementById('asset-list');
  const countEl = document.getElementById('asset-count');
  renderSkeletons(list);
  if (countEl) countEl.textContent = 'Loading assets...';
  try {
    let projects = state.projects;
    if (!projects.length) {
      const data = await api('/projects');
      projects = data.projects || [];
    }
    const results = await Promise.allSettled(projects.map((project) => api(`/projects/${project.id}/assets`)));
    state.assets = results.flatMap((result, index) =>
      result.status === 'fulfilled'
        ? (result.value.assets || []).map((asset) => ({ ...asset, project_title: projects[index].title }))
        : []
    );
    renderAssets();
    if (results.some((result) => result.status === 'rejected')) {
      toast('Some book assets could not be loaded.', 'warning');
    }
  } catch (err) {
    const message = err?.message || 'Could not load assets';
    renderEmpty(list, {
      icon: 'circle-alert',
      title: message,
      message: 'Check your connection and try again.',
      actionLabel: 'Try Again',
      actionIcon: 'rotate-ccw',
      retry: true,
      retryAction: 'assets'
    });
    if (countEl) countEl.textContent = '';
    toast(message, 'error');
  } finally {
    state.assetsLoading = false;
  }
}

function wireAssets() {
  const input = document.getElementById('asset-search');
  const clear = document.getElementById('asset-search-clear');
  const type = document.getElementById('asset-type');
  if (!input || !clear || !type) return;
  input.addEventListener('input', () => {
    state.assetSearch = input.value.trim().toLowerCase();
    clear.hidden = !input.value;
    if (state.assetsLoaded) renderAssets();
  });
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && input.value) {
      input.value = '';
      state.assetSearch = '';
      clear.hidden = true;
      renderAssets();
    }
  });
  clear.addEventListener('click', () => {
    input.value = '';
    state.assetSearch = '';
    clear.hidden = true;
    renderAssets();
    input.focus();
  });
  type.addEventListener('change', () => {
    state.assetType = type.value;
    renderAssets();
  });
}

function wireAssetModal() {
  const input = document.getElementById('asset-file');
  const info = document.getElementById('asset-file-info');
  const infoName = document.getElementById('asset-file-name');
  const error = document.getElementById('asset-file-error');
  const form = document.getElementById('asset-form');
  const bookSelect = document.getElementById('asset-book');
  const button = form.querySelector('[data-submit-button]');
  const label = document.getElementById('asset-save-label');
  const setError = (message) => {
    error.querySelector('span').textContent = message || '';
    error.hidden = !message;
    input.setAttribute('aria-invalid', String(Boolean(message)));
  };

  document.getElementById('add-asset-btn').addEventListener('click', () => {
    const options = state.projects.map((project) =>
      `<option value="${escapeHtml(project.id)}">${escapeHtml(project.title)}</option>`
    ).join('');
    bookSelect.innerHTML = options || '<option value="">No books available</option>';
    input.value = '';
    info.hidden = true;
    infoName.textContent = '';
    setError('');
    setFormStatus(form, '', null);
    setButtonLoading(button, false, label, 'Adding...', 'Add asset');
    openModal('asset-modal');
  });

  input.addEventListener('change', () => {
    const file = input.files[0];
    setError('');
    info.hidden = !file;
    infoName.textContent = file ? `${file.name} · ${formatBytes(file.size)}` : '';
    if (file && file.size > 1024 * 1024) setError('Choose a file smaller than 1 MB.');
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const file = input.files[0];
    if (!file) {
      setError('Choose a file to add first.');
      input.focus();
      return;
    }
    if (file.size > 1024 * 1024) {
      setError('Choose a file smaller than 1 MB.');
      return;
    }
    if (!bookSelect.value) {
      setError('Create a book before adding an asset.');
      return;
    }
    setError('');
    setFormStatus(form, 'Adding asset...', 'loading');
    setButtonLoading(button, true, label, 'Adding...', 'Add asset');
    try {
      const dataUrl = await readFileAsDataURL(file);
      await api(`/projects/${bookSelect.value}/assets`, {
        method: 'POST',
        body: {
          file_name: file.name,
          mime_type: file.type || 'application/octet-stream',
          file_size: file.size,
          alt_text: document.getElementById('asset-alt').value.trim(),
          storage_path: dataUrl,
          metadata: { source: 'dashboard' }
        }
      });
      setFormStatus(form, 'Asset added to the library.', 'success');
      toast('Asset added.', 'success');
      state.assetsLoaded = false;
      await loadAssets();
      window.setTimeout(() => closeModal('asset-modal'), 500);
    } catch (err) {
      setFormStatus(form, err.message || 'Could not add the asset', 'error');
      toast(err.message || 'Could not add the asset', 'error');
    } finally {
      setButtonLoading(button, false, label, 'Adding...', 'Add asset');
    }
  });
}

/* ---------- Recycle bin ---------- */

function trashCard(project) {
  const id = escapeHtml(project.id);
  return `
    <article class="project-card">
      <div class="project-card-body">
        <span class="project-status">Deleted ${formatDate(project.deleted_at)}</span>
        <h3 class="project-card-title">${escapeHtml(project.title)}</h3>
        <p class="project-card-author">${escapeHtml(project.author_name || '')}</p>
        <div class="project-card-meta">
          <span><i data-lucide="file-text" aria-hidden="true"></i> ${(project.word_count || 0).toLocaleString()} words</span>
          <span>${formatDate(project.updated_at)}</span>
        </div>
        <div class="trash-actions">
          <button type="button" class="btn btn-secondary btn-with-icon" data-restore="${id}"><i data-lucide="rotate-ccw" aria-hidden="true"></i> Restore</button>
          <button type="button" class="btn btn-secondary btn-with-icon" data-delete-forever="${id}"><i data-lucide="trash-2" aria-hidden="true"></i> Delete Forever</button>
        </div>
      </div>
    </article>
  `;
}

function renderTrash() {
  const list = document.getElementById('trash-list');
  const countEl = document.getElementById('trash-count');
  const emptyBtn = document.getElementById('empty-trash-btn');
  if (!list) return;
  const count = state.trashProjects.length;
  const projects = state.trashProjects.filter((project) =>
    !state.trashSearch || [project.title, project.author_name]
      .some((value) => String(value || '').toLowerCase().includes(state.trashSearch))
  );
  if (countEl) {
    countEl.textContent = state.trashSearch
      ? `Showing ${projects.length} of ${count} deleted ${count === 1 ? 'book' : 'books'}`
      : `${count} deleted ${count === 1 ? 'book' : 'books'}`;
  }
  if (emptyBtn) emptyBtn.disabled = count === 0;
  const restoreAll = document.getElementById('restore-all-btn');
  if (restoreAll) restoreAll.disabled = count === 0;
  if (!projects.length) {
    renderEmpty(list, {
      icon: count ? 'search' : 'trash-2',
      title: count ? 'No deleted books match your search' : 'Recycle bin is empty',
      message: count ? 'Try a different search.' : 'Books you delete will appear here until you remove them permanently.'
    });
    return;
  }
  list.innerHTML = projects.map(trashCard).join('');
  refreshIcons(list);
  list.querySelectorAll('[data-restore]').forEach((button) => {
    button.addEventListener('click', () => restoreProject(button.dataset.restore));
  });
  list.querySelectorAll('[data-delete-forever]').forEach((button) => {
    button.addEventListener('click', () => {
      const project = state.trashProjects.find((p) => p.id === button.dataset.deleteForever);
      confirmAction({
        title: 'Delete book permanently?',
        message: `“${project?.title || 'This book'}” and all of its chapters will be removed forever. This cannot be undone.`,
        confirmLabel: 'Delete Forever',
        onConfirm: () => deleteProjectForever(button.dataset.deleteForever)
      });
    });
  });
}

async function loadTrash() {
  if (state.trashLoading) return;
  state.trashLoading = true;
  state.trashLoaded = true;
  const list = document.getElementById('trash-list');
  const countEl = document.getElementById('trash-count');
  renderSkeletons(list);
  if (countEl) countEl.textContent = 'Loading recycle bin...';
  try {
    const data = await api('/projects', { params: { trash: 'true' } });
    state.trashProjects = data.projects || [];
    renderTrash();
  } catch (err) {
    const unavailable = err?.status === 404;
    const message = err?.message || 'Could not load the recycle bin';
    renderEmpty(list, {
      icon: unavailable ? 'trash-2' : 'circle-alert',
      title: unavailable ? 'Recycle bin unavailable' : message,
      message: unavailable
        ? 'The deployed API does not support deleted books yet.'
        : 'Check your connection and try again.',
      actionLabel: unavailable ? '' : 'Try Again',
      actionIcon: 'rotate-ccw',
      retry: !unavailable,
      retryAction: 'trash'
    });
    if (countEl) countEl.textContent = '';
    if (!unavailable) toast(message, 'error');
  } finally {
    state.trashLoading = false;
  }
}

async function restoreProject(id) {
  try {
    await api(`/projects/${id}`, { method: 'PATCH', body: { restore: true } });
    toast('Book restored to your library.', 'success');
    state.projects = [];
    state.recentLoaded = false;
    state.assetsLoaded = false;
    await Promise.all([loadProjects(), loadTrash()]);
  } catch (err) {
    toast(err.message || 'Could not restore the book', 'error');
  }
}

async function deleteProjectForever(id) {
  try {
    await api(`/projects/${id}`, { method: 'DELETE', params: { permanent: 'true' } });
    toast('Book permanently deleted.', 'success');
    state.recentLoaded = false;
    state.assetsLoaded = false;
    await loadTrash();
  } catch (err) {
    toast(err.message || 'Could not delete the book', 'error');
    throw err;
  }
}

function confirmAction({ title, message, confirmLabel = 'Confirm', onConfirm }) {
  openPanel(
    title,
    `<p class="settings-note">${escapeHtml(message)}</p>
     <div class="modal-actions">
       <button type="button" class="btn btn-secondary" data-close="panel-modal">Cancel</button>
       <button type="button" class="btn btn-primary" id="confirm-action-btn">${escapeHtml(confirmLabel)}</button>
     </div>`,
    (body) => {
      body.querySelector('[data-close]').addEventListener('click', () => closeModal('panel-modal'));
      const button = body.querySelector('#confirm-action-btn');
      button.addEventListener('click', async () => {
        button.disabled = true;
        button.textContent = 'Working...';
        try {
          await onConfirm();
          closeModal('panel-modal');
        } catch (err) {
          button.disabled = false;
          button.textContent = confirmLabel;
          toast(err.message || 'That action failed', 'error');
        }
      });
    }
  );
}

function wireTrash() {
  const search = document.getElementById('trash-search');
  const clear = document.getElementById('trash-search-clear');
  search.addEventListener('input', () => {
    state.trashSearch = search.value.trim().toLowerCase();
    clear.hidden = !search.value;
    if (state.trashLoaded) renderTrash();
  });
  search.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && search.value) {
      search.value = '';
      state.trashSearch = '';
      clear.hidden = true;
      renderTrash();
    }
  });
  clear.addEventListener('click', () => {
    search.value = '';
    state.trashSearch = '';
    clear.hidden = true;
    renderTrash();
    search.focus();
  });

  const restoreAll = document.getElementById('restore-all-btn');
  restoreAll.addEventListener('click', () => {
    if (!state.trashProjects.length) return;
    confirmAction({
      title: 'Restore all books?',
      message: `All ${state.trashProjects.length} deleted ${state.trashProjects.length === 1 ? 'book' : 'books'} will be returned to your library.`,
      confirmLabel: 'Restore All',
      onConfirm: async () => {
        for (const project of [...state.trashProjects]) {
          await api(`/projects/${project.id}`, { method: 'PATCH', body: { restore: true } });
        }
        toast('All books restored.', 'success');
        state.projects = [];
        state.recentLoaded = false;
        state.assetsLoaded = false;
        await Promise.all([loadProjects(), loadTrash()]);
      }
    });
  });

  const emptyBtn = document.getElementById('empty-trash-btn');
  if (!emptyBtn) return;
  emptyBtn.addEventListener('click', () => {
    if (!state.trashProjects.length) return;
    confirmAction({
      title: 'Empty recycle bin?',
      message: `All ${state.trashProjects.length} deleted ${state.trashProjects.length === 1 ? 'book' : 'books'} will be removed permanently. This cannot be undone.`,
      confirmLabel: 'Empty Bin',
      onConfirm: async () => {
        for (const project of state.trashProjects) {
          await api(`/projects/${project.id}`, { method: 'DELETE', params: { permanent: 'true' } });
        }
        toast('Recycle bin emptied.', 'success');
        state.recentLoaded = false;
        state.assetsLoaded = false;
        await loadTrash();
      }
    });
  });
}

/* ---------- Settings ---------- */

function fillProfile(profile) {
  const name = profile.display_name || 'Writer';
  const email = profile.email || '';
  const input = document.getElementById('profile-display-name');
  const emailInput = document.getElementById('profile-email-input');
  const preview = document.getElementById('profile-name-preview');
  const previewEmail = document.getElementById('profile-email');
  const avatar = document.getElementById('profile-avatar');
  const counter = document.getElementById('profile-name-counter');
  if (input) input.value = name;
  if (emailInput) emailInput.value = email;
  if (preview) preview.textContent = name;
  if (previewEmail) previewEmail.textContent = email;
  if (avatar) avatar.textContent = name.charAt(0).toUpperCase();
  if (counter) counter.textContent = `${name.length} / 80`;
  const sidebarName = document.getElementById('user-name');
  const sidebarEmail = document.getElementById('user-email');
  if (sidebarName) sidebarName.textContent = name;
  if (sidebarEmail) sidebarEmail.textContent = email;
  const accountEmail = document.getElementById('account-email');
  const accountSession = document.getElementById('account-session');
  if (accountEmail) accountEmail.textContent = email || '—';
  if (accountSession) {
    const expiry = getSessionExpiry();
    accountSession.textContent = expiry ? `Active until ${formatDate(expiry)}` : 'Active';
  }
}

async function loadProfile() {
  if (state.profileLoaded) return;
  state.profileLoaded = true;
  const form = document.getElementById('profile-form');
  if (!CONFIG.FEATURES.profile) {
    const user = currentUser() || {};
    fillProfile({ display_name: user.display_name || 'Writer', email: user.email || '' });
    return;
  }
  try {
    const data = await api('/meta?resource=profile');
    fillProfile(data.profile);
  } catch (err) {
    const user = currentUser() || {};
    fillProfile({ display_name: user.display_name || 'Writer', email: user.email || '' });
    setFormStatus(form, 'Profile editing needs the latest API deployment.', 'error');
  }
}

function wireProfile() {
  const form = document.getElementById('profile-form');
  const input = document.getElementById('profile-display-name');
  const counter = document.getElementById('profile-name-counter');
  const button = form.querySelector('[data-submit-button]');
  const label = document.getElementById('profile-save-label');
  const check = (force = false) => {
    if (!force && document.activeElement !== input) return;
    setFieldError(form, 'display_name', validateDisplayName(input.value).errors);
  };

  input.addEventListener('blur', () => check(true));
  input.addEventListener('input', () => {
    check();
    counter.textContent = `${input.value.length} / 80`;
    const status = form.querySelector('.form-status');
    if (status?.classList.contains('form-status-error')) setFormStatus(form, '', null);
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!CONFIG.FEATURES.profile) {
      setFormStatus(form, 'Profile editing will be available after the next deployment.', 'error');
      return;
    }
    const name = input.value.trim();
    const errors = validateDisplayName(name).errors;
    setFieldError(form, 'display_name', errors);
    if (errors.length) {
      setFormStatus(form, errors[0], 'error');
      input.focus();
      return;
    }
    setFormStatus(form, 'Saving your profile...', 'loading');
    setButtonLoading(button, true, label, 'Saving...', 'Save changes');
    try {
      const data = await api('/meta?resource=profile', { method: 'PATCH', body: { display_name: name } });
      setDisplayName(data.profile.display_name);
      fillProfile(data.profile);
      setFormStatus(form, 'Profile saved.', 'success');
      toast('Profile updated.', 'success');
    } catch (err) {
      setFormStatus(form, err.message || 'Could not save your profile', 'error');
      toast(err.message || 'Could not save your profile', 'error');
    } finally {
      setButtonLoading(button, false, label, 'Saving...', 'Save changes');
    }
  });

  document.getElementById('settings-signout-view').addEventListener('click', async () => {
    await signOut();
    location.replace('login.html');
  });
}

/* ---------- Settings tabs, preferences & help ---------- */

function wireSettingsTabs() {
  const tabs = [...document.querySelectorAll('[data-settings-tab]')];
  const panels = [...document.querySelectorAll('[data-settings-panel]')];
  tabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      tabs.forEach((item) => {
        const active = item === tab;
        item.classList.toggle('active', active);
        item.setAttribute('aria-selected', String(active));
      });
      panels.forEach((panel) => {
        panel.hidden = panel.dataset.settingsPanel !== tab.dataset.settingsTab;
      });
    });
  });
}

function wirePreferences() {
  const view = document.getElementById('pref-view');
  const compact = document.getElementById('pref-compact');
  const progress = document.getElementById('pref-progress');
  view.value = state.prefs.view;
  compact.checked = state.prefs.compact;
  progress.checked = state.prefs.progress;
  document.getElementById('pref-save').addEventListener('click', () => {
    state.prefs.view = view.value;
    state.view = view.value;
    state.prefs.compact = compact.checked;
    state.prefs.progress = progress.checked;
    applyPrefs();
    applyViewButtons();
    savePrefs();
    render();
    toast('Preferences saved.', 'success');
  });
}

function wireHelp() {
  const search = document.getElementById('help-search');
  const clear = document.getElementById('help-search-clear');
  const items = [...document.querySelectorAll('#view-help .shortcut-list > div, #view-help .faq-list details, #view-help .steps-list li')];
  search.addEventListener('input', () => {
    const query = search.value.trim().toLowerCase();
    clear.hidden = !search.value;
    items.forEach((item) => {
      item.hidden = Boolean(query) && !item.textContent.toLowerCase().includes(query);
    });
  });
  search.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && search.value) {
      search.value = '';
      clear.hidden = true;
      items.forEach((item) => { item.hidden = false; });
    }
  });
  clear.addEventListener('click', () => {
    search.value = '';
    clear.hidden = true;
    items.forEach((item) => { item.hidden = false; });
    search.focus();
  });
  document.getElementById('faq-expand').addEventListener('click', () => {
    document.querySelectorAll('#view-help .faq-list details').forEach((item) => { item.open = true; });
  });
  document.getElementById('faq-collapse').addEventListener('click', () => {
    document.querySelectorAll('#view-help .faq-list details').forEach((item) => { item.open = false; });
  });
}

/* ---------- Shared form helpers ---------- */

function setFieldError(form, name, messages) {
  const group = form.querySelector(`[data-field="${name}"]`);
  const error = group?.querySelector('.field-error');
  const input = group?.querySelector('input, textarea, select');
  if (!group || !error || !input) return;
  const text = error.querySelector('span') || error;
  const visible = Array.isArray(messages) ? messages.length > 0 : Boolean(messages);
  text.textContent = visible ? (Array.isArray(messages) ? messages[0] : messages) : '';
  error.hidden = !visible;
  group.classList.toggle('has-error', visible);
  input.setAttribute('aria-invalid', String(visible));
}

function setFormStatus(form, message, type) {
  const box = form.querySelector('.form-status');
  if (!box) return;
  const text = box.querySelector('[data-status-text]') || box;
  text.textContent = message || '';
  box.hidden = !message;
  box.classList.remove('form-status-loading', 'form-status-error', 'form-status-success');
  box.querySelectorAll('.status-icon').forEach((icon) => icon.setAttribute('hidden', ''));
  if (message && type) {
    box.classList.add(`form-status-${type}`);
    const icon = box.querySelector(`.status-${type}`);
    if (icon) icon.removeAttribute('hidden');
  }
}

function setButtonLoading(button, busy, label, loadingText, defaultText) {
  if (!button) return;
  button.disabled = busy;
  button.dataset.loading = String(busy);
  if (label) label.textContent = busy ? loadingText : defaultText;
  const defaultIcon = button.querySelector('.btn-icon:not(.btn-spinner)');
  const spinner = button.querySelector('.btn-spinner');
  if (defaultIcon) defaultIcon.toggleAttribute('hidden', busy);
  if (spinner) spinner.toggleAttribute('hidden', !busy);
}

/* ---------- Modals ---------- */

let lastFocused = null;

function openModal(id) {
  const modal = document.getElementById(id);
  if (!modal) return;
  lastFocused = document.activeElement;
  modal.style.display = 'flex';
  modal.removeAttribute('aria-hidden');
  document.body.classList.add('modal-open');
  const focusable = modal.querySelector('input, select, textarea, button, a[href]');
  if (focusable) focusable.focus();
}

function closeModal(id) {
  const modal = document.getElementById(id);
  if (!modal) return;
  modal.style.display = 'none';
  modal.setAttribute('aria-hidden', 'true');
  if (!document.querySelector('.modal[style*="display: flex"]')) {
    document.body.classList.remove('modal-open');
  }
  if (lastFocused && document.contains(lastFocused)) lastFocused.focus();
  lastFocused = null;
}

function topModal() {
  return [...document.querySelectorAll('.modal')].reverse()
    .find((modal) => modal.style.display === 'flex') || null;
}

function wireModalClose() {
  document.querySelectorAll('.modal').forEach((modal) => {
    if (modal.style.display !== 'flex') modal.setAttribute('aria-hidden', 'true');
  });
  document.querySelectorAll('[data-close]').forEach((el) => {
    el.addEventListener('click', () => closeModal(el.dataset.close));
  });
  document.addEventListener('keydown', (event) => {
    const modal = topModal();
    if (!modal) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      closeModal(modal.id);
      return;
    }
    if (event.key !== 'Tab') return;
    const focusable = [...modal.querySelectorAll('input:not([type="hidden"]), select, textarea, button, a[href], [tabindex]:not([tabindex="-1"])')]
      .filter((el) => !el.disabled && el.getClientRects().length);
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });
}

function openPanel(title, bodyHtml, afterRender) {
  document.getElementById('panel-title').textContent = title;
  const body = document.getElementById('panel-body');
  body.innerHTML = bodyHtml;
  refreshIcons(body);
  openModal('panel-modal');
  if (afterRender) afterRender(body);
}

/* ---------- Create-book wizard ---------- */

function openWizard() {
  openModal('project-wizard-modal');
  document.getElementById('book-title').focus();
}

function closeWizard() {
  closeModal('project-wizard-modal');
  const form = document.getElementById('project-wizard-form');
  form.reset();
  Object.keys(BOOK_LIMITS).forEach((name) => setFieldError(form, name, []));
  setFormStatus(form, '', null);
  setButtonLoading(
    form.querySelector('[data-submit-button]'),
    false,
    document.getElementById('wizard-submit-label'),
    'Creating...',
    'Create Book'
  );
  form.querySelectorAll('[data-counter-for]').forEach((counter) => {
    const input = document.getElementById(counter.dataset.counterFor);
    counter.textContent = `0 / ${input?.maxLength || 0}`;
  });
}

function wireWizard() {
  const form = document.getElementById('project-wizard-form');
  const submitButton = form.querySelector('[data-submit-button]');
  const label = document.getElementById('wizard-submit-label');
  const touched = new Set();
  const fields = Object.keys(BOOK_LIMITS);

  const values = () => Object.fromEntries(fields.map((name) => [name, form.elements.namedItem(name)?.value || '']));
  const updateCounters = () => {
    form.querySelectorAll('[data-counter-for]').forEach((counter) => {
      const input = document.getElementById(counter.dataset.counterFor);
      if (input) counter.textContent = `${input.value.length} / ${input.maxLength}`;
    });
  };

  fields.forEach((name) => {
    const input = form.elements.namedItem(name);
    if (!input) return;
    input.addEventListener('blur', () => {
      touched.add(name);
      setFieldError(form, name, validateBookForm(values()).fields[name].errors);
    });
    input.addEventListener('input', () => {
      if (touched.has(name)) setFieldError(form, name, validateBookForm(values()).fields[name].errors);
      const status = form.querySelector('.form-status');
      if (status?.classList.contains('form-status-error')) setFormStatus(form, '', null);
      updateCounters();
    });
  });
  updateCounters();

  document.getElementById('new-book-btn').addEventListener('click', openWizard);
  document.getElementById('new-book-btn-header').addEventListener('click', openWizard);
  document.getElementById('wizard-close').addEventListener('click', closeWizard);
  document.getElementById('wizard-cancel').addEventListener('click', closeWizard);

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const payload = values();
    const result = validateBookForm(payload);
    let firstInvalid = null;

    Object.entries(result.fields).forEach(([name, fieldResult]) => {
      touched.add(name);
      setFieldError(form, name, fieldResult.ok ? [] : fieldResult.errors);
      if (!fieldResult.ok && !firstInvalid) firstInvalid = form.elements.namedItem(name);
    });
    if (!result.ok) {
      setFormStatus(form, 'Please fix the highlighted fields.', 'error');
      firstInvalid?.focus();
      return;
    }

    setFormStatus(form, 'Creating your book...', 'loading');
    setButtonLoading(submitButton, true, label, 'Creating...', 'Create Book');
    try {
      const data = await api('/projects', {
        method: 'POST',
        body: {
          ...payload,
          language: document.getElementById('book-language').value,
          category: document.getElementById('book-category').value,
          page_size: document.getElementById('page-size').value,
          template: document.getElementById('template').value
        }
      });
      setFormStatus(form, 'Book created. Opening the editor...', 'success');
      toast('Book created. Happy writing!', 'success');
      location.href = `editor.html?projectId=${encodeURIComponent(data.project.id)}`;
    } catch (err) {
      setFormStatus(form, err instanceof ApiError ? err.message : 'Could not create the book. Please try again.', 'error');
      setButtonLoading(submitButton, false, label, 'Creating...', 'Create Book');
      toast(err instanceof ApiError ? err.message : 'Could not create the book', 'error');
    }
  });
}

/* ---------- Book details ---------- */

const BOOK_EDIT_FIELDS = ['title', 'author_name', 'subtitle', 'description', 'publisher', 'edition', 'publication_year', 'isbn'];

function openBookModal(project) {
  if (!project) return;
  const form = document.getElementById('book-form');
  document.getElementById('book-edit-id').value = project.id;
  BOOK_EDIT_FIELDS.forEach((name) => {
    const input = form.elements.namedItem(name);
    if (input) input.value = project[name] || '';
    setFieldError(form, name, []);
  });
  const status = document.getElementById('book-edit-status');
  if (status) status.value = project.status || 'in_progress';
  const target = document.getElementById('book-edit-target');
  if (target) target.value = project.target_word_count || '';
  setFieldError(form, 'target_word_count', []);
  setFormStatus(form, '', null);
  setButtonLoading(form.querySelector('[data-submit-button]'), false, document.getElementById('book-save-label'), 'Saving...', 'Save changes');
  form.querySelectorAll('[data-counter-for]').forEach((counter) => {
    const input = document.getElementById(counter.dataset.counterFor);
    counter.textContent = `${input?.value.length || 0} / ${input?.maxLength || 0}`;
  });
  openModal('book-modal');
  document.getElementById('book-edit-title').focus();
}

function wireBookModal() {
  const form = document.getElementById('book-form');
  const button = form.querySelector('[data-submit-button]');
  const label = document.getElementById('book-save-label');
  const target = document.getElementById('book-edit-target');

  BOOK_EDIT_FIELDS.forEach((name) => {
    const input = form.elements.namedItem(name);
    if (!input) return;
    input.addEventListener('blur', () => setFieldError(form, name, validateBookForm(readBookEditValues()).fields[name].errors));
    input.addEventListener('input', () => {
      setFieldError(form, name, validateBookForm(readBookEditValues()).fields[name].errors);
      const counter = form.querySelector(`[data-counter-for="${input.id}"]`);
      if (counter) counter.textContent = `${input.value.length} / ${input.maxLength}`;
      const status = form.querySelector('.form-status');
      if (status?.classList.contains('form-status-error')) setFormStatus(form, '', null);
    });
  });
  target.addEventListener('input', () => setFieldError(form, 'target_word_count', []));

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const values = readBookEditValues();
    const result = validateBookForm(values);
    const targetValue = target.value.trim();
    const targetErrors = targetValue && (!Number.isFinite(Number(targetValue)) || Number(targetValue) < 0 || Number(targetValue) > 10000000)
      ? ['Enter a target between 0 and 10,000,000.']
      : [];
    let firstInvalid = null;

    Object.entries(result.fields).forEach(([name, fieldResult]) => {
      setFieldError(form, name, fieldResult.ok ? [] : fieldResult.errors);
      if (!fieldResult.ok && !firstInvalid) firstInvalid = form.elements.namedItem(name);
    });
    setFieldError(form, 'target_word_count', targetErrors);
    if (targetErrors.length && !firstInvalid) firstInvalid = target;
    if (!result.ok || targetErrors.length) {
      setFormStatus(form, 'Please fix the highlighted fields.', 'error');
      firstInvalid?.focus();
      return;
    }

    const id = document.getElementById('book-edit-id').value;
    setFormStatus(form, 'Saving book details...', 'loading');
    setButtonLoading(button, true, label, 'Saving...', 'Save changes');
    try {
      const data = await api(`/projects/${id}`, {
        method: 'PATCH',
        body: {
          ...values,
          publisher: values.publisher?.trim() || null,
          edition: values.edition?.trim() || null,
          publication_year: values.publication_year?.trim() ? Number(values.publication_year) : null,
          isbn: values.isbn?.trim() || null,
          status: document.getElementById('book-edit-status').value,
          target_word_count: targetValue ? Number(targetValue) : null
        }
      });
      const index = state.projects.findIndex((p) => p.id === id);
      if (index >= 0) state.projects[index] = { ...state.projects[index], ...data.project };
      setFormStatus(form, 'Book details saved.', 'success');
      toast('Book details updated.', 'success');
      render();
      updateStats();
      window.setTimeout(() => closeModal('book-modal'), 500);
    } catch (err) {
      setFormStatus(form, err.message || 'Could not save the book', 'error');
      toast(err.message || 'Could not save the book', 'error');
    } finally {
      setButtonLoading(button, false, label, 'Saving...', 'Save changes');
    }
  });
}

function readBookEditValues() {
  const form = document.getElementById('book-form');
  return Object.fromEntries(BOOK_EDIT_FIELDS.map((name) => [name, form.elements.namedItem(name)?.value || '']));
}

/* ---------- Import ---------- */

function toHtml(raw) {
  if (/<[a-z][\s\S]*>/i.test(raw)) return raw;
  return raw
    .split(/\n{2,}/)
    .map((para) => `<p>${escapeHtml(para).replace(/\n/g, '<br>')}</p>`)
    .join('');
}

async function importProject(file) {
  const text = await file.text();
  const lower = file.name.toLowerCase();
  const baseName = file.name.replace(/\.[^.]+$/, '');
  const author = currentUser()?.display_name || 'Unknown Author';

  let projectMeta = { title: baseName, author_name: author };
  let jsonDocs = null;

  if (lower.endsWith('.json')) {
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new Error('That file is not valid JSON.');
    }
    const proj = parsed.export?.project || parsed.project || {};
    projectMeta = {
      title: proj.title || baseName,
      author_name: proj.author_name || author,
      subtitle: proj.subtitle || undefined
    };
    jsonDocs = parsed.export?.documents || parsed.documents || [];
  }

  const created = await api('/projects', { method: 'POST', body: projectMeta });
  const projectId = created.project.id;
  const firstDocId = created.structure.documents[0].id;

  async function setContent(docId, content) {
    await api(`/projects/${projectId}/documents`, {
      method: 'PATCH',
      body: { id: docId, content_json: { format: 'html', html: toHtml(content) } }
    });
  }

  if (jsonDocs && jsonDocs.length) {
    await setContent(firstDocId, jsonDocs[0].html || '');
    for (const doc of jsonDocs.slice(1)) {
      const { document: created2 } = await api(`/projects/${projectId}/documents`, {
        method: 'POST',
        body: { title: doc.title || 'Chapter' }
      });
      await setContent(created2.id, doc.html || '');
    }
  } else {
    await setContent(firstDocId, text);
  }

  return projectId;
}

function wireImport() {
  const input = document.getElementById('import-file');
  const drop = document.querySelector('.file-drop');
  const info = document.getElementById('import-file-info');
  const infoName = document.getElementById('import-file-name');
  const error = document.getElementById('import-file-error');
  const confirm = document.getElementById('import-confirm');
  const label = document.getElementById('import-confirm-label');

  const setError = (message) => {
    error.querySelector('span').textContent = message || '';
    error.hidden = !message;
    input.setAttribute('aria-invalid', String(Boolean(message)));
  };
  const showFile = (file) => {
    info.hidden = !file;
    infoName.textContent = file ? `${file.name} · ${formatBytes(file.size)}` : '';
    if (!file) setError('');
  };
  const fileIssue = (file) => {
    if (!file) return 'Choose a file to import first.';
    if (!IMPORT_RE.test(file.name)) return 'Choose a JSON, HTML, TXT or MD file.';
    if (file.size > MAX_IMPORT_BYTES) return 'That file is larger than 10 MB.';
    return '';
  };

  document.getElementById('import-project-btn').addEventListener('click', () => {
    input.value = '';
    showFile(null);
    openModal('import-modal');
  });

  input.addEventListener('change', () => {
    const file = input.files[0];
    setError('');
    showFile(file);
    if (file) setError(fileIssue(file));
  });

  ['dragenter', 'dragover'].forEach((evt) => {
    drop.addEventListener(evt, (event) => {
      event.preventDefault();
      drop.classList.add('dragover');
    });
  });
  ['dragleave', 'drop'].forEach((evt) => {
    drop.addEventListener(evt, (event) => {
      event.preventDefault();
      drop.classList.remove('dragover');
    });
  });
  drop.addEventListener('drop', (event) => {
    const file = event.dataTransfer?.files?.[0];
    if (!file) return;
    try {
      input.files = event.dataTransfer.files;
    } catch {
      /* some browsers disallow assigning files; the change handler still validates */
    }
    setError('');
    showFile(file);
    if (file) setError(fileIssue(file));
  });

  confirm.addEventListener('click', async () => {
    const file = input.files[0];
    const issue = fileIssue(file);
    if (issue) {
      setError(issue);
      input.focus();
      return;
    }
    setError('');
    setButtonLoading(confirm, true, label, 'Importing...', 'Import');
    try {
      const projectId = await importProject(file);
      toast('Project imported. Opening the editor...', 'success');
      location.href = `editor.html?projectId=${encodeURIComponent(projectId)}`;
    } catch (err) {
      setButtonLoading(confirm, false, label, 'Importing...', 'Import');
      const message = err.message || 'Import failed.';
      setError(message);
      toast(message, 'error');
    }
  });
}

/* ---------- Filters, search & sort ---------- */

function applyFilterButtons() {
  document.querySelectorAll('.filter-btn').forEach((button) => {
    const active = button.dataset.filter === state.filter;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  });
}

function applyViewButtons() {
  document.querySelectorAll('.toggle-btn').forEach((button) => {
    const active = button.dataset.view === state.view;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  });
}

function wireFilters() {
  document.querySelectorAll('.filter-btn').forEach((button) => {
    button.addEventListener('click', () => {
      state.filter = button.dataset.filter;
      applyFilterButtons();
      savePrefs();
      render();
    });
  });
  document.querySelectorAll('.toggle-btn').forEach((button) => {
    button.addEventListener('click', () => {
      state.view = button.dataset.view;
      applyViewButtons();
      savePrefs();
      render();
    });
  });
}

function wireSearch() {
  const input = document.getElementById('project-search');
  const clear = document.getElementById('project-search-clear');
  if (!input || !clear) return;
  input.addEventListener('input', () => {
    state.search = input.value.trim().toLowerCase();
    clear.hidden = !input.value;
    render();
  });
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && input.value) {
      input.value = '';
      state.search = '';
      clear.hidden = true;
      render();
    }
  });
  clear.addEventListener('click', () => {
    input.value = '';
    state.search = '';
    clear.hidden = true;
    render();
    input.focus();
  });
}

function wireSort() {
  const select = document.getElementById('project-sort');
  if (!select) return;
  select.value = state.sort;
  select.addEventListener('change', () => {
    state.sort = select.value;
    savePrefs();
    render();
  });
}

/* ---------- Template details ---------- */

const TEMPLATE_DETAILS = {
  blank: {
    icon: 'file-text',
    category: 'Any book',
    description: 'A clean slate with one chapter and no preset structure.',
    features: ['One empty chapter', 'Flexible formatting', 'Best for free-form writing']
  },
  novel: {
    icon: 'book-open',
    category: 'Fiction',
    description: 'A chapter-based layout for fiction manuscripts.',
    features: ['Numbered chapters', 'Prose-ready styles', 'Scene breaks supported']
  },
  business: {
    icon: 'type',
    category: 'Non-fiction',
    description: 'Structured chapters for professional and business writing.',
    features: ['Headings and subheadings', 'Bullet summaries', 'Clean typography']
  },
  academic: {
    icon: 'library',
    category: 'Academic',
    description: 'A research-friendly layout with references in mind.',
    features: ['Numbered sections', 'Citation support', 'Bibliography ready']
  },
  workbook: {
    icon: 'pencil',
    category: 'Non-fiction',
    description: 'Exercises, prompts and worksheets in a repeatable format.',
    features: ['Activity blocks', 'Checklists', 'Prompt pages']
  }
};

function wireTemplates() {
  const cards = [...document.querySelectorAll('.template-card')];
  const filters = [...document.querySelectorAll('[data-template-filter]')];
  filters.forEach((button) => {
    button.addEventListener('click', () => {
      state.templateFilter = button.dataset.templateFilter;
      filters.forEach((item) => {
        const active = item === button;
        item.classList.toggle('active', active);
        item.setAttribute('aria-pressed', String(active));
      });
      cards.forEach((card) => {
        card.hidden = state.templateFilter !== 'all' && card.dataset.category !== state.templateFilter;
      });
    });
  });

  cards.forEach((card) => {
    card.addEventListener('click', () => {
      const template = TEMPLATE_DETAILS[card.dataset.template];
      if (!template) return;
      openPanel(
        `${card.querySelector('.template-name')?.textContent || 'Template'} template`,
        `<div class="detail-preview"><i data-lucide="${template.icon}" aria-hidden="true"></i></div>
         <div class="detail-grid">
           <div class="detail-item"><span>Category</span><strong>${escapeHtml(template.category)}</strong></div>
           <div class="detail-item"><span>Description</span><strong>${escapeHtml(template.description)}</strong></div>
           ${template.features.map((feature) => `<div class="detail-item"><span>Includes</span><strong>${escapeHtml(feature)}</strong></div>`).join('')}
         </div>
         <div class="modal-actions">
           <button type="button" class="btn btn-secondary" data-close="panel-modal">Cancel</button>
           <button type="button" class="btn btn-primary btn-with-icon" id="use-template-btn"><i data-lucide="book-plus" aria-hidden="true"></i> Use this template</button>
         </div>`,
        (body) => {
          body.querySelector('[data-close]').addEventListener('click', () => closeModal('panel-modal'));
          body.querySelector('#use-template-btn').addEventListener('click', () => {
            closeModal('panel-modal');
            document.getElementById('template').value = card.dataset.template;
            openWizard();
          });
        }
      );
    });
  });
}

/* ---------- Sidebar navigation ---------- */

function setActiveNav(hash) {
  const links = [...document.querySelectorAll('.sidebar-nav .nav-item')];
  links.forEach((link) => {
    const active = link.getAttribute('href') === hash;
    link.classList.toggle('active', active);
    if (active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  if (!links.some((link) => link.getAttribute('href') === hash) && links.length) {
    links[0].classList.add('active');
    links[0].setAttribute('aria-current', 'page');
  }
}

function wireSidebarNav() {
  document.querySelectorAll('.sidebar-nav .nav-item').forEach((item) => {
    item.addEventListener('click', (event) => {
      const hash = item.getAttribute('href');
      if (hash.startsWith('#')) {
        event.preventDefault();
        goToView(VIEW_BY_HASH[hash] || 'overview');
      }
    });
  });
  document.querySelectorAll('[data-go-view]').forEach((button) => {
    button.addEventListener('click', () => goToView(button.dataset.goView));
  });
  window.addEventListener('hashchange', () => showView(location.hash || '#overview'));
  setActiveNav(location.hash || '#overview');
}

/* ---------- Init ---------- */

function init() {
  const session = requireAuth();
  if (!session) return;

  initUI();
  loadPrefs();

  const user = currentUser();
  const nameEl = document.getElementById('user-name');
  const emailEl = document.getElementById('user-email');
  if (nameEl && user) nameEl.textContent = user.display_name || 'Writer';
  if (emailEl && user) emailEl.textContent = user.email || '';

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const first = user?.display_name?.split(/\s+/)[0] || 'writer';
  const greetingEl = document.getElementById('greeting');
  if (greetingEl) greetingEl.textContent = `${greeting}, ${first}. Ready to write?`;

  wireSignOut();
  wireImport();
  wireFilters();
  wireSearch();
  wireSort();
  wireModalClose();
  wireSidebarNav();
  wireWizard();
  wireBookModal();
  wireDocumentModal();
  wireAssetModal();
  wireTemplates();
  wireRecentDocs();
  wireAssets();
  wireTrash();
  wireProfile();
  wireSettingsTabs();
  wirePreferences();
  wireHelp();
  document.addEventListener('click', () => {
    closeCardMenus();
    closeDocMenus();
    closeAssetMenus();
  });
  applyFilterButtons();
  applyViewButtons();
  loadProjects().finally(() => showView(location.hash || '#overview', false));
}

if (document.readyState === 'complete') {
  init();
} else {
  window.addEventListener('load', init, { once: true });
}
