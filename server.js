const path = require('path');
const crypto = require('crypto');
const express = require('express');
const multer = require('multer');
const bcrypt = require('bcryptjs');
const cookieSession = require('cookie-session');

const CONFIG = require('./config');
const db = require('./db');
const v = require('./views');

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(express.urlencoded({ extended: false, limit: '1mb' }));
app.use(cookieSession({
  name: 'satr_sid',
  keys: [process.env.SESSION_SECRET || 'satr-dev-only-secret-change-me'],
  maxAge: 1000 * 60 * 60 * 24 * 30,
  httpOnly: true,
  sameSite: 'lax',
  secure: false,
}));
app.use(express.static(path.join(__dirname, 'public'), { maxAge: '1h' }));

const ALLOWED_EXT = /\.(pdf|png|jpe?g|webp|gif|zip|rar|7z|txt|csv|docx?|xlsx?|pptx?|json|js|py|html|css|fig|sketch|psd)$/i;
const ALLOWED_MIME = new Set([
  'application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'image/gif',
  'application/zip', 'application/x-zip-compressed', 'application/x-rar-compressed',
  'application/vnd.rar', 'application/x-7z-compressed', 'text/plain', 'text/csv',
  'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/json', 'application/octet-stream',
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: CONFIG.maxUploadBytes, files: 1 },
  fileFilter: (req, file, cb) => {
    const okMime = ALLOWED_MIME.has(file.mimetype);
    const okExt = ALLOWED_EXT.test(file.originalname || '');
    if (okMime || okExt) return cb(null, true);
    const err = new Error('نوع الملف مش مدعوم. المسموح: PDF، صور، ZIP، مستندات، أو ملفات نصية.');
    err.code = 'BAD_TYPE';
    return cb(err);
  },
});

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// ---------- helpers ----------
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function newCode() {
  const bytes = crypto.randomBytes(6);
  let s = '';
  for (let i = 0; i < 6; i++) s += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  return 'SRV-' + s;
}

const ORDER_COLS = `id, code, user_id, service_id, service_title, details, budget, deadline,
  contact_name, contact_phone, contact_email, status, client_note, attachment_name,
  (attachment_data IS NOT NULL) AS has_attachment, created_at, updated_at`;

function normPhone(p) {
  return String(p || '').replace(/[^\d+]/g, '').slice(0, 20);
}

function isEmail(s) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(s || ''));
}

async function logEvent(client, orderId, status, note) {
  await client.query(
    'INSERT INTO order_events (order_id, status, note) VALUES ($1,$2,$3)',
    [orderId, status, note || null]
  );
}

async function getOrderByCode(code) {
  const { rows } = await db.pool.query(
    `SELECT ${ORDER_COLS} FROM orders WHERE upper(code) = upper($1)`,
    [String(code || '').trim()]
  );
  return rows[0] || null;
}

// ---------- middleware ----------
app.use(wrap(async (req, res, next) => {
  req.user = null;
  if (req.session && req.session.userId) {
    const { rows } = await db.pool.query(
      'SELECT id, email, name, is_owner FROM users WHERE id = $1', [req.session.userId]
    );
    if (rows[0]) req.user = rows[0];
    else req.session = null;
  }
  next();
}));

function requireLogin(req, res, next) {
  if (!req.user) return res.status(401).send(v.errorPage({ code: 401, message: 'لازم تسجل دخول الأول', user: null }));
  next();
}
function requireOwner(req, res, next) {
  if (!req.user) return res.status(401).send(v.errorPage({ code: 401, message: 'لازم تسجل دخول الأول', user: null }));
  if (!req.user.is_owner) {
    return res.status(403).send(v.errorPage({
      code: 403,
      message: 'الصفحة دي للمالك بس',
      user: req.user,
    }));
  }
  next();
}

// ---------- public routes ----------
app.get('/healthz', (req, res) => res.json({ ok: true }));

app.get('/', wrap(async (req, res) => {
  const { rows } = await db.pool.query(
    'SELECT id, title, description, price_from, delivery FROM services WHERE active = TRUE ORDER BY sort, id'
  );
  res.send(v.homePage({ services: rows, user: req.user }));
}));

app.get('/order', wrap(async (req, res) => {
  const { rows } = await db.pool.query(
    'SELECT id, title, price_from, delivery FROM services WHERE active = TRUE ORDER BY sort, id'
  );
  res.send(v.orderPage({
    services: rows, user: req.user, preselect: req.query.service || '', error: null,
  }));
}));

