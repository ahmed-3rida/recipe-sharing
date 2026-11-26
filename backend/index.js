// Recipe Sharing - Express server: serves the front end and the API from one address.
const path = require('path');
const express = require('express');
const db = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;

// ---------- Middleware ----------
app.use(express.json());

// Logger: prints the method and URL of every request
app.use((req, res, next) => {
  console.log(`${new Date().toISOString()}  ${req.method} ${req.url}`);
  next();
});

// Serve the front-end pages (user side + /admin)
app.use(express.static(path.join(__dirname, '..', 'frontend')));

// ---------- Helpers ----------
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// wraps async route handlers so any error becomes a 500 answer
const wrap = fn => (req, res) =>
  fn(req, res).catch(err => {
    console.error(err);
    res.status(500).json({ error: 'Server error: ' + err.message });
  });

const bad = (res, msg) => res.status(400).json({ error: msg });
const notFound = (res, what) => res.status(404).json({ error: what + ' not found' });
const isId = v => /^\d+$/.test(String(v));
const clean = v => (typeof v === 'string' ? v.trim() : v);

// recipe query: one row per recipe with category name and rating of the VISIBLE reviews
const RECIPE_SELECT = `
  SELECT r.id, r.category_id, c.name AS category_name, r.title, r.time_minutes, r.servings, r.image_url,
         ROUND(AVG(CASE WHEN rv.status = 'visible' THEN rv.rating END), 1) AS avg_rating,
         SUM(rv.status = 'visible') AS reviews_count
  FROM recipes r
  JOIN categories c ON c.id = r.category_id
  LEFT JOIN reviews rv ON rv.recipe_id = r.id`;

// ---------- Recipes ----------
// GET /recipes?q=&category=&max_time=&min_rating=&limit=
app.get('/recipes', wrap(async (req, res) => {
  const where = [];
  const params = [];
  if (req.query.q) { where.push('r.title LIKE ?'); params.push('%' + req.query.q + '%'); }
  if (req.query.category) { where.push('r.category_id = ?'); params.push(Number(req.query.category)); }
  if (req.query.max_time) { where.push('r.time_minutes <= ?'); params.push(Number(req.query.max_time)); }
  let sql = RECIPE_SELECT + (where.length ? ' WHERE ' + where.join(' AND ') : '') + ' GROUP BY r.id';
  if (req.query.min_rating) { sql += ' HAVING COALESCE(avg_rating, 0) >= ?'; params.push(Number(req.query.min_rating)); }
  sql += ' ORDER BY r.id DESC';
  if (req.query.limit && isId(req.query.limit)) sql += ' LIMIT ' + Number(req.query.limit);
  const [rows] = await db.query(sql, params);
  res.json(rows);
}));

app.get('/recipes/:id', wrap(async (req, res) => {
  const [rows] = await db.query(RECIPE_SELECT + ' WHERE r.id = ? GROUP BY r.id', [req.params.id]);
  if (!rows.length) return notFound(res, 'Recipe');
  res.json(rows[0]);
}));

// EXTRA: ingredients of one recipe with amounts
app.get('/recipes/:id/ingredients', wrap(async (req, res) => {
  const [rec] = await db.query('SELECT id FROM recipes WHERE id = ?', [req.params.id]);
  if (!rec.length) return notFound(res, 'Recipe');
  const [rows] = await db.query(
    `SELECT i.id AS ingredient_id, i.name, ri.amount
     FROM recipe_ingredients ri JOIN ingredients i ON i.id = ri.ingredient_id
     WHERE ri.recipe_id = ? ORDER BY i.name`, [req.params.id]);
  res.json(rows);
}));

// validates a recipe body, returns an error text or null
function checkRecipe(b) {
  if (!clean(b.title)) return 'Title is required';
  if (String(b.title).length > 150) return 'Title is too long (max 150 characters)';
  if (!isId(b.category_id)) return 'Category is required';
  if (!isId(b.time_minutes) || Number(b.time_minutes) < 1) return 'Cooking time must be a number of minutes (1 or more)';
  if (!isId(b.servings) || Number(b.servings) < 1) return 'Servings must be a number (1 or more)';
  if (b.ingredients !== undefined) {
    if (!Array.isArray(b.ingredients)) return 'Ingredients must be a list';
    for (const i of b.ingredients) {
      if (!isId(i.ingredient_id)) return 'Each ingredient needs an ingredient_id';
      if (!clean(i.amount)) return 'Each selected ingredient needs an amount';
    }
  }
  return null;
}

