/* التواريخ، التخزين، ترحيل البيانات القديمة، والحسابات.
   مفاتيح التخزين القديمة بقيت كما هي، والإضافات الجديدة في مفاتيح مستقلة. */
'use strict';

const D = (() => {
  const pad = (n) => String(n).padStart(2, '0');
  // مفتاح اليوم بالتوقيت المحلي (النسخة القديمة كانت تستخدم UTC)
  const key = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parse = (k) => {
    const [y, m, d] = k.split('-').map(Number);
    return new Date(y, m - 1, d, 12);
  };
  const add = (k, n) => {
    const d = parse(k);
    d.setDate(d.getDate() + n);
    return key(d);
  };
  const diff = (a, b) => Math.round((parse(a) - parse(b)) / 864e5);
  const isKey = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s);
  const range = (end, n) => Array.from({ length: n }, (_, i) => add(end, i - n + 1));

  const LOCALE = 'ar-PS-u-nu-latn';
  const fLong = new Intl.DateTimeFormat(LOCALE, { weekday: 'long', day: 'numeric', month: 'long' });
  const fDay = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'long' });
  const fMonth = new Intl.DateTimeFormat(LOCALE, { month: 'long', year: 'numeric' });
  const fMonthName = new Intl.DateTimeFormat(LOCALE, { month: 'long' });
  const WEEKDAYS = ['أحد', 'اثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'];

  const long = (k) => fLong.format(parse(k));
  const day = (k) => fDay.format(parse(k));
  const month = (y, m) => fMonth.format(new Date(y, m, 1, 12));
  const monthName = (k) => fMonthName.format(parse(k));
  const weekday = (k) => WEEKDAYS[parse(k).getDay()];
  const relative = (k) => {
    const t = key();
    if (k === t) return 'اليوم';
    if (k === add(t, -1)) return 'أمس';
    return long(k);
  };

  return { key, parse, add, diff, isKey, range, long, day, month, monthName, weekday, relative };
})();

