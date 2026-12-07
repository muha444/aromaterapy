const express = require('express');
const { Pool } = require('pg');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const cookieParser = require('cookie-parser');
const path = require('path');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

// ============ Подключение к PostgreSQL (Managed DB на ONREZA) ============
if (!process.env.DATABASE_URL) {
  console.warn('⚠️  DATABASE_URL не задан. Проверьте переменные окружения.');
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL && process.env.DATABASE_URL.includes('localhost')
    ? false
    : { rejectUnauthorized: false }
});

// ============ Middleware ============
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, 'public')));

// ============ Инициализация таблиц ============
async function initDB() {
  const client = await pool.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        username VARCHAR(100) UNIQUE NOT NULL,
        password_hash VARCHAR(255) NOT NULL,
        consent_given BOOLEAN DEFAULT FALSE,
        consent_date TIMESTAMP,
        created_at TIMESTAMP DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS surveys (
        id SERIAL PRIMARY KEY,
        user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        type VARCHAR(10) CHECK (type IN ('before', 'after')),
        energy INTEGER CHECK (energy BETWEEN 0 AND 10),
        mood INTEGER CHECK (mood BETWEEN 0 AND 10),
        concentration INTEGER CHECK (concentration BETWEEN 0 AND 10),
        performance INTEGER CHECK (performance BETWEEN 0 AND 10),
        anxiety INTEGER CHECK (anxiety BETWEEN 0 AND 10),
        sleep_quality INTEGER CHECK (sleep_quality BETWEEN 0 AND 10),
        created_at TIMESTAMP DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS diary_entries (
        id SERIAL PRIMARY KEY,
        user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        day_date DATE NOT NULL,
        well_being INTEGER CHECK (well_being BETWEEN 1 AND 5),
        energy INTEGER CHECK (energy BETWEEN 1 AND 5),
        mood INTEGER CHECK (mood BETWEEN 1 AND 5),
        concentration INTEGER CHECK (concentration BETWEEN 1 AND 5),
        performance INTEGER CHECK (performance BETWEEN 1 AND 5),
        sleep_quality INTEGER CHECK (sleep_quality BETWEEN 1 AND 5),
        aromatherapy_sessions INTEGER DEFAULT 0 CHECK (aromatherapy_sessions BETWEEN 0 AND 20),
        created_at TIMESTAMP DEFAULT NOW(),
        UNIQUE(user_id, day_date)
      );

      CREATE INDEX IF NOT EXISTS idx_surveys_user ON surveys(user_id);
      CREATE INDEX IF NOT EXISTS idx_diary_user_date ON diary_entries(user_id, day_date);
    `);
    console.log('✅ Таблицы БД готовы');
  } catch (err) {
    console.error('❌ Ошибка инициализации БД:', err.message);
  } finally {
    client.release();
  }
}

// ============ Auth middleware ============
function authenticateToken(req, res, next) {
  const token = req.cookies.token;
  if (!token) return res.status(401).json({ error: 'Не авторизован' });
  jwt.verify(token, process.env.JWT_SECRET, (err, user) => {
    if (err) return res.status(403).json({ error: 'Сессия истекла' });
    req.user = user;
    next();
  });
}

// ============ API: Регистрация ============
app.post('/api/register', async (req, res) => {
  const { username, password, consent } = req.body;

  if (!username || username.length < 3) {
    return res.status(400).json({ error: 'Логин должен содержать минимум 3 символа' });
  }
  if (!password || password.length < 8) {
    return res.status(400).json({ error: 'Пароль должен содержать минимум 8 символов' });
  }
  if (!consent) {
    return res.status(400).json({
      error: 'Необходимо согласие на обработку персональных данных (152-ФЗ)'
    });
  }

  try {
    const hash = await bcrypt.hash(password, 10);
    const result = await pool.query(
      `INSERT INTO users (username, password_hash, consent_given, consent_date)
       VALUES ($1, $2, true, NOW())
       RETURNING id, username`,
      [username, hash]
    );
    res.json({ success: true, user: result.rows[0] });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(400).json({ error: 'Такой логин уже существует' });
    }
    console.error('Register error:', err);
    res.status(500).json({ error: 'Ошибка сервера' });
  }
});

// ============ API: Вход ============
app.post('/api/login', async (req, res) => {
  const { username, password } = req.body;
  try {
    const result = await pool.query('SELECT * FROM users WHERE username = $1', [username]);
    if (result.rows.length === 0) {
      return res.status(401).json({ error: 'Неверный логин или пароль' });
    }
    const user = result.rows[0];
    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      return res.status(401).json({ error: 'Неверный логин или пароль' });
    }
    const token = jwt.sign(
      { id: user.id, username: user.username },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );
    res.cookie('token', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 7 * 24 * 60 * 60 * 1000
    });
    res.json({ success: true });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Ошибка сервера' });
  }
});

// ============ API: Выход ============
app.post('/api/logout', (req, res) => {
  res.clearCookie('token');
  res.json({ success: true });
});

// ============ API: Текущий пользователь ============
app.get('/api/me', authenticateToken, (req, res) => {
  res.json({ user: req.user });
});

// ============ API: Сохранение анкеты ============
app.post('/api/survey', authenticateToken, async (req, res) => {
  const { type, energy, mood, concentration, performance, anxiety, sleep_quality } = req.body;

  if (!['before', 'after'].includes(type)) {
    return res.status(400).json({ error: 'Неверный тип анкеты' });
  }
  const values = { energy, mood, concentration, performance, anxiety, sleep_quality };
  for (const [k, v] of Object.entries(values)) {
    const n = Number(v);
    if (isNaN(n) || n < 0 || n > 10) {
      return res.status(400).json({ error: `Некорректное значение: ${k}` });
    }
  }

  try {
    await pool.query(
      `INSERT INTO surveys
        (user_id, type, energy, mood, concentration, performance, anxiety, sleep_quality)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [req.user.id, type, energy, mood, concentration, performance, anxiety, sleep_quality]
    );
    res.json({ success: true });
  } catch (err) {
    console.error('Survey error:', err);
    res.status(500).json({ error: 'Ошибка сохранения анкеты' });
  }
});

