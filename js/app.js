/* تشغيل التطبيق: شريط التنقل، المظهر، تغيّر اليوم، التثبيت، والعمل دون اتصال */
'use strict';
const App = (() => {
  const { html, icon, render, paint, int } = UI;
  const TABS = {
    home: { label: 'اليوم', icon: 'house', view: Home },
    foods: { label: 'الأطعمة', icon: 'bowl-food', view: Foods },
    stats: { label: 'التقدّم', icon: 'chart-bar', view: Stats },
    activity: { label: 'النشاط', icon: 'person-simple-run', view: Activity },
  };
  const THEME_COLORS = { light: '#EDF2EF', dark: '#0F1E1C' };
  let shownTab = '';
  let today = D.key();
  let installEvent = null;

  const screen = (id) => document.getElementById(`screen-${id}`);

  function buildTabbar() {
    const tab = (id) =>
      html`<button type="button" class="tab" data-act="tab" data-tab="${id}"><span class="tab-ic"></span><span>${TABS[id].label}</span></button>`;
    paint(
      document.getElementById('tabbar'),
      html`<div class="tabbar-inner">${tab('home')}${tab('foods')}
        <div class="fab-slot"><button type="button" class="fab" data-act="fab" aria-label="إضافة">${icon('plus', 'b')}</button></div>
        ${tab('stats')}${tab('activity')}</div>`,
    );
  }

  function markTab(current) {
    document.querySelectorAll('.tab').forEach((b) => {
      const on = b.dataset.tab === current;
      if (on) b.setAttribute('aria-current', 'page');
      else b.removeAttribute('aria-current');
      b.querySelector('.tab-ic').innerHTML = render(icon(TABS[b.dataset.tab].icon, on ? 'f' : 'r'));
    });
  }

  /* لون الحلقة يلوّن زر الإضافة والتبويب النشط في كل الصفحات */
  function paintStatus() {
    const date = Router.tab() === 'home' ? Home.getDate() : D.key();
    document.documentElement.dataset.status = Store.status(date).id;
  }

  function refreshScreen() {
    const tab = Router.tab();
    TABS[tab].view.render(screen(tab));
    paintStatus();
  }

  function refresh() {
    refreshScreen();
    Router.refresh();
  }

  function show(tab) {
    const changed = tab !== shownTab;
    shownTab = tab;
    for (const id of Object.keys(TABS)) screen(id).hidden = id !== tab;
    markTab(tab);
    if (changed) TABS[tab].view.enter?.();
    refreshScreen();
    window.scrollTo(0, 0);
  }

  // ---------- المظهر ----------
  const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');
  function applyTheme() {
    const choice = Store.S.settings.theme;
    const theme = choice === 'dark' || (choice !== 'light' && darkQuery.matches) ? 'dark' : 'light';
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLORS[theme]);
  }

  // ---------- يوم جديد ----------
  function rollover() {
    const now = D.key();
    if (now === today) return;
    if (Home.getDate() === today) Home.setDate(now);
    today = now;
    Foods.enter();
    refresh();
  }

  // ---------- التثبيت والعمل دون اتصال ----------
  async function install() {
    if (!installEvent) return;
    const event = installEvent;
    installEvent = null;
    event.prompt();
    await event.userChoice.catch(() => {});
    Router.refresh();
  }

  function serviceWorker() {
    if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
    const hadController = Boolean(navigator.serviceWorker.controller);
    let reloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || reloading) return;
      const busy = Router.depth() > 0 || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName);
      if (busy) UI.toast('وصل تحديث جديد', { action: 'حدّث الآن', onAction: () => location.reload(), duration: 10000 });
      else {
        reloading = true;
        location.reload();
      }
    });
    navigator.serviceWorker
      .register('./sw.js')
      .then((reg) => document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && reg.update().catch(() => {})))
      .catch(() => {});
  }

  function quickWater() {
    const date = D.key();
    const before = Store.water(date);
    Store.setWater(date, before + Store.S.settings.cup);
    refreshScreen();
    UI.toast(`أُضيف كوب ماء (${int(Store.S.settings.cup)} مل)`, {
      action: 'تراجع',
      onAction: () => {
        Store.setWater(date, before);
        refreshScreen();
      },
    });
  }

  UI.on('tab', (el) => Router.go(el.dataset.tab));

  function start() {
    history.scrollRestoration = 'manual';
    Store.onError(() => UI.toast('تعذّر الحفظ: مساحة التخزين ممتلئة'));
    const { upgrading } = Store.init();
    applyTheme();
    darkQuery.addEventListener('change', applyTheme);
    const action = new URLSearchParams(location.search).get('do');
    buildTabbar();
    Router.init({ onTab: show });
    show('home');

    Photos.init().then((count) => {
      if (!count) return;
      Foods.enter();
      refreshScreen();
      if (Router.topName() === 'add') Router.refresh();
    });
    navigator.storage?.persist?.().catch(() => {});

    document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && rollover());
    setInterval(rollover, 30000);
    window.addEventListener('storage', (e) => {
      if (e.key !== null && !Object.values(Store.KEYS).includes(e.key)) return;
      Store.load();
      applyTheme();
      refresh();
    });
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      installEvent = e;
    });
    serviceWorker();

    if (!Store.S.profile) Onboarding.start();
    else if (upgrading || Store.S.settings.seenVersion < 2) {
      Store.S.settings.seenVersion = 2;
      Store.save('settings');
      Router.open('whatsnew');
    } else if (action === 'add') Log.startAdd();
    else if (action === 'water') quickWater();
  }

  return { start, refresh, refreshScreen, applyTheme, install, canInstall: () => Boolean(installEvent) };
})();

App.start();
