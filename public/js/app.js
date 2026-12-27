// TaskFlow Frontend: Fetch API CRUD, 5 UI State, Anti-XSS
const API_BASE = '/api/tasks';
const $ = (selector) => document.querySelector(selector);

const connBadgeEl = $('#conn-badge');
const statTotalEl = $('#stat-total');
const statActiveEl = $('#stat-active');
const statDoneEl = $('#stat-done');
const statProgressEl = $('#stat-progress');
const formHeadingEl = $('#form-heading');
const taskFormEl = $('#task-form');
const taskIdInput = $('#task-id');
const titleInput = $('#task-title');
const categoryInput = $('#task-category');
const priorityInput = $('#task-priority');
const dueInput = $('#task-due');
const titleErrorEl = $('#title-error');
const btnSubmitEl = $('#btn-submit');
const btnCancelEditEl = $('#btn-cancel-edit');
const searchInputEl = $('#search-input');
const filterGroupEl = $('#filter-group');
const statePanelEl = $('#state-panel');
const taskListEl = $('#task-list');
const deleteModalEl = $('#delete-modal');
const deleteModalText = $('#delete-modal-text');
const btnCancelDelEl = $('#btn-cancel-delete');
const btnConfirmDelEl = $('#btn-confirm-delete');
const toastEl = $('#toast');

let currentFilter = 'all';
let currentTasks = [];
let pendingDeleteId = null;
let latestRequestId = 0; // respons pencarian lama tidak menimpa yang baru
let searchTimer = null;
let toastTimer = null;

// Notifikasi pengganti alert()
const showToast = (pesan, isError = false) => {
  toastEl.textContent = pesan;
  toastEl.classList.toggle('error', isError);
  toastEl.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.add('hidden'), 2800);
};

// Helper fetch: selalu cek res.ok
const apiRequest = async (url, options = {}) => {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options
  });
  const payload = await res.json().catch(() => ({}));
  // fetch() tidak otomatis reject pada status 400/404/500
  if (!res.ok) {
    throw new Error(payload.pesan || `Permintaan gagal (HTTP ${res.status})`);
  }
  return payload;
};

// Loading / Success / Empty / Error
const setViewState = (mode, message = '') => {
  statePanelEl.classList.remove('error', 'hidden');

  if (mode === 'success') {
    statePanelEl.classList.add('hidden');
    statePanelEl.replaceChildren();
    return;
  }

  taskListEl.replaceChildren();

  if (mode === 'loading') {
    const frag = document.createDocumentFragment();
    for (let i = 0; i < 3; i++) {
      const bar = document.createElement('div');
      bar.className = 'skeleton-bar';
      frag.appendChild(bar);
    }
    const caption = document.createElement('div');
    caption.textContent = 'Memuat daftar tugas dari server...';
    frag.appendChild(caption);
    statePanelEl.replaceChildren(frag);
    return;
  }

  if (mode === 'empty') {
    statePanelEl.textContent = message || 'Belum ada tugas yang cocok.';
    return;
  }

  if (mode === 'error') {
    statePanelEl.classList.add('error');
    const p = document.createElement('p');
    p.style.marginBottom = '10px';
    p.textContent = message || 'Gagal terhubung ke server API.';

    const retryBtn = document.createElement('button');
    retryBtn.type = 'button';
    retryBtn.className = 'btn btn-danger btn-sm';
    retryBtn.textContent = 'Coba Lagi (Retry)';
    retryBtn.addEventListener('click', loadTasks);

    statePanelEl.replaceChildren(p, retryBtn);
  }
};

const updateSummaryCards = ({ total = 0, active = 0, done = 0 } = {}) => {
  const percent = total > 0 ? Math.round((done / total) * 100) : 0;
  statTotalEl.textContent = total;
  statActiveEl.textContent = active;
  statDoneEl.textContent = done;
  statProgressEl.textContent = `${percent}%`;
};

const getPriorityClass = (priority) => {
  if (priority === 'Tinggi') return 'pill pill-high';
  if (priority === 'Rendah') return 'pill pill-low';
  return 'pill pill-medium';
};

