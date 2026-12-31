// Central config. Everything that Saad may want to change lives here or in env vars.
const CONFIG = {
  brand: process.env.BRAND_NAME || 'سطر',
  tagline: process.env.BRAND_TAGLINE || 'خدمات برمجة وتطبيقات',
  // Any account registered with this email becomes the owner automatically.
  ownerEmail: (process.env.OWNER_EMAIL || 'adminadmin200911@gmail.com').trim().toLowerCase(),
  // Orders are delivered to this WhatsApp number (digits only, with country code).
  whatsapp: String(process.env.WHATSAPP_NUMBER || '201041695235').replace(/\D/g, ''),
  maxUploadBytes: 5 * 1024 * 1024,
  maxUploadLabel: '5 ميجا',
  timezone: 'Africa/Cairo',
  currency: 'ج.م',
};

module.exports = CONFIG;
