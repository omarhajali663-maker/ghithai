/* صفحة الأطعمة: مكتبتي، كل الأطعمة، والوجبات الجاهزة */
'use strict';
const Foods = (() => {
  const { html, icon, int, dec, qtyText, foodImg } = UI;
  let view = ''; // mine | all | meals
  let q = '';
  let cat = 'all'; // all | fav | معرّف تصنيف
  let order = null; // ترتيب مثبّت حتى لا تتحرك البطاقات تحت إصبعك
  let signature = '';

  const SORTS = [
    ['recent', 'المستخدمة مؤخرًا'],
    ['most', 'الأكثر تكرارًا'],
    ['protein', 'الأغنى بالبروتين'],
    ['lowcal', 'الأقل سعرات'],
    ['name', 'حسب الاسم'],
  ];

  const keyOf = (f) => `${f.name}|${f.unit}`;

  function currentView() {
    if (!view) view = Store.S.foods.length ? 'mine' : 'all';
    return view;
  }

  const source = () => (currentView() === 'mine' ? Store.S.foods.map((food) => ({ food, src: `lib:${food.id}` })) : Log.catalog());

  function comparator(sort, usage) {
    const use = (f) => usage.get(keyOf(f));
    // الأحدث إضافةً أولًا لما لم يُستخدم بعد
    const rank = new Map();
    Store.S.foods.forEach((f, i) => rank.set(keyOf(f), -i - 1));
    DATA.READY.forEach((f, i) => rank.has(keyOf(f)) || rank.set(keyOf(f), i));
    const tie = (a, b) => (rank.get(keyOf(a.food)) ?? 0) - (rank.get(keyOf(b.food)) ?? 0);
    const density = (f) => f.n.protein / Math.max(f.n.cal, 1);
    const portion = (f) => Store.nutritionFor(f, Store.defaultQty(f, usage)).cal;
    const by = {
      recent: (a, b) => (use(b.food)?.last || '').localeCompare(use(a.food)?.last || '') || (use(b.food)?.count || 0) - (use(a.food)?.count || 0),
      most: (a, b) => (use(b.food)?.count || 0) - (use(a.food)?.count || 0),
      protein: (a, b) => density(b.food) - density(a.food),
      lowcal: (a, b) => portion(a.food) - portion(b.food),
      name: (a, b) => a.food.name.localeCompare(b.food.name, 'ar'),
    };
    const main = by[sort] || by.recent;
    return (a, b) => main(a, b) || tie(a, b);
  }

  function arrange(items, usage) {
    if (!order) {
      const sorted = [...items].sort(comparator(Store.S.settings.foodSort, usage));
      order = new Map(sorted.map((it, i) => [keyOf(it.food), i]));
      return sorted;
    }
    // الجديد يظهر في الأعلى، وما سبقه يبقى في مكانه
    const pos = (it) => order.get(keyOf(it.food)) ?? -1;
    return [...items].sort((a, b) => pos(a) - pos(b));
  }

  const inCategory = (food) => cat === 'all' || (cat === 'fav' ? Boolean(food.fav) : (food.cat || 'other') === cat);
  const inSearch = (food) => !q.trim() || UI.matches(q, food.name, Log.aliasOf(food));

  function card({ food, src, qty, n }) {
    const amount = qtyText(qty, food.unit, food.unitLabel);
    return html`<li class="food-card">
      <button type="button" class="food-open" data-act="open-portion" data-src="${src}" data-qty="${qty}">
        ${foodImg(food, 'food-img')}
        <span class="food-name">${food.name}</span>
        <span class="food-meta"><b>${int(n.cal)}</b> سعرة في ${amount}</span>
        <span class="food-protein">${icon('egg', 'd')}${dec(n.protein)} غ بروتين</span>
      </button>
      <button type="button" class="food-fav" data-act="food-fav" data-src="${src}" aria-pressed="${String(Boolean(food.fav))}" aria-label="${food.name} في المفضلة">${icon('star', food.fav ? 'f' : 'r')}</button>
      <button type="button" class="food-add" data-act="quick-add-food" data-src="${src}" data-qty="${qty}" aria-label="أضف ${amount} من ${food.name} إلى يومك">${icon('plus', 'b')}</button>
    </li>`;
  }

  function chipsRow(items) {
    const present = new Set(items.map(({ food }) => food.cat || 'other'));
    const hasFav = items.some(({ food }) => food.fav);
    if (cat !== 'all' && cat !== 'fav' && !present.has(cat)) cat = 'all';
    const options = [['all', 'الكل']];
    if (hasFav || cat === 'fav') options.push(['fav', 'المفضلة', 'star']);
    for (const [id, c] of Object.entries(DATA.CATS)) if (present.has(id)) options.push([id, c.label, c.icon]);
    return UI.chips('foods-cat', options, cat, 'scroll cat-chips');
  }

  const toAll = html`<button type="button" class="btn btn-soft" data-act="foods-view" data-value="all">تصفّح كل الأطعمة</button>`;
  const create = (name = '') =>
    html`<button type="button" class="btn btn-soft" data-act="new-food" data-name="${name}">${icon('plus', 'b')}${name ? `أنشئ «${name}»` : 'طعام جديد'}</button>`;

  /* يبني محتوى الصفحة تحت التبويبات، مع بصمة تكشف إن تغيّر شيء فعلًا */
  function body() {
    if (currentView() === 'meals') return mealsView();
    const all = source();
    if (view === 'mine' && !all.length) {
      return { sig: 'empty-mine', content: UI.empty('مكتبتك فارغة', 'أضف إليها ما تأكله عادةً من «كل الأطعمة»، أو أنشئ طعامك بنفسك.', html`<div class="empty-actions">${toAll}${create()}</div>`) };
    }
    const usage = Store.usage();
    const chips = chipsRow(all);
    const items = arrange(all.filter(({ food }) => inCategory(food) && inSearch(food)), usage).map((it) => {
      const qty = Store.defaultQty(it.food, usage);
      return { ...it, qty, n: Store.nutritionFor(it.food, qty) };
    });
    const sort = Store.S.settings.foodSort;
    const tools = html`<div class="list-tools">
      <p>${items.length ? UI.count(items.length, UI.FORMS.food) : ''}</p>
      <label class="sort">${icon('sort-ascending')}<span class="visually-hidden">الترتيب</span>
        <select data-change="foods-sort">${SORTS.map(([id, label]) => html`<option value="${id}" ${id === sort ? UI.raw('selected') : ''}>${label}</option>`)}</select>
      </label>
    </div>`;
    let content;
    if (items.length) content = html`<ul class="food-grid">${items.map(card)}</ul>`;
    else if (q.trim()) {
      content = UI.empty(
        'لا توجد نتائج',
        `لم نجد «${q.trim()}»${view === 'mine' ? ' في مكتبتك' : ''}.`,
        html`<div class="empty-actions">${view === 'mine' ? html`<button type="button" class="btn btn-soft" data-act="foods-view" data-value="all">ابحث في كل الأطعمة</button>` : ''}${create(q.trim())}</div>`,
      );
    } else if (cat === 'fav') content = UI.empty('لا مفضلة بعد', 'اضغط النجمة على أي طعام ليظهر هنا.');
    else content = UI.empty('لا شيء هنا', 'جرّب تصنيفًا آخر.');
    const sig = JSON.stringify([view, cat, sort, q, items.map((i) => [i.src, i.food.name, i.food.cat, i.qty, Math.round(i.n.cal), Math.round(i.n.protein * 10), Boolean(i.food.fav), UI.photoSrc(i.food)])]);
    return { sig, content: html`${chips}${tools}${content}` };
  }

  function mealCard(m) {
    const t = Log.mealTotals(m);
    return html`<li class="saved-card">
      <button type="button" class="saved-open" data-act="open-meal" data-id="${m.id}">
        <span class="saved-name">${m.name}</span>
        <span class="saved-items">${m.items.map((i) => i.name).join('، ')}</span>
        <span class="saved-sum"><span><b>${int(t.cal)}</b> سعرة</span><span>${dec(t.protein)} غ بروتين</span><span>${Log.countText(m.items.length)}</span></span>
      </button>
      <button type="button" class="food-add" data-act="quick-add-meal" data-id="${m.id}" aria-label="أضف وجبة ${m.name} إلى يومك">${icon('plus', 'b')}</button>
    </li>`;
  }

  function mealsView() {
    const meals = Store.S.meals.filter((m) => !q.trim() || UI.matches(q, m.name, ...m.items.map((i) => i.name)));
    let content;
    if (!Store.S.meals.length) {
      content = UI.empty('لا وجبات محفوظة بعد', 'من صفحة اليوم، اضغط «احفظها كوجبة جاهزة» تحت أي وجبة فيها صنفان أو أكثر، ثم أضفها هنا بضغطة واحدة.');
    } else if (!meals.length) content = UI.empty('لا توجد نتائج', `لا وجبة تطابق «${q.trim()}».`);
    else content = html`<ul class="saved-list">${meals.map(mealCard)}</ul>`;
    return { sig: JSON.stringify(['meals', q, meals]), content };
  }

  function render(root) {
    const { sig, content } = body();
    const full = JSON.stringify([view, Store.S.foods.length, Store.S.meals.length, sig]);
    if (full === signature && root.childElementCount) return;
    signature = full;
    const scroll = root.querySelector('.cat-chips')?.scrollLeft || 0;
    UI.paint(
      root,
      html`<header class="page-head">
          <div><h1>الأطعمة</h1><p>${Store.S.foods.length ? `في مكتبتك ${UI.count(Store.S.foods.length, UI.FORMS.food)}` : 'أطعمتك ووجباتك في مكان واحد'}</p></div>
          <button type="button" class="btn btn-primary btn-sm" data-act="new-food">${icon('plus', 'b')}طعام جديد</button>
        </header>
        <label class="search">${icon('magnifying-glass')}<input type="search" data-input="foods-q" value="${q}" placeholder="${view === 'meals' ? 'ابحث في وجباتك' : 'ابحث عن طعام'}" autocomplete="off" enterkeyhint="search" aria-label="بحث"></label>
        ${UI.segmented(
          'foods-view',
          [
            ['mine', 'مكتبتي'],
            ['all', 'كل الأطعمة'],
            ['meals', 'وجباتي'],
          ],
          view,
        )}
        <div class="foods-body">${content}</div>`,
    );
    const chips = root.querySelector('.cat-chips');
    if (chips) chips.scrollLeft = scroll;
  }

  /* تحديث النتائج فقط أثناء الكتابة، دون إعادة رسم حقل البحث */
  function repaint() {
    const root = document.getElementById('screen-foods');
    const host = root.querySelector('.foods-body');
    const scroll = host.querySelector('.cat-chips')?.scrollLeft || 0;
    const { sig, content } = body();
    signature = JSON.stringify([view, Store.S.foods.length, Store.S.meals.length, sig]);
    UI.paint(host, content);
    const chips = host.querySelector('.cat-chips');
    if (chips) chips.scrollLeft = scroll;
  }

  const enter = () => {
    order = null;
    signature = '';
  };

  UI.onInput('foods-q', (el) => {
    q = el.value;
    if (q.trim()) cat = 'all';
    order = null;
    repaint();
  });
  UI.on('foods-view', (el) => {
    view = el.dataset.value;
    cat = 'all';
    enter();
    const root = document.getElementById('screen-foods');
    render(root);
    root.querySelector(`.seg [data-value="${view}"]`)?.focus({ preventScroll: true });
  });
  UI.on('foods-cat', (el) => {
    cat = el.dataset.value;
    order = null;
    repaint();
  });
  UI.onChange('foods-sort', (el) => {
    Store.S.settings.foodSort = el.value;
    Store.save('settings');
    order = null;
    repaint();
  });
  UI.on('food-fav', (el) => {
    const food = Log.resolve(el.dataset.src);
    if (!food) return;
    let lib = food.id !== undefined ? food : Store.libMatch(food.name, food.unit);
    if (lib) {
      lib.fav = !lib.fav;
      Store.save('foods');
    } else lib = Store.addToLibrary(food, { fav: true });
    UI.haptic();
    App.refresh();
    UI.toast(lib.fav ? `أضيف ${lib.name} إلى المفضلة` : `أزيل ${lib.name} من المفضلة`);
  });

  return { render, enter };
})();