// Membuat elemen dengan textContent (aman dari XSS)
const createEl = (tag, className, text) => {
  const el = document.createElement(tag);
  el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
};

const createActionButton = (className, action, text) => {
  const btn = createEl('button', className, text);
  btn.type = 'button';
  btn.dataset.action = action;
  return btn;
};

// Lab Challenge: tugas belum selesai dan sudah lewat tenggat
const isOverdue = (task) => {
  if (task.is_done || !task.due_date) return false;
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  const today = `${now.getFullYear()}-${month}-${day}`; // tanggal lokal
  return task.due_date < today;
};

const renderTasks = (tasks) => {
  if (tasks.length === 0) {
    setViewState('empty', 'Tidak ada tugas pada filter atau kata kunci ini.');
    return;
  }
  setViewState('success');

  const fragment = document.createDocumentFragment();

  tasks.forEach((task) => {
    const isDone = Boolean(task.is_done);
    const li = createEl('li', isDone ? 'task-item is-done' : 'task-item');
    li.dataset.id = task.id;

    const left = createEl('div', 'task-left');
    const checkbox = createEl('input', 'task-check');
    checkbox.type = 'checkbox';
    checkbox.checked = isDone;
    checkbox.dataset.action = 'toggle';
    checkbox.setAttribute('aria-label', `Tandai selesai: ${task.title}`);

    const info = createEl('div', '');
    const titleEl = createEl('div', 'task-title', task.title);
    const meta = createEl('div', 'task-meta');
    meta.append(
      createEl('span', 'pill', task.category),
      createEl('span', getPriorityClass(task.priority), task.priority)
    );
    if (task.due_date) {
      meta.appendChild(createEl('span', 'pill', `Tenggat: ${task.due_date}`));
    }
        if (isOverdue(task)) {
      li.classList.add('is-late');
      meta.appendChild(createEl('span', 'pill pill-high', 'Terlambat'));
    }
    info.append(titleEl, meta);
    left.append(checkbox, info);

    const actions = createEl('div', 'task-actions');
    actions.append(
      createActionButton('btn btn-secondary btn-sm', 'edit', 'Edit'),
      createActionButton('btn btn-danger btn-sm', 'delete', 'Hapus')
    );

    li.append(left, actions);
    fragment.appendChild(li);
  });

  taskListEl.replaceChildren(fragment);
};

// READ
const loadTasks = async () => {
  const requestId = ++latestRequestId;
  const params = new URLSearchParams({
    q: searchInputEl.value.trim(),
    status: currentFilter
  });

  setViewState('loading');

  try {
    const result = await apiRequest(`${API_BASE}?${params.toString()}`);
    if (requestId !== latestRequestId) return;

    currentTasks = result.data || [];
    connBadgeEl.textContent = 'API: Terhubung';
    connBadgeEl.classList.remove('offline');
    updateSummaryCards(result.summary);
    renderTasks(currentTasks);
  } catch (err) {
    if (requestId !== latestRequestId) return;
    connBadgeEl.textContent = 'API: Terputus';
    connBadgeEl.classList.add('offline');
    setViewState('error', `Gagal memuat tugas: ${err.message}`);
  }
};

const resetFormMode = () => {
  taskFormEl.reset();
  taskIdInput.value = '';
  priorityInput.value = 'Sedang';
  titleInput.classList.remove('is-invalid');
  titleErrorEl.textContent = '';
  formHeadingEl.textContent = 'Tambah Tugas Baru';
  btnSubmitEl.textContent = 'Simpan Tugas';
  btnCancelEditEl.classList.add('hidden');
};

titleInput.addEventListener('input', () => {
  const len = titleInput.value.trim().length;
  const invalid = len > 0 && len < 3;
  titleInput.classList.toggle('is-invalid', invalid);
  titleErrorEl.textContent = invalid ? 'Minimal 3 karakter.' : '';
});

