/* الرسوم: وردة اليوم، حلقة السعرات، أعمدة السعرات، خط الوزن، شريط الماكرو */
'use strict';
const Charts = (() => {
  const { html, raw, int, dec } = UI;

  // ---------- وردة اليوم: أربع بتلات تكبر مع الإنجاز ----------
  const PETAL = 'M2-2A48 48 0 0 1 50-50A48 48 0 0 1 2-2Z';
  const PETALS = [
    ['cal', 0],
    ['protein', 90],
    ['fiber', 180],
    ['water', 270],
  ];

  function tile(p, cls = '') {
    const petals = PETALS.map(([k, angle]) => {
      const v = p[k] || 0;
      // المساحة تتناسب مع النسبة
      const s = v > 0 ? Math.max(0.3, Math.sqrt(v)) : 0;
      return `<g transform="rotate(${angle})"><path class="petal-bg" d="${PETAL}"/>${s ? `<path class="petal petal-${k}" d="${PETAL}" transform="scale(${s.toFixed(3)})"/>` : ''}</g>`;
    }).join('');
    return raw(`<svg class="tile ${cls}${p.complete ? ' complete' : ''}" data-status="${p.status}" viewBox="-54 -54 108 108" aria-hidden="true">${petals}</svg>`);
  }

  // ---------- حلقة السعرات: ستون علامة كميزان المطبخ ----------
  const TICKS = 60;
  function ring() {
    let ticks = '';
    for (let i = 0; i < TICKS; i++) {
      const a = (i / TICKS) * 2 * Math.PI;
      const sin = Math.sin(a);
      const cos = Math.cos(a);
      const xy = (r) => `${(130 + r * sin).toFixed(2)} ${(130 - r * cos).toFixed(2)}`;
      ticks += `<path class="tick" d="M${xy(103)}L${xy(122)}"/>`;
    }
    return raw(
      `<svg class="ring" viewBox="0 0 260 260" aria-hidden="true">${ticks}<circle class="ring-over" cx="130" cy="130" r="91" pathLength="100" transform="rotate(-90 130 130)"/></svg>`,
    );
  }

  function ringFill(consumed, budget) {
    const f = budget > 0 ? consumed / budget : 0;
    let n = Math.round(Math.min(1, f) * TICKS);
    if (consumed > 0 && n === 0) n = 1;
    return { n, over: Math.max(0, Math.min(100, (f - 1) * 100)) };
  }

  function paintRing(svg, n, over, from = 0) {
    if (!svg) return;
    svg.querySelectorAll('.tick').forEach((t, i) => {
      t.style.transitionDelay = i >= from && i < n ? `${(i - from) * 12}ms` : '0ms';
      t.classList.toggle('on', i < n);
    });
    const arc = svg.querySelector('.ring-over');
    arc.style.strokeDasharray = `${over} 100`;
    arc.style.opacity = over > 0.5 ? 1 : 0;
  }

  // ---------- أدوات مشتركة للرسوم ----------
  const niceStep = (v) => {
    const p = 10 ** Math.floor(Math.log10(v));
    const f = v / p;
    return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
  };

  function tooltip(host) {
    const tip = document.createElement('div');
    tip.className = 'tip-box';
    tip.hidden = true;
    host.appendChild(tip);
    return {
      show(x, y, value, label) {
        tip.replaceChildren();
        const b = document.createElement('b');
        b.textContent = value;
        const s = document.createElement('span');
        s.textContent = label;
        tip.append(b, s);
        tip.hidden = false;
        const w = tip.offsetWidth;
        const left = Math.max(4, Math.min(host.clientWidth - w - 4, x - w / 2));
        tip.style.left = `${left}px`;
        tip.style.top = `${Math.max(0, y - tip.offsetHeight - 10)}px`;
      },
      hide() {
        tip.hidden = true;
      },
    };
  }

  /* التفاعل: المؤشر أو أسهم لوحة المفاتيح يختاران أقرب نقطة */
  function interact(host, count, xs, show, hide) {
    let active = -1;
    const pick = (i) => {
      active = i;
      show(i);
    };
    const nearest = (clientX) => {
      const r = host.getBoundingClientRect();
      const x = clientX - r.left;
      let best = 0;
      for (let i = 1; i < count; i++) if (Math.abs(xs[i] - x) < Math.abs(xs[best] - x)) best = i;
      return best;
    };
    const svg = host.querySelector('svg');
    svg.addEventListener('pointermove', (e) => pick(nearest(e.clientX)));
    svg.addEventListener('pointerdown', (e) => pick(nearest(e.clientX)));
    svg.addEventListener('pointerleave', (e) => {
      if (e.pointerType === 'mouse') {
        active = -1;
        hide();
      }
    });
    host.tabIndex = 0;
    host.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      // الزمن يسير من اليمين إلى اليسار
      const next = active < 0 ? count - 1 : active + (e.key === 'ArrowLeft' ? 1 : -1);
      pick(Math.max(0, Math.min(count - 1, next)));
    });
    host.addEventListener('blur', hide);
  }

  // ---------- أعمدة السعرات (الأقدم على اليمين) ----------
  function bars(host, { items, goal, label }) {
    const W = Math.max(260, host.clientWidth || 320);
    const H = 196;
    const right = 42;
    const left = 6;
    const top = 18;
    const bottom = 24;
    const plotW = W - right - left;
    const plotH = H - top - bottom;
    const peak = Math.max(goal * 1.12, ...items.map((i) => i.value), 100);
    const step = niceStep(peak / 3);
    const max = Math.ceil(peak / step) * step;
    const y = (v) => top + plotH - (v / max) * plotH;
    const slot = plotW / items.length;
    const x = (i) => W - right - (i + 0.5) * slot;
    const bw = Math.max(2, Math.min(24, slot * 0.64));

    let g = '';
    for (let v = 0; v <= max + 1e-9; v += step) {
      g += `<line class="grid" x1="${left}" x2="${W - right}" y1="${y(v)}" y2="${y(v)}"/><text class="axis" x="${W - right + 6}" y="${y(v) + 3.5}" text-anchor="start">${int(v)}</text>`;
    }
    items.forEach((it, i) => {
      if (it.value > 0) {
        const h = Math.max(2, y(0) - y(it.value));
        const r = Math.min(4, bw / 2, h);
        const x0 = x(i) - bw / 2;
        const y0 = y(0) - h;
        g += `<path class="bar st-${it.status}" data-i="${i}" d="M${x0} ${y(0)}V${y0 + r}Q${x0} ${y0} ${x0 + r} ${y0}H${x0 + bw - r}Q${x0 + bw} ${y0} ${x0 + bw} ${y0 + r}V${y(0)}Z"/>`;
      }
      if (it.tick) g += `<text class="axis" x="${x(i)}" y="${H - 6}" text-anchor="middle">${it.tick}</text>`;
    });
    g += `<line class="goal" x1="${left}" x2="${W - right}" y1="${y(goal)}" y2="${y(goal)}"/><text class="goal-label" x="${left + 2}" y="${y(goal) - 5}" text-anchor="start">الهدف ${int(goal)}</text>`;

    host.replaceChildren();
    host.insertAdjacentHTML('beforeend', `<svg viewBox="0 0 ${W} ${H}" width="100%" height="${H}" direction="ltr" role="img" aria-label="${UI.esc(label)}">${g}</svg>`);
    const tip = tooltip(host);
    const scale = () => host.clientWidth / W;
    interact(
      host,
      items.length,
      items.map((_, i) => x(i) * scale()),
      (i) => {
        host.querySelectorAll('.bar').forEach((b) => b.classList.toggle('dim', b.dataset.i !== String(i)));
        tip.show(x(i) * scale(), y(items[i].value), items[i].text, items[i].title);
      },
      () => {
        host.querySelectorAll('.bar').forEach((b) => b.classList.remove('dim'));
        tip.hide();
      },
    );
  }

  // ---------- خط الوزن ----------
  function line(host, { points, target, from, to, label }) {
    const W = Math.max(260, host.clientWidth || 320);
    const H = 180;
    const right = 36;
    const left = 14;
    const top = 20;
    const bottom = 24;
    const plotW = W - right - left;
    const plotH = H - top - bottom;
    const values = points.map((p) => p.value).concat(target ? [target] : []);
    const lo0 = Math.min(...values);
    const hi0 = Math.max(...values);
    const step = niceStep(Math.max(1, hi0 - lo0 + 1) / 3);
    const lo = Math.floor((lo0 - 0.4) / step) * step;
    const hi = Math.ceil((hi0 + 0.4) / step) * step;
    const span = Math.max(1, D.diff(to, from));
    const x = (k) => W - right - (D.diff(k, from) / span) * plotW;
    const y = (v) => top + plotH - ((v - lo) / (hi - lo)) * plotH;

    let g = '';
    for (let v = lo; v <= hi + 1e-9; v += step) {
      g += `<line class="grid" x1="${left}" x2="${W - right}" y1="${y(v)}" y2="${y(v)}"/><text class="axis" x="${W - right + 6}" y="${y(v) + 3.5}" text-anchor="start">${dec(v)}</text>`;
    }
    if (target) g += `<line class="goal" x1="${left}" x2="${W - right}" y1="${y(target)}" y2="${y(target)}"/><text class="goal-label" x="${left}" y="${y(target) - 5}" text-anchor="start">الهدف ${dec(target)}</text>`;
    const path = points.map((p, i) => `${i ? 'L' : 'M'}${x(p.key).toFixed(1)} ${y(p.value).toFixed(1)}`).join('');
    if (points.length > 1) {
      const last = points[points.length - 1];
      g += `<path class="area" d="${path}L${x(last.key)} ${y(lo)}L${x(points[0].key)} ${y(lo)}Z"/><path class="line" d="${path}"/>`;
    }
    const dots = points.length <= 31 ? points : [points[0], points[points.length - 1]];
    g += dots.map((p) => `<circle class="dot" cx="${x(p.key)}" cy="${y(p.value)}" r="4.5"/>`).join('');
    g += `<text class="axis" x="${W - right}" y="${H - 6}" text-anchor="end">${D.day(from)}</text><text class="axis" x="${left}" y="${H - 6}" text-anchor="start">${D.day(to)}</text>`;
    g += '<circle class="dot focus" r="6" hidden/>';

    host.replaceChildren();
    host.insertAdjacentHTML('beforeend', `<svg viewBox="0 0 ${W} ${H}" width="100%" height="${H}" direction="ltr" role="img" aria-label="${UI.esc(label)}">${g}</svg>`);
    const tip = tooltip(host);
    const focus = host.querySelector('.dot.focus');
    const scale = () => host.clientWidth / W;
    interact(
      host,
      points.length,
      points.map((p) => x(p.key) * scale()),
      (i) => {
        const p = points[i];
        focus.setAttribute('cx', x(p.key));
        focus.setAttribute('cy', y(p.value));
        focus.removeAttribute('hidden');
        tip.show(x(p.key) * scale(), y(p.value), `${dec(p.value)} كغ`, D.long(p.key));
      },
      () => {
        focus.setAttribute('hidden', '');
        tip.hide();
      },
    );
  }

  // ---------- شريط مقسّم (توزيع السعرات على الماكرو) ----------
  function split(parts, title) {
    const total = parts.reduce((s, p) => s + p.value, 0) || 1;
    const pct = (v) => Math.round((v / total) * 100);
    return html`<div class="split-row">
      <span class="split-title">${title}</span>
      <div class="split" role="img" aria-label="${title}: ${parts.map((p) => `${p.label} ${pct(p.value)}%`).join('، ')}">
        ${parts.map((p) => html`<span style="flex-grow:${p.value / total};--c:var(${p.color})">${pct(p.value) >= 12 ? html`<b>${pct(p.value)}%</b>` : ''}</span>`)}
      </div>
    </div>`;
  }

  return { tile, ring, ringFill, paintRing, bars, line, split };
})();