// saves the many-to-many rows of a recipe (replaces the old ones)
async function saveIngredients(conn, recipeId, list) {
  await conn.query('DELETE FROM recipe_ingredients WHERE recipe_id = ?', [recipeId]);
  for (const i of list) {
    await conn.query('INSERT INTO recipe_ingredients (recipe_id, ingredient_id, amount) VALUES (?, ?, ?)',
      [recipeId, i.ingredient_id, clean(i.amount)]);
  }
}

async function categoryExists(id) {
  const [r] = await db.query('SELECT id FROM categories WHERE id = ?', [id]);
  return r.length > 0;
}

app.post('/recipes', wrap(async (req, res) => {
  const b = req.body || {};
  const err = checkRecipe(b);
  if (err) return bad(res, err);
  if (!(await categoryExists(b.category_id))) return bad(res, 'Category does not exist');
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    const [r] = await conn.query(
      'INSERT INTO recipes (category_id, title, time_minutes, servings, image_url) VALUES (?, ?, ?, ?, ?)',
      [b.category_id, clean(b.title), b.time_minutes, b.servings, clean(b.image_url) || 'images/placeholder.svg']);
    if (b.ingredients) await saveIngredients(conn, r.insertId, b.ingredients);
    await conn.commit();
    res.status(201).json({ id: r.insertId, message: 'Recipe added' });
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
}));

app.put('/recipes/:id', wrap(async (req, res) => {
  const b = req.body || {};
  const err = checkRecipe(b);
  if (err) return bad(res, err);
  if (!(await categoryExists(b.category_id))) return bad(res, 'Category does not exist');
  const [exists] = await db.query('SELECT id FROM recipes WHERE id = ?', [req.params.id]);
  if (!exists.length) return notFound(res, 'Recipe');
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    await conn.query(
      'UPDATE recipes SET category_id = ?, title = ?, time_minutes = ?, servings = ?, image_url = ? WHERE id = ?',
      [b.category_id, clean(b.title), b.time_minutes, b.servings, clean(b.image_url) || 'images/placeholder.svg', req.params.id]);
    if (b.ingredients) await saveIngredients(conn, req.params.id, b.ingredients);
    await conn.commit();
    res.json({ id: Number(req.params.id), message: 'Recipe updated' });
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
}));

app.delete('/recipes/:id', wrap(async (req, res) => {
  // reviews and recipe_ingredients are deleted automatically (ON DELETE CASCADE)
  const [r] = await db.query('DELETE FROM recipes WHERE id = ?', [req.params.id]);
  if (!r.affectedRows) return notFound(res, 'Recipe');
  res.json({ message: 'Recipe deleted' });
}));

// ---------- Ingredients (list used by the admin "add ingredients" feature) ----------
app.get('/ingredients', wrap(async (req, res) => {
  const [rows] = await db.query('SELECT id, name FROM ingredients ORDER BY name');
  res.json(rows);
}));

app.post('/ingredients', wrap(async (req, res) => {
  const name = clean((req.body || {}).name);
  if (!name) return bad(res, 'Ingredient name is required');
  const [dup] = await db.query('SELECT id FROM ingredients WHERE name = ?', [name]);
  if (dup.length) return bad(res, 'This ingredient already exists');
  const [r] = await db.query('INSERT INTO ingredients (name) VALUES (?)', [name]);
  res.status(201).json({ id: r.insertId, name, message: 'Ingredient added' });
}));

