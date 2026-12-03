/* أدوات الواجهة: قوالب HTML آمنة، أيقونات، تنسيق الأرقام، الصور، التنبيهات، الأحداث */
'use strict';
const UI = (() => {
  // ---------- قوالب تهرّب القيم تلقائيًا ----------
  class Safe {
    constructor(s) {
      this.s = s;
    }
    toString() {
      return this.s;
    }
  }
  const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const raw = (s) => new Safe(String(s));
  const render = (v) => {
    if (v === null || v === undefined || v === false || v === true) return '';
    if (v instanceof Safe) return v.s;
    if (Array.isArray(v)) return v.map(render).join('');
    return esc(v);
  };
  const html = (strings, ...values) => new Safe(values.reduce((out, v, i) => out + render(v) + strings[i + 1], strings[0]));
  const paint = (el, content) => {
    el.innerHTML = render(content);
    return el;
  };

  const icon = (name, w = 'r', cls = '') =>
    raw(`<svg class="ic${cls ? ` ${cls}` : ''}" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true" focusable="false">${ICONS[`${w}:${name}`] || ''}</svg>`);

  // وردة العلامة
  const logo = (cls = '') =>
    raw(
      `<svg class="logo ${cls}" viewBox="-60 -60 120 120" aria-hidden="true">${['#35c27d', '#e5557d', '#f2b02e', '#35aee0']
        .map((c, i) => `<path transform="rotate(${i * 90})" fill="${c}" d="M3-3A47 47 0 0 1 50-50A47 47 0 0 1 3-3Z"/>`)
        .join('')}<circle r="5.5" fill="#fff"/></svg>`,
    );

  // ---------- الأرقام ----------
  const int = (v) => Math.round(v || 0).toLocaleString('en-US');
  const dec = (v, digits = 1) => (Number(v) || 0).toLocaleString('en-US', { maximumFractionDigits: digits });

  // يقبل الأرقام العربية والفاصلة العشرية العربية
  const parseNum = (v) => {
    let s = String(v ?? '')
      .trim()
      .replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 0x660)
      .replace(/[۰-۹]/g, (d) => d.charCodeAt(0) - 0x6f0)
      .replace(/٬/g, '');
    s = /^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s) ? s.replace(/,/g, '') : s.replace(/[٫,]/g, '.');
    return /^-?(\d+\.?\d*|\.\d+)$/.test(s) ? Number(s) : NaN;
  };

  const PLURALS = {
    egg: ['بيضة', 'بيضتان', 'بيضات'],
    piece: ['حبة', 'حبتان', 'حبات'],
    loaf: ['رغيف', 'رغيفان', 'أرغفة'],
    can: ['علبة', 'علبتان', 'علب'],
    spoon: ['ملعقة', 'ملعقتان', 'ملاعق'],
    cup: ['كوب', 'كوبان', 'أكواب'],
    slice: ['شريحة', 'شريحتان', 'شرائح'],
  };

  function qtyText(q, unit, label) {
    if (unit === 'g') return `${dec(q)} غ`;
    if (unit === 'ml') return `${dec(q)} مل`;
    if (unit === 'quick') return 'إضافة سريعة';
    const p = PLURALS[unit];
    if (!p) return `${dec(q)} × ${label || 'وحدة'}`;
    if (q === 2) return p[1];
    if (Number.isInteger(q) && q >= 3 && q <= 10) return `${q} ${p[2]}`;
    return `${dec(q)} ${p[0]}`;
  }

  /* العدد بصيغته العربية: [المفرد، المثنى، جمع القلة (3-10)، التمييز (11 فأكثر)] */
  const count = (n, [one, two, few, many]) => {
    if (n === 1) return one;
    if (n === 2) return two;
    const r = n % 100;
    return `${int(n)} ${r >= 3 && r <= 10 ? few : many}`;
  };
  const FORMS = {
    day: ['يوم واحد', 'يومان', 'أيام', 'يومًا'],
    food: ['طعام واحد', 'طعامان', 'أطعمة', 'طعامًا'],
    item: ['صنف واحد', 'صنفان', 'أصناف', 'صنفًا'],
  };

  const unitShort = (unit, label) => (unit === 'g' ? 'غ' : unit === 'ml' ? 'مل' : label || 'وحدة');
  const perText = (food) => (food.unit === 'g' ? 'لكل 100 غ' : food.unit === 'ml' ? 'لكل 100 مل' : `لكل ${food.unitLabel || 'وحدة'}`);

  // ---------- البحث العربي ----------
  const norm = (s) =>
    String(s || '')
      .toLowerCase()
      .replace(/[ً-ٰٟـ]/g, '')
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ى/g, 'ي')
      .replace(/ة/g, 'ه')
      .replace(/ؤ/g, 'و')
      .replace(/ئ/g, 'ي')
      .trim();
  const matches = (query, ...texts) => {
    const hay = norm(texts.join(' '));
    return norm(query)
      .split(/\s+/)
      .every((w) => hay.includes(w));
  };

  // ---------- صور الأطعمة ----------
  const missing = new Set();
  function photoSrc(food) {
    const own = Photos.url(food.id);
    if (own) return own;
    const src = food.image || Store.readyMatch(food.name, food.unit)?.image;
    return src && !missing.has(src) ? src : null;
  }
  const placeholder = (cat, cls = 'thumb') => {
    const c = DATA.CATS[cat] ? cat : 'other';
    return html`<span class="${cls} ph" data-cat="${c}">${icon(DATA.CATS[c].icon, 'd')}</span>`;
  };
  const foodImg = (food, cls = 'thumb') => {
    const src = photoSrc(food);
    return src
      ? html`<img class="${cls}" src="${src}" alt="" loading="lazy" decoding="async" data-fallback="${food.cat || 'other'}">`
      : placeholder(food.cat, cls);
  };
  document.addEventListener(
    'error',
    (e) => {
      const img = e.target;
      if (img.tagName !== 'IMG' || !img.dataset.fallback) return;
      missing.add(img.getAttribute('src'));
      const t = document.createElement('template');
      t.innerHTML = render(placeholder(img.dataset.fallback, img.className));
      img.replaceWith(t.content.firstElementChild);
    },
    true,
  );

  // ---------- التنبيه السفلي ----------
  let toastTimer = 0;
  function hideToast() {
    clearTimeout(toastTimer);
    document.getElementById('toast').classList.remove('show');
  }
  function toast(message, { action, onAction, duration } = {}) {
    const el = document.getElementById('toast');
    paint(el, html`<span>${message}</span>${action ? html`<button type="button">${action}</button>` : ''}`);
    if (action)
      el.querySelector('button').onclick = () => {
        hideToast();
        onAction?.();
      };
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, duration || (action ? 5500 : 2600));
  }

  // ---------- الأحداث بالتفويض ----------
  const handlers = { click: {}, input: {}, change: {}, submit: {} };
  const on = (name, fn) => (handlers.click[name] = fn);
  const onInput = (name, fn) => (handlers.input[name] = fn);
  const onChange = (name, fn) => (handlers.change[name] = fn);
  const onSubmit = (name, fn) => (handlers.submit[name] = fn);

  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]');
    if (el && !el.disabled) handlers.click[el.dataset.act]?.(el, e);
  });
  document.addEventListener('input', (e) => {
    const el = e.target.closest('[data-input]');
    if (el) handlers.input[el.dataset.input]?.(el, e);
  });
  document.addEventListener('change', (e) => {
    const el = e.target.closest('[data-change]');
    if (el) handlers.change[el.dataset.change]?.(el, e);
  });
  document.addEventListener('submit', (e) => {
    const el = e.target.closest('[data-submit]');
    if (!el) return;
    e.preventDefault();
    handlers.submit[el.dataset.submit]?.(el, e);
  });

  // ---------- حركة وملمس ----------
  const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function countUp(el, from, to, ms = 750) {
    if (!el) return;
    if (calm() || from === to) {
      el.textContent = int(to);
      return;
    }
    const start = performance.now();
    const frame = (now) => {
      const t = Math.min(1, (now - start) / ms);
      el.textContent = int(from + (to - from) * (1 - (1 - t) ** 3));
      if (t < 1 && el.isConnected) requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }
  const haptic = (ms = 12) => navigator.vibrate?.(ms);

  // ---------- عناصر متكررة ----------
  const chips = (act, options, current, cls = '') =>
    html`<div class="chips ${cls}" role="group">${options.map(
      ([value, label, ic]) =>
        html`<button type="button" class="chip" data-act="${act}" data-value="${value}" aria-pressed="${String(String(value) === String(current))}">${ic ? icon(ic, 'd') : ''}${label}</button>`,
    )}</div>`;

  const segmented = (act, options, current) =>
    html`<div class="seg" role="group">${options.map(
      ([value, label]) => html`<button type="button" data-act="${act}" data-value="${value}" aria-pressed="${String(String(value) === String(current))}">${label}</button>`,
    )}</div>`;

  const press = (el) => {
    el.parentElement.querySelectorAll('[aria-pressed]').forEach((b) => b.setAttribute('aria-pressed', String(b === el)));
  };

  const empty = (title, text, actions = '') => html`<div class="empty">${logo('empty-mark')}<h3>${title}</h3><p>${text}</p>${actions}</div>`;

  return {
    html, raw, esc, paint, render, icon, logo, int, dec, parseNum, count, FORMS, qtyText, unitShort, perText, norm, matches, photoSrc, placeholder, foodImg,
    toast, hideToast, on, onInput, onChange, onSubmit, countUp, haptic, calm, chips, segmented, press, empty,
  };
})();
