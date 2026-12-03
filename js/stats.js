/* صفحة التقدّم: ملخص الفترة، رسم السعرات، شهر الوردات، الوزن، توزيع الماكرو، والأهداف */
'use strict';
const Stats = (() => {
  const { html, icon, int, dec } = UI;
  let range = 7;
  let shown = null; // الشهر المعروض { y, m }

  const STATUS = {
    good: 'تحت 90% من الهدف',
    near: 'قريب من الهدف',
    reached: 'وصل الهدف',
    over: 'تجاوزه بـ100 أو أكثر',
  };
  const WEEK_HEAD = ['س', 'ح', 'ن', 'ث', 'ر', 'خ', 'ج'];

  const dayData = (k) => {
    const logged = Store.entries(k).length > 0;
    return { k, logged, st: Store.status(k), t: logged ? Store.totals(k) : null };
  };

  /* المتوسطات من الأيام المسجّلة فقط، دون اليوم الحالي لأنه لم ينتهِ */
  function summary(days) {
    const today = D.key();
    let used = days.filter((d) => d.logged && d.k !== today);
    const withToday = !used.length;
    if (withToday) used = days.filter((d) => d.logged);
    const avg = (k) => (used.length ? used.reduce((s, d) => s + d.t[k], 0) / used.length : 0);
    return {
      used,
      withToday,
      cal: avg('cal'),
      protein: avg('protein'),
      carbs: avg('carbs'),
      fat: avg('fat'),
      fiber: avg('fiber'),
      within: used.filter((d) => d.st.id === 'near' || d.st.id === 'reached').length,
    };
  }

  const kpi = (label, value, unit, note, ic) =>
    html`<li class="kpi">
      <span class="kpi-label">${icon(ic, 'd')}${label}</span>
      <span class="kpi-value"><b>${value}</b>${unit ? html`<small>${unit}</small>` : ''}</span>
      <span class="kpi-note">${note}</span>
    </li>`;

  function kpis(s) {
    const g = Store.S.goals;
    const streak = Store.streak();
    const none = !s.used.length;
    return html`<ul class="kpis">
      ${kpi('متوسط السعرات', none ? '—' : int(s.cal), '', `هدفك ${int(g.cal)}`, 'fire')}
      ${kpi('متوسط البروتين', none ? '—' : int(s.protein), none ? '' : 'غ', `هدفك ${int(g.protein)} غ`, 'egg')}
      ${kpi('أيام قريبة من الهدف', none ? '—' : int(s.within), '', none ? 'لا أيام مسجّلة' : `من ${UI.count(s.used.length, UI.FORMS.day)} مسجّلة`, 'target')}
      ${kpi('تسجيل متتالٍ', int(streak.current), '', `أفضل سلسلة ${int(streak.best)}`, 'calendar-check')}
    </ul>`;
  }

  // ---------- رسم السعرات ----------
  function series(days) {
    if (range < 90) {
      return days.map((d, i) => {
        const fromEnd = days.length - 1 - i;
        const tick = range === 7 ? (fromEnd ? D.weekday(d.k) : 'اليوم') : fromEnd % 5 === 0 ? String(D.parse(d.k).getDate()) : '';
        return {
          value: d.logged ? d.st.consumed : 0,
          status: d.st.id,
          title: D.long(d.k),
          text: d.logged ? `${int(d.st.consumed)} سعرة` : 'لا تسجيل',
          tick,
        };
      });
    }
    // 13 أسبوعًا: متوسط الأيام المسجّلة في كل أسبوع
    return Array.from({ length: 13 }, (_, w) => {
      const end = D.add(D.key(), -7 * (12 - w));
      const week = D.range(end, 7).map(dayData).filter((d) => d.logged);
      const mean = (f) => (week.length ? week.reduce((s, d) => s + f(d), 0) / week.length : 0);
      const value = Math.round(mean((d) => d.st.consumed));
      const date = D.parse(end);
      return {
        value,
        status: Store.statusId(value, Math.round(mean((d) => d.st.budget)) || Store.S.goals.cal),
        title: `${D.day(D.add(end, -6))} – ${D.day(end)}`,
        text: week.length ? `${int(value)} سعرة يوميًا` : 'لا تسجيل',
        tick: (12 - w) % 3 === 0 ? `${date.getDate()}/${date.getMonth() + 1}` : '',
      };
    });
  }

  function chartCard(items) {
    const any = items.some((i) => i.value > 0);
    return html`<section class="card">
      <header class="card-head"><h2>السعرات</h2><p>${range === 90 ? 'متوسط اليوم في كل أسبوع' : 'يومًا بيوم'}</p></header>
      ${any
        ? html`<div class="chart" data-chart="cal"></div>
          <ul class="legend">${Object.entries(STATUS).map(([id, label]) => html`<li class="st-${id}"><i></i>${label}</li>`)}</ul>
          <details class="more"><summary>الأرقام في جدول</summary>
            <table class="data-table">
              <thead><tr><th scope="col">${range === 90 ? 'الأسبوع' : 'اليوم'}</th><th scope="col">السعرات</th><th scope="col">الحالة</th></tr></thead>
              <tbody>${[...items].reverse().filter((i) => i.value > 0).map((i) => html`<tr><th scope="row">${i.title}</th><td>${int(i.value)}</td><td>${STATUS[i.status]}</td></tr>`)}</tbody>
            </table>
          </details>`
        : html`<p class="muted">سجّل ما تأكله لترى هنا كيف تتغيّر سعراتك.</p>`}
    </section>`;
  }

  // ---------- شهر الوردات ----------
  function monthGrid(y, m, act, selected = '') {
    const offset = (new Date(y, m, 1, 12).getDay() + 1) % 7; // الأسبوع يبدأ السبت
    const length = new Date(y, m + 1, 0).getDate();
    const today = D.key();
    const cells = Array.from({ length: offset }, () => html`<span class="cell blank"></span>`);
    for (let day = 1; day <= length; day++) {
      const k = D.key(new Date(y, m, day, 12));
      if (k > today) {
        cells.push(html`<span class="cell future"><span class="cell-num">${day}</span></span>`);
        continue;
      }
      const p = Store.dayProgress(k);
      const info = p.logged ? `${int(Store.status(k).consumed)} سعرة` : 'لا تسجيل';
      cells.push(html`<button type="button" class="cell${k === today ? ' is-today' : ''}" data-act="${act}" data-day="${k}" aria-pressed="${String(k === selected)}" aria-label="${D.long(k)}، ${info}">
        ${Charts.tile(p)}<span class="cell-num">${day}</span>
      </button>`);
    }
    return html`<div class="month">
      <div class="month-days" aria-hidden="true">${WEEK_HEAD.map((d) => html`<span>${d}</span>`)}</div>
      <div class="month-grid">${cells}</div>
    </div>`;
  }

  function monthHead(state, act) {
    const now = D.parse(D.key());
    const atEnd = state.y === now.getFullYear() && state.m === now.getMonth();
    const first = Object.keys(Store.S.logs).filter(D.isKey).sort()[0] || D.key();
    const atStart = `${state.y}-${String(state.m + 1).padStart(2, '0')}` <= first.slice(0, 7);
    return html`<header class="month-head">
      <button type="button" class="ib" data-act="${act}" data-d="-1" aria-label="الشهر السابق" ${atStart ? UI.raw('disabled') : ''}>${icon('caret-right', 'b')}</button>
      <h2>${D.month(state.y, state.m)}</h2>
      <button type="button" class="ib" data-act="${act}" data-d="1" aria-label="الشهر التالي" ${atEnd ? UI.raw('disabled') : ''}>${icon('caret-left', 'b')}</button>
    </header>`;
  }

  const stepMonth = (state, d) => {
    const date = new Date(state.y, state.m + d, 1, 12);
    return { y: date.getFullYear(), m: date.getMonth() };
  };
  const currentMonth = () => {
    const now = D.parse(D.key());
    return { y: now.getFullYear(), m: now.getMonth() };
  };

  const petalKey = () => html`<div class="petal-key">
    <span class="k-cal">السعرات</span>
    <span class="k-protein">البروتين</span>
    ${Charts.tile({ cal: 1, protein: 1, fiber: 1, water: 1, status: 'good' }, 'key-tile')}
    <span class="k-water">الماء</span>
    <span class="k-fiber">الألياف</span>
  </div>`;

  function monthCard() {
    shown ||= currentMonth();
    return html`<section class="card month-card">
      ${monthHead(shown, 'stats-month')}
      ${monthGrid(shown.y, shown.m, 'stats-day')}
      ${petalKey()}
      <p class="muted center">كل يوم وردة، وتكبر بتلاتها كلما اقتربت من أهدافك. اضغط يومًا لتفتحه.</p>
    </section>`;
  }

  // ---------- الوزن ----------
  function weightData() {
    const all = Store.weightEntries();
    if (!all.length) return null;
    const since = D.add(D.key(), -179);
    let visible = all.filter(([k]) => k >= since);
    if (visible.length < 2) visible = all.slice(-12);
    return { all, visible };
  }

  const targetWeight = () => {
    const p = Store.S.profile;
    return p && (p.goal === 'lose' || p.goal === 'gain') ? Store.num(p.targetWeight) || null : null;
  };

  function weightCard() {
    const w = weightData();
    const button = html`<button type="button" class="btn btn-soft btn-sm" data-act="open-weight">${icon('plus', 'b')}سجّل وزنك</button>`;
    if (!w) {
      return html`<section class="card">
        <header class="card-head"><h2>الوزن</h2>${button}</header>
        <p class="muted">سجّل وزنك مرة أو مرتين بالأسبوع، في الصباح إن أمكن، لترى اتجاهه الحقيقي.</p>
      </section>`;
    }
    const [, kg] = w.all[w.all.length - 1];
    const [fromKey, fromKg] = w.visible[0];
    const change = Math.round((kg - fromKg) * 10) / 10;
    const target = targetWeight();
    const left = target ? Math.round((kg - target) * 10) / 10 : 0;
    const changeText = w.visible.length < 2 ? D.day(fromKey) : change === 0 ? `ثابت منذ ${D.day(fromKey)}` : `${change < 0 ? 'أقل' : 'أكثر'} بـ ${dec(Math.abs(change))} كغ منذ ${D.day(fromKey)}`;
    return html`<section class="card">
      <header class="card-head"><h2>الوزن</h2>${button}</header>
      <div class="weight-now">
        <p><b>${dec(kg)}</b><small>كغ</small></p>
        <p class="muted">${changeText}${target ? html`<br>${Math.abs(left) < 0.05 ? 'وصلت لوزنك المستهدف' : `هدفك ${dec(target)} كغ، باقي ${dec(Math.abs(left))} كغ`}` : ''}</p>
      </div>
      <div class="chart" data-chart="weight"></div>
      <ul class="mini-list weight-list">
        ${[...w.all].reverse().slice(0, 5).map(([k, v]) => html`<li><span>${D.relative(k)}</span><span><b>${dec(v)}</b> كغ</span><button type="button" class="ib ib-sm" data-act="weight-delete" data-day="${k}" aria-label="احذف وزن ${D.day(k)}">${icon('trash')}</button></li>`)}
      </ul>
    </section>`;
  }

  // ---------- توزيع الماكرو ----------
  function macroCard(s) {
    const g = Store.S.goals;
    const parts = (v) =>
      [
        ['protein', 4],
        ['carbs', 4],
        ['fat', 9],
      ].map(([k, per]) => ({ label: DATA.NUTRIENTS[k].label, value: v[k] * per, color: `--n-${k}` }));
    return html`<section class="card">
      <header class="card-head"><h2>من أين تأتي سعراتك</h2><p>متوسط اليوم</p></header>
      ${s.used.length ? Charts.split(parts(s), 'أكلت') : ''}
      ${Charts.split(parts(g), 'هدفك')}
      <ul class="macro-legend">
        ${['protein', 'carbs', 'fat', 'fiber'].map(
          (k) => html`<li style="--c:var(--n-${k})"><i></i><span>${DATA.NUTRIENTS[k].label}</span><b>${s.used.length ? int(s[k]) : '—'}</b><small>من ${int(g[k])} غ</small></li>`,
        )}
      </ul>
    </section>`;
  }

  // ---------- الهدف ----------
  function goalProgress() {
    const p = Store.S.profile;
    const target = targetWeight();
    const now = Store.latestWeight();
    if (!target || !now) return null;
    const first = Store.weightEntries()[0]?.[1] || Store.num(p.weight);
    const total = p.goal === 'lose' ? first - target : target - first;
    if (!(total > 0.05)) return null;
    const done = p.goal === 'lose' ? first - now : now - first;
    return { first, target, ratio: Math.max(0, Math.min(1, done / total)) };
  }

  function goalCard() {
    const type = DATA.GOAL_TYPES.find((x) => x.id === Store.S.profile?.goal);
    const g = Store.S.goals;
    const progress = type ? goalProgress() : null;
    const rows = [
      ['السعرات', int(g.cal), 'سعرة'],
      ['البروتين', int(g.protein), 'غ'],
      ['الكربوهيدرات', int(g.carbs), 'غ'],
      ['الدهون', int(g.fat), 'غ'],
      ['الألياف', int(g.fiber), 'غ'],
      ['الماء', dec(Store.S.settings.waterGoal / 1000, 2), 'لتر'],
    ];
    return html`<section class="card">
      ${type
        ? html`<div class="goal-head"><span class="goal-ic">${icon(type.icon, 'd')}</span><div><h2>${type.label}</h2><p class="muted">أهدافك اليومية</p></div></div>`
        : html`<header class="card-head"><h2>أهدافك اليومية</h2></header>
          <p class="muted">أكمل ملفك لنحسب أهدافًا تناسب جسمك ونشاطك.</p>
          <button type="button" class="btn btn-primary" data-act="start-onboard">احسب أهدافي</button>`}
      ${progress
        ? html`<div class="goal-progress">
            <span class="meter" role="meter" aria-label="التقدّم نحو الوزن المستهدف" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(progress.ratio * 100)}"><span style="width:${progress.ratio * 100}%"></span></span>
            <p><span>البداية ${dec(progress.first)} كغ</span><b>${Math.round(progress.ratio * 100)}%</b><span>الهدف ${dec(progress.target)} كغ</span></p>
          </div>`
        : ''}
      <dl class="goal-rows">${rows.map(([label, value, unit]) => html`<div><dt>${label}</dt><dd><b>${value}</b> ${unit}</dd></div>`)}</dl>
      <div class="btn-row">
        <button type="button" class="btn btn-soft" data-act="open-goals">${icon('pencil-simple')}عدّل الأهداف</button>
        ${type ? html`<button type="button" class="btn btn-soft" data-act="open-profile">${icon('user', 'd')}بياناتي</button>` : ''}
      </div>
    </section>`;
  }

  function render(root) {
    const days = D.range(D.key(), range).map(dayData);
    const s = summary(days);
    const items = series(days);
    const scroll = root.querySelector('details')?.open;
    UI.paint(
      root,
      html`<header class="page-head"><div><h1>التقدّم</h1><p>${s.used.length && !s.withToday ? 'المتوسطات دون اليوم الحالي' : 'صورة عن آخر فترة'}</p></div></header>
        ${UI.segmented(
          'stats-range',
          [
            [7, '7 أيام'],
            [30, '30 يومًا'],
            [90, '90 يومًا'],
          ],
          range,
        )}
        ${kpis(s)}${chartCard(items)}${monthCard()}${weightCard()}${macroCard(s)}${goalCard()}`,
    );
    if (scroll) root.querySelector('details').open = true;
    draw(root, items);
  }

  function draw(root, items) {
    const cal = root.querySelector('[data-chart="cal"]');
    if (cal) {
      Charts.bars(cal, {
        items,
        goal: Store.S.goals.cal,
        label: `رسم بياني للسعرات في آخر ${range} يومًا مقارنة بالهدف`,
      });
    }
    const weight = root.querySelector('[data-chart="weight"]');
    const w = weightData();
    if (weight && w) {
      const points = w.visible.map(([key, value]) => ({ key, value }));
      Charts.line(weight, { points, target: targetWeight(), from: points[0].key, to: D.key(), label: 'رسم بياني لتغيّر وزنك' });
    }
  }

  const root = () => document.getElementById('screen-stats');

  UI.on('stats-range', (el) => {
    range = Number(el.dataset.value);
    render(root());
    root().querySelector(`.seg [data-value="${range}"]`)?.focus({ preventScroll: true });
  });
  UI.on('stats-month', (el) => {
    shown = stepMonth(shown, Number(el.dataset.d));
    render(root());
  });
  UI.on('stats-day', (el) => {
    Home.setDate(el.dataset.day);
    Router.go('home');
  });
  UI.on('weight-delete', (el) => {
    const k = el.dataset.day;
    const kg = Store.removeWeight(k);
    App.refresh();
    UI.toast('حُذف الوزن', {
      action: 'تراجع',
      onAction: () => {
        Store.setWeight(k, kg);
        App.refresh();
      },
    });
  });
  UI.on('open-weight', () => Router.open('weight', { date: D.key() }));
  UI.on('open-goals', () => Router.open('goals'));
  UI.on('open-profile', () => Router.open('profile'));

  let resizeTimer = 0;
  let lastWidth = window.innerWidth;
  window.addEventListener('resize', () => {
    // على الهاتف يتغيّر الارتفاع مع التمرير، فنعيد الرسم عند تغيّر العرض فقط
    if (window.innerWidth === lastWidth) return;
    lastWidth = window.innerWidth;
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => Router.tab() === 'stats' && render(root()), 150);
  });

  const enter = () => {
    shown = currentMonth();
  };

  return { render, enter, monthGrid, monthHead, stepMonth, currentMonth };
})();