// ---------- Reviews ----------
// GET /reviews?search=&status=&recipe_id=
app.get('/reviews', wrap(async (req, res) => {
  const where = [];
  const params = [];
  if (req.query.search) {
    where.push('(rv.email LIKE ? OR rv.name LIKE ? OR rv.comment LIKE ? OR r.title LIKE ?)');
    const s = '%' + req.query.search + '%';
    params.push(s, s, s, s);
  }
  if (req.query.status) { where.push('rv.status = ?'); params.push(req.query.status); }
  if (req.query.recipe_id) { where.push('rv.recipe_id = ?'); params.push(Number(req.query.recipe_id)); }
  let sql = `SELECT rv.id, rv.recipe_id, r.title AS recipe_title, rv.name, rv.email, rv.rating, rv.comment, rv.status
             FROM reviews rv JOIN recipes r ON r.id = rv.recipe_id`;
  if (where.length) sql += ' WHERE ' + where.join(' AND ');
  sql += ' ORDER BY rv.id DESC';
  if (req.query.limit && isId(req.query.limit)) sql += ' LIMIT ' + Number(req.query.limit);
  const [rows] = await db.query(sql, params);
  res.json(rows);
}));

app.get('/reviews/:id', wrap(async (req, res) => {
  const [rows] = await db.query(
    `SELECT rv.id, rv.recipe_id, r.title AS recipe_title, rv.name, rv.email, rv.rating, rv.comment, rv.status
     FROM reviews rv JOIN recipes r ON r.id = rv.recipe_id WHERE rv.id = ?`, [req.params.id]);
  if (!rows.length) return notFound(res, 'Review');
  res.json(rows[0]);
}));

