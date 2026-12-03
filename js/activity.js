/* صفحة النشاط: ملخص الأسبوع حسب توصيات منظمة الصحة العالمية، تسجيل سريع، والسجل */
'use strict';
const Activity = (() => {
  const { html, icon, int, dec, parseNum } = UI;
  const WEEK_MINUTES = 150;
  const STRENGTH_DAYS = 2;
  let form = null;

  const typeOf = (id) => DATA.ACTIVITIES.find((a) => a.id === id) || DATA.ACTIVITIES[0];
  const metOf = (a) => a.met || typeOf(a.type).levels[a.level]?.[1] || typeOf(a.type).levels[0][1];
  const levelName = (a) => {
    const levels = typeOf(a.type).levels;
    return levels.length > 1 ? levels[a.level]?.[0] || '' : '';
  };

  function week() {
    let effective = 0;
    let minutes = 0;
    let kcal = 0;
    const strength = new Set();
    for (const day of D.range(D.key(), 7)) {
      for (const a of Store.activities(day)) {
        const met = metOf(a);
        minutes += a.min;
        kcal += a.kcal;
        // الدقيقة الشديدة (6 MET فأكثر) تُحسب بدقيقتين، والخفيفة لا تُحسب
        effective += met >= 6 ? a.min * 2 : met >= 3 ? a.min : 0;
        if (typeOf(a.type).strength) strength.add(day);
      }
    }
    return { effective, minutes, kcal, strength: strength.size };
  }

  function weekCard() {
    const w = week();
    const done = w.effective >= WEEK_MINUTES && w.strength >= STRENGTH_DAYS;
    return html`<section class="card week-card${done ? ' done' : ''}">
      <header class="card-head"><h2>آخر 7 أيام</h2><p>${done ? 'حققت توصية الأسبوع' : `${int(w.kcal)} سعرة محروقة`}</p></header>
      <div class="week-goal">
        <p><span>دقائق النشاط</span><span><b>${int(w.effective)}</b> من ${WEEK_MINUTES}</span></p>
        <span class="meter" role="meter" aria-label="دقائق النشاط هذا الأسبوع" aria-valuemin="0" aria-valuemax="${WEEK_MINUTES}" aria-valuenow="${Math.min(w.effective, WEEK_MINUTES)}"><span style="width:${Math.min(100, (w.effective / WEEK_MINUTES) * 100)}%"></span></span>
      </div>
      <div class="week-goal">
        <p><span>أيام تقوية العضلات</span><span><b>${w.strength}</b> من ${STRENGTH_DAYS}</span></p>
        <span class="pips" aria-hidden="true">${Array.from({ length: STRENGTH_DAYS }, (_, i) => html`<i class="${i < w.strength ? 'on' : ''}"></i>`)}</span>
      </div>
      <p class="muted small">توصية منظمة الصحة العالمية للبالغين: 150 دقيقة نشاط معتدل أسبوعيًا على الأقل (الدقيقة الشديدة تُحسب بدقيقتين)، ويومان لتقوية العضلات.</p>
    </section>`;
  }

  const row = (a, day) => {
    const t = typeOf(a.type);
    return html`<li><button type="button" class="entry" data-act="edit-activity" data-id="${a.id}" data-day="${day}">
      <span class="thumb ph" data-cat="activity">${icon(t.icon, 'd')}</span>
      <span class="entry-text">
        <span class="entry-name">${t.label}</span>
        <span class="entry-sub"><span>${int(a.min)} دقيقة</span>${levelName(a) ? html`<span>${levelName(a)}</span>` : ''}</span>
      </span>
      <span class="entry-cal"><b>${int(a.kcal)}</b><small>سعرة</small></span>
    </button></li>`;
  };

  function quickGrid() {
    return html`<section aria-labelledby="act-quick">
      <h2 class="sec-title" id="act-quick">سجّل نشاطًا</h2>
      <div class="type-grid">
        ${DATA.ACTIVITIES.map((a) => html`<button type="button" data-act="log-activity" data-type="${a.id}">${icon(a.icon, 'd')}<span>${a.label}</span></button>`)}
      </div>
    </section>`;
  }

  function todayCard() {
    const day = D.key();
    const list = Store.activities(day);
    return html`<section class="card">
      <header class="card-head"><h2>اليوم</h2>${list.length ? html`<p>${int(Store.burned(day))} سعرة</p>` : ''}</header>
      ${list.length ? html`<ul class="entries">${list.map((a) => row(a, day))}</ul>` : html`<p class="muted">لا نشاط مسجّل اليوم. حتى المشي القصير يُحسب.</p>`}
    </section>`;
  }

  function historyCard() {
    const days = D.range(D.add(D.key(), -1), 14)
      .reverse()
      .filter((k) => Store.activities(k).length);
    if (!days.length) return '';
    return html`<section class="card">
      <header class="card-head"><h2>الأيام السابقة</h2></header>
      ${days.map((day) => html`<h3 class="day-title">${D.relative(day)}</h3><ul class="entries">${Store.activities(day).map((a) => row(a, day))}</ul>`)}
    </section>`;
  }

  const eatBackCard = () => html`<section class="card">
    <label class="switch-row">
      <span><b>أضف الحرق إلى هدف السعرات</b><small>إن حرقت 200 سعرة يزيد هدف ذلك اليوم 200. احتياجك محسوب أصلًا مع نشاطك المعتاد، ففعّله فقط للنشاط الإضافي.</small></span>
      <input type="checkbox" role="switch" data-change="eatback" ${Store.S.settings.eatBack ? UI.raw('checked') : ''}>
    </label>
  </section>`;

  function render(root) {
    UI.paint(
      root,
      html`<header class="page-head"><div><h1>النشاط</h1><p>حركتك تكمل غذاءك</p></div></header>
        ${weekCard()}${quickGrid()}${todayCard()}${historyCard()}${eatBackCard()}`,
    );
  }

  // ---------- نافذة تسجيل النشاط ----------
  const lastType = () => {
    const days = Object.keys(Store.S.activity).sort();
    return Store.S.activity[days[days.length - 1]]?.at(-1)?.type || 'walk';
  };

  const estimate = () => {
    const t = typeOf(form.type);
    const met = t.levels[form.level]?.[1] ?? t.levels[0][1];
    return { met, kcal: form.min > 0 ? Store.activityKcal(met, form.min) : 0 };
  };

  const estimateView = () => html`≈ <b>${int(estimate().kcal)}</b> سعرة فوق معدل الراحة <small>بوزن ${dec(Store.bodyWeight())} كغ</small>`;

  Router.register('activity', {
    render: (p) => {
      const editing = p.id ? Store.activities(p.date).find((a) => a.id === p.id) : null;
      if (p.id && !editing) return null;
      const key = JSON.stringify(p);
      if (!form || form.key !== key) {
        const type = editing?.type || p.type || lastType();
        form = { key, type: typeOf(type).id, level: editing?.level || 0, min: editing?.min || 30, date: p.date || D.key() };
      }
      const t = typeOf(form.type);
      return {
        title: editing ? 'تعديل النشاط' : 'سجّل نشاطًا',
        body: html`${UI.chips('act-type', DATA.ACTIVITIES.map((a) => [a.id, a.label, a.icon]), form.type, 'wrap')}
          ${t.levels.length > 1 ? UI.segmented('act-level', t.levels.map(([label], i) => [i, label]), form.level) : ''}
          <div class="stepper">
            <button type="button" class="ib ib-lg" data-act="act-step" data-d="-5" aria-label="أقل بخمس دقائق">${icon('minus', 'b')}</button>
            <label class="qty-field"><input inputmode="numeric" data-input="act-min" value="${form.min}" autocomplete="off" aria-label="المدة بالدقائق"><span>دقيقة</span></label>
            <button type="button" class="ib ib-lg" data-act="act-step" data-d="5" aria-label="أكثر بخمس دقائق">${icon('plus', 'b')}</button>
          </div>
          ${UI.chips('act-preset', [15, 30, 45, 60, 90].map((v) => [v, `${v} د`]), form.min, 'presets')}
          <label class="field"><span>اليوم</span><input type="date" data-change="act-date" value="${form.date}" max="${D.key()}"></label>
          <p class="estimate" aria-live="polite">${estimateView()}</p>`,
        foot: html`<button type="button" class="btn btn-primary" data-act="act-save">${editing ? 'حفظ التعديل' : 'سجّل النشاط'}</button>
          ${editing ? html`<div class="foot-tools"><button type="button" class="danger" data-act="act-delete">${icon('trash')}حذف النشاط</button></div>` : ''}`,
      };
    },
    close: () => (form = null),
  });

  function setMinutes(el, min, writeInput) {
    form.min = min;
    const layer = el.closest('.layer');
    if (writeInput) layer.querySelector('[data-input="act-min"]').value = min;
    layer.querySelectorAll('.presets .chip').forEach((c) => c.setAttribute('aria-pressed', String(Number(c.dataset.value) === min)));
    UI.paint(layer.querySelector('.estimate'), estimateView());
  }

  UI.on('act-type', (el) => {
    form.type = el.dataset.value;
    form.level = 0;
    const layer = el.closest('.layer');
    Router.refresh();
    layer.querySelector('[data-act="act-type"][aria-pressed="true"]')?.focus({ preventScroll: true });
  });
  UI.on('act-level', (el) => {
    form.level = Number(el.dataset.value);
    UI.press(el);
    UI.paint(el.closest('.layer').querySelector('.estimate'), estimateView());
  });
  UI.on('act-step', (el) => setMinutes(el, Math.max(5, Math.min(600, (form.min || 0) + Number(el.dataset.d))), true));
  UI.on('act-preset', (el) => setMinutes(el, Number(el.dataset.value), true));
  UI.onInput('act-min', (el) => {
    const v = parseNum(el.value);
    setMinutes(el, v > 0 ? Math.round(v) : 0, false);
  });
  UI.onChange('act-date', (el) => {
    form.date = el.value;
  });

  UI.on('act-save', () => {
    if (Router.isBusy()) return; // نقرة مزدوجة أثناء الإغلاق
    const p = Router.params();
    if (!(form.min >= 1 && form.min <= 600)) return UI.toast('اكتب مدة بين دقيقة و600 دقيقة');
    if (!D.isKey(form.date) || form.date > D.key()) return UI.toast('اختر يومًا ليس في المستقبل');
    const { met, kcal } = estimate();
    const values = { type: form.type, level: form.level, min: form.min, met, kcal };
    const date = form.date;
    let saved;
    if (p.id) {
      const removed = Store.removeActivity(p.date, p.id);
      saved = Store.saveActivity(date, { ...removed?.item, ...values });
    } else saved = Store.saveActivity(date, values);
    UI.haptic();
    return Router.back(() => {
      App.refresh();
      if (p.id) UI.toast('تم حفظ التعديل');
      else {
        UI.toast(`سُجّل ${typeOf(saved.type).label}: ${int(saved.kcal)} سعرة`, {
          action: 'تراجع',
          onAction: () => {
            Store.removeActivity(date, saved.id);
            App.refresh();
          },
        });
      }
    });
  });

  UI.on('act-delete', () => {
    if (Router.isBusy()) return; // نقرة مزدوجة أثناء الإغلاق
    const p = Router.params();
    const removed = Store.removeActivity(p.date, p.id);
    if (!removed) return Router.back();
    return Router.back(() => {
      App.refresh();
      UI.toast('حُذف النشاط', {
        action: 'تراجع',
        onAction: () => {
          Store.restoreActivity(p.date, removed);
          App.refresh();
        },
      });
    });
  });

  UI.on('log-activity', (el) => Router.open('activity', { date: D.key(), type: el.dataset.type }));
  UI.on('edit-activity', (el) => Router.open('activity', { date: el.dataset.day, id: el.dataset.id }));
  UI.onChange('eatback', (el) => {
    Store.S.settings.eatBack = el.checked;
    Store.save('settings');
    App.refreshScreen();
  });

  return { render };
})();
