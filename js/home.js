/* شاشة اليوم: شريط الأسبوع، حلقة السعرات، الماكرو، الماء، الاقتراحات، الوجبات */
'use strict';
const Home = (() => {
  const { html, icon, int, dec, qtyText, foodImg } = UI;
  let date = D.key();
  let last = null; // آخر قيم معروضة لتحريك الانتقال

  const getDate = () => date;
  const setDate = (k) => (date = k > D.key() ? D.key() : k);

  function greeting() {
    const h = new Date().getHours();
    const name = (Store.S.settings.name || '').trim();
    const text = h >= 4 && h < 12 ? 'صباح الخير' : h >= 12 && h < 17 ? 'نهارك سعيد' : 'مساء الخير';
    return name ? `${text}، ${name}` : text;
  }

  function header() {
    const today = date === D.key();
    const title = today ? greeting() : date === D.add(D.key(), -1) ? 'يوم أمس' : 'سجل يوم سابق';
    const s = Store.streak();
    return html`<header class="appbar">
      <span class="brand-mark">${UI.logo()}</span>
      <div class="appbar-text">
        <h1>${title}</h1>
        <button type="button" class="date-btn" data-act="calendar">${D.long(date)}${icon('caret-down', 'b')}</button>
      </div>
      ${s.current >= 2 ? html`<span class="streak" role="img" aria-label="سجّلت ${UI.count(s.current, UI.FORMS.day)} على التوالي">${icon('fire', 'f')}<b>${s.current}</b></span>` : ''}
      <button type="button" class="ib" data-act="settings" aria-label="الإعدادات">${icon('gear-six')}</button>
    </header>`;
  }

  function weekStrip() {
    const today = D.key();
    const end = D.diff(today, date) < 7 ? today : D.add(date, 3);
    return html`<nav class="week" aria-label="اختر يومًا">
      ${D.range(end, 7).map(
        (k) => html`<button type="button" class="day${k === today ? ' is-today' : ''}" data-act="pick-day" data-day="${k}" aria-pressed="${String(k === date)}" aria-label="${D.long(k)}">
          <span class="day-name">${k === today ? 'اليوم' : D.weekday(k)}</span>
          ${Charts.tile(Store.dayProgress(k))}
          <span class="day-num">${D.parse(k).getDate()}</span>
        </button>`,
      )}
    </nav>`;
  }

  function statusMessage(st) {
    if (st.id === 'over') return ['warning', `تجاوزت هدفك بـ ${int(st.over)} سعرة`];
    if (st.id === 'reached') return ['check-circle', 'وصلت لهدفك اليومي'];
    if (st.id === 'near') return ['target', `اقتربت من هدفك، باقي ${int(-st.over)}`];
    if (!st.consumed) return ['fork-knife', date === D.key() ? 'ابدأ يومك بأول وجبة' : 'لم تسجّل شيئًا في هذا اليوم'];
    return ['fire', `باقي لك ${int(-st.over)} سعرة`];
  }

  function ringValue(st) {
    const left = Store.S.settings.ringMode === 'left';
    return left
      ? { value: Math.abs(st.budget - st.consumed), label: st.consumed <= st.budget ? 'سعرة متبقية' : 'سعرة زيادة' }
      : { value: st.consumed, label: `من ${int(st.budget)} سعرة` };
  }

  function macro(k, v, g) {
    const m = DATA.NUTRIENTS[k];
    return html`<li class="macro" style="--c:var(--n-${k})">
      <span class="macro-top">${icon(m.icon, 'd')}<span>${m.label}</span></span>
      <span class="macro-val"><b>${int(v)}</b> / ${int(g)} غ</span>
      <span class="meter" role="meter" aria-label="${m.label}" aria-valuemin="0" aria-valuemax="${Math.round(g)}" aria-valuenow="${Math.round(v)}"><span data-meter="${k}" style="width:${Math.min(100, (v / g) * 100)}%"></span></span>
    </li>`;
  }

  function hero(st, totals) {
    const { value, label } = ringValue(st);
    const [ic, message] = statusMessage(st);
    const burned = Store.burned(date);
    return html`<section class="hero" data-status="${st.id}" aria-label="ملخص اليوم">
      <div class="dial">
        ${Charts.ring()}
        <button type="button" class="dial-center" data-act="ring-mode" title="اضغط للتبديل بين المأكول والمتبقي">
          <span class="dial-value">${int(value)}</span>
          <span class="dial-label">${label}</span>
        </button>
      </div>
      <p class="status-msg">${icon(ic, ic === 'check-circle' || ic === 'fire' ? 'f' : 'r')}<span>${message}</span></p>
      ${Store.S.settings.eatBack && burned ? html`<p class="hero-note">هدف اليوم يشمل ${int(burned)} سعرة حرقتها بالنشاط</p>` : ''}
      <ul class="macros">${['protein', 'carbs', 'fat', 'fiber'].map((k) => macro(k, totals[k], Store.S.goals[k]))}</ul>
    </section>`;
  }

  function waterCard() {
    const { waterGoal, cup } = Store.S.settings;
    const ml = Store.water(date);
    const goalCups = Math.max(1, Math.round(waterGoal / cup));
    const full = Math.floor(ml / cup + 1e-6);
    const shown = Math.min(16, Math.max(goalCups, full));
    return html`<section class="water" aria-label="الماء">
      <div class="water-top">
        <span class="water-ic">${icon('drop', 'd')}</span>
        <div class="water-text">
          <h2>الماء</h2>
          <p><b>${dec(ml / 1000, 2)}</b> من ${dec(waterGoal / 1000, 2)} لتر</p>
        </div>
        <button type="button" class="ib" data-act="water-step" data-d="-1" aria-label="إنقاص كوب" ${ml ? '' : UI.raw('disabled')}>${icon('minus', 'b')}</button>
        <button type="button" class="btn btn-water" data-act="water-step" data-d="1">${icon('plus', 'b')}كوب ${int(cup)} مل</button>
      </div>
      <div class="cups">
        ${Array.from({ length: shown }, (_, i) => html`<button type="button" class="cup${i < full ? ' full' : ''}" data-act="water-cups" data-n="${i + 1}" aria-label="اضبط الماء على ${i + 1} أكواب">${icon('drop', i < full ? 'f' : 'r')}</button>`)}
      </div>
    </section>`;
  }

  // ---------- اقتراحات تكمل البروتين أو الألياف ضمن السعرات المتبقية ----------
  function suggestions() {
    const t = Store.totals(date);
    const st = Store.status(date);
    const calLeft = st.budget - st.consumed;
    const proteinLeft = Store.S.goals.protein - t.protein;
    const fiberLeft = Store.S.goals.fiber - t.fiber;
    if (!t.cal || calLeft < 120) return null;
    const need = proteinLeft >= 15 ? 'protein' : fiberLeft >= 8 ? 'fiber' : null;
    if (!need) return null;
    const left = need === 'protein' ? proteinLeft : fiberLeft;
    const usage = Store.usage();
    const pool = new Map();
    for (const f of Store.S.foods) pool.set(`${f.name}|${f.unit}`, { food: f, src: `lib:${f.id}`, mine: true });
    for (const r of DATA.READY) {
      const k = `${r.name}|${r.unit}`;
      if (!pool.has(k) && !r.est) pool.set(k, { food: r, src: `ready:${r.ready}`, mine: false });
    }
    const found = [];
    for (const [k, c] of pool) {
      const { food } = c;
      if (!food.n[need] || food.cat === 'sweets') continue;
      const density = (food.n[need] / Math.max(food.n.cal, 1)) * 100;
      if (density < (need === 'protein' ? 7 : 2.5)) continue;
      const base = Store.base(food.unit);
      let q = Math.min((left / food.n[need]) * base, food.n.cal ? (calLeft / food.n.cal) * base : Infinity);
      if (base === 100) {
        const serving = food.serving || Store.readyMatch(food.name, food.unit)?.serving || 150;
        q = Math.floor(Math.min(q, Math.min(250, serving * 1.5)) / 10) * 10;
        if (q < 30) continue;
      } else {
        q = Math.min(Math.floor(q), 4);
        if (q < 1) continue;
      }
      const n = Store.nutritionFor(food, q);
      if (n[need] < Math.min(8, left * 0.25)) continue;
      const used = Math.min(usage.get(k)?.count || 0, 10);
      found.push({ ...c, q, n, score: density * (1 + (c.mine ? 0.4 : 0) + used / 12) * Math.min(1, n[need] / left) });
    }
    found.sort((a, b) => b.score - a.score);
    const picked = [];
    const cats = new Set();
    for (const f of found) {
      if (cats.has(f.food.cat)) continue;
      cats.add(f.food.cat);
      picked.push(f);
      if (picked.length === 3) break;
    }
    return picked.length ? { need, left, items: picked } : null;
  }

  function suggestionCard() {
    if (date !== D.key()) return '';
    const s = suggestions();
    if (!s) return '';
    const label = s.need === 'protein' ? 'بروتين' : 'ألياف';
    return html`<section class="suggest">
      <h2>${icon('sparkle', 'd')}باقي لك ${int(s.left)} غ ${label}</h2>
      <p>خيارات تناسب سعراتك المتبقية:</p>
      <ul>
        ${s.items.map(
          (it) => html`<li><button type="button" data-act="open-portion" data-src="${it.src}" data-qty="${it.q}">
            ${foodImg(it.food, 'suggest-img')}
            <span class="suggest-name">${it.food.name}</span>
            <span class="suggest-sub">${qtyText(it.q, it.food.unit, it.food.unitLabel)} = ${int(it.n[s.need])} غ ${label}</span>
            <span class="suggest-cal">${int(it.n.cal)} سعرة</span>
          </button></li>`,
        )}
      </ul>
    </section>`;
  }

  function entryRow(e) {
    const food = Store.entrySource(e) || { name: e.name, unit: e.unit, cat: 'other' };
    return html`<li><button type="button" class="entry" data-act="edit-entry" data-id="${e.id}">
      ${e.unit === 'quick' ? html`<span class="thumb ph" data-cat="quick">${icon('lightning', 'd')}</span>` : foodImg(food)}
      <span class="entry-text">
        <span class="entry-name">${e.name}</span>
        <span class="entry-sub"><span>${qtyText(e.qty, e.unit, e.unitLabel)}</span><span>بروتين ${dec(e.n.protein)} غ</span></span>
      </span>
      <span class="entry-cal"><b>${int(e.n.cal)}</b><small>سعرة</small></span>
    </button></li>`;
  }

  function mealBlock(meal, items, previous) {
    if (meal.id === 'أخرى' && !items.length) return '';
    const cal = items.reduce((s, e) => s + e.n.cal, 0);
    const copyLabel = date === D.key() ? 'أمس' : 'اليوم الذي قبله';
    return html`<article class="meal" data-meal="${meal.id}">
      <header class="meal-head">
        <span class="meal-ic">${icon(meal.icon, 'd')}</span>
        <h3>${meal.id}</h3>
        ${items.length ? html`<span class="meal-cal">${int(cal)} سعرة</span>` : ''}
        <button type="button" class="ib ib-add" data-act="add" data-meal="${meal.id}" aria-label="أضف إلى ${meal.id}">${icon('plus', 'b')}</button>
      </header>
      ${items.length ? html`<ul class="entries">${items.map(entryRow)}</ul>` : ''}
      ${items.length >= 2 ? html`<button type="button" class="link" data-act="save-meal" data-meal="${meal.id}">${icon('bookmark-simple', 'd')}احفظها كوجبة جاهزة</button>` : ''}
      ${!items.length && previous.length && meal.id !== 'أخرى'
        ? html`<button type="button" class="link" data-act="copy-meal" data-meal="${meal.id}">${icon('copy')}انسخ ${meal.id} ${copyLabel} (${UI.count(previous.length, UI.FORMS.item)})</button>`
        : ''}
    </article>`;
  }

  function meals() {
    const list = Store.entries(date);
    const previous = Store.entries(D.add(date, -1));
    return html`<section class="meals">
      <h2 class="sec-title">وجباتك</h2>
      ${DATA.MEALS.map((m) => mealBlock(m, list.filter((e) => e.meal === m.id), previous.filter((e) => e.meal === m.id)))}
    </section>`;
  }

  function render(root) {
    const st = Store.status(date);
    const totals = Store.totals(date);
    UI.paint(
      root,
      html`${header()}${weekStrip()}
        ${date !== D.key() ? html`<button type="button" class="back-today" data-act="today">${icon('arrows-clockwise')}العودة إلى اليوم</button>` : ''}
        ${hero(st, totals)}${waterCard()}${suggestionCard()}${meals()}`,
    );
    animate(root, st, totals);
  }

  /* تحريك الحلقة والأرقام من القيم السابقة إلى الجديدة */
  function animate(root, st, totals) {
    const same = last && last.date === date;
    const from = same ? last : { n: 0, value: 0, meters: {} };
    const { n, over } = Charts.ringFill(st.consumed, st.budget);
    const { value } = ringValue(st);
    const ring = root.querySelector('.ring');
    const meters = Object.fromEntries(['protein', 'carbs', 'fat', 'fiber'].map((k) => [k, Math.min(100, (totals[k] / Store.S.goals[k]) * 100)]));
    Charts.paintRing(ring, from.n, 0, from.n);
    root.querySelectorAll('[data-meter]').forEach((m) => (m.style.width = `${from.meters[m.dataset.meter] || 0}%`));
    UI.countUp(root.querySelector('.dial-value'), same ? from.value : 0, value);
    ring?.getBoundingClientRect();
    requestAnimationFrame(() => {
      Charts.paintRing(ring, n, over, from.n);
      root.querySelectorAll('[data-meter]').forEach((m) => (m.style.width = `${meters[m.dataset.meter]}%`));
    });
    last = { date, n, value, meters };
  }

  // ---------- الأحداث ----------
  UI.on('pick-day', (el) => {
    setDate(el.dataset.day);
    App.refresh();
  });
  UI.on('today', () => {
    setDate(D.key());
    App.refresh();
  });
  UI.on('ring-mode', () => {
    Store.S.settings.ringMode = Store.S.settings.ringMode === 'left' ? 'eaten' : 'left';
    Store.save('settings');
    App.refresh();
  });

  function setWater(ml) {
    const before = Store.water(date);
    Store.setWater(date, ml);
    UI.haptic();
    App.refresh();
    const goal = Store.S.settings.waterGoal;
    if (before < goal && Store.water(date) >= goal) UI.toast('أحسنت، أكملت هدف الماء');
  }
  UI.on('water-step', (el) => setWater(Store.water(date) + Number(el.dataset.d) * Store.S.settings.cup));
  UI.on('water-cups', (el) => {
    const n = Number(el.dataset.n);
    const { cup } = Store.S.settings;
    const full = Math.floor(Store.water(date) / cup + 1e-6);
    setWater((n === full ? n - 1 : n) * cup);
  });

  UI.on('copy-meal', (el) => {
    const meal = el.dataset.meal;
    const source = Store.entries(D.add(date, -1)).filter((e) => e.meal === meal);
    if (!source.length) return;
    const added = Store.addEntries(date, source.map((e) => Store.cloneEntry(e)));
    const day = date;
    App.refresh();
    UI.toast(`نُسخ ${meal} إلى ${D.relative(day)}`, {
      action: 'تراجع',
      onAction: () => {
        Store.removeEntries(day, added.map((e) => e.id));
        App.refresh();
      },
    });
  });

  return { render, getDate, setDate };
})();
