require('dotenv').config();
const path = require('path');
const express = require('express');
const db = require('./config/database');

const app = express();
const PORT = process.env.PORT || 3000;

const ALLOWED_CATEGORIES = ['Kuliah', 'Praktikum', 'Proyek UAS', 'Pribadi'];
const ALLOWED_PRIORITIES = ['Tinggi', 'Sedang', 'Rendah'];
const COLUMNS = 'id, title, category, priority, due_date, is_done, created_at';

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));
app.use((req, res, next) => {
  if (!req.body) req.body = {};
  next();
});

const parseValidId = (rawId) => {
  const id = Number(rawId);
  return Number.isInteger(id) && id > 0 ? id : null;
};

const normalizeDate = (rawDate) => {
  if (!rawDate || String(rawDate).trim() === '') return null;
  const str = String(rawDate).trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(str) ? str : undefined;
};

const getTaskSummary = async () => {
  const [rows] = await db.execute(
    `SELECT COUNT(*) AS total,
            COALESCE(SUM(CASE WHEN is_done = 1 THEN 1 ELSE 0 END), 0) AS done
     FROM tasks`
  );
  const total = Number(rows[0].total);
  const done = Number(rows[0].done);
  return { total, active: total - done, done };
};

const findTask = async (id) => {
  const [rows] = await db.execute(`SELECT ${COLUMNS} FROM tasks WHERE id = ?`, [id]);
  return rows[0];
};

const fail = (res, status, pesan) => res.status(status).json({ sukses: false, pesan });

app.get('/api/tasks', async (req, res) => {
  try {
    const q = String(req.query.q || '').trim();
    const status = String(req.query.status || 'all').toLowerCase();
    const conditions = [];
    const params = [];

    if (q) {
      conditions.push('(title LIKE ? OR category LIKE ?)');
      params.push(`%${q}%`, `%${q}%`);
    }
    if (status === 'active' || status === 'done') {
      conditions.push('is_done = ?');
      params.push(status === 'done' ? 1 : 0);
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const [rows] = await db.execute(
      `SELECT ${COLUMNS} FROM tasks ${where} ORDER BY is_done ASC, created_at DESC, id DESC`,
      params
    );
    const summary = await getTaskSummary();

    return res.status(200).json({
      sukses: true,
      pesan: 'Daftar tugas berhasil dimuat.',
      total: rows.length,
      summary,
      data: rows
    });
  } catch (err) {
    console.error('GET /api/tasks error:', err);
    return fail(res, 500, 'Gagal memuat data tugas dari server.');
  }
});

app.get('/api/tasks/:id', async (req, res) => {
  const id = parseValidId(req.params.id);
  if (!id) return fail(res, 400, 'ID tugas tidak valid.');
  try {
    const task = await findTask(id);
    if (!task) return fail(res, 404, `Tugas dengan ID ${id} tidak ditemukan.`);
    return res.status(200).json({ sukses: true, data: task });
  } catch (err) {
    console.error('GET /api/tasks/:id error:', err);
    return fail(res, 500, 'Gagal mengambil detail tugas.');
  }
});

app.post('/api/tasks', async (req, res) => {
  const title = typeof req.body.title === 'string' ? req.body.title.trim() : '';
  const category = req.body.category || 'Kuliah';
  const priority = req.body.priority || 'Sedang';
  const dueDate = normalizeDate(req.body.due_date);

  if (title.length < 3 || title.length > 150) return fail(res, 400, 'Judul tugas wajib diisi (3-150 karakter).');
  if (!ALLOWED_CATEGORIES.includes(category)) return fail(res, 400, 'Kategori tidak valid.');
  if (!ALLOWED_PRIORITIES.includes(priority)) return fail(res, 400, 'Prioritas tidak valid.');
  if (dueDate === undefined) return fail(res, 400, 'Format tenggat waktu harus YYYY-MM-DD.');

  try {
    const [result] = await db.execute(
      'INSERT INTO tasks (title, category, priority, due_date) VALUES (?, ?, ?, ?)',
      [title, category, priority, dueDate]
    );
    return res.status(201).json({
      sukses: true,
      pesan: 'Tugas baru berhasil ditambahkan.',
      data: await findTask(result.insertId)
    });
  } catch (err) {
    console.error('POST /api/tasks error:', err);
    return fail(res, 500, 'Gagal menyimpan tugas baru ke basis data.');
  }
});

app.put('/api/tasks/:id', async (req, res) => {
  const id = parseValidId(req.params.id);
  if (!id) return fail(res, 400, 'ID tugas tidak valid.');
  try {
    const current = await findTask(id);
    if (!current) return fail(res, 404, `Tugas dengan ID ${id} tidak ditemukan.`);

    const body = req.body;
    const title = body.title !== undefined ? String(body.title).trim() : current.title;
    const category = body.category !== undefined ? body.category : current.category;
    const priority = body.priority !== undefined ? body.priority : current.priority;
    const dueDate = body.due_date !== undefined ? normalizeDate(body.due_date) : current.due_date;
    const isDone = body.is_done !== undefined ? (body.is_done ? 1 : 0) : current.is_done;

    if (title.length < 3 || title.length > 150) return fail(res, 400, 'Judul tugas wajib 3-150 karakter.');
    if (!ALLOWED_CATEGORIES.includes(category) || !ALLOWED_PRIORITIES.includes(priority)) {
      return fail(res, 400, 'Kategori atau prioritas tidak valid.');
    }
    if (dueDate === undefined) return fail(res, 400, 'Format tenggat waktu harus YYYY-MM-DD.');

    await db.execute(
      'UPDATE tasks SET title = ?, category = ?, priority = ?, due_date = ?, is_done = ? WHERE id = ?',
      [title, category, priority, dueDate, isDone, id]
    );
    return res.status(200).json({
      sukses: true,
      pesan: 'Tugas berhasil diperbarui.',
      data: await findTask(id)
    });
  } catch (err) {
    console.error('PUT /api/tasks/:id error:', err);
    return fail(res, 500, 'Gagal memperbarui data tugas.');
  }
});

app.delete('/api/tasks/:id', async (req, res) => {
  const id = parseValidId(req.params.id);
  if (!id) return fail(res, 400, 'ID tugas tidak valid.');
  try {
    const [result] = await db.execute('DELETE FROM tasks WHERE id = ?', [id]);
    if (result.affectedRows === 0) return fail(res, 404, `Tugas dengan ID ${id} tidak ditemukan.`);
    return res.status(200).json({ sukses: true, pesan: 'Tugas berhasil dihapus.' });
  } catch (err) {
    console.error('DELETE /api/tasks/:id error:', err);
    return fail(res, 500, 'Gagal menghapus tugas.');
  }
});

app.use((err, req, res, next) => {
  if (err && err.type === 'entity.parse.failed') {
    return fail(res, 400, 'Format JSON pada request body tidak valid.');
  }
  return next(err);
});

app.use('/api', (req, res) => fail(res, 404, 'Endpoint API tidak ditemukan.'));

app.listen(PORT, () => {
  console.log(`Server TaskFlow API aktif pada http://localhost:${PORT}`);
});
