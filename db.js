const { Pool } = require('pg');

const connectionString = process.env.DATABASE_URL || '';
const isLocal = !connectionString || /localhost|127\.0\.0\.1/.test(connectionString);

const pool = new Pool({
  connectionString: connectionString || undefined,
  ssl: isLocal ? undefined : { rejectUnauthorized: false },
  max: 4,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 15000,
});

const DEFAULT_SERVICES = [
  {
    title: 'تطبيق موبايل',
    description: 'تطبيق أندرويد و/أو آيفون من الصفر: تسجيل دخول، شاشات، إشعارات، وقاعدة بيانات. بيتبني بفلاتر أو React Native وبيتسلم كملف APK جاهز للتركيب.',
    price_from: 3000,
    delivery: 'من ٢ لـ ٤ أسابيع',
    sort: 10,
  },
  {
    title: 'موقع إلكتروني',
    description: 'موقع أو صفحة تعريفية أو متجر صغير، سريع وبيشتغل على الموبايل، وبيطلع على لينك واحد تقدر تحطه في البايو.',
    price_from: 1500,
    delivery: 'من ٥ لـ ١٠ أيام',
    sort: 20,
  },
  {
    title: 'بوت واتساب',
    description: 'بوت بيرد على رسايل العملاء تلقائي، بيجاوب على الأسعار والمواعيد، وبيحوّل الأوردرات لصاحب الشغل.',
    price_from: 1200,
    delivery: 'من ٣ لـ ٧ أيام',
    sort: 30,
  },
  {
    title: 'تعديل على برنامج موجود',
    description: 'عندك برنامج أو موقع شغال وعايز تضيف ميزة، تصلح مشكلة، أو تغيّر الشكل؟ ابعت الملفات أو لينك الكود وأنا أشتغل عليه.',
    price_from: 500,
    delivery: 'من ٢ لـ ٥ أيام',
    sort: 40,
  },
  {
    title: 'أداة أوتوماتيك مخصصة',
    description: 'سكربت بيخلص شغل متكرر: تجميع بيانات، تقارير، رفع ملفات، ربط بين تطبيقين، أو أي حاجة بتاخد منك وقت كل يوم.',
    price_from: 700,
    delivery: 'من ٢ لـ ٦ أيام',
    sort: 50,
  },
];

async function init() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      name TEXT,
      is_owner BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS services (
      id SERIAL PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      price_from INTEGER NOT NULL DEFAULT 0,
      currency TEXT NOT NULL DEFAULT 'ج.م',
      delivery TEXT NOT NULL DEFAULT '',
      active BOOLEAN NOT NULL DEFAULT TRUE,
      sort INTEGER NOT NULL DEFAULT 100,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS orders (
      id SERIAL PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      service_id INTEGER REFERENCES services(id) ON DELETE SET NULL,
      service_title TEXT NOT NULL,
      details TEXT NOT NULL,
      budget TEXT,
      deadline TEXT,
      contact_name TEXT NOT NULL,
      contact_phone TEXT NOT NULL,
      contact_email TEXT,
      status TEXT NOT NULL DEFAULT 'new',
      client_note TEXT,
      attachment_name TEXT,
      attachment_mime TEXT,
      attachment_data BYTEA,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS order_events (
      id SERIAL PRIMARY KEY,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      status TEXT NOT NULL,
      note TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `);
  await pool.query(`CREATE INDEX IF NOT EXISTS orders_status_idx ON orders (status);`);
  await pool.query(`CREATE INDEX IF NOT EXISTS orders_created_idx ON orders (created_at DESC);`);
  await pool.query(`CREATE INDEX IF NOT EXISTS order_events_order_idx ON order_events (order_id);`);

  const { rows } = await pool.query('SELECT count(*)::int AS c FROM services');
  if (rows[0].c === 0) {
    for (const s of DEFAULT_SERVICES) {
      await pool.query(
        'INSERT INTO services (title, description, price_from, delivery, sort) VALUES ($1,$2,$3,$4,$5)',
        [s.title, s.description, s.price_from, s.delivery, s.sort]
      );
    }
  }
}

module.exports = { pool, init };