app.post('/order', (req, res, next) => {
  upload.single('attachment')(req, res, (err) => {
    if (err) {
      const msg = err.code === 'LIMIT_FILE_SIZE'
        ? 'الملف أكبر من ' + CONFIG.maxUploadLabel + '. ابعته على واتساب بعد إرسال الطلب.'
        : (err.message || 'مشكلة في رفع الملف.');
      return db.pool.query('SELECT id, title, price_from, delivery FROM services WHERE active = TRUE ORDER BY sort, id')
        .then(({ rows }) => res.status(400).send(v.orderPage({
          services: rows, user: req.user, error: msg, preselect: req.body.service_id || '', form: req.body,
        })))
        .catch(next);
    }
    next();
  });
}, wrap(async (req, res) => {
  const b = req.body || {};
  const errors = [];
  const details = String(b.details || '').trim();
  const name = String(b.contact_name || '').trim();
  const phone = normPhone(b.contact_phone);
  const email = String(b.contact_email || '').trim().toLowerCase();

  if (!b.service_id) errors.push('اختار الخدمة.');
  if (details.length < 15) errors.push('اكتب تفاصيل المشروع (١٥ حرف على الأقل).');
  if (name.length < 2) errors.push('اكتب اسمك.');
  if (phone.replace(/\D/g, '').length < 8) errors.push('رقم الموبايل مش مظبوط.');
  if (email && !isEmail(email)) errors.push('الإيميل مش مظبوط.');

  let service = null;
  if (b.service_id && b.service_id !== 'other') {
    const { rows } = await db.pool.query('SELECT id, title FROM services WHERE id = $1', [b.service_id]);
    service = rows[0] || null;
    if (!service) errors.push('الخدمة المختارة مش موجودة.');
  }
  if (errors.length) {
    const { rows } = await db.pool.query('SELECT id, title, price_from, delivery FROM services WHERE active = TRUE ORDER BY sort, id');
    return res.status(400).send(v.orderPage({
      services: rows, user: req.user, error: errors.join(' '), preselect: b.service_id || '', form: b,
    }));
  }

  const serviceTitle = service ? service.title : 'خدمة مخصصة (مش من القائمة)';
  const file = req.file || null;
  let order = null;
  for (let attempt = 0; attempt < 5 && !order; attempt++) {
    const code = newCode();
    try {
      const { rows } = await db.pool.query(
        `INSERT INTO orders (code, user_id, service_id, service_title, details, budget, deadline,
           contact_name, contact_phone, contact_email, status, attachment_name, attachment_mime, attachment_data)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'new',$11,$12,$13) RETURNING ${ORDER_COLS}`,
        [
          code, req.user ? req.user.id : null, service ? service.id : null, serviceTitle,
          details, String(b.budget || '').trim() || null, String(b.deadline || '').trim() || null,
          name, phone, email || null,
          file ? file.originalname : null, file ? file.mimetype : null, file ? file.buffer : null,
        ]
      );
      order = rows[0];
    } catch (e) {
      if (e.code !== '23505') throw e;
    }
  }
  if (!order) throw new Error('تعذر توليد كود الطلب');

  await logEvent(db.pool, order.id, 'new', 'تم استلام الطلب');
  res.redirect(303, '/success/' + order.code);
}));

app.get('/success/:code', wrap(async (req, res) => {
  const order = await getOrderByCode(req.params.code);
  if (!order) return res.status(404).send(v.errorPage({ code: 404, message: 'الطلب مش موجود', user: req.user }));
  res.send(v.successPage({ order, user: req.user }));
}));

app.get('/track', (req, res) => {
  const code = String(req.query.code || '').trim();
  if (code) return res.redirect(302, '/track/' + encodeURIComponent(code));
  res.send(v.trackFormPage({ user: req.user, code: '' }));
});

app.get('/track/:code', wrap(async (req, res) => {
  const order = await getOrderByCode(req.params.code);
  if (!order) {
    return res.status(404).send(v.trackFormPage({
      user: req.user, code: req.params.code, error: 'مفيش طلب بالكود ده. راجع الكود وجرب تاني.',
    }));
  }
  const { rows: events } = await db.pool.query(
    'SELECT status, note, created_at FROM order_events WHERE order_id = $1 ORDER BY created_at ASC, id ASC',
    [order.id]
  );
  res.send(v.trackPage({ order, events, user: req.user }));
}));