const Store = (() => {
  const KEYS = {
    foods: 'foods_v1',
    logs: 'logs_v1',
    goals: 'ghithai_goals',
    weights: 'ghithai_weights',
    profile: 'ghithai_profile',
    water: 'ghithai_water',
    activity: 'ghithai_activity',
    meals: 'ghithai_meals',
    settings: 'ghithai_settings',
  };
  const LEGACY_SNAPSHOT = 'ghithai_backup_v1';
  const IMPORT_SNAPSHOT = 'ghithai_backup_before_import';
  const DEFAULT_GOALS = { cal: 1800, protein: 140, carbs: 180, fat: 60, fiber: 30 };
  const DEFAULT_SETTINGS = { name: '', theme: 'auto', waterGoal: 2000, cup: 250, eatBack: false, ringMode: 'eaten', foodSort: 'recent', seenVersion: 0 };
  const MEAL_IDS = DATA.MEALS.map((m) => m.id);

  const S = {};
  let onError = () => {};
  let dirty = new Set();

  const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const newFoodId = () => {
    let id;
    do id = Date.now() * 100 + Math.floor(Math.random() * 100);
    while (S.foods && S.foods.some((f) => f.id === id));
    return id;
  };

  // ---------- القراءة والتوحيد ----------
  function read(name, fallback, valid) {
    let raw = null;
    try {
      raw = localStorage.getItem(KEYS[name]);
    } catch {
      return fallback;
    }
    if (raw === null) return fallback;
    try {
      const v = JSON.parse(raw);
      if (valid(v)) return v;
    } catch {
      /* بيانات تالفة */
    }
    try {
      localStorage.setItem(`${KEYS[name]}_corrupt`, raw);
    } catch {
      /* لا مساحة */
    }
    return fallback;
  }

  const normN = (n) => Object.fromEntries(DATA.NKEYS.map((k) => [k, num(n?.[k])]));

  function guessCat(f) {
    const ready = DATA.READY.find((r) => r.name === f.name);
    if (ready) return ready.cat;
    const old = { البروتينات: 'protein', الكربوهيدرات: 'grains', الخضروات: 'veg', الفواكه: 'fruit', 'الدهون والمكسرات': 'fats' };
    return old[f.category] || 'other';
  }

  function normFood(f) {
    const unit = f.unit || 'g';
    const out = { ...f, name: String(f.name ?? 'طعام'), unit, unitLabel: f.unitLabel || DATA.UNITS[unit] || 'وحدة', n: normN(f.n) };
    if (out.id === undefined || out.id === null) {
      out.id = Date.now() * 100 + Math.floor(Math.random() * 1e4);
      dirty.add('foods');
    }
    if (!DATA.CATS[out.cat]) out.cat = guessCat(out);
    return out;
  }

  function normEntry(x) {
    const e = { ...x };
    if (!e.unit) {
      e.qty = num(e.grams ?? e.qty);
      e.unit = 'g';
      e.unitLabel = 'غرام';
      dirty.add('logs');
    }
    if (!MEAL_IDS.includes(e.meal)) {
      e.meal = 'أخرى';
      dirty.add('logs');
    }
    e.name = String(e.name ?? 'طعام');
    e.qty = num(e.qty);
    e.unitLabel = e.unitLabel || DATA.UNITS[e.unit] || 'وحدة';
    e.n = normN(e.n);
    if (!e.id) {
      e.id = uid();
      dirty.add('logs');
    }
    return e;
  }

  const normDayLists = (obj, fn) =>
    Object.fromEntries(
      Object.entries(obj)
        .filter(([, list]) => Array.isArray(list))
        .map(([k, list]) => [k, list.filter(isObj).map(fn)]),
    );

  const normNumMap = (obj) =>
    Object.fromEntries(
      Object.entries(obj)
        .filter(([, v]) => Number.isFinite(Number(v)) && Number(v) > 0)
        .map(([k, v]) => [k, Number(v)]),
    );

  function normGoals(g) {
    const out = { ...DEFAULT_GOALS };
    for (const k of Object.keys(DEFAULT_GOALS)) if (num(g[k]) > 0) out[k] = num(g[k]);
    return out;
  }

  function normSettings(s) {
    const out = { ...DEFAULT_SETTINGS, ...s };
    const within = (v, min, max, fallback) => (num(v) >= min && num(v) <= max ? num(v) : fallback);
    const one = (v, list) => (list.includes(v) ? v : list[0]);
    out.name = String(out.name || '').slice(0, 30);
    out.theme = one(out.theme, ['auto', 'light', 'dark']);
    out.ringMode = one(out.ringMode, ['eaten', 'left']);
    out.foodSort = String(out.foodSort || 'recent');
    out.waterGoal = within(out.waterGoal, 500, 8000, DEFAULT_SETTINGS.waterGoal);
    out.cup = within(out.cup, 100, 1000, DEFAULT_SETTINGS.cup);
    out.eatBack = out.eatBack === true;
    out.seenVersion = num(out.seenVersion);
    return out;
  }

  const normActivityEntry = (a) => ({ ...a, id: a.id || uid(), type: String(a.type || 'walk'), min: num(a.min), kcal: num(a.kcal), level: num(a.level) });
  const normMeal = (m) => ({ ...m, id: m.id || uid(), name: String(m.name || 'وجبة'), items: m.items.filter(isObj).map((i) => ({ ...i, name: String(i.name ?? 'طعام'), qty: num(i.qty), n: normN(i.n) })) });

  // معرّفات الأطعمة فريدة دائمًا: نعيد ترقيم المكرر أو الناقص دون المساس بالباقي
  function uniqueFoodIds(list) {
    const seen = new Set();
    let next = Math.max(0, ...list.map((f) => Number(f.id) || 0)) + 1;
    for (const f of list) {
      if (seen.has(String(f.id))) {
        f.id = next++;
        dirty.add('foods');
      }
      seen.add(String(f.id));
    }
    return list;
  }

  function load() {
    dirty = new Set();
    S.foods = uniqueFoodIds(read('foods', [], Array.isArray).filter(isObj).map(normFood));
    S.logs = normDayLists(read('logs', {}, isObj), normEntry);
    S.goals = normGoals(read('goals', {}, isObj));
    S.weights = normNumMap(read('weights', {}, isObj));
    S.profile = read('profile', null, (v) => v === null || isObj(v));
    S.water = normNumMap(read('water', {}, isObj));
    S.activity = normDayLists(read('activity', {}, isObj), normActivityEntry);
    S.meals = read('meals', [], Array.isArray).filter((m) => isObj(m) && Array.isArray(m.items)).map(normMeal);
    S.settings = normSettings(read('settings', {}, isObj));
  }

  const rawKeys = () => {
    const out = {};
    for (const [name, k] of Object.entries(KEYS)) {
      const raw = localStorage.getItem(k);
      if (raw !== null) out[name] = raw;
    }
    return out;
  };

  /* تهيئة التخزين. إن كانت البيانات من النسخة القديمة نحفظ منها لقطة كاملة أولًا. */
  function init() {
    const hasData = ['foods', 'logs', 'profile', 'goals', 'weights'].some((n) => localStorage.getItem(KEYS[n]) !== null);
    const upgrading = hasData && localStorage.getItem(KEYS.settings) === null;
    if (upgrading && localStorage.getItem(LEGACY_SNAPSHOT) === null) {
      try {
        localStorage.setItem(LEGACY_SNAPSHOT, JSON.stringify({ savedAt: new Date().toISOString(), keys: rawKeys() }));
      } catch {
        /* لا مساحة كافية للّقطة */
      }
    }
    load();
    if (upgrading) dirty.add('settings');
    else if (!hasData && localStorage.getItem(KEYS.settings) === null) {
      // مستخدم جديد: لا داعي لعرض «ما الجديد»، ولا لاعتباره ترقية لاحقًا
      S.settings.seenVersion = 2;
      dirty.add('settings');
    }
    if (dirty.size) save(...dirty);
    return { upgrading };
  }

  function save(...names) {
    for (const name of names) {
      try {
        localStorage.setItem(KEYS[name], JSON.stringify(S[name]));
      } catch (e) {
        onError(e);
      }
    }
  }

  // ---------- الأطعمة ----------
  const base = (unit) => (unit === 'g' || unit === 'ml' ? 100 : 1);
  const scale = (n, f) => Object.fromEntries(DATA.NKEYS.map((k) => [k, num(n[k]) * f]));
  const nutritionFor = (food, qty) => scale(food.n, qty / base(food.unit));

  const libById = (id) => S.foods.find((f) => String(f.id) === String(id));
  const libMatch = (name, unit) => S.foods.find((f) => f.name === name && f.unit === unit);
  const readyMatch = (name, unit) => DATA.READY.find((r) => r.name === name && r.unit === unit);

  // مصدر الإدخال في السجل: من المكتبة أو من الأطعمة الجاهزة إن أمكن
  function entrySource(e) {
    if (e.ref?.lib !== undefined) {
      const f = libById(e.ref.lib);
      if (f) return f;
    }
    return libMatch(e.name, e.unit) || readyMatch(e.name, e.unit) || null;
  }

  // طعام مُعاد بناؤه من إدخال في السجل (لأطعمة حُذفت من المكتبة)
  function foodFromEntry(e) {
    const f = e.qty > 0 ? base(e.unit) / e.qty : 1;
    return { name: e.name, unit: e.unit, unitLabel: e.unitLabel, n: scale(e.n, f), cat: 'other' };
  }

  function addToLibrary(food, extra = {}) {
    const existing = libMatch(food.name, food.unit);
    if (existing) {
      Object.assign(existing, extra);
      save('foods');
      return existing;
    }
    const item = {
      id: newFoodId(),
      name: food.name,
      n: { ...food.n },
      unit: food.unit,
      unitLabel: food.unitLabel,
      cat: food.cat || 'other',
      ready: food.ready !== undefined,
      ...(food.image ? { image: food.image } : {}),
      ...(food.serving ? { serving: food.serving } : {}),
      ...(food.est ? { est: true } : {}),
      ...extra,
    };
    S.foods.push(item);
    save('foods');
    return item;
  }

  function saveFood(food) {
    if (food.id !== undefined) {
      const i = S.foods.findIndex((f) => String(f.id) === String(food.id));
      if (i >= 0) {
        S.foods[i] = { ...S.foods[i], ...food };
        save('foods');
        return S.foods[i];
      }
    }
    const item = { ...food, id: newFoodId(), ready: false };
    S.foods.push(item);
    save('foods');
    return item;
  }

  function deleteFood(id) {
    const i = S.foods.findIndex((f) => String(f.id) === String(id));
    if (i < 0) return null;
    const [item] = S.foods.splice(i, 1);
    save('foods');
    return { item, index: i };
  }

  function restoreFood({ item, index }) {
    S.foods.splice(index, 0, item);
    save('foods');
  }

  // ---------- السجل اليومي ----------
  const entries = (date) => S.logs[date] || [];

  function totals(date) {
    const sum = Object.fromEntries(DATA.NKEYS.map((k) => [k, 0]));
    for (const e of entries(date)) for (const k of DATA.NKEYS) sum[k] += e.n[k];
    return sum;
  }

  function makeEntry(food, qty, meal) {
    const e = {
      id: uid(),
      name: food.name,
      qty,
      unit: food.unit,
      unitLabel: food.unitLabel,
      meal,
      n: nutritionFor(food, qty),
    };
    if (food.id !== undefined) e.ref = { lib: food.id };
    return e;
  }

  function addEntries(date, list) {
    (S.logs[date] ||= []).push(...list);
    save('logs');
    return list;
  }

  const cloneEntry = (e, meal = e.meal) => ({ ...e, id: uid(), meal, n: { ...e.n }, ...(e.ref ? { ref: { ...e.ref } } : {}) });

  function updateEntry(date, id, patch) {
    const e = entries(date).find((x) => x.id === id);
    if (!e) return null;
    Object.assign(e, patch);
    save('logs');
    return e;
  }

  function removeEntries(date, ids) {
    const list = entries(date);
    const removed = [];
    for (let i = list.length - 1; i >= 0; i--) {
      if (ids.includes(list[i].id)) removed.unshift({ entry: list.splice(i, 1)[0], index: i });
    }
    if (S.logs[date] && !S.logs[date].length) delete S.logs[date];
    save('logs');
    return removed;
  }

  function restoreEntries(date, removed) {
    const list = (S.logs[date] ||= []);
    for (const { entry, index } of removed) list.splice(Math.min(index, list.length), 0, entry);
    save('logs');
  }

  /* آخر الأطعمة المسجلة (دون تكرار) مع آخر كمية */
  function recents(limit = 30) {
    const seen = new Set();
    const out = [];
    const dates = Object.keys(S.logs).sort().reverse();
    for (const date of dates) {
      for (const e of [...S.logs[date]].reverse()) {
        const k = `${e.name}|${e.unit}`;
        if (e.unit === 'quick' || seen.has(k)) continue;
        seen.add(k);
        out.push({ entry: e, date, food: entrySource(e) || foodFromEntry(e) });
        if (out.length >= limit) return out;
      }
    }
    return out;
  }

  /* عدد مرات استخدام كل طعام وآخر تاريخ وكمية */
  function usage() {
    const map = new Map();
    for (const date of Object.keys(S.logs).sort()) {
      for (const e of S.logs[date]) {
        const k = `${e.name}|${e.unit}`;
        const u = map.get(k) || { count: 0, last: '', qty: 0 };
        u.count++;
        u.last = date;
        u.qty = e.qty;
        map.set(k, u);
      }
    }
    return map;
  }

  function defaultQty(food, u = usage()) {
    const last = u.get(`${food.name}|${food.unit}`)?.qty;
    if (last > 0) return last;
    const serving = food.serving || readyMatch(food.name, food.unit)?.serving;
    return serving || base(food.unit);
  }

  // ---------- الماء والنشاط ----------
  const water = (date) => S.water[date] || 0;
  function setWater(date, ml) {
    const v = Math.max(0, Math.min(10000, Math.round(ml)));
    if (v) S.water[date] = v;
    else delete S.water[date];
    save('water');
  }

  const activities = (date) => S.activity[date] || [];
  const burned = (date) => activities(date).reduce((s, a) => s + a.kcal, 0);
  const bodyWeight = () => latestWeight() || num(S.profile?.weight) || 70;
  // السعرات الإضافية فوق معدل الراحة
  const activityKcal = (met, minutes, kg = bodyWeight()) => Math.max(0, Math.round((((met - 1) * 3.5 * kg) / 200) * minutes));

  function saveActivity(date, a) {
    const list = (S.activity[date] ||= []);
    const i = list.findIndex((x) => x.id === a.id);
    const item = { ...a, id: a.id || uid() };
    if (i >= 0) list[i] = item;
    else list.push(item);
    save('activity');
    return item;
  }

  function removeActivity(date, id) {
    const list = activities(date);
    const index = list.findIndex((a) => a.id === id);
    if (index < 0) return null;
    const [item] = list.splice(index, 1);
    if (!list.length) delete S.activity[date];
    save('activity');
    return { item, index };
  }

  function restoreActivity(date, { item, index }) {
    (S.activity[date] ||= []).splice(index, 0, item);
    save('activity');
  }

  // ---------- الأهداف والحالة ----------
  const budget = (date) => S.goals.cal + (S.settings.eatBack ? burned(date) : 0);

  /* لون الحلقة: أحمر عند التجاوز بـ100 فأكثر، أزرق عند الوصول، برتقالي من 90%، وإلا أخضر */
  function statusId(consumed, b) {
    const pct = b ? Math.min(100, Math.round((consumed / b) * 100)) : 0;
    const over = consumed - b;
    return over >= 100 ? 'over' : over >= 0 ? 'reached' : pct >= 90 ? 'near' : 'good';
  }

  function status(date) {
    const consumed = Math.round(totals(date).cal);
    const b = Math.round(budget(date));
    const pct = b ? Math.min(100, Math.round((consumed / b) * 100)) : 0;
    return { id: statusId(consumed, b), over: consumed - b, pct, consumed, budget: b };
  }

  const ratio = (v, g) => (g > 0 ? Math.min(1, v / g) : 0);

  function dayProgress(date) {
    const t = totals(date);
    const st = status(date);
    const p = {
      cal: ratio(st.consumed, st.budget),
      protein: ratio(t.protein, S.goals.protein),
      fiber: ratio(t.fiber, S.goals.fiber),
      water: ratio(water(date), S.settings.waterGoal),
      status: st.id,
      logged: entries(date).length > 0,
    };
    p.complete = (st.id === 'near' || st.id === 'reached') && p.protein >= 0.9 && p.fiber >= 0.9 && p.water >= 1;
    return p;
  }

  function streak() {
    const has = (k) => entries(k).length > 0;
    let k = D.key();
    if (!has(k)) k = D.add(k, -1);
    let current = 0;
    while (has(k)) {
      current++;
      k = D.add(k, -1);
    }
    let best = 0;
    let run = 0;
    let prev = null;
    for (const day of Object.keys(S.logs).filter((x) => D.isKey(x) && has(x)).sort()) {
      run = prev && D.diff(day, prev) === 1 ? run + 1 : 1;
      best = Math.max(best, run);
      prev = day;
    }
    return { current, best };
  }

  // ---------- الوزن ----------
  const weightEntries = () => Object.entries(S.weights).filter(([k]) => D.isKey(k)).sort(([a], [b]) => a.localeCompare(b));
  function latestWeight() {
    const list = weightEntries();
    return list.length ? list[list.length - 1][1] : num(S.profile?.weight) || null;
  }
  function setWeight(date, kg) {
    S.weights[date] = Math.round(kg * 10) / 10;
    save('weights');
  }
  function removeWeight(date) {
    const kg = S.weights[date];
    delete S.weights[date];
    save('weights');
    return kg;
  }

  // ---------- حساب الاحتياج (معادلة Mifflin-St Jeor) ----------
  // أقل وزن صحي للطول (مؤشر كتلة الجسم 18.5)
  const minHealthyWeight = (height) => Math.ceil(18.5 * (height / 100) ** 2);

  function calcTargets(d) {
    const bmr = 10 * d.weight + 6.25 * d.height - 5 * d.age + (d.gender === 'female' ? -161 : 5);
    const mult = DATA.ACTIVITY_LEVELS.find((x) => x.id === d.activity)?.mult ?? 1.375;
    const tdee = bmr * mult;
    const plans = { lose: [0.8, 2.0], gain: [1.12, 1.8], recomp: [0.95, 2.0], maintain: [1, 1.6] };
    let [factor, perKg] = plans[d.goal] || plans.maintain;
    // لا نحسب عجزًا في السعرات لمن هم دون 18 سنة
    if (d.age < 18) factor = Math.max(1, factor);
    const cal = Math.round(Math.max(1200, tdee * factor));
    const protein = Math.round(perKg * d.weight);
    const fat = Math.round((cal * 0.25) / 9);
    const carbs = Math.max(0, Math.round((cal - protein * 4 - fat * 9) / 4));
    const fiber = Math.min(40, Math.max(20, Math.round((cal / 1000) * 14)));
    return { goals: { cal, protein, carbs, fat, fiber }, tdee: Math.round(tdee) };
  }

  // ---------- النسخ الاحتياطي ----------
  const exportData = (photos = {}) => ({
    app: 'ghithai',
    version: 2,
    exportedAt: new Date().toISOString(),
    data: Object.fromEntries(Object.keys(KEYS).map((name) => [name, S[name]])),
    photos,
  });

  function checkBackup(obj) {
    const data = obj?.app === 'ghithai' && isObj(obj.data) ? obj.data : null;
    if (!data || !Array.isArray(data.foods) || !isObj(data.logs)) throw new Error('الملف ليس نسخة احتياطية من غذائي');
    return {
      data,
      photos: isObj(obj.photos) ? obj.photos : {},
      days: Object.values(data.logs).filter((l) => Array.isArray(l) && l.length).length,
      foods: data.foods.length,
      exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : '',
    };
  }

  function importData(data) {
    try {
      localStorage.setItem(IMPORT_SNAPSHOT, JSON.stringify({ savedAt: new Date().toISOString(), keys: rawKeys() }));
    } catch {
      /* نتابع بدون لقطة */
    }
    const before = rawKeys();
    try {
      for (const [name, k] of Object.entries(KEYS)) {
        if (data[name] === undefined || data[name] === null) localStorage.removeItem(k);
        else localStorage.setItem(k, JSON.stringify(data[name]));
      }
      if (!data.settings) localStorage.setItem(KEYS.settings, JSON.stringify({ ...DEFAULT_SETTINGS, seenVersion: 2 }));
    } catch (e) {
      // استرجاع ما كان قبل الاستيراد
      try {
        localStorage.removeItem(IMPORT_SNAPSHOT);
        for (const [name, k] of Object.entries(KEYS)) {
          if (before[name] === undefined) localStorage.removeItem(k);
          else localStorage.setItem(k, before[name]);
        }
      } catch {
        /* لا شيء آخر يمكن فعله */
      }
      throw e;
    }
    load();
  }

  /* يحذف بيانات هذا التطبيق فقط، دون المساس بتطبيقات أخرى على نفس النطاق */
  function wipe() {
    const mine = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k.startsWith('ghithai_') || k.startsWith('foods_v1') || k.startsWith('logs_v1')) mine.push(k);
    }
    mine.forEach((k) => localStorage.removeItem(k));
  }

  return {
    S, KEYS, init, load, save, uid, num,
    onError: (fn) => (onError = fn),
    base, scale, nutritionFor, libById, libMatch, readyMatch, entrySource, foodFromEntry, addToLibrary, saveFood, deleteFood, restoreFood,
    entries, totals, makeEntry, cloneEntry, addEntries, updateEntry, removeEntries, restoreEntries, recents, usage, defaultQty,
    water, setWater, activities, burned, bodyWeight, activityKcal, saveActivity, removeActivity, restoreActivity,
    budget, status, statusId, dayProgress, streak, weightEntries, latestWeight, setWeight, removeWeight, calcTargets, minHealthyWeight,
    exportData, checkBackup, importData, wipe,
  };
})();