// ============ API: Получить анкеты пользователя ============
app.get('/api/survey/:type', authenticateToken, async (req, res) => {
  const { type } = req.params;
  if (!['before', 'after'].includes(type)) {
    return res.status(400).json({ error: 'Неверный тип' });
  }
  try {
    const result = await pool.query(
      'SELECT * FROM surveys WHERE user_id = $1 AND type = $2 ORDER BY created_at DESC LIMIT 1',
      [req.user.id, type]
    );
    res.json({ survey: result.rows[0] || null });
  } catch (err) {
    res.status(500).json({ error: 'Ошибка' });
  }
});

// ============ API: Сохранить запись дневника (за сегодня) ============
app.post('/api/diary', authenticateToken, async (req, res) => {
  const {
    well_being, energy, mood, concentration, performance,
    sleep_quality, aromatherapy_sessions
  } = req.body;

  const fields = { well_being, energy, mood, concentration, performance, sleep_quality };
  for (const [k, v] of Object.entries(fields)) {
    const n = Number(v);
    if (isNaN(n) || n < 1 || n > 5) {
      return res.status(400).json({ error: `Некорректное значение: ${k} (1–5)` });
    }
  }
  const arom = Number(aromatherapy_sessions);
  if (isNaN(arom) || arom < 0 || arom > 20) {
    return res.status(400).json({ error: 'Некорректное число сеансов ароматерапии' });
  }

  // Дата в часовом поясе сервера (Москва — UTC+3)
  const now = new Date();
  const msk = new Date(now.getTime() + 3 * 60 * 60 * 1000);
  const today = msk.toISOString().split('T')[0];

  try {
    await pool.query(
      `INSERT INTO diary_entries
        (user_id, day_date, well_being, energy, mood, concentration, performance, sleep_quality, aromatherapy_sessions)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       ON CONFLICT (user_id, day_date) DO UPDATE SET
         well_being = EXCLUDED.well_being,
         energy = EXCLUDED.energy,
         mood = EXCLUDED.mood,
         concentration = EXCLUDED.concentration,
         performance = EXCLUDED.performance,
         sleep_quality = EXCLUDED.sleep_quality,
         aromatherapy_sessions = EXCLUDED.aromatherapy_sessions`,
      [req.user.id, today, well_being, energy, mood, concentration, performance, sleep_quality, arom]
    );
    res.json({ success: true, date: today });
  } catch (err) {
    console.error('Diary error:', err);
    res.status(500).json({ error: 'Ошибка сохранения дневника' });
  }
});

// ============ API: Получить все записи дневника ============
app.get('/api/diary', authenticateToken, async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT * FROM diary_entries WHERE user_id = $1 ORDER BY day_date ASC',
      [req.user.id]
    );
    res.json({ entries: result.rows });
  } catch (err) {
    res.status(500).json({ error: 'Ошибка' });
  }
});

// ============ API: Сводная статистика ============
app.get('/api/stats', authenticateToken, async (req, res) => {
  try {
    const surveys = await pool.query(
      'SELECT * FROM surveys WHERE user_id = $1 ORDER BY created_at ASC',
      [req.user.id]
    );
    const diary = await pool.query(
      'SELECT * FROM diary_entries WHERE user_id = $1 ORDER BY day_date ASC',
      [req.user.id]
    );
    res.json({ surveys: surveys.rows, diary: diary.rows });
  } catch (err) {
    res.status(500).json({ error: 'Ошибка' });
  }
});

// ============ Раздача страниц ============
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));
app.get('/survey', (req, res) => res.sendFile(path.join(__dirname, 'public', 'survey.html')));
app.get('/diary', (req, res) => res.sendFile(path.join(__dirname, 'public', 'diary.html')));
app.get('/privacy', (req, res) => res.sendFile(path.join(__dirname, 'public', 'privacy.html')));

// ============ Старт ============
initDB().then(() => {
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`🚀 Сервер запущен на порту ${PORT}`);
  });
});