// ---------- auth ----------
app.get('/login', (req, res) => {
  if (req.user) return res.redirect('/my');
  res.send(v.authPage({ mode: 'login', user: null, error: null }));
});

app.post('/login', wrap(async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  const { rows } = await db.pool.query('SELECT * FROM users WHERE email = $1', [email]);
  const user = rows[0];
  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).send(v.authPage({
      mode: 'login', user: null, error: 'الإيميل أو كلمة السر مش صح.', values: { email },
    }));
  }
  let isOwner = user.is_owner;
  if (email === CONFIG.ownerEmail && !isOwner) {
    await db.pool.query('UPDATE users SET is_owner = TRUE WHERE id = $1', [user.id]);
    isOwner = true;
  }
  req.session.userId = user.id;
  res.redirect(303, isOwner ? '/admin' : '/my');
}));

app.get('/signup', (req, res) => {
  if (req.user) return res.redirect('/my');
  res.send(v.authPage({ mode: 'signup', user: null, error: null }));
});

app.post('/signup', wrap(async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  const name = String(req.body.name || '').trim() || null;
  if (!isEmail(email)) {
    return res.status(400).send(v.authPage({ mode: 'signup', user: null, error: 'الإيميل مش مظبوط.', values: { email, name } }));
  }
  if (password.length < 6) {
    return res.status(400).send(v.authPage({ mode: 'signup', user: null, error: 'كلمة السر ٦ حروف على الأقل.', values: { email, name } }));
  }
  const isOwner = email === CONFIG.ownerEmail;
  try {
    const { rows } = await db.pool.query(
      'INSERT INTO users (email, password_hash, name, is_owner) VALUES ($1,$2,$3,$4) RETURNING id, is_owner',
      [email, bcrypt.hashSync(password, 10), name, isOwner]
    );
    req.session.userId = rows[0].id;
    res.redirect(303, rows[0].is_owner ? '/admin' : '/my');
  } catch (e) {
    if (e.code === '23505') {
      return res.status(409).send(v.authPage({ mode: 'signup', user: null, error: 'الإيميل ده مسجل قبل كده. جرب تسجل دخول.', values: { email, name } }));
    }
    throw e;
  }
}));

app.post('/logout', (req, res) => {
  req.session = null;
  res.redirect(303, '/');
});

// ---------- client area ----------
app.get('/my', requireLogin, wrap(async (req, res) => {
  const { rows } = await db.pool.query(
    `SELECT ${ORDER_COLS} FROM orders WHERE user_id = $1 ORDER BY created_at DESC LIMIT 100`,
    [req.user.id]
  );
  res.send(v.myOrdersPage({ orders: rows, user: req.user }));
}));

// ---------- owner area ----------
app.get('/admin', requireOwner, wrap(async (req, res) => {
  const status = v.STATUS_ORDER.includes(req.query.status) ? req.query.status : '';
  const q = String(req.query.q || '').trim();
  const params = [];
  const where = [];
  if (status) { params.push(status); where.push('status = $' + params.length); }
  if (q) {
    params.push('%' + q + '%');
    where.push('(code ILIKE $' + params.length + ' OR contact_name ILIKE $' + params.length +
      ' OR contact_phone ILIKE $' + params.length + ' OR service_title ILIKE $' + params.length + ')');
  }
  const { rows } = await db.pool.query(
    `SELECT ${ORDER_COLS} FROM orders ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
     ORDER BY created_at DESC LIMIT 200`, params
  );
  const { rows: countRows } = await db.pool.query('SELECT status, count(*)::int AS n FROM orders GROUP BY status');
  const counts = {};
  for (const r of countRows) counts[r.status] = r.n;
  res.send(v.adminOrdersPage({ orders: rows, counts, user: req.user, filters: { status, q } }));
}));

app.get('/admin/order/:id', requireOwner, wrap(async (req, res) => {
  const { rows } = await db.pool.query(
    `SELECT ${ORDER_COLS}, (SELECT email FROM users u WHERE u.id = orders.user_id) AS user_email
     FROM orders WHERE id = $1`, [req.params.id]
  );
  const order = rows[0];
  if (!order) return res.status(404).send(v.errorPage({ code: 404, message: 'الطلب مش موجود', user: req.user }));
  const { rows: events } = await db.pool.query(
    'SELECT status, note, created_at FROM order_events WHERE order_id = $1 ORDER BY created_at ASC, id ASC',
    [order.id]
  );
  res.send(v.adminOrderPage({ order, events, user: req.user, saved: req.query.saved === '1' }));
}));