// CREATE / UPDATE
taskFormEl.addEventListener('submit', async (e) => {
  e.preventDefault();
  const title = titleInput.value.trim();

  if (title.length < 3) {
    titleInput.classList.add('is-invalid');
    titleErrorEl.textContent = 'Judul tugas minimal 3 karakter.';
    titleInput.focus();
    return;
  }

  const payload = {
    title,
    category: categoryInput.value,
    priority: priorityInput.value,
    due_date: dueInput.value || null
  };
  const editId = taskIdInput.value;
  const isEditMode = Boolean(editId);

  btnSubmitEl.disabled = true; // cegah double-submit
  btnSubmitEl.textContent = isEditMode ? 'Menyimpan...' : 'Menambahkan...';

  try {
    const result = await apiRequest(isEditMode ? `${API_BASE}/${editId}` : API_BASE, {
      method: isEditMode ? 'PUT' : 'POST',
      body: JSON.stringify(payload)
    });
    showToast(result.pesan || 'Tugas berhasil disimpan!');
    resetFormMode();
    await loadTasks();
  } catch (err) {
    showToast(err.message, true);
  } finally {
    btnSubmitEl.disabled = false;
    btnSubmitEl.textContent = taskIdInput.value ? 'Simpan Perubahan' : 'Simpan Tugas';
  }
});

btnCancelEditEl.addEventListener('click', resetFormMode);

// Event Delegation: satu listener untuk toggle, edit, hapus
taskListEl.addEventListener('click', async (e) => {
  const actionEl = e.target.closest('[data-action]');
  if (!actionEl) return;
  const li = actionEl.closest('.task-item');
  if (!li) return;
  const id = Number(li.dataset.id);
  const task = currentTasks.find((item) => item.id === id);
  if (!task) return;

  const action = actionEl.dataset.action;

  if (action === 'toggle') {
    actionEl.disabled = true;
    try {
      await apiRequest(`${API_BASE}/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ is_done: actionEl.checked })
      });
      showToast(actionEl.checked ? 'Tugas ditandai selesai!' : 'Tugas diaktifkan kembali.');
      await loadTasks();
    } catch (err) {
      actionEl.checked = !actionEl.checked; // rollback jika gagal
      showToast(err.message, true);
    } finally {
      actionEl.disabled = false;
    }
  } else if (action === 'edit') {
    taskIdInput.value = task.id;
    titleInput.value = task.title;
    categoryInput.value = task.category;
    priorityInput.value = task.priority;
    dueInput.value = task.due_date || '';
    formHeadingEl.textContent = `Edit Tugas #${task.id}`;
    btnSubmitEl.textContent = 'Simpan Perubahan';
    btnCancelEditEl.classList.remove('hidden');
    titleInput.focus();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } else if (action === 'delete') {
    pendingDeleteId = id;
    deleteModalText.textContent = `Hapus tugas "${task.title}" secara permanen dari database?`;
    deleteModalEl.classList.remove('hidden');
  }
});

// DELETE via Custom Modal
const closeDeleteModal = () => {
  pendingDeleteId = null;
  deleteModalEl.classList.add('hidden');
};

btnCancelDelEl.addEventListener('click', closeDeleteModal);
deleteModalEl.addEventListener('click', (e) => {
  if (e.target === deleteModalEl) closeDeleteModal();
});
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !deleteModalEl.classList.contains('hidden')) closeDeleteModal();
});

btnConfirmDelEl.addEventListener('click', async () => {
  if (!pendingDeleteId) return;
  const id = pendingDeleteId;
  btnConfirmDelEl.disabled = true;
  try {
    const result = await apiRequest(`${API_BASE}/${id}`, { method: 'DELETE' });
    closeDeleteModal();
    showToast(result.pesan || 'Tugas berhasil dihapus.');
    if (taskIdInput.value === String(id)) resetFormMode();
    await loadTasks();
  } catch (err) {
    showToast(err.message, true);
  } finally {
    btnConfirmDelEl.disabled = false;
  }
});

// Pencarian dengan debounce 300 ms
searchInputEl.addEventListener('input', () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(loadTasks, 300);
});

filterGroupEl.addEventListener('click', (e) => {
  const btn = e.target.closest('.filter-btn');
  if (!btn) return;
  currentFilter = btn.dataset.status;
  filterGroupEl.querySelectorAll('.filter-btn').forEach((b) => {
    b.classList.toggle('active', b === btn);
  });
  loadTasks();
});

loadTasks();
