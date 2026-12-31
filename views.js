const CONFIG = require('./config');

const STATUS = {
  new: { label: 'جديد', cls: 'st-new' },
  in_progress: { label: 'شغال عليه', cls: 'st-progress' },
  delivered: { label: 'تم التسليم', cls: 'st-done' },
  cancelled: { label: 'ملغي', cls: 'st-cancel' },
};
const STATUS_ORDER = ['new', 'in_progress', 'delivered', 'cancelled'];

function esc(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

function fmtMoney(n) {
  const num = Number(n || 0);
  return num.toLocaleString('en-US') + ' ' + CONFIG.currency;
}

function fmtDate(d) {
  if (!d) return '';
  return new Intl.DateTimeFormat('ar-EG-u-nu-latn', {
    dateStyle: 'medium', timeStyle: 'short', timeZone: CONFIG.timezone,
  }).format(new Date(d));
}

function statusBadge(status) {
  const s = STATUS[status] || STATUS.new;
  return '<span class="badge ' + s.cls + '">' + esc(s.label) + '</span>';
}

function waLink(text) {
  return 'https://wa.me/' + CONFIG.whatsapp + '?text=' + encodeURIComponent(text);
}

function orderMessage(order) {
  const lines = [
    'طلب جديد من ' + CONFIG.brand,
    'كود الطلب: ' + order.code,
    'الخدمة: ' + order.service_title,
    'الاسم: ' + order.contact_name,
    'الموبايل: ' + order.contact_phone,
  ];
  if (order.contact_email) lines.push('الإيميل: ' + order.contact_email);
  if (order.budget) lines.push('الميزانية: ' + order.budget);
  if (order.deadline) lines.push('الميعاد المطلوب: ' + order.deadline);
  if (order.attachment_name) lines.push('مرفق: ' + order.attachment_name);
  lines.push('', 'تفاصيل المشروع:', order.details);
  return lines.join('\n');
}

function layout(opts) {
  const user = opts.user;
  const title = opts.title ? opts.title + ' | ' + CONFIG.brand : CONFIG.brand + ' — ' + CONFIG.tagline;
  const navRight = user
    ? '<a href="/my">طلباتي</a>' +
      (user.is_owner ? '<a href="/admin" class="nav-owner">لوحة التحكم</a>' : '') +
      '<form method="post" action="/logout" class="inline"><button class="linklike" type="submit">خروج</button></form>'
    : '<a href="/login">دخول</a><a href="/signup" class="nav-cta">حساب جديد</a>';
  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(CONFIG.brand)} — ${esc(CONFIG.tagline)}. اطلب تطبيق أو موقع أو بوت واتساب وتابع طلبك بكود.">
<meta name="theme-color" content="#070b12">
<link rel="icon" href="data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#0b1220"/><path d="M24 20 14 32l10 12M40 20l10 12-10 12" fill="none" stroke="#38bdf8" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>')}">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800&family=JetBrains+Mono:wght@500;700&display=swap" rel="stylesheet">
<link rel="manifest" href="/manifest.webmanifest">
<link rel="apple-touch-icon" href="/icon-192.png">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="XO">
<link rel="stylesheet" href="/styles.css">
</head>
<body>
<header class="site-head">
  <div class="wrap head-inner">
    <a class="brand" href="/">
      <span class="brand-mark">XO</span>
      <span class="brand-text"><strong>${esc(CONFIG.brand)}</strong><small>${esc(CONFIG.tagline)}</small></span>
    </a>
    <nav class="site-nav">${navRight}</nav>
  </div>
</header>
<main>
${opts.body}
</main>
<footer class="site-foot">
  <div class="wrap foot-inner">
    <div>
      <div class="foot-brand">${esc(CONFIG.brand)}</div>
      <p class="muted">${esc(CONFIG.tagline)} — اطلب، وتابع طلبك بكود في أي وقت.</p>
    </div>
    <div class="foot-links">
      <a href="/track">تتبع طلب</a>
      <a href="/order">اطلب شغل</a>
      <a href="${esc(waLink('مرحبًا، عندي سؤال عن ' + CONFIG.brand))}" target="_blank" rel="noopener">واتساب</a>
    </div>
  </div>
  <div class="wrap muted small">© ${new Date().getFullYear()} ${esc(CONFIG.brand)}. كل الحقوق محفوظة.</div>
</footer>
<script src="/app.js" defer></script>
</body>
</html>`;
}

function serviceCard(s) {
  return `<article class="card service">
    <h3>${esc(s.title)}</h3>
    <p class="service-desc">${esc(s.description)}</p>
    <div class="service-meta">
      <span class="price">يبدأ من ${esc(fmtMoney(s.price_from))}</span>
      ${s.delivery ? '<span class="delivery">⏱ ' + esc(s.delivery) + '</span>' : ''}
    </div>
    <a class="btn btn-ghost" href="/order?service=${s.id}">اطلب الخدمة</a>
  </article>`;
}

function homePage({ services, user }) {
  const cards = services.length
    ? services.map(serviceCard).join('')
    : '<p class="muted">مفيش خدمات مضافة دلوقتي.</p>';
  const body = `
<section class="hero">
  <div class="wrap hero-inner">
    <div class="hero-copy">
      <span class="eyebrow">متجر برمجة</span>
      <h1>برمجة بتتنفذ صح،<br>من أول كود.</h1>
      <p class="lead">تطبيقات موبايل، مواقع، بوتات واتساب، وأدوات بتوفر وقتك. اختار الخدمة، ابعت تفاصيل مشروعك، وكل طلب بياخد كود تتابع بيه الشغل خطوة بخطوة.</p>
      <div class="hero-actions">
        <a class="btn btn-primary" href="/order">اطلب شغلك دلوقتي</a>
        <a class="btn btn-ghost" href="#services">شوف الخدمات</a>
      </div>
      <ul class="hero-points">
        <li>سعر واضح من الأول</li>
        <li>ميعاد تسليم متفق عليه</li>
        <li>متابعة بكود الطلب</li>
      </ul>
    </div>
    <div class="hero-art" aria-hidden="true">
      <div class="code-card">
        <div class="code-bar"><span></span><span></span><span></span></div>
        <pre><code><span class="c-key">const</span> order = <span class="c-key">await</span> store.<span class="c-fn">submit</span>({
  service: <span class="c-str">'تطبيق موبايل'</span>,
  budget:  <span class="c-str">'3000'</span>,
  eta:     <span class="c-str">'3 أسابيع'</span>
});

<span class="c-com">// الحالة بتتحدّث لحظة بلحظة</span>
order.status <span class="c-key">=&gt;</span> <span class="c-str">'شغال عليه'</span></code></pre>
      </div>
    </div>
  </div>
</section>

<section id="services" class="section">
  <div class="wrap">
    <div class="section-head">
      <h2>الخدمات</h2>
      <p class="muted">السعر النهائي بيتحدد بعد ما أشوف تفاصيل المشروع — السعر المكتوب هو بداية التعاون.</p>
    </div>
    <div class="grid services">${cards}</div>
  </div>
</section>

<section class="section how">
  <div class="wrap">
    <div class="section-head"><h2>بيشتغل إزاي</h2></div>
    <ol class="steps">
      <li><span class="step-num">1</span><h3>اختار الخدمة</h3><p>حدد نوع الشغل اللي محتاجه من قايمة الخدمات.</p></li>
      <li><span class="step-num">2</span><h3>ابعت التفاصيل</h3><p>اكتب فكرة المشروع، ميزانيتك، والميعاد اللي محتاجه، وارفع أي ملف مفيد.</p></li>
      <li><span class="step-num">3</span><h3>تابع بالكود</h3><p>بيوصلك كود طلب، تكتبه في صفحة التتبع وتشوف الحالة وآخر تحديث.</p></li>
    </ol>
  </div>
</section>

<section class="cta-band">
  <div class="wrap cta-inner">
    <div>
      <h2>عندك فكرة ومحتاجها تتنفذ؟</h2>
      <p class="muted">ابعت الطلب في دقيقة، والرد عليك على واتساب.</p>
    </div>
    <a class="btn btn-primary" href="/order">ابدأ طلب جديد</a>
  </div>
</section>`;
  return layout({ title: null, user, body });
}

function orderPage({ services, user, error, preselect, form = {} }) {
  const opts = services.map((s) =>
    `<option value="${s.id}" data-price="${esc(fmtMoney(s.price_from))}" data-delivery="${esc(s.delivery || '')}"${String(preselect) === String(s.id) ? ' selected' : ''}>${esc(s.title)} — يبدأ من ${esc(fmtMoney(s.price_from))}</option>`
  ).join('');
  const body = `
<section class="section narrow">
  <div class="wrap">
    <div class="section-head">
      <h1>طلب خدمة</h1>
      <p class="muted">كل اللي تكتبه هنا بيوصل على واتساب فورًا وبيتسجل عندي. الحقول المعلّمة بـ * مطلوبة.</p>
    </div>
    ${error ? '<div class="alert">' + esc(error) + '</div>' : ''}
    <form class="card form" method="post" action="/order" enctype="multipart/form-data" novalidate>
      <label class="field">
        <span>الخدمة *</span>
        <select name="service_id" required>
          <option value="">اختار الخدمة</option>
          ${opts}
          <option value="other"${preselect === 'other' ? ' selected' : ''}>حاجة تانية — هشرحها في التفاصيل</option>
        </select>
        <small class="hint" id="service-hint"></small>
      </label>
      <label class="field">
        <span>تفاصيل المشروع *</span>
        <textarea name="details" rows="6" required minlength="15" placeholder="عايز تطبيق للطلبات، فيه تسجيل دخول، وكل عميل يشوف طلباته...">${esc(form.details || '')}</textarea>
        <small class="hint">كل ما تكتب تفاصيل أكتر، الرد يبقى أسرع وأدق.</small>
      </label>
      <div class="row2">
        <label class="field">
          <span>الميزانية التقريبية</span>
          <input name="budget" type="text" placeholder="مثال: 3000 جنيه" value="${esc(form.budget || '')}">
        </label>
        <label class="field">
          <span>الميعاد المطلوب</span>
          <input name="deadline" type="text" placeholder="مثال: خلال 3 أسابيع" value="${esc(form.deadline || '')}">
        </label>
      </div>
      <div class="row2">
        <label class="field">
          <span>الاسم *</span>
          <input name="contact_name" type="text" required value="${esc(form.contact_name || (user && user.name) || '')}" autocomplete="name">
        </label>
        <label class="field">
          <span>رقم الموبايل / واتساب *</span>
          <input name="contact_phone" type="tel" required value="${esc(form.contact_phone || '')}" placeholder="01xxxxxxxxx" autocomplete="tel">
        </label>
      </div>
      <label class="field">
        <span>الإيميل (اختياري)</span>
        <input name="contact_email" type="email" value="${esc(form.contact_email || (user && user.email) || '')}" autocomplete="email">
      </label>
      <label class="field">
        <span>مرفق (اختياري)</span>
        <input name="attachment" type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,.zip,.rar,.txt,.doc,.docx,.xls,.xlsx">
        <small class="hint">صورة، PDF، أو ملف مضغوط لحد ${esc(CONFIG.maxUploadLabel)}. لو الملفات أكبر، ابعتها على واتساب بعد الطلب.</small>
      </label>
      ${user ? '' : '<p class="muted small">مش لازم تعمل حساب عشان تطلب — بس لو عملت حساب هتلاقي كل طلباتك في مكان واحد.</p>'}
      <button class="btn btn-primary btn-block" type="submit">ابعت الطلب</button>
    </form>
  </div>
</section>`;
  return layout({ title: 'طلب خدمة', user, body });
}

function successPage({ order, user }) {
  const msg = orderMessage(order);
  const body = `
<section class="section narrow">
  <div class="wrap">
    <div class="card success-card">
      <div class="check">✓</div>
      <h1>وصلني طلبك</h1>
      <p class="muted">احتفظ بالكود ده — بيه تتابع حالة الطلب في أي وقت.</p>
      <div class="code-box" id="order-code">${esc(order.code)}</div>
      <div class="actions-row">
        <button class="btn btn-ghost" type="button" data-copy="${esc(order.code)}">انسخ الكود</button>
        <a class="btn btn-primary" href="${esc(waLink(msg))}" target="_blank" rel="noopener">ابعته على واتساب</a>
      </div>
      <p class="muted small">لو زر واتساب مفتحش عندك، الرسالة جاهزة تحت — انسخها وابعتها على الرقم ${esc('+' + CONFIG.whatsapp)}.</p>
      <details class="msg-preview">
        <summary>شوف الرسالة الجاهزة</summary>
        <pre id="wa-message">${esc(msg)}</pre>
        <button class="btn btn-ghost small-btn" type="button" data-copy-target="wa-message">انسخ الرسالة</button>
      </details>
    </div>
    <div class="card summary-card">
      <h2>ملخص الطلب</h2>
      <dl class="kv">
        <div><dt>الخدمة</dt><dd>${esc(order.service_title)}</dd></div>
        <div><dt>الحالة</dt><dd>${statusBadge(order.status)}</dd></div>
        <div><dt>الاسم</dt><dd>${esc(order.contact_name)}</dd></div>
        <div><dt>الموبايل</dt><dd dir="ltr">${esc(order.contact_phone)}</dd></div>
        ${order.budget ? '<div><dt>الميزانية</dt><dd>' + esc(order.budget) + '</dd></div>' : ''}
        ${order.deadline ? '<div><dt>الميعاد</dt><dd>' + esc(order.deadline) + '</dd></div>' : ''}
        ${order.attachment_name ? '<div><dt>المرفق</dt><dd>' + esc(order.attachment_name) + '</dd></div>' : ''}
        <div><dt>التاريخ</dt><dd>${esc(fmtDate(order.created_at))}</dd></div>
      </dl>
      <p class="pre-wrap">${esc(order.details)}</p>
      <a class="btn btn-ghost" href="/track/${esc(order.code)}">صفحة تتبع الطلب</a>
    </div>
  </div>
</section>`;
  return layout({ title: 'تم إرسال الطلب', user, body });
}

function trackFormPage({ user, error, code = '' }) {
  const body = `
<section class="section narrow">
  <div class="wrap">
    <div class="section-head">
      <h1>تتبع طلبك</h1>
      <p class="muted">اكتب كود الطلب اللي وصلك بعد الإرسال (زي SRV-XXXXXX).</p>
    </div>
    ${error ? '<div class="alert">' + esc(error) + '</div>' : ''}
    <form class="card form" method="get" action="/track">
      <label class="field">
        <span>كود الطلب</span>
        <input name="code" type="text" value="${esc(code)}" placeholder="SRV-XXXXXX" class="code-input" dir="ltr" required>
      </label>
      <button class="btn btn-primary btn-block" type="submit">اعرض الحالة</button>
    </form>
  </div>
</section>`;
  return layout({ title: 'تتبع طلب', user, body });
}

function trackPage({ order, events, user }) {
  const timeline = events.length
    ? events.map((e) => `<li>
        <span class="dot ${esc((STATUS[e.status] || STATUS.new).cls)}"></span>
        <div>
          <strong>${esc((STATUS[e.status] || STATUS.new).label)}</strong>
          <time>${esc(fmtDate(e.created_at))}</time>
          ${e.note ? '<p class="muted small">' + esc(e.note) + '</p>' : ''}
        </div>
      </li>`).join('')
    : '<li><div><strong>' + esc((STATUS[order.status] || STATUS.new).label) + '</strong><time>' + esc(fmtDate(order.created_at)) + '</time></div></li>';
  const followMsg = 'مرحبًا، بخصوص طلبي ' + order.code + ' (' + order.service_title + ')';
  const body = `
<section class="section narrow">
  <div class="wrap">
    <div class="card track-card">
      <div class="track-head">
        <div>
          <span class="muted small">كود الطلب</span>
          <div class="code-box small-code">${esc(order.code)}</div>
        </div>
        <div class="track-status">${statusBadge(order.status)}</div>
      </div>
      <dl class="kv">
        <div><dt>الخدمة</dt><dd>${esc(order.service_title)}</dd></div>
        <div><dt>الاسم</dt><dd>${esc(order.contact_name)}</dd></div>
        <div><dt>تاريخ الطلب</dt><dd>${esc(fmtDate(order.created_at))}</dd></div>
        <div><dt>آخر تحديث</dt><dd>${esc(fmtDate(order.updated_at))}</dd></div>
      </dl>
      ${order.client_note ? '<div class="note-box"><strong>آخر تحديث من الفريق</strong><p class="pre-wrap">' + esc(order.client_note) + '</p></div>' : ''}
      <h2 class="timeline-title">سير الطلب</h2>
      <ul class="timeline">${timeline}</ul>
      <div class="actions-row">
        <a class="btn btn-primary" href="${esc(waLink(followMsg))}" target="_blank" rel="noopener">كلّمنا على واتساب</a>
        <a class="btn btn-ghost" href="/track">طلب تاني</a>
      </div>
    </div>
  </div>
</section>`;
  return layout({ title: 'طلب ' + order.code, user, body });
}

function authPage({ mode, user, error, values = {} }) {
  const isLogin = mode === 'login';
  const body = `
<section class="section narrow">
  <div class="wrap">
    <div class="section-head">
      <h1>${isLogin ? 'تسجيل الدخول' : 'حساب جديد'}</h1>
      <p class="muted">${isLogin ? 'ادخل عشان تشوف طلباتك.' : 'الحساب بيخليك تتابع كل طلباتك في مكان واحد.'}</p>
    </div>
    ${error ? '<div class="alert">' + esc(error) + '</div>' : ''}
    <form class="card form" method="post" action="${isLogin ? '/login' : '/signup'}">
      ${isLogin ? '' : '<label class="field"><span>الاسم</span><input name="name" type="text" value="' + esc(values.name || '') + '" autocomplete="name"></label>'}
      <label class="field">
        <span>الإيميل *</span>
        <input name="email" type="email" required value="${esc(values.email || '')}" autocomplete="email" dir="ltr">
      </label>
      <label class="field">
        <span>كلمة السر *</span>
        <input name="password" type="password" required minlength="6" autocomplete="${isLogin ? 'current-password' : 'new-password'}" dir="ltr">
        ${isLogin ? '' : '<small class="hint">6 حروف على الأقل.</small>'}
      </label>
      <button class="btn btn-primary btn-block" type="submit">${isLogin ? 'دخول' : 'إنشاء الحساب'}</button>
    </form>
    <p class="muted small center">${isLogin ? 'معندكش حساب؟ <a href="/signup">اعمل حساب</a>' : 'عندك حساب؟ <a href="/login">ادخل</a>'}</p>
  </div>
</section>`;
  return layout({ title: isLogin ? 'دخول' : 'حساب جديد', user, body });
}

function myOrdersPage({ orders, user }) {
  const rows = orders.length
    ? orders.map((o) => `<tr>
        <td data-label="الكود"><a class="mono" href="/track/${esc(o.code)}">${esc(o.code)}</a></td>
        <td data-label="الخدمة">${esc(o.service_title)}</td>
        <td data-label="الحالة">${statusBadge(o.status)}</td>
        <td data-label="التاريخ">${esc(fmtDate(o.created_at))}</td>
      </tr>`).join('')
    : '<tr><td colspan="4" class="muted center">مفيش طلبات لسه. <a href="/order">اطلب أول خدمة</a>.</td></tr>';
  const body = `
<section class="section narrow">
  <div class="wrap">
    <div class="section-head"><h1>طلباتي</h1><p class="muted">كل الطلبات المرتبطة بحسابك.</p></div>
    <div class="card table-card">
      <table class="table">
        <thead><tr><th>الكود</th><th>الخدمة</th><th>الحالة</th><th>التاريخ</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
    <a class="btn btn-primary" href="/order">طلب جديد</a>
  </div>
</section>`;
  return layout({ title: 'طلباتي', user, body });
}

function adminOrdersPage({ orders, counts, user, filters }) {
  const total = STATUS_ORDER.reduce((sum, k) => sum + (counts[k] || 0), 0);
  const chips = [
    { key: '', label: 'الكل', n: total },
    ...STATUS_ORDER.map((k) => ({ key: k, label: STATUS[k].label, n: counts[k] || 0 })),
  ].map((c) => `<a class="chip${(filters.status || '') === c.key ? ' active' : ''}" href="/admin${c.key ? '?status=' + c.key : ''}${filters.q ? (c.key ? '&' : '?') + 'q=' + encodeURIComponent(filters.q) : ''}">${esc(c.label)} <span>${c.n}</span></a>`).join('');
  const rows = orders.length
    ? orders.map((o) => `<tr>
        <td data-label="الكود"><a class="mono" href="/admin/order/${o.id}">${esc(o.code)}</a></td>
        <td data-label="الخدمة">${esc(o.service_title)}</td>
        <td data-label="العميل">${esc(o.contact_name)}<br><span class="muted small" dir="ltr">${esc(o.contact_phone)}</span></td>
        <td data-label="الميزانية">${esc(o.budget || '—')}</td>
        <td data-label="الحالة">${statusBadge(o.status)}</td>
        <td data-label="التاريخ">${esc(fmtDate(o.created_at))}</td>
        <td data-label=""><a class="btn btn-ghost small-btn" href="/admin/order/${o.id}">افتح</a></td>
      </tr>`).join('')
    : '<tr><td colspan="7" class="muted center">مفيش طلبات بالفلتر ده.</td></tr>';
  const body = `
<section class="section">
  <div class="wrap">
    <div class="admin-head">
      <div><h1>لوحة التحكم</h1><p class="muted">كل الأوردرات اللي جاية من المتجر.</p></div>
      <a class="btn btn-ghost" href="/admin/services">تعديل الخدمات والأسعار</a>
    </div>
    <div class="chips">${chips}</div>
    <form class="searchbar" method="get" action="/admin">
      ${filters.status ? '<input type="hidden" name="status" value="' + esc(filters.status) + '">' : ''}
      <input name="q" type="search" placeholder="ابحث بالكود أو الاسم أو الرقم" value="${esc(filters.q || '')}">
      <button class="btn btn-ghost" type="submit">بحث</button>
    </form>
    <div class="card table-card">
      <table class="table">
        <thead><tr><th>الكود</th><th>الخدمة</th><th>العميل</th><th>الميزانية</th><th>الحالة</th><th>التاريخ</th><th></th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
  </div>
</section>`;
  return layout({ title: 'لوحة التحكم', user, body });
}

function adminOrderPage({ order, events, user, saved }) {
  const opts = STATUS_ORDER.map((k) =>
    `<option value="${k}"${order.status === k ? ' selected' : ''}>${esc(STATUS[k].label)}</option>`
  ).join('');
  const timeline = events.map((e) => `<li>
      <span class="dot ${esc((STATUS[e.status] || STATUS.new).cls)}"></span>
      <div><strong>${esc((STATUS[e.status] || STATUS.new).label)}</strong>
      <time>${esc(fmtDate(e.created_at))}</time>
      ${e.note ? '<p class="muted small">' + esc(e.note) + '</p>' : ''}</div>
    </li>`).join('');
  const clientDigits = String(order.contact_phone || '').replace(/\D/g, '');
  const waClient = clientDigits ? 'https://wa.me/' + (clientDigits.startsWith('0') ? '2' + clientDigits : clientDigits) + '?text=' + encodeURIComponent('أهلاً ' + order.contact_name + '، بخصوص طلبك ' + order.code + ' (' + order.service_title + ')') : '';
  const body = `
<section class="section">
  <div class="wrap">
    <a class="back" href="/admin">→ رجوع للطلبات</a>
    ${saved ? '<div class="alert ok">تم الحفظ، والعميل هيشوف التحديث في صفحة التتبع.</div>' : ''}
    <div class="admin-order-grid">
      <div class="card">
        <div class="track-head">
          <div><span class="muted small">كود الطلب</span><div class="code-box small-code">${esc(order.code)}</div></div>
          <div>${statusBadge(order.status)}</div>
        </div>
        <dl class="kv">
          <div><dt>الخدمة</dt><dd>${esc(order.service_title)}</dd></div>
          <div><dt>العميل</dt><dd>${esc(order.contact_name)}</dd></div>
          <div><dt>الموبايل</dt><dd dir="ltr">${esc(order.contact_phone)}</dd></div>
          <div><dt>الإيميل</dt><dd dir="ltr">${esc(order.contact_email || '—')}</dd></div>
          <div><dt>الميزانية</dt><dd>${esc(order.budget || '—')}</dd></div>
          <div><dt>الميعاد</dt><dd>${esc(order.deadline || '—')}</dd></div>
          <div><dt>الحساب</dt><dd>${order.user_email ? esc(order.user_email) : 'زائر (بدون حساب)'}</dd></div>
          <div><dt>تاريخ الطلب</dt><dd>${esc(fmtDate(order.created_at))}</dd></div>
        </dl>
        <h3>تفاصيل المشروع</h3>
        <p class="pre-wrap detail-text">${esc(order.details)}</p>
        ${order.attachment_name
          ? '<p><a class="btn btn-ghost" href="/admin/order/' + order.id + '/attachment">تحميل المرفق: ' + esc(order.attachment_name) + '</a></p>'
          : '<p class="muted small">مفيش مرفق.</p>'}
        ${waClient ? '<a class="btn btn-primary" href="' + esc(waClient) + '" target="_blank" rel="noopener">رد على العميل على واتساب</a>' : ''}
      </div>
      <div class="card">
        <h2>تحديث الطلب</h2>
        <form class="form" method="post" action="/admin/order/${order.id}/update">
          <label class="field">
            <span>الحالة</span>
            <select name="status">${opts}</select>
          </label>
          <label class="field">
            <span>ملاحظة للعميل</span>
            <textarea name="client_note" rows="5" placeholder="مثال: خلصت الشاشات، باقي الربط بقاعدة البيانات. التسليم متوقع الخميس.">${esc(order.client_note || '')}</textarea>
            <small class="hint">الملاحظة دي بتظهر للعميل في صفحة التتبع.</small>
          </label>
          <button class="btn btn-primary btn-block" type="submit">حفظ التحديث</button>
        </form>
        <h3 class="timeline-title">سجل التحديثات</h3>
        <ul class="timeline">${timeline}</ul>
      </div>
    </div>
  </div>
</section>`;
  return layout({ title: 'طلب ' + order.code, user, body });
}

function adminServicesPage({ services, user, saved }) {
  const rows = services.map((s) => `<form class="card service-edit" method="post" action="/admin/services/${s.id}">
      <div class="service-edit-head">
        <strong>${esc(s.title)}</strong>
        <span class="muted small">#${s.id}</span>
      </div>
      <div class="row2">
        <label class="field"><span>الاسم</span><input name="title" value="${esc(s.title)}" required></label>
        <label class="field"><span>يبدأ من (جنيه)</span><input name="price_from" type="number" min="0" step="50" value="${esc(s.price_from)}" required></label>
      </div>
      <label class="field"><span>الوصف</span><textarea name="description" rows="3">${esc(s.description)}</textarea></label>
      <div class="row2">
        <label class="field"><span>مدة التنفيذ</span><input name="delivery" value="${esc(s.delivery)}" placeholder="من ٥ لـ ١٠ أيام"></label>
        <label class="field"><span>الترتيب</span><input name="sort" type="number" value="${esc(s.sort)}"></label>
      </div>
      <label class="check"><input type="checkbox" name="active" value="1"${s.active ? ' checked' : ''}> ظاهرة في المتجر</label>
      <button class="btn btn-ghost" type="submit">حفظ التعديل</button>
    </form>`).join('');
  const body = `
<section class="section">
  <div class="wrap">
    <a class="back" href="/admin">→ رجوع للطلبات</a>
    ${saved ? '<div class="alert ok">تم الحفظ.</div>' : ''}
    <div class="section-head"><h1>الخدمات والأسعار</h1><p class="muted">أي تعديل هنا بيظهر في الصفحة الرئيسية على طول.</p></div>
    <div class="grid services-edit">${rows}</div>
    <h2>إضافة خدمة</h2>
    <form class="card form" method="post" action="/admin/services">
      <div class="row2">
        <label class="field"><span>الاسم *</span><input name="title" required></label>
        <label class="field"><span>يبدأ من (جنيه) *</span><input name="price_from" type="number" min="0" step="50" value="500" required></label>
      </div>
      <label class="field"><span>الوصف</span><textarea name="description" rows="3"></textarea></label>
      <div class="row2">
        <label class="field"><span>مدة التنفيذ</span><input name="delivery" placeholder="من ٣ لـ ٧ أيام"></label>
        <label class="field"><span>الترتيب</span><input name="sort" type="number" value="60"></label>
      </div>
      <button class="btn btn-primary" type="submit">إضافة الخدمة</button>
    </form>
  </div>
</section>`;
  return layout({ title: 'الخدمات', user, body });
}

function errorPage({ code, message, user }) {
  const body = `
<section class="section narrow">
  <div class="wrap center">
    <div class="error-code">${esc(code)}</div>
    <h1>${esc(message)}</h1>
    <p class="muted">لو محتاج مساعدة، <a href="/track">تابع طلبك بالكود</a> أو <a href="${esc(waLink('مرحبًا، محتاج مساعدة في ' + CONFIG.brand))}" target="_blank" rel="noopener">كلّمنا على واتساب</a>.</p>
    <a class="btn btn-primary" href="/">الرئيسية</a>
  </div>
</section>`;
  return layout({ title: 'خطأ', user, body });
}

module.exports = {
  STATUS, STATUS_ORDER, esc, fmtMoney, fmtDate, statusBadge, waLink, orderMessage,
  homePage, orderPage, successPage, trackFormPage, trackPage, authPage, myOrdersPage,
  adminOrdersPage, adminOrderPage, adminServicesPage, errorPage,
};
