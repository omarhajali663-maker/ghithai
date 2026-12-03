/* الإعداد الأول: خطوة لكل سؤال، وزر الرجوع في الهاتف يعود خطوة */
'use strict';
const Onboarding = (() => {
  const { html, icon, int, dec, parseNum } = UI;
  let draft = null;

  const STEPS = ['welcome', 'name', 'gender', 'age', 'height', 'weight', 'goal', 'targetWeight', 'activity', 'result'];
  const steps = () => STEPS.filter((s) => s !== 'targetWeight' || Settings.needsTarget(draft.goal));

  const NUMBERS = {
    age: ['كم عمرك؟', 'سنة', 'numeric'],
    height: ['ما طولك؟', 'سم', 'decimal'],
    weight: ['ما وزنك الآن؟', 'كغ', 'decimal'],
    targetWeight: ['ما الوزن الذي تريد الوصول إليه؟', 'كغ', 'decimal'],
  };

  function start() {
    const p = Store.S.profile || {};
    draft = {
      name: Store.S.settings.name || '',
      gender: p.gender,
      age: p.age || '',
      height: p.height || '',
      weight: Store.latestWeight() || '',
      goal: p.goal,
      targetWeight: p.targetWeight || '',
      activity: p.activity,
    };
    Router.open('onboard', { step: 'welcome' });
  }

  const next = (from) => {
    const list = steps();
    Router.open('onboard', { step: list[list.indexOf(from) + 1] });
  };

  const nextButton = html`<button type="submit" form="ob-form" class="btn btn-primary">التالي</button>`;
  const pick = (field, value, label, hint = '', ic = '') =>
    html`<button type="button" class="ob-choice" data-act="ob-pick" data-field="${field}" data-value="${value}" aria-pressed="${String(draft[field] === value)}">${ic ? icon(ic, 'd') : ''}<span><b>${label}</b>${hint ? html`<small>${hint}</small>` : ''}</span></button>`;

  function content(step) {
    if (step === 'welcome') {
      return {
        body: html`<div class="ob-welcome">${UI.logo('ob-logo')}
          <h1>أهلًا بك في غذائي</h1>
          <p>سجّل أكلك بسهولة، وتابع سعراتك وبروتينك وماءك كل يوم.<br>دقيقة واحدة لنضبط أهدافك.</p></div>`,
        foot: html`<button type="button" class="btn btn-primary" data-act="ob-next">ابدأ</button>
          <button type="button" class="btn btn-ghost" data-act="ob-skip">تخطَّ الآن</button>`,
      };
    }
    if (step === 'name') {
      return {
        body: html`<form id="ob-form" class="ob-form" data-submit="ob-submit" novalidate>
          <h2>كيف نناديك؟</h2><p class="hint">اختياري، ونستخدمه للترحيب بك.</p>
          <label class="ob-field"><input name="value" value="${draft.name}" placeholder="اسمك" maxlength="30" autocomplete="given-name" data-autofocus aria-label="اسمك"></label>
        </form>`,
        foot: nextButton,
      };
    }
    if (step === 'gender') {
      return {
        body: html`<h2>ما جنسك؟</h2><p class="hint">يدخل في حساب احتياجك من السعرات.</p>
          <div class="ob-choices two">${pick('gender', 'male', 'ذكر', '', 'gender-male')}${pick('gender', 'female', 'أنثى', '', 'gender-female')}</div>`,
      };
    }
    if (NUMBERS[step]) {
      const [title, unit, mode] = NUMBERS[step];
      const floor = step === 'targetWeight' && draft.goal === 'lose' ? Store.minHealthyWeight(draft.height) : 0;
      return {
        body: html`<form id="ob-form" class="ob-form" data-submit="ob-submit" novalidate>
          <h2>${title}</h2>
          ${floor ? html`<p class="hint">أقل وزن صحي لطولك نحو ${int(floor)} كغ.</p>` : ''}
          <label class="ob-field ob-number"><input name="value" inputmode="${mode}" value="${draft[step]}" autocomplete="off" data-autofocus aria-label="${title}"><span>${unit}</span></label>
        </form>`,
        foot: nextButton,
      };
    }
    if (step === 'goal') {
      return {
        body: html`<h2>ما هدفك؟</h2><div class="ob-choices">${DATA.GOAL_TYPES.map((g) => pick('goal', g.id, g.label, '', g.icon))}</div>`,
      };
    }
    if (step === 'activity') {
      return {
        body: html`<h2>كم تتحرك عادةً؟</h2><div class="ob-choices">${DATA.ACTIVITY_LEVELS.map((a) => pick('activity', a.id, a.label, a.hint))}</div>`,
      };
    }
    // النتيجة
    const { goals, tdee } = Store.calcTargets(draft);
    const minor = draft.age < 18 && (draft.goal === 'lose' || draft.goal === 'recomp');
    return {
      body: html`<div class="ob-result">
        <h2>${draft.name ? `${draft.name}، هذه أهدافك اليومية` : 'هذه أهدافك اليومية'}</h2>
        <p class="ob-cal"><b>${int(goals.cal)}</b><span>سعرة</span></p>
        <ul class="ob-macros">${['protein', 'carbs', 'fat', 'fiber'].map((k) => html`<li style="--c:var(--n-${k})">${icon(DATA.NUTRIENTS[k].icon, 'd')}<b>${int(goals[k])} غ</b><span>${DATA.NUTRIENTS[k].label}</span></li>`)}</ul>
        <p class="hint">احتياجك التقريبي للمحافظة على وزنك ${int(tdee)} سعرة (معادلة Mifflin-St Jeor). يمكنك تعديل الأهداف في أي وقت.</p>
        ${minor ? html`<p class="warn">${Settings.MINOR_NOTE}</p>` : ''}
      </div>`,
      foot: html`<button type="button" class="btn btn-primary" data-act="ob-finish">ابدأ استخدام غذائي</button>`,
    };
  }

  Router.register('onboard', {
    render: ({ step }) => {
      if (!draft || !STEPS.includes(step)) return null;
      const list = steps();
      const i = Math.max(0, list.indexOf(step));
      const { body, foot } = content(step);
      return {
        title: 'إعداد غذائي',
        size: 'screen',
        head: false,
        body: html`<div class="ob">
          ${i
            ? html`<div class="ob-top"><button type="button" class="ib" data-act="sheet-close" aria-label="رجوع">${icon('caret-right', 'b')}</button>
                <span class="meter" role="progressbar" aria-label="تقدّم الإعداد" aria-valuemin="0" aria-valuemax="${list.length - 1}" aria-valuenow="${i}"><span style="width:${(i / (list.length - 1)) * 100}%"></span></span></div>`
            : ''}
          ${body}
        </div>`,
        foot,
      };
    },
    resume: (el, params) => {
      // نحافظ على ما كُتب عند العودة خطوة
      const input = el.querySelector('.ob-form input');
      if (input) input.value = params.step === 'name' ? draft.name : draft[params.step];
      el.querySelectorAll('.ob-choice').forEach((b) => b.setAttribute('aria-pressed', String(draft[b.dataset.field] === b.dataset.value)));
    },
  });

  UI.on('ob-next', () => next(Router.params().step));
  UI.on('ob-pick', (el) => {
    const { field, value } = el.dataset;
    draft[field] = value;
    UI.press(el);
    next(Router.params().step);
  });
  UI.onSubmit('ob-submit', (form) => {
    const { step } = Router.params();
    const raw = form.elements.value.value.trim();
    if (step === 'name') draft.name = raw.slice(0, 30);
    else {
      const value = parseNum(raw);
      const error = Settings.checkField(step, value, draft);
      if (error) return UI.toast(error);
      draft[step] = step === 'age' ? Math.round(value) : value;
    }
    return next(step);
  });

  UI.on('ob-skip', () => {
    if (!Store.S.profile) {
      Store.S.profile = { skipped: true };
      Store.save('profile');
    }
    Store.S.settings.seenVersion = 2;
    Store.save('settings');
    Router.closeAll(() => App.refresh());
  });

  UI.on('ob-finish', () => {
    if (Router.isBusy()) return; // نقرة مزدوجة أثناء الإغلاق
    if (draft.goal === 'lose' || draft.goal === 'gain') {
      const error = Settings.checkField('targetWeight', draft.targetWeight, draft);
      if (error) return UI.toast(error);
    }
    Settings.saveProfile(draft, true);
    Store.S.settings.name = draft.name;
    Store.S.settings.seenVersion = 2;
    Store.save('settings');
    return Router.closeAll(() => {
      App.refresh();
      UI.toast('جاهز! أضف أول ما أكلته اليوم من زر +');
    });
  });

  UI.on('start-onboard', () => start());

  return { start };
})();