app.post('/admin/order/:id/update', requireOwner, wrap(async (req, res) => {
  const status = String(req.body.status || '');
  if (!v.STATUS_ORDER.includes(status)) {
    return res.status(400).send(v.errorPage({ code: 400, message: 'حالة غير معروفة', user: req.user }));
  }
  const note = String(req.body.client_note || '').trim() || null;
  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      `UPDATE orders SET status = $1, client_note = $2, updated_at = now() WHERE id = $3
       RETURNING id, status`, [status, note, req.params.id]
    );
    if (!rows[0]) {
      await client.query('ROLLBACK');
      return res.status(404).send(v.errorPage({ code: 404, message: 'الطلب مش موجود', user: req.user }));
    }
    await logEvent(client, req.params.id, status, note);
    await client.query('COMMIT');
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
  res.redirect(303, '/admin/order/' + req.params.id + '?saved=1');
}));

app.get('/admin/order/:id/attachment', requireOwner, wrap(async (req, res) => {
  const { rows } = await db.pool.query(
    'SELECT attachment_name, attachment_mime, attachment_data FROM orders WHERE id = $1', [req.params.id]
  );
  const o = rows[0];
  if (!o || !o.attachment_data) return res.status(404).send('مفيش مرفق على الطلب ده');
  const name = o.attachment_name || 'attachment';
  res.setHeader('Content-Type', o.attachment_mime || 'application/octet-stream');
  res.setHeader('Content-Disposition', "attachment; filename*=UTF-8''" + encodeURIComponent(name));
  res.send(o.attachment_data);
}));

app.get('/admin/services', requireOwner, wrap(async (req, res) => {
  const { rows } = await db.pool.query(
    'SELECT id, title, description, price_from, delivery, active, sort FROM services ORDER BY sort, id'
  );
  res.send(v.adminServicesPage({ services: rows, user: req.user, saved: req.query.saved === '1' }));
}));

app.post('/admin/services/:id', requireOwner, wrap(async (req, res) => {
  const b = req.body || {};
  const title = String(b.title || '').trim();
  if (!title) return res.status(400).send(v.errorPage({ code: 400, message: 'اسم الخدمة مطلوب', user: req.user }));
  await db.pool.query(
    `UPDATE services SET title = $1, description = $2, price_from = $3, delivery = $4,
       active = $5, sort = $6 WHERE id = $7`,
    [
      title,
      String(b.description || '').trim(),
      Math.max(0, parseInt(b.price_from, 10) || 0),
      String(b.delivery || '').trim(),
      b.active === '1',
      parseInt(b.sort, 10) || 100,
      req.params.id,
    ]
  );
  res.redirect(303, '/admin/services?saved=1');
}));

app.post('/admin/services', requireOwner, wrap(async (req, res) => {
  const b = req.body || {};
  const title = String(b.title || '').trim();
  if (!title) return res.status(400).send(v.errorPage({ code: 400, message: 'اسم الخدمة مطلوب', user: req.user }));
  await db.pool.query(
    'INSERT INTO services (title, description, price_from, delivery, sort, active) VALUES ($1,$2,$3,$4,$5,TRUE)',
    [
      title,
      String(b.description || '').trim(),
      Math.max(0, parseInt(b.price_from, 10) || 0),
      String(b.delivery || '').trim(),
      parseInt(b.sort, 10) || 100,
    ]
  );
  res.redirect(303, '/admin/services?saved=1');
}));

// ---------- errors ----------
app.use((req, res) => {
  res.status(404).send(v.errorPage({ code: 404, message: 'الصفحة مش موجودة', user: req.user }));
});

app.use((err, req, res, next) => {
  console.error('ERROR', err && err.stack ? err.stack : err);
  if (res.headersSent) return next(err);
  res.status(500).send(v.errorPage({ code: 500, message: 'حصلت مشكلة عندنا، جرب تاني', user: req.user || null }));
});

const PORT = process.env.PORT || 3000;
db.init()
  .then(() => {
    app.listen(PORT, () => console.log('Satr store listening on ' + PORT));
  })
  .catch((e) => {
    console.error('DB init failed', e);
    process.exit(1);
  });