app.post('/reviews', wrap(async (req, res) => {
  const b = req.body || {};
  if (!clean(b.name)) return bad(res, 'Name is required');
  if (!clean(b.email) || !EMAIL_RE.test(clean(b.email))) return bad(res, 'A valid email is required');
  if (!isId(b.recipe_id)) return bad(res, 'Recipe is required');
  const rating = Number(b.rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return bad(res, 'Rating must be a whole number from 1 to 5');
  if (!clean(b.comment) || clean(b.comment).length < 10) return bad(res, 'Comment must be at least 10 characters');
  const [rec] = await db.query('SELECT id FROM recipes WHERE id = ?', [b.recipe_id]);
  if (!rec.length) return bad(res, 'Recipe does not exist');
  const [r] = await db.query(
    "INSERT INTO reviews (recipe_id, name, email, rating, comment, status) VALUES (?, ?, ?, ?, ?, 'visible')",
    [b.recipe_id, clean(b.name), clean(b.email), rating, clean(b.comment)]);
  res.status(201).json({ id: r.insertId, message: 'Review saved' });
}));

app.patch('/reviews/:id/status', wrap(async (req, res) => {
  const status = (req.body || {}).status;
  if (!['visible', 'hidden'].includes(status)) return bad(res, 'Status must be visible or hidden');
  const [r] = await db.query('UPDATE reviews SET status = ? WHERE id = ?', [status, req.params.id]);
  if (!r.affectedRows) return notFound(res, 'Review');
  res.json({ id: Number(req.params.id), status, message: 'Status updated' });
}));

app.delete('/reviews/:id', wrap(async (req, res) => {
  const [r] = await db.query('DELETE FROM reviews WHERE id = ?', [req.params.id]);
  if (!r.affectedRows) return notFound(res, 'Review');
  res.json({ message: 'Review deleted' });
}));

// ---------- Categories ----------
app.get('/categories', wrap(async (req, res) => {
  const [rows] = await db.query(
    `SELECT c.id, c.name, COUNT(r.id) AS recipes_count
     FROM categories c LEFT JOIN recipes r ON r.category_id = c.id
     GROUP BY c.id ORDER BY c.name`);
  res.json(rows);
}));

app.post('/categories', wrap(async (req, res) => {
  const name = clean((req.body || {}).name);
  if (!name) return bad(res, 'Category name is required');
  if (name.length > 80) return bad(res, 'Category name is too long');
  const [dup] = await db.query('SELECT id FROM categories WHERE name = ?', [name]);
  if (dup.length) return bad(res, 'This category already exists');
  const [r] = await db.query('INSERT INTO categories (name) VALUES (?)', [name]);
  res.status(201).json({ id: r.insertId, message: 'Category added' });
}));

app.put('/categories/:id', wrap(async (req, res) => {
  const name = clean((req.body || {}).name);
  if (!name) return bad(res, 'Category name is required');
  const [dup] = await db.query('SELECT id FROM categories WHERE name = ? AND id <> ?', [name, req.params.id]);
  if (dup.length) return bad(res, 'This category already exists');
  const [r] = await db.query('UPDATE categories SET name = ? WHERE id = ?', [name, req.params.id]);
  if (!r.affectedRows) return notFound(res, 'Category');
  res.json({ id: Number(req.params.id), message: 'Category updated' });
}));

app.delete('/categories/:id', wrap(async (req, res) => {
  const [used] = await db.query('SELECT COUNT(*) AS n FROM recipes WHERE category_id = ?', [req.params.id]);
  if (used[0].n > 0) return bad(res, 'Cannot delete: this category still has ' + used[0].n + ' recipe(s)');
  const [r] = await db.query('DELETE FROM categories WHERE id = ?', [req.params.id]);
  if (!r.affectedRows) return notFound(res, 'Category');
  res.json({ message: 'Category deleted' });
}));

// ---------- Messages (contact form) ----------
app.get('/messages', wrap(async (req, res) => {
  const [rows] = await db.query('SELECT id, name, email, message, is_read, created_at FROM messages ORDER BY id DESC');
  res.json(rows);
}));

app.post('/messages', wrap(async (req, res) => {
  const b = req.body || {};
  if (!clean(b.name)) return bad(res, 'Name is required');
  if (!clean(b.email) || !EMAIL_RE.test(clean(b.email))) return bad(res, 'A valid email is required');
  if (!clean(b.message) || clean(b.message).length < 10) return bad(res, 'Message must be at least 10 characters');
  const [r] = await db.query('INSERT INTO messages (name, email, message) VALUES (?, ?, ?)',
    [clean(b.name), clean(b.email), clean(b.message)]);
  res.status(201).json({ id: r.insertId, message: 'Message sent' });
}));

app.patch('/messages/:id', wrap(async (req, res) => {
  const isRead = (req.body && req.body.is_read === false) ? 0 : 1;
  const [r] = await db.query('UPDATE messages SET is_read = ? WHERE id = ?', [isRead, req.params.id]);
  if (!r.affectedRows) return notFound(res, 'Message');
  res.json({ id: Number(req.params.id), is_read: isRead, message: 'Message updated' });
}));

app.delete('/messages/:id', wrap(async (req, res) => {
  const [r] = await db.query('DELETE FROM messages WHERE id = ?', [req.params.id]);
  if (!r.affectedRows) return notFound(res, 'Message');
  res.json({ message: 'Message deleted' });
}));

// ---------- Statistics (COUNT, SUM, AVG in SQL) ----------
app.get('/stats', wrap(async (req, res) => {
  const [[s]] = await db.query(
    `SELECT
       (SELECT COUNT(*) FROM recipes) AS recipes,
       (SELECT COUNT(*) FROM categories) AS categories,
       (SELECT COUNT(*) FROM reviews) AS reviews,
       (SELECT COALESCE(SUM(status = 'visible'), 0) FROM reviews) AS visible_reviews,
       (SELECT COALESCE(ROUND(AVG(rating), 1), 0) FROM reviews) AS average_rating,
       (SELECT COALESCE(SUM(is_read = 0), 0) FROM messages) AS unread_messages`);
  res.json({
    recipes: Number(s.recipes),
    categories: Number(s.categories),
    reviews: Number(s.reviews),
    visible_reviews: Number(s.visible_reviews),
    average_rating: Number(s.average_rating),
    unread_messages: Number(s.unread_messages)
  });
}));

// ---------- Unknown routes ----------
app.use((req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

// Error handler: bad JSON body -> 400 instead of a crash page
app.use((err, req, res, next) => {
  if (err && err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON body' });
  console.error(err);
  res.status(500).json({ error: 'Server error' });
});

app.listen(PORT, () => {
  console.log(`Recipe Sharing is running on http://localhost:${PORT}`);
});
