const express = require('express');
const { Pool } = require('pg');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const cookieParser = require('cookie-parser');
const path = require('path');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

// Подключение к Managed PostgreSQL ONREZA
// DATABASE_URL берется из переменных окружения панели ONREZA
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL.includes('localhost') ? false : { rejectUnauthorized: false }
});

app.use(express.json());
app.use(cookieParser());
app.use(express.static('public'));

// --- Инициализация таблиц ---
async function initDB() {
  const client = await pool.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        username VARCHAR(100) UNIQUE NOT NULL,
        password_hash VARCHAR(255) NOT NULL,
        consent_given BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMP DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS surveys (
        id SERIAL PRIMARY KEY,
        user_id INTEGER REFERENCES users(id),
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
        user_id INTEGER REFERENCES users(id),
        day_date DATE NOT NULL,
        well_being INTEGER CHECK (well_being BETWEEN 1 AND 5),
        energy INTEGER CHECK (energy BETWEEN 1 AND 5),
        mood INTEGER CHECK (mood BETWEEN 1 AND 5),
        concentration INTEGER CHECK (concentration BETWEEN 1 AND 5),
        performance INTEGER CHECK (performance BETWEEN 1 AND 5),
        sleep_quality INTEGER CHECK (sleep_quality BETWEEN 1 AND 5),
        aromatherapy_sessions INTEGER DEFAULT 0,
        created_at TIMESTAMP DEFAULT NOW(),
        UNIQUE(user_id, day_date)
      );
    `);
    console.log("DB tables ready");
  } finally {
    client.release();
  }
}
initDB();

// --- Middleware Auth ---
const authenticateToken = (req, res, next) => {
  const token = req.cookies.token;
  if (!token) return res.status(401).json({ error: 'Не авторизован' });
  jwt.verify(token, process.env.JWT_SECRET || 'secret-dev', (err, user) => {
    if (err) return res.status(403).json({ error: 'Неверный токен' });
    req.user = user;
    next();
  });
};

// --- Регистрация (с проверкой согласия) ---
app.post('/api/register', async (req, res) => {
  const { username, password, consent } = req.body;
  if (!consent) return res.status(400).json({ error: 'Необходимо согласие на обработку ПДн (152-ФЗ)' });

  try {
    const hash = await bcrypt.hash(password, 10);
    const result = await pool.query(
      'INSERT INTO users (username, password_hash, consent_given) VALUES ($1, $2, true) RETURNING id, username',
      [username, hash]
    );
    res.json({ success: true, user: result.rows[0] });
  } catch (err) {
    if (err.code === '23505') res.status(400).json({ error: 'Пользователь уже существует' });
    else res.status(500).json({ error: 'Ошибка сервера' });
  }
});

// --- Вход ---
app.post('/api/login', async (req, res) => {
  const { username, password } = req.body;
  const result = await pool.query('SELECT * FROM users WHERE username = $1', [username]);
  if (result.rows.length === 0) return res.status(401).json({ error: 'Неверный логин или пароль' });
  
  const user = result.rows[0];
  const valid = await bcrypt.compare(password, user.password_hash);
  if (!valid) return res.status(401).json({ error: 'Неверный логин или пароль' });

  const token = jwt.sign({ id: user.id, username: user.username }, process.env.JWT_SECRET || 'secret-dev', { expiresIn: '7d' });
  res.cookie('token', token, { httpOnly: true, secure: true, sameSite: 'strict' });
  res.json({ success: true });
});

// --- Сохранение анкеты (До/После) ---
app.post('/api/survey', authenticateToken, async (req, res) => {
  const { type, energy, mood, concentration, performance, anxiety, sleep_quality } = req.body;
  if (!['before', 'after'].includes(type)) return res.status(400).json({ error: 'Неверный тип' });

  await pool.query(
    `INSERT INTO surveys (user_id, type, energy, mood, concentration, performance, anxiety, sleep_quality)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [req.user.id, type, energy, mood, concentration, performance, anxiety, sleep_quality]
  );
  res.json({ success: true });
});

// --- Сохранение записи дневника ---
app.post('/api/diary', authenticateToken, async (req, res) => {
  const { well_being, energy, mood, concentration, performance, sleep_quality, aromatherapy_sessions } = req.body;
  const today = new Date().toISOString().split('T')[0];

  try {
    await pool.query(
      `INSERT INTO diary_entries (user_id, day_date, well_being, energy, mood, concentration, performance, sleep_quality, aromatherapy_sessions)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       ON CONFLICT (user_id, day_date) 
       DO UPDATE SET well_being = $3, energy = $4, mood = $5, concentration = $6, performance = $7, sleep_quality = $8, aromatherapy_sessions = $9`,
      [req.user.id, today, well_being, energy, mood, concentration, performance, sleep_quality, aromatherapy_sessions]
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Ошибка сохранения' });
  }
});

// --- Получение статистики ---
app.get('/api/stats', authenticateToken, async (req, res) => {
  const surveys = await pool.query('SELECT * FROM surveys WHERE user_id = $1 ORDER BY created_at', [req.user.id]);
  const diary = await pool.query('SELECT * FROM diary_entries WHERE user_id = $1 ORDER BY day_date', [req.user.id]);
  res.json({ surveys: surveys.rows, diary: diary.rows });
});

app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Server running on port ${PORT}`);
});