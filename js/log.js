/* تسجيل الطعام: قائمة الإضافة والبحث، الكمية، الإضافة بالسعرات،
   إنشاء الأطعمة وتعديلها، الوجبات الجاهزة، وقائمة الإضافة السريعة (+) */
'use strict';
const Log = (() => {
  const { html, icon, int, dec, qtyText, unitShort, perText, foodImg, parseNum } = UI;
  const plain = (v) => String(Math.round(v * 100) / 100);

  function mealNow() {
    const h = new Date().getHours();
    if (h >= 4 && h < 11) return 'فطور';
    if (h >= 11 && h < 16) return 'غداء';
    if (h >= 19 || h < 1) return 'عشاء';
    return 'سناك';
  }
  // التسجيل يذهب إلى اليوم المعروض في الصفحة الرئيسية، وإلا إلى اليوم الحالي
  const logDate = () => (Router.tab() === 'home' ? Home.getDate() : D.key());
  const target = () => {
    const p = Router.params();
    return Router.topName() === 'add' ? { meal: p.meal, date: p.date } : { meal: mealNow(), date: logDate() };
  };
  const dayNote = (date) => (date && date !== D.key() ? html`<p class="note">${icon('calendar-blank')}يُسجَّل في ${D.relative(date)}</p>` : '');
  const mealChips = (act, current) =>
    UI.chips(
      act,
      (current === 'أخرى' ? DATA.MEALS : DATA.MEALS.slice(0, 4)).map((m) => [m.id, m.id, m.icon]),
      current,
      'meal-chips',
    );

  // ---------- مراجع الأطعمة ----------
  function resolve(src = '') {
    const i = src.indexOf(':');
    const type = src.slice(0, i);
    const rest = src.slice(i + 1);
    if (type === 'lib') return Store.libById(rest) || null;
    if (type === 'ready') return DATA.READY[Number(rest)] || null;
    if (type === 'log') {
      const [date, id] = rest.split(':');
      const e = Store.entries(date).find((x) => x.id === id);
      return e ? Store.entrySource(e) || Store.foodFromEntry(e) : null;
    }
    return null;
  }

  const srcOf = (food, hint) => {
    if (food.id !== undefined) return `lib:${food.id}`;
    if (typeof food.ready === 'number') return `ready:${food.ready}`;
    return hint ? `log:${hint.date}:${hint.id}` : '';
  };

  /* كل الأطعمة: مكتبتي أولًا ثم الجاهزة غير المضافة */
  function catalog() {
    const mine = Store.S.foods.map((food) => ({ food, src: `lib:${food.id}` }));
    const have = new Set(Store.S.foods.map((f) => `${f.name}|${f.unit}`));
    return mine.concat(DATA.READY.filter((r) => !have.has(`${r.name}|${r.unit}`)).map((food) => ({ food, src: `ready:${food.ready}` })));
  }

  const recentItems = (limit) => Store.recents(limit).map(({ entry, date, food }) => ({ food, src: srcOf(food, { date, id: entry.id }), qty: entry.qty }));
  const aliasOf = (food) => food.alias || Store.readyMatch(food.name, food.unit)?.alias || '';
  const useCount = (usage, f) => usage.get(`${f.name}|${f.unit}`)?.count || 0;

  // ---------- التسجيل ----------
  function logFood(food, qty, meal, date) {
    const entry = Store.makeEntry(food, qty, meal);
    if (typeof food.ready === 'number') entry.ref = { ready: food.ready };
    Store.addEntries(date, [entry]);
    UI.haptic();
    return entry;
  }

  function addedToast(text, date, ids) {
    UI.toast(text, {
      action: 'تراجع',
      onAction: () => {
        Store.removeEntries(date, ids);
        App.refresh();
      },
    });
  }

  // ---------- قائمة الإضافة ----------
  let add = { q: '', list: 'recent' };
  const ADD_TABS = [
    ['recent', 'الأخيرة'],
    ['fav', 'المفضلة'],
    ['mine', 'مكتبتي'],
    ['all', 'الكل'],
    ['meals', 'وجباتي'],
  ];

  function startAdd(meal, date = logDate()) {
    add = { q: '', list: Store.recents(1).length ? 'recent' : 'all' };
    const params = { meal: meal || mealNow(), date };
    if (Router.topName() === 'actions') Router.replace(params, 'add');
    else Router.open('add', params);
  }

  function pickRow(item, usage) {
    const q = item.qty || Store.defaultQty(item.food, usage);
    const n = Store.nutritionFor(item.food, q);
    const amount = qtyText(q, item.food.unit, item.food.unitLabel);
    return html`<li class="pick">
      <button type="button" class="pick-main" data-act="open-portion" data-src="${item.src}" data-qty="${q}">
        ${foodImg(item.food)}
        <span class="entry-text">
          <span class="entry-name">${item.food.name}</span>
          <span class="entry-sub"><span>${amount}</span><span>${int(n.cal)} سعرة</span><span>بروتين ${dec(n.protein)} غ</span></span>
        </span>
      </button>
      <button type="button" class="pick-add" data-act="quick-add-food" data-src="${item.src}" data-qty="${q}" aria-label="أضف ${amount} من ${item.food.name}">${icon('plus', 'b')}</button>
    </li>`;
  }

  const mealTotals = (m) => m.items.reduce((s, i) => ({ cal: s.cal + i.n.cal, protein: s.protein + i.n.protein }), { cal: 0, protein: 0 });
  const countText = (n) => UI.count(n, UI.FORMS.item);

  function mealRow(m) {
    const t = mealTotals(m);
    return html`<li class="pick">
      <button type="button" class="pick-main" data-act="open-meal" data-id="${m.id}">
        <span class="thumb ph" data-cat="meal">${icon('bookmark-simple', 'd')}</span>
        <span class="entry-text">
          <span class="entry-name">${m.name}</span>
          <span class="entry-sub"><span>${countText(m.items.length)}</span><span>${int(t.cal)} سعرة</span><span>بروتين ${dec(t.protein)} غ</span></span>
        </span>
      </button>
      <button type="button" class="pick-add" data-act="quick-add-meal" data-id="${m.id}" aria-label="أضف وجبة ${m.name}">${icon('plus', 'b')}</button>
    </li>`;
  }

  const list = (items, usage) => html`<ul class="picks">${items.map((i) => pickRow(i, usage))}</ul>`;
  const browseButton = html`<button type="button" class="btn btn-soft" data-act="add-tab" data-value="all">تصفّح كل الأطعمة</button>`;

  function addResults() {
    const usage = Store.usage();
    const q = add.q.trim();
    if (q) {
      const seen = new Set();
      const hits = [...catalog(), ...recentItems(200)].filter(({ food }) => {
        const k = `${food.name}|${food.unit}`;
        if (seen.has(k)) return false;
        seen.add(k);
        return UI.matches(q, food.name, aliasOf(food));
      });
      hits.sort((a, b) => useCount(usage, b.food) - useCount(usage, a.food));
      const meals = Store.S.meals.filter((m) => UI.matches(q, m.name));
      if (!hits.length && !meals.length) {
        return UI.empty(
          'لا توجد نتائج',
          `لم نجد «${q}». أنشئه مرة واحدة ليظهر دائمًا، أو سجّل سعراته مباشرة.`,
          html`<button type="button" class="btn btn-soft" data-act="new-food" data-name="${q}">${icon('plus', 'b')}أنشئ «${q}»</button>`,
        );
      }
      return html`<ul class="picks">${meals.map(mealRow)}${hits.map((h) => pickRow(h, usage))}</ul>`;
    }
    if (add.list === 'recent') {
      const items = recentItems(30);
      return items.length ? list(items, usage) : UI.empty('لا يوجد سجل بعد', 'ما تسجّله يظهر هنا لتضيفه لاحقًا بضغطة واحدة.', browseButton);
    }
    if (add.list === 'fav') {
      const items = Store.S.foods.filter((f) => f.fav).map((food) => ({ food, src: `lib:${food.id}` }));
      return items.length ? list(items, usage) : UI.empty('لا مفضلة بعد', 'ضع نجمة على أطعمتك المعتادة لتجدها هنا فورًا.', browseButton);
    }
    if (add.list === 'mine') {
      const items = Store.S.foods.map((food) => ({ food, src: `lib:${food.id}` })).sort((a, b) => useCount(usage, b.food) - useCount(usage, a.food));
      return items.length ? list(items, usage) : UI.empty('مكتبتك فارغة', 'أضف إليها أطعمة جاهزة أو أنشئ أطعمتك الخاصة.', browseButton);
    }
    if (add.list === 'meals') {
      return Store.S.meals.length
        ? html`<ul class="picks">${Store.S.meals.map(mealRow)}</ul>`
        : UI.empty('لا وجبات محفوظة', 'من صفحة اليوم اضغط «احفظها كوجبة جاهزة» تحت أي وجبة فيها صنفان أو أكثر.');
    }
    const all = catalog();
    return Object.entries(DATA.CATS).map(([cat, c]) => {
      const items = all.filter((i) => (i.food.cat || 'other') === cat);
      return items.length ? html`<h4 class="group-title">${icon(c.icon, 'd')}${c.label}</h4>${list(items, usage)}` : '';
    });
  }

  Router.register('add', {
    render: (p) => ({
      title: 'إضافة طعام',
      size: 'full',
      body: html`${dayNote(p.date)}${mealChips('add-meal', p.meal)}
        <label class="search">${icon('magnifying-glass')}<input type="search" data-input="add-q" value="${add.q}" placeholder="ابحث عن طعام" autocomplete="off" enterkeyhint="search" aria-label="ابحث عن طعام"></label>
        ${UI.segmented('add-tab', ADD_TABS, add.q ? '' : add.list)}
        <div class="add-results">${addResults()}</div>`,
      foot: html`<div class="foot-row">
          <button type="button" class="btn btn-soft" data-act="add-quick">${icon('fire', 'd')}سعرات فقط</button>
          <button type="button" class="btn btn-soft" data-act="new-food">${icon('plus', 'b')}طعام جديد</button>
          <button type="button" class="btn btn-primary" data-act="sheet-close">تم</button>
        </div>`,
    }),
    resume: (el) => UI.paint(el.querySelector('.add-results'), addResults()),
  });

  const repaintAdd = (layer) => UI.paint(layer.querySelector('.add-results'), addResults());

  UI.onInput('add-q', (el) => {
    add.q = el.value;
    const layer = el.closest('.layer');
    layer.querySelectorAll('.seg button').forEach((b) => b.setAttribute('aria-pressed', String(!add.q.trim() && b.dataset.value === add.list)));
    repaintAdd(layer);
  });
  UI.on('add-tab', (el) => {
    add.list = el.dataset.value;
    add.q = '';
    const layer = el.closest('.layer');
    layer.querySelector('.search input').value = '';
    layer.querySelectorAll('.seg button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.value === add.list)));
    repaintAdd(layer);
  });
  UI.on('add-meal', (el) => Router.replace({ ...Router.params(), meal: el.dataset.value }));
  UI.on('add', (el) => startAdd(el.dataset.meal, Home.getDate()));
  UI.on('add-quick', () => {
    const { meal, date } = Router.params();
    quick = null;
    Router.open('quick', { meal, date });
  });

  UI.on('quick-add-food', (el) => {
    const food = resolve(el.dataset.src);
    if (!food) return;
    const { meal, date } = target();
    const src = el.dataset.src;
    const qty = parseNum(el.dataset.qty) || Store.defaultQty(food);
    const entry = logFood(food, qty, meal, date);
    App.refresh();
    document.querySelectorAll(`[data-act="quick-add-food"][data-src="${CSS.escape(src)}"]`).forEach((b) => {
      b.classList.add('done');
      UI.paint(b, icon('check', 'b'));
      setTimeout(() => {
        if (!b.isConnected) return;
        b.classList.remove('done');
        UI.paint(b, icon('plus', 'b'));
      }, 1100);
    });
    addedToast(`أُضيف ${food.name} إلى ${meal}`, date, [entry.id]);
  });

  // ---------- الكمية ----------
  let pt = null;

  function portionContext(p) {
    if (p.entry) {
      const entry = Store.entries(p.date).find((e) => e.id === p.entry);
      return entry ? { entry, food: Store.entrySource(entry) || Store.foodFromEntry(entry) } : null;
    }
    const food = resolve(p.src);
    return food ? { food } : null;
  }

  const unitOf = (ctx) => (ctx.entry ? ctx.entry.unit : ctx.food.unit);
  const labelOf = (ctx) => (ctx.entry ? ctx.entry.unitLabel : ctx.food.unitLabel);
  // عند تعديل إدخال قديم نحسب من قيمه المحفوظة، لا من قيم الطعام الحالية
  const portionNutrition = (ctx, q) => (ctx.entry ? Store.scale(ctx.entry.n, ctx.entry.qty > 0 ? q / ctx.entry.qty : 0) : Store.nutritionFor(ctx.food, q));
  const weighed = (unit) => unit === 'g' || unit === 'ml';
  const smallServing = (food) => (food.serving || Store.readyMatch(food.name, food.unit)?.serving || 100) <= 40;
  const stepOf = (ctx) => (weighed(unitOf(ctx)) ? (smallServing(ctx.food) ? 5 : 10) : 0.5);

  function presets(ctx) {
    const unit = unitOf(ctx);
    if (!weighed(unit)) return [0.5, 1, 2, 3, 4];
    const base = unit === 'ml' ? [100, 200, 250, 330, 500] : smallServing(ctx.food) ? [5, 10, 15, 30, 50] : [50, 100, 150, 200, 300];
    const serving = ctx.food.serving;
    return serving && !base.includes(serving) ? [...base, serving].sort((a, b) => a - b) : base;
  }

  function resultView(n) {
    const g = Store.S.goals;
    const pct = (v, goal) => (goal ? Math.round((v / goal) * 100) : 0);
    return html`<div class="result-cal"><b>${int(n.cal)}</b><span>سعرة</span><small>${pct(n.cal, g.cal)}% من هدفك</small></div>
      <ul class="result-macros">
        ${['protein', 'carbs', 'fat', 'fiber'].map((k) => html`<li style="--c:var(--n-${k})"><span>${DATA.NUTRIENTS[k].label}</span><b>${dec(n[k])} غ</b><small>${pct(n[k], g[k])}%</small></li>`)}
      </ul>`;
  }
  const detailRows = (n) =>
    ['sugar', 'satfat', 'sodium', 'cholesterol'].map((k) => html`<div><dt>${DATA.NUTRIENTS[k].label}</dt><dd>${dec(n[k])} ${DATA.NUTRIENTS[k].unit}</dd></div>`);

  Router.register('portion', {
    render: (p) => {
      const ctx = portionContext(p);
      if (!ctx) return null;
      const key = JSON.stringify(p);
      if (!pt || pt.key !== key) {
        pt = { key, qty: ctx.entry ? ctx.entry.qty : p.qty || Store.defaultQty(ctx.food), meal: ctx.entry ? ctx.entry.meal : p.meal || mealNow() };
      }
      const { food, entry } = ctx;
      const unit = unitOf(ctx);
      const lib = food.id !== undefined ? food : Store.libMatch(food.name, food.unit);
      const n = portionNutrition(ctx, pt.qty);
      return {
        title: entry ? 'تعديل ما أكلت' : 'حدّد الكمية',
        body: html`<div class="food-hero">
            ${foodImg(food, 'food-hero-img')}
            <div>
              <h3>${entry ? entry.name : food.name}</h3>
              <p>${int(food.n.cal)} سعرة ${perText(food)}</p>
              ${food.est ? html`<span class="tag">قيم تقديرية تختلف حسب الوصفة</span>` : ''}
            </div>
          </div>
          ${dayNote(p.date)}${mealChips('portion-meal', pt.meal)}
          <div class="stepper">
            <button type="button" class="ib ib-lg" data-act="portion-step" data-d="-1" aria-label="أقل">${icon('minus', 'b')}</button>
            <label class="qty-field"><input inputmode="decimal" data-input="portion-qty" value="${plain(pt.qty)}" aria-label="الكمية" autocomplete="off"><span>${unitShort(unit, labelOf(ctx))}</span></label>
            <button type="button" class="ib ib-lg" data-act="portion-step" data-d="1" aria-label="أكثر">${icon('plus', 'b')}</button>
          </div>
          ${UI.chips('portion-preset', presets(ctx).map((v) => [v, weighed(unit) ? `${v} ${unitShort(unit)}` : qtyText(v, unit, labelOf(ctx))]), pt.qty, 'presets')}
          <div class="result" aria-live="polite">${resultView(n)}</div>
          <details class="more"><summary>تفاصيل أكثر</summary><dl>${detailRows(n)}</dl></details>`,
        foot: html`<button type="button" class="btn btn-primary" data-act="portion-save">${entry ? 'حفظ التعديل' : `أضف إلى ${pt.meal}`}</button>
          <div class="foot-tools">
            <button type="button" data-act="portion-fav" aria-pressed="${String(Boolean(lib?.fav))}">${icon('star', lib?.fav ? 'f' : 'r')}مفضلة</button>
            ${lib
              ? html`<button type="button" data-act="food-edit" data-id="${lib.id}">${icon('pencil-simple')}تعديل الطعام</button>`
              : html`<button type="button" data-act="portion-keep">${icon('bookmark-simple', 'd')}أضفه إلى مكتبتي</button>`}
            ${entry ? html`<button type="button" class="danger" data-act="entry-delete">${icon('trash')}حذف من يومي</button>` : ''}
          </div>`,
      };
    },
  });

  function setQty(el, q, writeInput) {
    pt.qty = q;
    const layer = el.closest('.layer');
    const ctx = portionContext(Router.params());
    if (writeInput) layer.querySelector('[data-input="portion-qty"]').value = plain(q);
    layer.querySelectorAll('.presets .chip').forEach((c) => c.setAttribute('aria-pressed', String(Number(c.dataset.value) === q)));
    const n = portionNutrition(ctx, q);
    UI.paint(layer.querySelector('.result'), resultView(n));
    UI.paint(layer.querySelector('.more dl'), detailRows(n));
  }

  UI.on('portion-step', (el) => {
    const ctx = portionContext(Router.params());
    const step = stepOf(ctx);
    const min = weighed(unitOf(ctx)) ? 1 : 0.5;
    setQty(el, Math.max(min, Math.round(((pt.qty || 0) + step * Number(el.dataset.d)) * 100) / 100), true);
  });
  UI.on('portion-preset', (el) => setQty(el, Number(el.dataset.value), true));
  UI.onInput('portion-qty', (el) => {
    const q = parseNum(el.value);
    setQty(el, q > 0 ? q : 0, false);
  });
  UI.on('portion-meal', (el) => {
    pt.meal = el.dataset.value;
    UI.press(el);
    const save = el.closest('.layer').querySelector('[data-act="portion-save"]');
    if (!Router.params().entry) save.textContent = `أضف إلى ${pt.meal}`;
  });

  UI.on('portion-save', () => {
    if (Router.isBusy()) return; // نقرة مزدوجة أثناء الإغلاق
    const p = Router.params();
    const ctx = portionContext(p);
    if (!ctx) return Router.back();
    if (!(pt.qty > 0)) return UI.toast('اكتب كمية أكبر من صفر');
    if (pt.qty > 20000) return UI.toast('الكمية كبيرة جدًا، تأكد منها');
    if (ctx.entry) {
      Store.updateEntry(p.date, ctx.entry.id, { qty: pt.qty, meal: pt.meal, n: portionNutrition(ctx, pt.qty) });
      return Router.back(() => {
        App.refresh();
        UI.toast('تم حفظ التعديل');
      });
    }
    const entry = logFood(ctx.food, pt.qty, pt.meal, p.date);
    return Router.back(() => {
      App.refresh();
      addedToast(`أُضيف ${entry.name} إلى ${entry.meal}`, p.date, [entry.id]);
    });
  });

  UI.on('entry-delete', () => {
    if (Router.isBusy()) return; // نقرة مزدوجة أثناء الإغلاق
    const p = Router.params();
    const removed = Store.removeEntries(p.date, [p.entry]);
    Router.back(() => {
      App.refresh();
      UI.toast('حُذف من يومك', {
        action: 'تراجع',
        onAction: () => {
          Store.restoreEntries(p.date, removed);
          App.refresh();
        },
      });
    });
  });

  UI.on('portion-fav', () => {
    const ctx = portionContext(Router.params());
    if (!ctx) return;
    const f = ctx.food;
    let lib = f.id !== undefined ? f : Store.libMatch(f.name, f.unit);
    if (lib) {
      lib.fav = !lib.fav;
      Store.save('foods');
    } else lib = Store.addToLibrary(f, { fav: true });
    App.refresh();
    UI.toast(lib.fav ? 'أضيف إلى المفضلة' : 'أزيل من المفضلة');
  });

  UI.on('portion-keep', () => {
    const ctx = portionContext(Router.params());
    if (!ctx) return;
    Store.addToLibrary(ctx.food);
    App.refresh();
    UI.toast('أضيف إلى مكتبتك');
  });

  UI.on('open-portion', (el) => {
    const { meal, date } = target();
    const params = { src: el.dataset.src, meal, date };
    const qty = parseNum(el.dataset.qty);
    if (qty > 0) params.qty = qty;
    pt = null;
    Router.open('portion', params);
  });

  UI.on('edit-entry', (el) => {
    const date = Home.getDate();
    const entry = Store.entries(date).find((e) => e.id === el.dataset.id);
    if (!entry) return;
    pt = null;
    quick = null;
    Router.open(entry.unit === 'quick' ? 'quick' : 'portion', { entry: entry.id, date });
  });

  // ---------- إضافة بالسعرات ----------
  let quick = null;
  const numberField = (name, label, value, extra = '') =>
    html`<label class="field"><span>${label}</span><input name="${name}" inputmode="decimal" autocomplete="off" value="${value ?? ''}" placeholder="0" ${UI.raw(extra)}></label>`;

  Router.register('quick', {
    render: (p) => {
      const e = p.entry ? Store.entries(p.date).find((x) => x.id === p.entry) : null;
      if (p.entry && !e) return null;
      const key = JSON.stringify(p);
      if (!quick || quick.key !== key) quick = { key, meal: e ? e.meal : p.meal || mealNow() };
      const v = (k) => (e ? plain(e.n[k]) : '');
      return {
        title: e ? 'تعديل الإضافة' : 'إضافة بالسعرات',
        body: html`<form id="quick-form" class="form" data-submit="quick-save" novalidate>
          <p class="hint">لوجبة خارج البيت أو طعام لا تريد حفظه.</p>
          ${dayNote(p.date)}${mealChips('quick-meal', quick.meal)}
          <label class="field"><span>الاسم (اختياري)</span><input name="name" autocomplete="off" value="${e ? e.name : ''}" placeholder="مثلًا: وجبة مطعم"></label>
          <label class="field field-big"><span>السعرات</span><input name="cal" inputmode="decimal" autocomplete="off" value="${v('cal')}" placeholder="0" data-autofocus></label>
          <div class="grid-3">${numberField('protein', 'بروتين (غ)', v('protein'))}${numberField('carbs', 'كربوهيدرات (غ)', v('carbs'))}${numberField('fat', 'دهون (غ)', v('fat'))}</div>
        </form>`,
        foot: html`<button type="submit" form="quick-form" class="btn btn-primary">${e ? 'حفظ التعديل' : 'أضف إلى يومي'}</button>
          ${e ? html`<div class="foot-tools"><button type="button" class="danger" data-act="entry-delete">${icon('trash')}حذف من يومي</button></div>` : ''}`,
      };
    },
    resume: () => {},
  });

  UI.on('quick-meal', (el) => {
    quick.meal = el.dataset.value;
    UI.press(el);
  });

  UI.onSubmit('quick-save', (form) => {
    if (Router.isBusy()) return; // نقرة مزدوجة أثناء الإغلاق
    const p = Router.params();
    const data = new FormData(form);
    const read = (k) => {
      const raw = String(data.get(k) || '').trim();
      return raw ? parseNum(raw) : 0;
    };
    const rawCal = String(data.get('cal') || '').trim();
    const n = { cal: read('cal'), protein: read('protein'), carbs: read('carbs'), fat: read('fat') };
    if (Object.values(n).some((x) => !(x >= 0))) return UI.toast('تأكد من الأرقام المدخلة');
    if (!rawCal) n.cal = n.protein * 4 + n.carbs * 4 + n.fat * 9;
    if (!(n.cal > 0) || n.cal > 20000) return UI.toast('اكتب عدد السعرات');
    const name = String(data.get('name') || '').trim() || 'إضافة سريعة';
    const nutrition = Store.scale(n, 1);
    if (p.entry) {
      const old = Store.entries(p.date).find((e) => e.id === p.entry);
      Store.updateEntry(p.date, p.entry, { name, meal: quick.meal, n: { ...old.n, ...n } });
      return Router.back(() => {
        App.refresh();
        UI.toast('تم حفظ التعديل');
      });
    }
    const entry = { id: Store.uid(), name, qty: 1, unit: 'quick', unitLabel: 'حصة', meal: quick.meal, n: nutrition };
    Store.addEntries(p.date, [entry]);
    UI.haptic();
    return Router.back(() => {
      App.refresh();
      addedToast(`أُضيفت ${int(n.cal)} سعرة إلى ${entry.meal}`, p.date, [entry.id]);
    });
  });

  // ---------- إنشاء طعام أو تعديله ----------
  let form = null;
  const MAIN = ['cal', 'protein', 'carbs', 'fat', 'fiber'];
  const EXTRA = ['sugar', 'satfat', 'sodium', 'cholesterol'];

  function photoPreview(f) {
    if (form.preview) return html`<img class="photo-preview" src="${form.preview}" alt="">`;
    if (form.removePhoto) return f?.image ? foodImg({ image: f.image, cat: f.cat, name: f.name, unit: f.unit }, 'photo-preview') : UI.placeholder(f?.cat, 'photo-preview');
    return f ? foodImg(f, 'photo-preview') : UI.placeholder('other', 'photo-preview');
  }
  const hasOwnPhoto = (f) => Boolean(form.preview || (!form.removePhoto && f && Photos.url(f.id)));
  const photoBlock = (f) => html`<div class="photo-pick">
    ${photoPreview(f)}
    <div>
      <label class="btn btn-soft">${icon('camera', 'd')}${hasOwnPhoto(f) ? 'غيّر الصورة' : 'أضف صورة'}<input type="file" accept="image/*" data-change="food-photo" class="visually-hidden"></label>
      ${hasOwnPhoto(f) ? html`<button type="button" class="link" data-act="food-photo-remove">إزالة صورتي</button>` : ''}
    </div>
  </div>`;

  Router.register('food-form', {
    render: (p) => {
      const editing = p.id !== undefined;
      const f = editing ? Store.libById(p.id) : null;
      if (editing && !f) return null;
      const key = JSON.stringify(p);
      if (!form || form.key !== key) form = { key, photo: null, preview: null, removePhoto: false, saving: false };
      const unit = f?.unit || 'g';
      const val = (k) => (f ? plain(f.n[k]) : '');
      const field = (k) => numberField(k, `${DATA.NUTRIENTS[k].label} (${DATA.NUTRIENTS[k].unit})`, val(k));
      return {
        title: editing ? 'تعديل الطعام' : 'طعام جديد',
        size: 'full',
        body: html`<form id="food-form" class="form" data-submit="food-save" novalidate>
          ${photoBlock(f)}
          <label class="field"><span>اسم الطعام</span><input name="name" autocomplete="off" value="${f ? f.name : p.name || ''}" placeholder="مثلًا: لبنة بلدية"></label>
          <div class="grid-2">
            <label class="field"><span>التصنيف</span><select name="cat">${Object.entries(DATA.CATS).map(([id, c]) => html`<option value="${id}" ${id === (f?.cat || 'other') ? UI.raw('selected') : ''}>${c.label}</option>`)}</select></label>
            <label class="field"><span>وحدة القياس</span><select name="unit" data-change="food-unit">${Object.entries(DATA.UNITS).map(([id, label]) => html`<option value="${id}" ${id === unit ? UI.raw('selected') : ''}>${label}</option>`)}</select></label>
          </div>
          <label class="field custom-unit" ${unit === 'custom' ? '' : UI.raw('hidden')}><span>اسم الوحدة</span><input name="unitLabel" autocomplete="off" value="${unit === 'custom' ? f?.unitLabel || '' : ''}" placeholder="مثلًا: صحن"></label>
          <fieldset>
            <legend>القيم الغذائية <span class="per-label">${perText(f || { unit })}</span></legend>
            <div class="grid-2">${MAIN.map(field)}</div>
            <button type="button" class="link" data-act="food-calc">${icon('sparkle', 'd')}احسب السعرات من الماكرو</button>
            <details class="more"><summary>قيم إضافية (اختيارية)</summary><div class="grid-2">${EXTRA.map(field)}</div></details>
          </fieldset>
        </form>`,
        foot: html`<button type="submit" form="food-form" class="btn btn-primary">${editing ? 'حفظ التعديل' : 'حفظ الطعام'}</button>
          ${editing ? html`<div class="foot-tools"><button type="button" class="danger" data-act="food-delete">${icon('trash')}حذف من مكتبتي</button></div>` : ''}`,
      };
    },
    resume: () => {},
    close: () => {
      if (form?.preview) URL.revokeObjectURL(form.preview);
    },
  });

  const formFood = () => (Router.params().id !== undefined ? Store.libById(Router.params().id) : null);
  const repaintPhoto = (el) => {
    const block = el.closest('.layer').querySelector('.photo-pick');
    const t = document.createElement('template');
    t.innerHTML = UI.render(photoBlock(formFood()));
    block.replaceWith(t.content.firstElementChild);
  };

  UI.onChange('food-photo', async (el) => {
    const file = el.files?.[0];
    if (!file) return;
    const layer = el.closest('.layer');
    try {
      const blob = await Photos.resize(file);
      if (!layer.isConnected || !form) return;
      if (form.preview) URL.revokeObjectURL(form.preview);
      form.photo = blob;
      form.preview = URL.createObjectURL(blob);
      form.removePhoto = false;
      repaintPhoto(layer.querySelector('.photo-pick'));
    } catch (err) {
      UI.toast(err.message || 'تعذّر فتح الصورة');
    }
  });
  UI.on('food-photo-remove', (el) => {
    if (form.preview) URL.revokeObjectURL(form.preview);
    form.photo = null;
    form.preview = null;
    form.removePhoto = true;
    repaintPhoto(el);
  });
  UI.onChange('food-unit', (el) => {
    const layer = el.closest('.layer');
    const unit = el.value;
    const custom = layer.querySelector('.custom-unit');
    custom.hidden = unit !== 'custom';
    layer.querySelector('.per-label').textContent = perText({ unit, unitLabel: unit === 'custom' ? 'وحدة' : DATA.UNITS[unit] });
  });
  UI.on('food-calc', (el) => {
    const f = el.closest('form');
    const v = (k) => parseNum(f.elements[k].value) || 0;
    const cal = v('protein') * 4 + v('carbs') * 4 + v('fat') * 9;
    if (!cal) return UI.toast('اكتب البروتين والكربوهيدرات والدهون أولًا');
    f.elements.cal.value = Math.round(cal);
  });

  UI.onSubmit('food-save', async (el) => {
    if (form.saving) return;
    const p = Router.params();
    const data = new FormData(el);
    const name = String(data.get('name') || '').trim();
    const unit = String(data.get('unit'));
    const unitLabel = unit === 'custom' ? String(data.get('unitLabel') || '').trim() : DATA.UNITS[unit];
    if (!name) return UI.toast('اكتب اسم الطعام');
    if (!unitLabel) return UI.toast('اكتب اسم الوحدة');
    const n = {};
    for (const k of DATA.NKEYS) {
      const raw = String(data.get(k) || '').trim();
      n[k] = raw ? parseNum(raw) : 0;
      if (!(n[k] >= 0)) return UI.toast(`تأكد من قيمة ${DATA.NUTRIENTS[k].label}`);
    }
    if (!String(data.get('cal') || '').trim()) n.cal = Math.round(n.protein * 4 + n.carbs * 4 + n.fat * 9);
    if (!n.cal && !String(data.get('cal') || '').trim()) return UI.toast('اكتب السعرات على الأقل');
    form.saving = true;
    const old = p.id !== undefined ? Store.libById(p.id) : null;
    const patch = { name, unit, unitLabel, cat: String(data.get('cat')), n };
    if (old) {
      if (old.unit !== unit) patch.serving = undefined;
      if (old.est && DATA.NKEYS.some((k) => Math.abs(old.n[k] - n[k]) > 0.01)) patch.est = false;
      patch.id = old.id;
    }
    const item = Store.saveFood(patch);
    try {
      if (form.photo) await Photos.put(item.id, form.photo);
      else if (form.removePhoto) await Photos.remove(item.id);
    } catch {
      UI.toast('حُفظ الطعام، لكن تعذّر حفظ الصورة');
    }
    if (Router.topName() !== 'food-form') return;
    if (p.meal) {
      pt = null;
      Router.replace({ src: `lib:${item.id}`, meal: p.meal, date: p.date }, 'portion');
      App.refresh();
    } else {
      Router.back(() => {
        App.refresh();
        UI.toast('حُفظ الطعام');
      });
    }
  });

  UI.on('food-edit', (el) => {
    form = null;
    Router.open('food-form', { id: Number(el.dataset.id) });
  });
  UI.on('new-food', (el) => {
    form = null;
    const top = Router.topName();
    const params = top === 'add' ? { meal: Router.params().meal, date: Router.params().date } : {};
    const name = el.dataset.name || (top === 'add' ? add.q.trim() : '');
    if (name) params.name = name;
    if (top === 'actions') Router.replace(params, 'food-form');
    else Router.open('food-form', params);
  });
  UI.on('food-delete', async () => {
    const id = Router.params().id;
    const f = Store.libById(id);
    if (!f) return;
    const ok = await Router.confirm({ title: 'حذف من مكتبتي', text: `سيُحذف «${f.name}» من مكتبتك، ويبقى سجلّ الأيام السابقة كما هو.`, ok: 'احذف', danger: true });
    if (!ok) return;
    const removed = Store.deleteFood(id);
    Router.closeAll(() => {
      App.refresh();
      UI.toast('حُذف من مكتبتك', {
        action: 'تراجع',
        onAction: () => {
          Store.restoreFood(removed);
          App.refresh();
        },
      });
      setTimeout(() => {
        if (!Store.libById(id)) Photos.remove(id).catch(() => {});
      }, 8000);
    });
  });

  // ---------- الوجبات الجاهزة ----------
  Router.register('save-meal', {
    render: (p) => {
      const items = Store.entries(p.date).filter((e) => e.meal === p.meal);
      if (!items.length) return null;
      return {
        title: 'حفظ كوجبة جاهزة',
        body: html`<form id="meal-form" class="form" data-submit="meal-save" novalidate>
          <label class="field"><span>اسم الوجبة</span><input name="name" autocomplete="off" value="${p.meal} المعتاد" data-autofocus></label>
          <ul class="mini-list">${items.map((e) => html`<li><span>${e.name}</span><span>${qtyText(e.qty, e.unit, e.unitLabel)}</span></li>`)}</ul>
        </form>`,
        foot: html`<button type="submit" form="meal-form" class="btn btn-primary">حفظ الوجبة</button>`,
      };
    },
    resume: () => {},
  });
  UI.on('save-meal', (el) => Router.open('save-meal', { meal: el.dataset.meal, date: Home.getDate() }));
  UI.onSubmit('meal-save', (el) => {
    if (Router.isBusy()) return; // نقرة مزدوجة أثناء الإغلاق
    const p = Router.params();
    const name = String(new FormData(el).get('name') || '').trim();
    if (!name) return UI.toast('اكتب اسمًا للوجبة');
    const items = Store.entries(p.date)
      .filter((e) => e.meal === p.meal)
      .map(({ id, meal, ...rest }) => ({ ...rest, n: { ...rest.n } }));
    Store.S.meals.unshift({ id: Store.uid(), name, items });
    Store.save('meals');
    Router.back(() => {
      App.refresh();
      UI.toast('حُفظت الوجبة، تجدها في «وجباتي»');
    });
  });

  let mealState = null;
  const findMeal = (id) => Store.S.meals.find((m) => m.id === id);

  function logMeal(m, meal, date) {
    const entries = m.items.map((i) => ({ ...i, id: Store.uid(), meal, n: { ...i.n } }));
    Store.addEntries(date, entries);
    UI.haptic();
    return entries.map((e) => e.id);
  }

  Router.register('meal', {
    render: (p) => {
      const m = findMeal(p.id);
      if (!m) return null;
      const key = JSON.stringify(p);
      if (!mealState || mealState.key !== key) mealState = { key, meal: p.meal };
      const t = mealTotals(m);
      return {
        title: m.name,
        body: html`${dayNote(p.date)}${mealChips('meal-meal', mealState.meal)}
          <ul class="mini-list">${m.items.map((i) => html`<li><span>${i.name}<small>${qtyText(i.qty, i.unit, i.unitLabel)}</small></span><span>${int(i.n.cal)} سعرة</span></li>`)}</ul>
          <p class="meal-sum"><span>المجموع</span><b>${int(t.cal)} سعرة</b><b>بروتين ${dec(t.protein)} غ</b></p>`,
        foot: html`<button type="button" class="btn btn-primary" data-act="meal-add">أضف إلى ${mealState.meal}</button>
          <div class="foot-tools"><button type="button" class="danger" data-act="meal-delete">${icon('trash')}حذف الوجبة</button></div>`,
      };
    },
  });

  UI.on('open-meal', (el) => {
    const { meal, date } = target();
    mealState = null;
    Router.open('meal', { id: el.dataset.id, meal, date });
  });
  UI.on('meal-meal', (el) => {
    mealState.meal = el.dataset.value;
    UI.press(el);
    el.closest('.layer').querySelector('[data-act="meal-add"]').textContent = `أضف إلى ${mealState.meal}`;
  });
  UI.on('meal-add', () => {
    if (Router.isBusy()) return; // نقرة مزدوجة أثناء الإغلاق
    const p = Router.params();
    const m = findMeal(p.id);
    if (!m) return Router.back();
    const meal = mealState.meal;
    const ids = logMeal(m, meal, p.date);
    return Router.back(() => {
      App.refresh();
      addedToast(`أُضيفت «${m.name}» إلى ${meal}`, p.date, ids);
    });
  });
  UI.on('quick-add-meal', (el) => {
    const m = findMeal(el.dataset.id);
    if (!m) return;
    const { meal, date } = target();
    const ids = logMeal(m, meal, date);
    App.refresh();
    addedToast(`أُضيفت «${m.name}» إلى ${meal}`, date, ids);
  });
  UI.on('meal-delete', async () => {
    const id = Router.params().id;
    const index = Store.S.meals.findIndex((m) => m.id === id);
    if (index < 0) return;
    const m = Store.S.meals[index];
    const ok = await Router.confirm({ title: 'حذف الوجبة', text: `سيُحذف «${m.name}» من وجباتك الجاهزة.`, ok: 'احذف', danger: true });
    if (!ok) return;
    Store.S.meals.splice(Store.S.meals.indexOf(m), 1);
    Store.save('meals');
    Router.back(() => {
      App.refresh();
      UI.toast('حُذفت الوجبة', {
        action: 'تراجع',
        onAction: () => {
          Store.S.meals.splice(index, 0, m);
          Store.save('meals');
          App.refresh();
        },
      });
    });
  });

  // ---------- قائمة زر (+) ----------
  Router.register('actions', {
    render: () => ({
      title: 'ماذا تضيف؟',
      body: html`<div class="actions">
        ${[
          ['fab-food', 'bowl-food', 'طعام', 'من أطعمتك أو الجاهزة'],
          ['fab-quick', 'fire', 'سعرات فقط', 'لوجبة خارج البيت'],
          ['fab-water', 'drop', 'كوب ماء', `${int(Store.S.settings.cup)} مل`],
          ['fab-weight', 'scales', 'وزني', 'سجّل قياسًا'],
          ['fab-activity', 'person-simple-run', 'نشاط', 'مشي، حديد، كرة'],
          ['new-food', 'sparkle', 'طعام جديد', 'احفظه في مكتبتك'],
        ].map(([act, ic, title, sub]) => html`<button type="button" data-act="${act}">${icon(ic, 'd')}<b>${title}</b><span>${sub}</span></button>`)}
      </div>`,
    }),
  });
  UI.on('fab', () => Router.open('actions'));
  UI.on('fab-food', () => startAdd(mealNow(), logDate()));
  UI.on('fab-quick', () => {
    quick = null;
    Router.replace({ meal: mealNow(), date: logDate() }, 'quick');
  });
  UI.on('fab-water', () => {
    if (Router.isBusy()) return; // نقرة مزدوجة أثناء الإغلاق
    const date = logDate();
    const before = Store.water(date);
    Store.setWater(date, before + Store.S.settings.cup);
    UI.haptic();
    Router.back(() => {
      App.refresh();
      UI.toast(`أُضيف كوب ماء، المجموع ${dec(Store.water(date) / 1000, 2)} لتر`, {
        action: 'تراجع',
        onAction: () => {
          Store.setWater(date, before);
          App.refresh();
        },
      });
    });
  });
  UI.on('fab-weight', () => Router.replace({ date: logDate() }, 'weight'));
  UI.on('fab-activity', () => Router.replace({ date: logDate() }, 'activity'));

  return { mealNow, logDate, startAdd, resolve, catalog, aliasOf, mealTotals, countText };
})();
