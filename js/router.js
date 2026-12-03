/* التنقل: التبويبات والنوافذ السفلية، مع دعم زر الرجوع في الهاتف.
   كل نافذة مفتوحة تقابل خطوة في سجل المتصفح، والواجهة تتغيّر فقط عند popstate. */
'use strict';
const Router = (() => {
  const { html, icon, paint } = UI;
  let current = 'home';
  let stack = []; // [{ name, params }]
  let queue = []; // أوامر تُنفّذ بعد popstate
  let busy = false;
  let busyTimer = 0;
  const views = {};
  const layers = [];
  let host = null;
  let onTab = () => {};

  const state = () => ({ gh: 2, tab: current, stack });

  function init(options) {
    host = document.getElementById('sheets');
    onTab = options.onTab;
    history.replaceState(state(), '', location.pathname);
    window.addEventListener('popstate', onPop);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && layers.length) back();
    });
  }

  function onPop(e) {
    busy = false;
    clearTimeout(busyTimer);
    const s = e.state?.gh === 2 ? e.state : { tab: 'home', stack: [] };
    const changed = s.tab !== current;
    current = s.tab;
    stack = s.stack || [];
    sync();
    if (changed) onTab(current);
    queue.shift()?.();
  }

  function travel(steps, then) {
    busy = true;
    clearTimeout(busyTimer);
    busyTimer = setTimeout(() => (busy = false), 800);
    queue.push(then || null);
    history.go(-steps);
  }

  function go(next) {
    if (busy) return;
    if (stack.length) return closeAll(() => go(next));
    if (next === current) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (next === 'home') return travel(1);
    const entry = { gh: 2, tab: next, stack: [] };
    if (current === 'home') history.pushState(entry, '');
    else history.replaceState(entry, '');
    current = next;
    onTab(current);
  }

  function open(name, params = {}) {
    if (busy) return;
    stack = [...stack, { name, params }];
    history.pushState(state(), '');
    sync();
  }

  /* استبدال النافذة العليا (بنفس الاسم أو غيره) دون خطوة جديدة */
  function replace(params, name) {
    if (!stack.length) return;
    const top = stack[stack.length - 1];
    stack = [...stack.slice(0, -1), { name: name || top.name, params }];
    history.replaceState(state(), '');
    sync();
  }

  function back(then) {
    if (busy) return;
    if (!stack.length) {
      then?.();
      return;
    }
    travel(1, then);
  }

  function closeAll(then) {
    if (busy) return;
    if (!stack.length) {
      then?.();
      return;
    }
    travel(stack.length, then);
  }

  // ---------- رسم النوافذ ----------
  function sync() {
    while (layers.length > stack.length) destroy(layers.pop());
    stack.forEach((d, i) => {
      const json = JSON.stringify(d.params);
      const layer = layers[i];
      if (layer && layer.name === d.name) {
        if (layer.json !== json) {
          layer.params = d.params;
          layer.json = json;
          draw(layer);
        }
        return;
      }
      if (layer) destroy(layers.splice(i, 1)[0]);
      layers.splice(i, 0, create(d));
    });
    layers.forEach((l, i) => {
      const covered = i < layers.length - 1;
      if (l.covered && !covered) refreshLayer(l);
      l.covered = covered;
      l.el.inert = covered;
      l.el.style.zIndex = String(40 + i);
    });
    const open = layers.length > 0;
    document.documentElement.classList.toggle('locked', open);
    document.getElementById('app').inert = open;
    document.getElementById('tabbar').inert = open;
  }

  let seq = 0;

  /* أزرار الإرسال في ذيل النافذة ترتبط بنموذجها عبر المعرّف (form="..."). وقد تبقى نماذج بنفس المعرّف
     في نوافذ أخرى (خطوات الإعداد المتراكمة، أو نافذة تُغلق للتو)، فنجعل كل معرّف فريدًا لكل نافذة. */
  function scopeForms(layer) {
    layer.el.querySelectorAll('form[id]').forEach((f) => {
      const old = f.id;
      const id = `${old}--${layer.uid}`;
      layer.el.querySelectorAll(`[form="${old}"]`).forEach((b) => b.setAttribute('form', id));
      f.id = id;
    });
  }

  function create({ name, params }) {
    const el = document.createElement('div');
    el.className = 'layer';
    host.appendChild(el);
    const layer = { name, params, json: JSON.stringify(params), view: views[name], el, covered: false, opener: document.activeElement, uid: ++seq };
    if (!draw(layer)) {
      setTimeout(() => back());
      return layer;
    }
    requestAnimationFrame(() => {
      el.getBoundingClientRect();
      el.classList.add('open');
      if (!el.contains(document.activeElement)) el.querySelector('[data-autofocus]')?.focus({ preventScroll: true });
      if (!el.contains(document.activeElement)) el.querySelector('.sheet')?.focus({ preventScroll: true });
    });
    return layer;
  }

  function draw(layer) {
    const spec = layer.view?.render(layer.params);
    if (!spec) return false;
    const { title, body, foot, size = 'auto', head = true } = spec;
    const scroll = layer.el.querySelector('.sheet-body')?.scrollTop || 0;
    paint(
      layer.el,
      html`<div class="backdrop" data-act="sheet-close"></div>
        <section class="sheet sheet-${size}" role="dialog" aria-modal="true" aria-label="${title}" tabindex="-1">
          ${head
            ? html`<header class="sheet-head"><span class="grip" aria-hidden="true"></span><h2>${title}</h2><button type="button" class="ib" data-act="sheet-close" aria-label="إغلاق">${icon('x', 'b')}</button></header>`
            : ''}
          <div class="sheet-body">${body}</div>
          ${foot ? html`<footer class="sheet-foot">${foot}</footer>` : ''}
        </section>`,
    );
    layer.el.querySelector('.sheet-body').scrollTop = scroll;
    scopeForms(layer);
    enableDrag(layer.el);
    layer.view.mount?.(layer.el, layer.params);
    return true;
  }

  function refreshLayer(layer) {
    if (layer.view?.resume) layer.view.resume(layer.el, layer.params);
    else if (!draw(layer)) setTimeout(() => back());
  }

  function refresh() {
    const top = layers[layers.length - 1];
    if (top) refreshLayer(top);
  }

  function destroy(layer) {
    layer.view?.close?.(layer.params);
    layer.el.classList.remove('open');
    layer.el.inert = true;
    setTimeout(() => layer.el.remove(), 280);
    if (layer.opener?.isConnected) setTimeout(() => layer.opener.focus?.({ preventScroll: true }), 0);
  }

  /* السحب للأسفل من رأس النافذة يغلقها */
  function enableDrag(el) {
    const sheet = el.querySelector('.sheet');
    const head = el.querySelector('.sheet-head');
    if (!head) return;
    let y0 = null;
    let dy = 0;
    head.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) return;
      y0 = e.clientY;
      dy = 0;
      head.setPointerCapture(e.pointerId);
      sheet.style.transition = 'none';
    });
    head.addEventListener('pointermove', (e) => {
      if (y0 === null) return;
      dy = Math.max(0, e.clientY - y0);
      sheet.style.transform = `translateY(${dy}px)`;
    });
    const end = () => {
      if (y0 === null) return;
      y0 = null;
      sheet.style.transition = '';
      sheet.style.transform = '';
      if (dy > 90) back();
    };
    head.addEventListener('pointerup', end);
    head.addEventListener('pointercancel', end);
  }

  const register = (name, view) => (views[name] = view);

  // ---------- نافذة التأكيد ----------
  const confirms = new Map();
  register('confirm', {
    render: ({ cid }) => {
      const c = confirms.get(cid);
      if (!c) return null;
      return {
        title: c.title,
        size: 'dialog',
        body: html`<p class="confirm-text">${c.text}</p>`,
        foot: html`<button type="button" class="btn ${c.danger ? 'btn-danger' : 'btn-primary'}" data-act="confirm-yes" data-cid="${cid}">${c.ok}</button>
          <button type="button" class="btn btn-ghost" data-act="sheet-close">إلغاء</button>`,
      };
    },
    close: ({ cid }) => {
      const c = confirms.get(cid);
      if (c && !c.accepted) {
        confirms.delete(cid);
        c.resolve(false);
      }
    },
  });

  function confirm({ title, text, ok = 'موافق', danger = false }) {
    return new Promise((resolve) => {
      const cid = Math.random().toString(36).slice(2);
      confirms.set(cid, { title, text, ok, danger, resolve });
      open('confirm', { cid });
    });
  }

  UI.on('confirm-yes', (el) => {
    const c = confirms.get(el.dataset.cid);
    if (!c) return back();
    c.accepted = true;
    back(() => {
      confirms.delete(el.dataset.cid);
      c.resolve(true);
    });
  });
  UI.on('sheet-close', () => back());

  return {
    init, go, open, replace, back, closeAll, refresh, register, confirm,
    tab: () => current,
    isBusy: () => busy,
    depth: () => stack.length,
    params: () => stack[stack.length - 1]?.params || {},
    topName: () => stack[stack.length - 1]?.name || '',
    isOpen: (name) => stack.some((s) => s.name === name),
  };
})();
