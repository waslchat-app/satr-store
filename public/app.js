// Small client-side touches: copy buttons, service hint, textarea counter.
(function () {
  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text);
    }
    return new Promise(function (resolve, reject) {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); resolve(); } catch (e) { reject(e); }
      document.body.removeChild(ta);
    });
  }

  function flash(btn, text) {
    var original = btn.getAttribute('data-label') || btn.textContent;
    btn.setAttribute('data-label', original);
    btn.textContent = text;
    setTimeout(function () { btn.textContent = original; }, 1800);
  }

  document.addEventListener('click', function (e) {
    var btn = e.target.closest('[data-copy], [data-copy-target]');
    if (!btn) return;
    var text = btn.getAttribute('data-copy');
    if (!text) {
      var id = btn.getAttribute('data-copy-target');
      var el = document.getElementById(id);
      text = el ? el.textContent : '';
    }
    if (!text) return;
    copyText(text).then(function () { flash(btn, 'تم النسخ ✓'); })
      .catch(function () { flash(btn, 'مش قادر أنسخ'); });
  });

  var select = document.querySelector('select[name="service_id"]');
  var hint = document.getElementById('service-hint');
  if (select && hint) {
    var update = function () {
      var opt = select.options[select.selectedIndex];
      if (!opt) { hint.textContent = ''; return; }
      var price = opt.getAttribute('data-price');
      var delivery = opt.getAttribute('data-delivery');
      if (price) {
        hint.textContent = 'يبدأ من ' + price + (delivery ? ' — مدة التنفيذ ' + delivery : '');
      } else {
        hint.textContent = 'اكتب تفاصيل المشروع وأنا أرد عليك بسعر وميعاد.';
      }
    };
    select.addEventListener('change', update);
    update();
  }

  var details = document.querySelector('textarea[name="details"]');
  if (details) {
    details.addEventListener('input', function () {
      if (details.value.length > 0 && details.value.trim().length < 15) {
        details.setCustomValidity('اكتب تفاصيل أكتر شوية');
      } else {
        details.setCustomValidity('');
      }
    });
  }
})();

// Register the service worker so the app installs on Android and can open offline.
if ('serviceWorker' in navigator) {
  window.addEventListener('load', function () {
    navigator.serviceWorker.register('/sw.js').catch(function () {});
  });
}
