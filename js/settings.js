/* الإعدادات ونوافذها: الأهداف، الملف الشخصي، الوزن، التقويم، النسخ الاحتياطي، وما الجديد */
'use strict';
const Settings = (() => {
  const { html, icon, int, dec, parseNum } = UI;
  const VERSION = '2.0';
  const MIN_CAL = 1200;

  const LIMITS = {
    age: [10, 100, 'العمر بين 10 و100 سنة'],
    height: [100, 250, 'الطول بين 100 و250 سم'],
    weight: [30, 300, 'الوزن بين 30 و300 كغ'],
    targetWeight: [30, 300, 'الوزن المستهدف بين 30 و300 كغ'],
  };

  /* رسالة الخطأ لحقل من بيانات الجسم، أو null إن كان سليمًا */
  function checkField(field, value, data) {
    const [min, max, message] = LIMITS[field];
    if (!(value >= min && value <= max)) return message;
    if (field === 'targetWeight') {
      if (data.goal === 'lose' && value >= data.weight) return 'الوزن المستهدف يجب أن يكون أقل من وزنك الحالي';
      if (data.goal === 'gain' && value <= data.weight) return 'الوزن المستهدف يجب أن يكون أكبر من وزنك الحالي';
      const floor = Store.minHealthyWeight(data.height);
      if (data.goal === 'lose' && value < floor) return `أقل وزن صحي لطولك نحو ${floor} كغ، فاختر هدفًا لا يقل عنه`;
    }
    return null;
  }

  const needsTarget = (goal) => goal === 'lose' || goal === 'gain';
  const MINOR_NOTE = 'لأنك دون 18 سنة لا نحسب أي نقص في السعرات. استشر طبيبًا أو أخصائي تغذية قبل أي حمية.';

  /* بيانات صالحة لحساب الاحتياج من الملف المحفوظ، أو null */
  function bodyData() {
    const p = Store.S.profile;
    if (!p) return null;
    const data = { gender: p.gender, age: Store.num(p.age), height: Store.num(p.height), weight: Store.latestWeight(), goal: p.goal, activity: p.activity };
    return data.gender && data.age && data.height && data.weight && data.goal && data.activity ? data : null;
  }

  // ---------- الإعدادات ----------
  const row = (act, ic, label, note = '', cls = '') =>
    html`<button type="button" class="row ${cls}" data-act="${act}">${icon(ic)}<span><b>${label}</b>${note ? html`<small>${note}</small>` : ''}</span>${icon('caret-left', 'b', 'chev')}</button>`;

  Router.register('settings', {
    render: () => {
      const s = Store.S.settings;
      const g = Store.S.goals;
      const data = bodyData();
      return {
        title: 'الإعدادات',
        size: 'full',
        body: html`<label class="field"><span>اسمك</span><input data-input="set-name" value="${s.name}" placeholder="كيف نناديك؟" autocomplete="given-name" maxlength="30"></label>
          <div class="rows">
            ${row('open-profile', 'user', 'بياناتي', data ? `${int(data.age)} سنة، ${int(data.height)} سم، ${dec(data.weight)} كغ` : 'الطول والوزن والهدف')}
            ${row('open-goals', 'target', 'أهدافي اليومية', `${int(g.cal)} سعرة، بروتين ${int(g.protein)} غ`)}
          </div>

          <h3 class="group-title">الماء</h3>
          <label class="field"><span>هدف اليوم باللتر</span><input data-change="set-water" inputmode="decimal" autocomplete="off" value="${s.waterGoal / 1000}"></label>
          <div class="field"><span>حجم كوبك</span>${UI.chips('set-cup', [200, 250, 330, 500].map((v) => [v, `${v} مل`]), s.cup, 'wrap')}</div>

          <h3 class="group-title">المظهر</h3>
          ${UI.segmented(
            'set-theme',
            [
              ['auto', 'حسب الجهاز'],
              ['light', 'فاتح'],
              ['dark', 'داكن'],
            ],
            s.theme,
          )}

          <h3 class="group-title">النشاط</h3>
          <label class="switch-row">
            <span><b>أضف الحرق إلى هدف السعرات</b><small>يزيد هدف اليوم بمقدار ما حرقته بالنشاط المسجّل.</small></span>
            <input type="checkbox" role="switch" data-change="eatback" ${s.eatBack ? UI.raw('checked') : ''}>
          </label>

          <h3 class="group-title">بياناتك</h3>
          <p class="hint">كل شيء محفوظ على هذا الجهاز فقط. احفظ نسخة احتياطية من وقت لآخر.</p>
          <div class="rows">
            ${row('export', 'download-simple', 'حفظ نسخة احتياطية', 'ملف واحد يضم سجلّك وأطعمتك وصورك')}
            <label class="row">${icon('upload-simple')}<span><b>استعادة نسخة</b><small>من ملف حفظته سابقًا</small></span>${icon('caret-left', 'b', 'chev')}<input type="file" accept=".json,application/json" data-change="import" class="visually-hidden"></label>
          </div>

          <h3 class="group-title">التطبيق</h3>
          <div class="rows">
            ${App.canInstall() ? row('install', 'device-mobile', 'ثبّت التطبيق', 'ليفتح من الشاشة الرئيسية ويعمل دون إنترنت') : ''}
            ${row('whatsnew', 'info', 'ما الجديد', `الإصدار ${VERSION}`)}
            ${row('wipe', 'trash', 'حذف كل البيانات', '', 'danger')}
          </div>
          <p class="credits">الخط: Alexandria. الأيقونات: Phosphor.</p>`,
      };
    },
  });

  UI.on('settings', () => Router.open('settings'));
  UI.onInput('set-name', (el) => {
    Store.S.settings.name = el.value.trim().slice(0, 30);
    Store.save('settings');
    App.refreshScreen();
  });
  UI.onChange('set-water', (el) => {
    const liters = parseNum(el.value);
    if (!(liters >= 0.5 && liters <= 8)) {
      el.value = Store.S.settings.waterGoal / 1000;
      return UI.toast('هدف الماء بين نصف لتر و8 لترات');
    }
    Store.S.settings.waterGoal = Math.round(liters * 1000);
    Store.save('settings');
    return App.refreshScreen();
  });
  UI.on('set-cup', (el) => {
    Store.S.settings.cup = Number(el.dataset.value);
    Store.save('settings');
    UI.press(el);
    App.refreshScreen();
  });
  UI.on('set-theme', (el) => {
    Store.S.settings.theme = el.dataset.value;
    Store.save('settings');
    UI.press(el);
    App.applyTheme();
  });
  UI.on('install', () => App.install());

  // ---------- النسخ الاحتياطي ----------
  function download(file) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file);
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }

  UI.on('export', async (el) => {
    el.disabled = true;
    try {
      const photos = await Photos.exportAll().catch(() => ({}));
      const file = new File([JSON.stringify(Store.exportData(photos))], `ghithai-backup-${D.key()}.json`, { type: 'application/json' });
      if (navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: 'نسخة غذائي الاحتياطية' });
          return;
        } catch (e) {
          if (e.name === 'AbortError') return;
        }
      }
      download(file);
      UI.toast('نزّلنا ملف النسخة الاحتياطية');
    } catch {
      UI.toast('تعذّر إنشاء النسخة الاحتياطية');
    } finally {
      el.disabled = false;
    }
  });

  UI.onChange('import', async (input) => {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    let backup;
    try {
      backup = Store.checkBackup(JSON.parse(await file.text()));
    } catch (e) {
      UI.toast(e instanceof SyntaxError ? 'الملف تالف أو ليس نسخة احتياطية' : e.message);
      return;
    }
    const day = backup.exportedAt.slice(0, 10);
    const ok = await Router.confirm({
      title: 'استعادة النسخة',
      text: `${D.isKey(day) ? `نسخة ${D.day(day)}` : 'هذه النسخة'}: أيام مسجّلة ${int(backup.days)}، وأطعمة ${int(backup.foods)}. ستحلّ محل بياناتك الحالية كلها.`,
      ok: 'استعدها',
      danger: true,
    });
    if (!ok) return;
    try {
      Store.importData(backup.data);
    } catch {
      UI.toast('تعذّرت الاستعادة، وبقيت بياناتك كما هي');
      return;
    }
    try {
      await Photos.importAll(backup.photos);
    } catch {
      /* البيانات استُعيدت، والصور وحدها تعذّرت */
    }
    Router.closeAll(() => location.reload());
  });

  UI.on('wipe', async () => {
    const ok = await Router.confirm({
      title: 'حذف كل البيانات',
      text: 'سيُحذف سجلّك وأطعمتك وصورك ووزنك من هذا الجهاز، ولا يمكن التراجع. احفظ نسخة احتياطية أولًا إن أردت العودة إليها.',
      ok: 'احذف كل شيء',
      danger: true,
    });
    if (!ok) return;
    Store.wipe();
    try {
      await Photos.clear();
    } catch {
      /* لا صور */
    }
    Router.closeAll(() => location.reload());
  });

  // ---------- ما الجديد ----------
  const NEWS = [
    ['sparkle', 'تصميم جديد كليًا', 'شكل واحد متناسق، ووضع فاتح وآخر داكن.'],
    ['calendar-check', 'وردة لكل يوم', 'أربع بتلات للسعرات والبروتين والألياف والماء.'],
    ['magnifying-glass', 'إضافة أسرع', 'بحث ومفضلة وآخر ما أكلت، وإضافة بضغطة واحدة.'],
    ['bookmark-simple', 'وجبات جاهزة', 'احفظ وجبتك المعتادة، أو انسخ وجبة الأمس.'],
    ['chart-line-up', 'تقدّم أوضح', 'رسوم للسعرات والوزن، وشهر كامل بنظرة.'],
    ['person-simple-run', 'الماء والنشاط', 'تابع شربك وحركتك الأسبوعية.'],
    ['bowl-food', 'أطعمة محلية جديدة', 'مجدرة وفلافل ولبنة وغيرها.'],
    ['shield-check', 'بياناتك محفوظة', 'كل ما سجّلته سابقًا موجود، ويمكنك الآن حفظ نسخة احتياطية.'],
  ];
  Router.register('whatsnew', {
    render: () => ({
      title: 'ما الجديد في غذائي',
      body: html`<ul class="news">${NEWS.map(([ic, title, text]) => html`<li>${icon(ic, 'd')}<div><b>${title}</b><p>${text}</p></div></li>`)}</ul>`,
      foot: html`<button type="button" class="btn btn-primary" data-act="sheet-close">تمام</button>`,
    }),
  });
  UI.on('whatsnew', () => Router.open('whatsnew'));

  // ---------- الأهداف ----------
  const GOAL_FIELDS = [
    ['cal', 'السعرات', MIN_CAL, 8000],
    ['protein', 'البروتين (غ)', 10, 500],
    ['carbs', 'الكربوهيدرات (غ)', 0, 1200],
    ['fat', 'الدهون (غ)', 10, 400],
    ['fiber', 'الألياف (غ)', 5, 150],
  ];
  const macroHint = (v) => {
    const kcal = Math.round((v.protein || 0) * 4 + (v.carbs || 0) * 4 + (v.fat || 0) * 9);
    const diff = Math.round(kcal - (v.cal || 0));
    return Math.abs(diff) <= 50 ? `الماكرو يساوي ${int(kcal)} سعرة، متوافق مع هدفك.` : `الماكرو يساوي ${int(kcal)} سعرة، ${diff > 0 ? 'أكثر' : 'أقل'} من هدفك بـ${int(Math.abs(diff))}.`;
  };
  const readGoals = (form) => Object.fromEntries(GOAL_FIELDS.map(([k]) => [k, parseNum(form.elements[k].value)]));

  Router.register('goals', {
    render: () => {
      const g = Store.S.goals;
      return {
        title: 'أهدافي اليومية',
        body: html`<form id="goals-form" class="form" data-submit="goals-save" novalidate>
          <label class="field field-big"><span>السعرات</span><input name="cal" data-input="goals" inputmode="numeric" autocomplete="off" value="${g.cal}"></label>
          <div class="grid-2">${GOAL_FIELDS.slice(1).map(([k, label]) => html`<label class="field"><span>${label}</span><input name="${k}" data-input="goals" inputmode="decimal" autocomplete="off" value="${g[k]}"></label>`)}</div>
          <p class="hint goals-hint" aria-live="polite">${macroHint(g)}</p>
          ${bodyData() ? html`<button type="button" class="link" data-act="goals-calc">${icon('sparkle', 'd')}احسبها من بياناتي</button>` : ''}
        </form>`,
        foot: html`<button type="submit" form="goals-form" class="btn btn-primary">حفظ الأهداف</button>`,
      };
    },
    resume: () => {},
  });

  UI.onInput('goals', (el) => {
    const form = el.closest('form');
    form.querySelector('.goals-hint').textContent = macroHint(readGoals(form));
  });
  UI.on('goals-calc', (el) => {
    const data = bodyData();
    if (!data) return;
    const { goals } = Store.calcTargets(data);
    const form = el.closest('form');
    for (const [k] of GOAL_FIELDS) form.elements[k].value = goals[k];
    form.querySelector('.goals-hint').textContent = data.age < 18 && (data.goal === 'lose' || data.goal === 'recomp') ? MINOR_NOTE : macroHint(goals);
  });
  UI.onSubmit('goals-save', (form) => {
    if (Router.isBusy()) return; // نقرة مزدوجة أثناء الإغلاق
    const values = readGoals(form);
    for (const [k, label, min, max] of GOAL_FIELDS) {
      if (!(values[k] >= min && values[k] <= max)) {
        if (k === 'cal' && values[k] < MIN_CAL) return UI.toast(`أقل هدف ${int(MIN_CAL)} سعرة، وما دونه يحتاج إشراف طبيب`);
        return UI.toast(`${label}: اكتب قيمة بين ${int(min)} و${int(max)}`);
      }
    }
    Store.S.goals = Object.fromEntries(Object.entries(values).map(([k, v]) => [k, Math.round(v)]));
    Store.save('goals');
    return Router.back(() => {
      App.refresh();
      UI.toast('حُفظت أهدافك');
    });
  });

  // ---------- الملف الشخصي ----------
  const choice = (name, value, current, label, hint = '', ic = '') =>
    html`<label class="choice"><input type="radio" name="${name}" value="${value}" ${value === current ? UI.raw('checked') : ''}>${ic ? icon(ic, 'd') : ''}<span><b>${label}</b>${hint ? html`<small>${hint}</small>` : ''}</span></label>`;

  function readProfile(form) {
    const data = new FormData(form);
    const n = (k) => parseNum(data.get(k));
    return {
      gender: data.get('gender'),
      age: n('age'),
      height: n('height'),
      weight: n('weight'),
      goal: data.get('goal'),
      targetWeight: n('targetWeight'),
      activity: data.get('activity'),
      update: data.get('update') === 'on',
    };
  }

  function preview(d) {
    const ok = d.gender && d.goal && d.activity && ['age', 'height', 'weight'].every((k) => !checkField(k, d[k], d));
    if (!ok) return html`<p class="hint">أكمل البيانات لترى الأهداف المقترحة.</p>`;
    const { goals } = Store.calcTargets(d);
    return html`<p class="hint">المقترح لك:</p>
      <p class="preview-values"><b>${int(goals.cal)}</b> سعرة<span>بروتين ${int(goals.protein)} غ</span><span>كربوهيدرات ${int(goals.carbs)} غ</span><span>دهون ${int(goals.fat)} غ</span></p>
      ${d.age < 18 && (d.goal === 'lose' || d.goal === 'recomp') ? html`<p class="warn">${MINOR_NOTE}</p>` : ''}`;
  }

  Router.register('profile', {
    render: () => {
      const p = Store.S.profile || {};
      const current = { gender: p.gender, age: p.age || '', height: p.height || '', weight: Store.latestWeight() || '', goal: p.goal, targetWeight: p.targetWeight || '', activity: p.activity };
      const num = (name, label, value) => html`<label class="field"><span>${label}</span><input name="${name}" inputmode="decimal" autocomplete="off" value="${value}"></label>`;
      return {
        title: 'بياناتي',
        size: 'full',
        body: html`<form id="profile-form" class="form" data-submit="profile-save" data-input="profile" data-change="profile" novalidate>
          <fieldset><legend>الجنس</legend><div class="choice-row">${choice('gender', 'male', current.gender, 'ذكر', '', 'gender-male')}${choice('gender', 'female', current.gender, 'أنثى', '', 'gender-female')}</div></fieldset>
          <div class="grid-3">${num('age', 'العمر', current.age)}${num('height', 'الطول (سم)', current.height)}${num('weight', 'الوزن (كغ)', current.weight)}</div>
          <fieldset><legend>هدفك</legend><div class="choice-grid">${DATA.GOAL_TYPES.map((g) => choice('goal', g.id, current.goal, g.label, '', g.icon))}</div></fieldset>
          <label class="field target-field" ${needsTarget(current.goal) ? '' : UI.raw('hidden')}><span>الوزن المستهدف (كغ)</span><input name="targetWeight" inputmode="decimal" autocomplete="off" value="${current.targetWeight}"></label>
          <fieldset><legend>نشاطك المعتاد</legend><div class="choice-list">${DATA.ACTIVITY_LEVELS.map((a) => choice('activity', a.id, current.activity, a.label, a.hint))}</div></fieldset>
          <div class="preview" aria-live="polite">${preview({ ...current, age: Number(current.age), height: Number(current.height), weight: Number(current.weight) })}</div>
          <label class="check"><input type="checkbox" name="update" checked><span>حدّث أهدافي اليومية بهذه القيم</span></label>
        </form>`,
        foot: html`<button type="submit" form="profile-form" class="btn btn-primary">حفظ بياناتي</button>`,
      };
    },
    resume: () => {},
  });

  const onProfileEdit = (el) => {
    const form = el.closest('form') || el;
    const d = readProfile(form);
    form.querySelector('.target-field').hidden = !needsTarget(d.goal);
    UI.paint(form.querySelector('.preview'), preview(d));
  };
  UI.onInput('profile', onProfileEdit);
  UI.onChange('profile', onProfileEdit);

  UI.onSubmit('profile-save', (form) => {
    if (Router.isBusy()) return; // نقرة مزدوجة أثناء الإغلاق
    const d = readProfile(form);
    if (!d.gender) return UI.toast('اختر الجنس');
    for (const k of ['age', 'height', 'weight']) {
      const error = checkField(k, d[k], d);
      if (error) return UI.toast(error);
    }
    if (!d.goal) return UI.toast('اختر هدفك');
    if (needsTarget(d.goal)) {
      const error = checkField('targetWeight', d.targetWeight, d);
      if (error) return UI.toast(error);
    }
    if (!d.activity) return UI.toast('اختر مستوى نشاطك');
    saveProfile(d, d.update);
    return Router.back(() => {
      App.refresh();
      UI.toast(d.update ? 'حُفظت بياناتك وحُدّثت أهدافك' : 'حُفظت بياناتك');
    });
  });

  /* يحفظ الملف ووزن اليوم، ويحدّث الأهداف عند الطلب */
  function saveProfile(d, updateGoals) {
    const { skipped, ...old } = Store.S.profile || {};
    const profile = { ...old, gender: d.gender, age: Math.round(d.age), height: d.height, weight: d.weight, goal: d.goal, activity: d.activity };
    if (needsTarget(d.goal)) profile.targetWeight = d.targetWeight;
    else delete profile.targetWeight;
    Store.S.profile = profile;
    Store.save('profile');
    if (Math.abs((Store.weightEntries().at(-1)?.[1] || 0) - d.weight) >= 0.05) Store.setWeight(D.key(), d.weight);
    if (updateGoals) {
      Store.S.goals = Store.calcTargets(profile).goals;
      Store.save('goals');
    }
  }

  // ---------- تسجيل الوزن ----------
  Router.register('weight', {
    render: (p) => {
      const date = p.date || D.key();
      const last = Store.weightEntries().at(-1);
      const value = Store.S.weights[date] || '';
      return {
        title: 'سجّل وزنك',
        body: html`<form id="weight-form" class="form" data-submit="weight-save" novalidate>
          <label class="field field-big"><span>الوزن بالكيلوغرام</span><input name="weight" inputmode="decimal" autocomplete="off" value="${value}" placeholder="${last ? last[1] : 70}" data-autofocus></label>
          <label class="field"><span>اليوم</span><input type="date" name="date" value="${date}" max="${D.key()}"></label>
          ${last ? html`<p class="hint">آخر تسجيل: ${dec(last[1])} كغ، ${D.relative(last[0])}.</p>` : ''}
        </form>`,
        foot: html`<button type="submit" form="weight-form" class="btn btn-primary">حفظ الوزن</button>`,
      };
    },
    resume: () => {},
  });

  UI.onSubmit('weight-save', (form) => {
    if (Router.isBusy()) return; // نقرة مزدوجة أثناء الإغلاق
    const kg = parseNum(form.elements.weight.value);
    const date = form.elements.date.value;
    const error = checkField('weight', kg, {});
    if (error) return UI.toast(error);
    if (!D.isKey(date) || date > D.key()) return UI.toast('اختر يومًا ليس في المستقبل');
    const before = Store.S.weights[date];
    Store.setWeight(date, kg);
    UI.haptic();
    return Router.back(() => {
      App.refresh();
      UI.toast(`سُجّل وزنك: ${dec(kg)} كغ`, {
        action: 'تراجع',
        onAction: () => {
          if (before) Store.setWeight(date, before);
          else Store.removeWeight(date);
          App.refresh();
        },
      });
    });
  });

  // ---------- التقويم ----------
  let month = null;
  Router.register('calendar', {
    render: () => {
      month ||= Stats.currentMonth();
      return {
        title: 'اختر يومًا',
        body: html`${Stats.monthHead(month, 'cal-month')}${Stats.monthGrid(month.y, month.m, 'cal-day', Home.getDate())}`,
        foot: html`<button type="button" class="btn btn-soft" data-act="cal-day" data-day="${D.key()}">اذهب إلى اليوم</button>`,
      };
    },
    close: () => (month = null),
  });
  UI.on('calendar', () => {
    const d = D.parse(Home.getDate());
    month = { y: d.getFullYear(), m: d.getMonth() };
    Router.open('calendar');
  });
  UI.on('cal-month', (el) => {
    month = Stats.stepMonth(month, Number(el.dataset.d));
    Router.refresh();
  });
  UI.on('cal-day', (el) => {
    Home.setDate(el.dataset.day);
    Router.closeAll(() => App.refresh());
  });

  return { checkField, needsTarget, saveProfile, MINOR_NOTE, VERSION };
})();
