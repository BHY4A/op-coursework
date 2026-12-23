/* drw_drive.js — чертёж общего вида привода (00.00.00 ВО): вид спереди, вид слева и вид сверху (план).
   Редуктор изображается по его 3D-модели (силуэт объединения корпуса, крышек подшипников, концов валов, звёздочки);
   двигатель — по размерам каталога АИР; муфта, рама, цепная передача, вал с барабаном — по расчёту. */
(function (root) {
  'use strict';
  const C = root.DRWCORE, DR = root.DRAWINGS;
  const { Sheet } = C;
  const nf = (x, d) => C.fmtNum(x, d === undefined ? 0 : d);
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const CAN = { XOY: [0, 1], XOZ: [0, 2], YOZ: [1, 2] }, NRM = { XOY: 2, XOZ: 1, YOZ: 0 };

  /* ---------- растровое объединение проекций → контур (ломаные) */
  function Raster(cell) { this.c = cell; this.rows = new Map(); }
  Raster.prototype.span = function (j, x1, x2) { // заполнить отрезок строки j
    const c = this.c; if (x2 < x1) [x1, x2] = [x2, x1];
    const i1 = Math.round(x1 / c), i2 = Math.round(x2 / c); if (i2 <= i1) return;
    const r = this.rows.get(j) || []; r.push([i1, i2]); this.rows.set(j, r);
  };
  Raster.prototype.rect = function (x1, y1, x2, y2) { if (y2 < y1) [y1, y2] = [y2, y1]; const c = this.c; for (let j = Math.round(y1 / c); j < Math.round(y2 / c); j++) this.span(j, x1, x2); };
  Raster.prototype.circle = function (cx, cy, r) { const c = this.c; for (let j = Math.round((cy - r) / c); j < Math.round((cy + r) / c); j++) { const y = (j + 0.5) * c - cy; if (Math.abs(y) >= r) continue; const w = Math.sqrt(r * r - y * y); this.span(j, cx - w, cx + w); } };
  Raster.prototype.poly = function (pts) {
    const c = this.c, ys = pts.map(p => p[1]);
    for (let j = Math.round(Math.min(...ys) / c); j < Math.round(Math.max(...ys) / c); j++) {
      const y = (j + 0.5) * c, xs = [];
      for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; if ((a[1] <= y) !== (b[1] <= y)) xs.push(a[0] + (y - a[1]) * (b[0] - a[0]) / (b[1] - a[1])); }
      xs.sort((p, q) => p - q);
      for (let i = 0; i + 1 < xs.length; i += 2) this.span(j, xs[i], xs[i + 1]);
    }
  };
  Raster.prototype.inside = function (x, y) {
    const c = this.c, r = this.rows.get(Math.floor(y / c)); if (!r) return false;
    const i = x / c; return r.some(s => i >= s[0] && i < s[1]);
  };
  /* отрезок без частей, закрытых растром (линии невидимого контура на общем виде не показываются) */
  Raster.prototype.clip = function (x1, y1, x2, y2) {
    const L = Math.hypot(x2 - x1, y2 - y1), n = Math.max(1, Math.ceil(L / (this.c / 2))), out = [];
    let a = null;
    for (let i = 0; i < n; i++) {
      const t0 = i / n, t1 = (i + 1) / n, tm = (t0 + t1) / 2, vis = !this.inside(x1 + (x2 - x1) * tm, y1 + (y2 - y1) * tm);
      if (vis && a === null) a = t0;
      if (!vis && a !== null) { out.push([a, t0]); a = null; }
    }
    if (a !== null) out.push([a, 1]);
    return out.map(([u, v]) => [x1 + (x2 - x1) * u, y1 + (y2 - y1) * u, x1 + (x2 - x1) * v, y1 + (y2 - y1) * v]);
  };
  Raster.prototype.loops = function () {
    const c = this.c, rects = [];
    this.rows.forEach((spans, j) => {
      spans.sort((a, b) => a[0] - b[0]);
      const m = []; spans.forEach(s => { const l = m[m.length - 1]; if (l && s[0] <= l[1]) l[1] = Math.max(l[1], s[1]); else m.push(s.slice()); });
      m.forEach(([i1, i2]) => rects.push({ x1: i1 * c, x2: i2 * c, y1: j * c, y2: (j + 1) * c }));
    });
    return rects.length ? root.M3D.outline(rects) : [];
  };

  /* проекция 3D-модели редуктора на вид: ex, ey — мировые векторы осей листа, ed — направление взгляда */
  function projectReducer(M, view, cell) {
    const R = new Raster(cell), circles = [];
    const X = w => dot(w, view.ex) + view.ox, Y = w => dot(w, view.ey) + view.oy, SC = Math.hypot(...view.ex);
    const parts = {}; M.parts.forEach(p => { parts[p.file] = p; });
    const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    // корпус и крышка корпуса — по операциям выдавливания (вырезы на силуэт почти не влияют)
    M.parts.filter(p => p.kind === 'ops').forEach(p => p.geom.ops.filter(o => !o.cut).forEach(o => {
      const n = NRM[o.base], cc = CAN[o.base];
      const toW = (u, v, t) => { const w = [0, 0, 0]; w[cc[0]] = u; w[cc[1]] = v; w[n] = t; return w; };
      const along = Math.abs(view.ed[n]) > 0.9;
      o.loops.forEach(l => {
        if (along) {
          if (l.c) { const w = toW(l.c[0], l.c[1], 0); circles.push([X(w), Y(w), l.c[2] * SC]); }
          else R.poly(l.p.map(q => { const w = toW(q[0], q[1], 0); return [X(w), Y(w)]; }));
        } else {
          // боковая проекция призмы — прямоугольник: протяжённость контура вдоль видимой оси плоскости × толщина
          const pts = l.c ? [[l.c[0] - l.c[2], l.c[1] - l.c[2]], [l.c[0] + l.c[2], l.c[1] + l.c[2]]] : l.p;
          const corners = [];
          pts.forEach(q => [o.a, o.b].forEach(t => corners.push(toW(q[0], q[1], t))));
          const xs = corners.map(X), ys = corners.map(Y);
          R.rect(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys));
        }
      });
    }));
    // тела вращения из сборки: крышки подшипников, концы валов, колёса/звёздочки снаружи
    M.asm.items.forEach(it => {
      const p = parts[it.file]; if (!p || p.kind === 'ops') return;
      if (!['cover', 'shaft', 'sprocket'].includes(p.kind)) return;
      const ax = it.axes.slice(0, 3), b = p.bbox || root.KOMPAS.partBox(p); if (!b) return;
      const c0 = it.pos;
      if (Math.abs(dot(ax, view.ed)) > 0.9) { const w = c0.map((v, i) => v + ax[i] * (b[0] + b[3]) / 2); circles.push([X(w), Y(w), b[4] * SC]); }
      else if (p.kind === 'shaft') {
        p.geom.segs.reduce((x0, s) => { const w1 = c0.map((v, i) => v + ax[i] * x0), w2 = c0.map((v, i) => v + ax[i] * (x0 + s.l)); const r = s.d / 2; const dv = cross(ax, view.ed); const off = dv.map(q => q * r); R.poly([[X(w1) + dot(off, view.ex), Y(w1) + dot(off, view.ey)], [X(w2) + dot(off, view.ex), Y(w2) + dot(off, view.ey)], [X(w2) - dot(off, view.ex), Y(w2) - dot(off, view.ey)], [X(w1) - dot(off, view.ex), Y(w1) - dot(off, view.ey)]]); return x0 + s.l; }, 0);
      } else {
        const w1 = c0.map((v, i) => v + ax[i] * b[0]), w2 = c0.map((v, i) => v + ax[i] * b[3]), r = b[4];
        const dv = cross(ax, view.ed), off = dv.map(q => q * r);
        R.poly([[X(w1) + dot(off, view.ex), Y(w1) + dot(off, view.ey)], [X(w2) + dot(off, view.ex), Y(w2) + dot(off, view.ey)], [X(w2) - dot(off, view.ex), Y(w2) - dot(off, view.ey)], [X(w1) - dot(off, view.ex), Y(w1) - dot(off, view.ey)]]);
      }
    });
    // видимые линии внутри силуэта: фланец разъёма (кромки), торцы крышек подшипников, обращённые к наблюдателю
    const det = [];
    M.parts.filter(p => p.kind === 'ops').forEach(p => p.geom.ops.filter(o => !o.cut && /фланц/.test(o.n)).forEach(o => {
      const n = NRM[o.base], cc = CAN[o.base];
      if (Math.abs(view.ed[n]) > 0.9) return;
      const toW = (u, v, t) => { const w = [0, 0, 0]; w[cc[0]] = u; w[cc[1]] = v; w[n] = t; return w; };
      o.loops.forEach(l => { const pts = l.p || []; const cs = []; pts.forEach(q => [o.a, o.b].forEach(t => cs.push(toW(q[0], q[1], t)))); if (!cs.length) return; const xs = cs.map(X), ys = cs.map(Y); const x1 = Math.min(...xs), x2 = Math.max(...xs), y1 = Math.min(...ys), y2 = Math.max(...ys); if (x2 - x1 > y2 - y1) { det.push(['L', x1, y1, x2, y1], ['L', x1, y2, x2, y2]); } else { det.push(['L', x1, y1, x1, y2], ['L', x2, y1, x2, y2]); } });
    }));
    M.asm.items.forEach(it => {
      const p = parts[it.file]; if (!p || p.kind !== 'cover') return;
      const ax = it.axes.slice(0, 3); if (Math.abs(dot(ax, view.ed)) < 0.9) return;
      const w = it.pos; det.push(['C', X(w), Y(w), p.geom.Df / 2 * Math.hypot(...view.ex)], ['C', X(w), Y(w), (p.geom.D / 2 - 6) * Math.hypot(...view.ex)]);
    });
    const loops = R.loops();
    // Растр нужен для определения видимости. На лист передаются дуги и окружности.
    const disks = circles.filter((c, i) => !circles.some((d, j) => i !== j &&
      Math.hypot(c[0] - d[0], c[1] - d[1]) + c[2] <= d[2] + 1e-6 && (d[2] > c[2] || j < i)));
    const mask = new Raster(cell);
    disks.forEach(c => mask.circle(...c));
    const outline = [];
    loops.forEach(lp => lp.forEach((a, i) => {
      const b = lp[(i + 1) % lp.length];
      outline.push(...mask.clip(...a, ...b));
    }));
    loops.edges = outline;
    loops.arcs = disks.flatMap(([x, y, r], i) => circleArcs(x, y, r,
      (px, py) => R.inside(px, py) || disks.some(([cx, cy, cr], j) => j !== i && Math.hypot(px - cx, py - cy) < cr)));
    disks.forEach(c => R.circle(...c));
    loops.det = det.filter(q => q[0] !== 'C' || !disks.some(c => Math.hypot(c[0] - q[1], c[1] - q[2]) < 0.01 && Math.abs(c[2] - q[3]) < 0.01));
    loops.raster = R;
    return loops;
  }

  function circleArcs(x, y, r, hidden) {
    const step = 360 / Math.max(72, Math.ceil(2 * Math.PI * r / 0.6));
    const runs = [];
    let start = null;
    for (let a = 0; a < 360 - step / 2; a += step) {
      const m = (a + step / 2) * Math.PI / 180;
      if (!hidden(x + r * Math.cos(m), y + r * Math.sin(m))) {
        if (start === null) start = a;
      } else if (start !== null) {
        runs.push([x, y, r, start, a]);
        start = null;
      }
    }
    if (start !== null) runs.push([x, y, r, start, 360]);
    if (runs.length > 1 && runs[0][3] === 0 && runs[runs.length - 1][4] === 360) {
      runs[runs.length - 1][4] += runs.shift()[4];
    }
    return runs;
  }

  function drawArc(sh, [x, y, r, a, b], st) {
    if (b - a >= 359.999) sh.circle(x, y, r, st);
    else sh.arc(x, y, r, a, b, st);
  }

  /* ---------- компоновка привода в координатах рамы: fx — вдоль оси двигателя, fy — поперёк, fz — вверх от верха рамы */
  function layout(R, P, T) {
    const F = root.DRWFRAME.frameLayout(R, P, T); if (!F) return null;
    const M = root.KOMPAS.model3d(R, P, T, root.KOMPAS.specs(R, P, T)[0]);
    const H3 = root.M3D.housing3d(R, P, T);
    const up = H3.feet.up, zOff = F.tr - H3.feet.bottom;
    const fyAx = R.task === 1 ? [0, 0, 1] : [0, 1, 0];
    const A = root.DRWASM.asmData(R, P, T);
    const out = A.shafts[A.shafts.length - 1];
    // ориентация видов: наблюдатель главного вида — со стороны T = x × up; вид сверху (ГОСТ 2.305) — без зеркального отражения:
    // вверх на листе — от наблюдателя главного вида (−T). sT — знак fy на виде сверху (y листа = sT·fy)
    const Tv = [0, -up[2], up[1]], sig = Math.sign(dot(Tv, fyAx)) || 1, sT = -sig;
    return { F, M, H3, up, zOff, fyAx, A, out, sig, sT };
  }

  /* ---------- сцена общего вида в координатах рамы (fx, fy, fz): ящики, цилиндры, редуктор (по 3D-модели), ветви цепи */
  function driveScene(R, L, ch) {
    const { F } = L, m = R.motor || {}, cp = (R.cp && R.cp.c) || {}, o = [];
    const box = (lo, hi, st, item) => o.push({ t: 'b', lo, hi, st: st || 1, item });
    const cyl = (ax, c, a1, a2, r, st, item, inner) => { const lo = c.slice(), hi = c.slice(); for (let i = 0; i < 3; i++) { if (i === ax) { lo[i] = Math.min(a1, a2); hi[i] = Math.max(a1, a2); } else { lo[i] = c[i] - r; hi[i] = c[i] + r; } } o.push({ t: 'c', ax, c, lo, hi, r, st: st || 1, item, inner }); };
    const b2 = F.bc / 2, axZ = F.Hin + F.tr, zM0 = F.raise + F.tm;
    // рама
    [F.yL, F.yR].forEach(y => box([F.fx0, y - b2, -F.hc], [F.fx1, y + b2, 0], 1, 'frame'));
    F.cross.forEach(c => c.top ? box([c.x - b2, F.yL - b2, 0], [c.x + b2, F.yR + b2, F.hc]) : box([c.x - b2, F.yL + b2, -F.hc], [c.x + b2, F.yR - b2, 0]));
    F.padsR.forEach(p => box([p.x1, F.yL - b2, 0], [p.x2, F.yR + b2, p.t]));
    // двигатель
    const Lb = (m.l30 || 400) - (m.l1 || 80), d30 = m.d30 || 2 * (m.h || 100) * 0.95, h = m.h || 100, l31 = m.l31 || 60, l10 = m.l10 || 120, b10 = m.b10 || 160, b11 = m.b11 || b10 + 40, d1 = m.d1 || 28;
    const x0 = F.mSh, xm1 = x0 + Lb, ax = zM0 + h, y = F.axY;
    F.padsM.forEach(p => box([p.x1, y - b11 / 2 - 10, p.z0], [p.x2, y + b11 / 2 + 10, p.z0 + p.t]));
    box([x0 + l31 - 22, y - b11 / 2, zM0], [x0 + l31 + l10 + 22, y + b11 / 2, zM0 + Math.max(10, h * 0.14)]);
    cyl(0, [0, y, ax], x0, xm1 - Lb * 0.18, d30 / 2, 1, 'motor');
    cyl(0, [0, y, ax], xm1 - Lb * 0.18, xm1, d30 * 0.44);
    box([x0 + Lb * 0.25, y - d30 * 0.3, ax + d30 / 2 - 4], [x0 + Lb * 0.55, y + d30 * 0.3, zM0 + (m.h31 || h + d30 / 2 + 40)]);
    cyl(0, [0, y, ax], F.mEnd, x0, d1 / 2);
    // муфта
    const gc = F.mEnd - 2, Lc = Math.min(cp.L1 || 2 * (cp.l1 || 60), (F.mSh - F.mEnd) * 2 + 40), Dc = cp.D || 120;
    cyl(0, [0, y, axZ], gc - Lc / 2, gc - 2, Dc / 2, 1, 'coupling'); cyl(0, [0, y, axZ], gc + 2, gc + Lc / 2, Dc / 2);
    // редуктор
    o.push({ t: 'red', item: 'red' });
    // цепная передача, барабан
    const { sp, spIt, W2F } = ch || {};
    if (sp && spIt && R.chn) {
      const c1 = W2F(spIt.pos), r1 = R.chn.De1 / 2, r2 = R.chn.De2 / 2, b = sp.geom.b, a = R.chn.a, tch = R.chn.t;
      const alongFx = Math.abs(spIt.axes[0]) > 0.9, axI = alongFx ? 0 : 1;
      const c1a = [c1.fx, c1.fy, c1.fz], c2a = alongFx ? [c1.fx, c1.fy + a, c1.fz] : [c1.fx - a, c1.fy, c1.fz];
      cyl(axI, c1a, c1a[axI] - b / 2, c1a[axI] + b / 2, r1, 1, 'chain', [r1 - tch * 0.6]);
      cyl(axI, c2a, c2a[axI] - b / 2, c2a[axI] + b / 2, r2, 2, null, [r2 - tch * 0.6]);
      o.push({ t: 'chain', ax: axI, c1: c1a, c2: c2a, r1, r2, pitch1: R.chn.dd1 / 2, pitch2: R.chn.dd2 / 2 });
      if (R.task === 3) clampBoxes(c2a, r2, b, 0).forEach((q, i) => box(q[0], q[1], 1, i === 1 ? 'clamp' : null));
      if (R.drum && alongFx) {
        const dr = R.drum, sg = -1, xm = c2a[0] + sg * ((dr.ak4 || 100) + dr.l4 / 2);
        cyl(0, [0, c2a[1], c2a[2]], xm - dr.Bb / 2, xm + dr.Bb / 2, dr.Db / 2, 1, 'drum');
        cyl(0, [0, c2a[1], c2a[2]], c2a[0], xm + sg * (dr.l4 / 2 + 40), dr.dv / 2);
        [xm - dr.l4 / 2, xm + dr.l4 / 2].forEach(x => box([x - 30, c2a[1] - dr.dp / 2 - 40, c2a[2] - dr.dp / 2 - 40], [x + 30, c2a[1] + dr.dp / 2 + 40, c2a[2] + dr.dp / 2 + 40]));
      }
    }
    return o;
  }

  /* основной вид по ГОСТ 2.305 в координатах рамы: оси листа (индекс оси рамы и знак), ось взгляда, сторона наблюдателя.
     sig = +1, если наблюдатель главного вида — со стороны +fy (знак T·fy) */
  function viewDef(vw, sig) {
    return {
      left: { u: [1, sig], v: [2, 1], d: 0, near: -1 }, right: { u: [1, -sig], v: [2, 1], d: 0, near: 1 },
      bottom: { u: [0, 1], v: [1, sig], d: 2, near: -1 }, back: { u: [0, -1], v: [2, 1], d: 1, near: -sig },
      // привод, повёрнутый на 90° вокруг вертикали (главный вид — бывший «слева»): длинная сторона ложится вдоль листа
      front: { u: [0, 1], v: [2, 1], d: 1, near: sig }, topR: { u: [1, sig], v: [0, 1], d: 2, near: 1 }, bottomR: { u: [1, sig], v: [0, -1], d: 2, near: -1 }
    }[vw];
  }

  /* вид сцены: ближние объекты закрывают дальние (растр занятых мест), круги — окружностями КОМПАС, если видны целиком */
  function genericView(L, M, scn, vw, k) {
    const { up, zOff, fyAx } = L, VD = viewDef(vw, L.sig);
    const sh = new Sheet('A1', true); sh.frame = { x1: -1e5, y1: -1e5, x2: 1e5, y2: 1e5 };
    const P = f => [VD.u[1] * f[VD.u[0]] * k, VD.v[1] * f[VD.v[0]] * k];
    const AXW = [[1, 0, 0], fyAx, up], wv = (i, s) => AXW[i].map(q => q * s * k);
    const view = { ex: wv(VD.u[0], VD.u[1]), ey: wv(VD.v[0], VD.v[1]), ed: AXW[VD.d], ox: VD.u[0] === 2 ? VD.u[1] * zOff * k : 0, oy: VD.v[0] === 2 ? VD.v[1] * zOff * k : 0 };
    const red = projectReducer(M, view, 1.2);
    // глубина редуктора — по его 3D-модели (габарит силуэтов в координатах рамы)
    const RB = L.redBox || (L.redBox = (() => {
      const bb = lp => { const xs = [], ys = []; lp.forEach(l => l.forEach(p => { xs.push(p[0]); ys.push(p[1]); })); return [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]; };
      const f = bb(projectReducer(M, { ex: [1, 0, 0], ey: up, ed: fyAx, ox: 0, oy: zOff }, 2)), t = bb(projectReducer(M, { ex: [1, 0, 0], ey: fyAx, ed: up, ox: 0, oy: 0 }, 2));
      return { lo: [f[0], t[2], f[2]], hi: [f[1], t[3], f[3]] };
    })());
    const nearOf = q => { const lo = q.t === 'red' ? RB.lo : q.lo, hi = q.t === 'red' ? RB.hi : q.hi; return VD.near > 0 ? hi[VD.d] : -lo[VD.d]; };
    const list = scn.filter(q => q.t !== 'chain').slice().sort((a, b) => nearOf(b) - nearOf(a));
    const U = new Raster(0.8), items = [];
    const seg = (x1, y1, x2, y2, st) => U.clip(x1, y1, x2, y2).forEach(q => sh.line(q[0], q[1], q[2], q[3], st));
    const hidden = (x, y) => U.inside(x, y);
    const circ = (x, y, r, st) => circleArcs(x, y, r, hidden).forEach(a => drawArc(sh, a, st));
    list.forEach(q => {
      let ctr;
      if (q.t === 'red') {
        red.edges.forEach(e => seg(...e, 1));
        red.arcs.forEach(([x, y, r, a, b]) => {
          const visible = circleArcs(x, y, r, (px, py) => {
            let angle = Math.atan2(py - y, px - x) * 180 / Math.PI;
            angle = ((angle - a) % 360 + 360) % 360;
            return angle > b - a || hidden(px, py);
          });
          visible.forEach(arc => drawArc(sh, arc, 1));
        });
        (red.det || []).forEach(d => d[0] === 'L' ? seg(d[1], d[2], d[3], d[4], 1) : circ(d[1], d[2], d[3], 1));
        if (red.length) { const xs = [], ys = []; red.forEach(l => l.forEach(p => { xs.push(p[0]); ys.push(p[1]); })); ctr = [(Math.min(...xs) + Math.max(...xs)) / 2, Math.min(...ys) + (Math.max(...ys) - Math.min(...ys)) * 0.75]; }
        red.raster.rows.forEach((spans, j) => spans.forEach(([a, b]) => U.rect(a * red.raster.c, j * red.raster.c, b * red.raster.c, (j + 1) * red.raster.c)));
      } else if (q.t === 'c' && q.ax === VD.d) {
        const [cx, cy] = P(q.c);
        ctr = [cx, cy + q.r * k * 0.5];
        if (!U.inside(cx, cy) || q.r * k > 3) { circ(cx, cy, q.r * k, q.st); (q.inner || []).forEach(r => circ(cx, cy, r * k, 2)); }
        U.circle(cx, cy, q.r * k);
      } else {
        const a = P(q.lo), b = P(q.hi), x1 = Math.min(a[0], b[0]), x2 = Math.max(a[0], b[0]), y1 = Math.min(a[1], b[1]), y2 = Math.max(a[1], b[1]);
        ctr = [(x1 + x2) / 2, (y1 + y2) / 2];
        [[x1, y1, x2, y1], [x2, y1, x2, y2], [x2, y2, x1, y2], [x1, y2, x1, y1]].forEach(e => seg(...e, q.st));
        U.rect(x1, y1, x2, y2);
      }
      if (q.item && ctr) items.push({ kind: q.item, pt: ctr });
    });
    // ветви цепи (поверх — тонкими линиями, где не закрыты)
    scn.filter(q => q.t === 'chain').forEach(q => {
      const p1 = P(q.c1), p2 = P(q.c2);
      if (q.ax === VD.d) {
        chainBranches(p1, p2, q.pitch1 * k, q.pitch2 * k).forEach(e => sh.line(...e, 3));
      } else if (Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) > 1) seg(p1[0], p1[1], p2[0], p2[1], 3);
    });
    return { sh, items };
  }

  /* виды повёрнутого привода: главный — со стороны бывшего вида слева, остальные — по ГОСТ 2.305 относительно него */
  const ROT = { front: 'left', top: 'topR', left: 'back', right: 'front', back: 'right', bottom: 'bottomR' };
  function viewsRot(R, L, k) {
    const { F, M, up, zOff, fyAx } = L;
    const sp = M.parts.find(p => p.kind === 'sprocket'), spIt = sp && M.asm.items.find(i => i.file === sp.file);
    const W2F = w => ({ fx: w[0], fy: dot(w, fyAx), fz: dot(w, up) + zOff });
    const scn = driveScene(R, L, { sp, spIt, W2F });
    const VO = (C.opts.views && C.opts.views.vo) || {};
    const res = {}, items = {};
    ['front', 'top'].concat(['left', 'right', 'bottom', 'back'].filter(v => VO[v])).forEach(vw => { const g = genericView(L, M, scn, ROT[vw], k); res[vw] = { sh: g.sh }; items[vw] = g.items; });
    // цепная передача: межосевое расстояние — один раз, на виде, где звёздочки видны плашмя, иначе сверху
    const ch = scn.find(q => q.t === 'chain');
    if (ch) {
      const a = R.chn.a;
      const faceVw = viewDef(ROT.front, L.sig).d === ch.ax ? 'front' : 'top';
      ['front', 'top'].forEach(vw => {
        const VD = viewDef(ROT[vw], L.sig), sh = res[vw].sh, P = f => [VD.u[1] * f[VD.u[0]] * k, VD.v[1] * f[VD.v[0]] * k];
        const q1 = P(ch.c1), q2 = P(ch.c2);
        if (Math.hypot(q2[0] - q1[0], q2[1] - q1[1]) < 5) return;   // цепь — вдоль взгляда
        if (vw !== faceVw) return;
        const off = (Math.max(ch.r1, ch.r2) + 14) * k;
        sh.attempt([1, -1].map(sg => () => Math.abs(q2[0] - q1[0]) > Math.abs(q2[1] - q1[1]) ? sh.dimH(q1[0], q1[1], q2[0], q2[1], q1[1] + off * sg, nf(a)) : sh.dimV(q1[0], q1[1], q2[0], q2[1], q1[0] + off * sg, nf(a))));
      });
    }
    return { res, items, axZ: F.Hin + F.tr, zM0: F.raise + F.tm, rot: true };
  }

  /* Задание 1. Проекции привода в системе рамы. Все элементы задаются в
     натуральных миллиметрах, у обоих видов одна абсцисса оси каждого узла.
     Внешние элементы, которых нет в каталоге АИР, показаны условно. */
  function box(v, x1, y1, x2, y2, style) {
    v.poly([[x1, y1], [x2, y1], [x2, y2], [x1, y2]], style);
  }
  function hexTop(v, x, y, d, nut) {
    const s = 1.55 * d, r = s / Math.sqrt(3);
    v.circle(x, y, d * 1.06);
    v.poly(Array.from({ length: 6 }, (_, j) => [x + r * Math.cos(j * Math.PI / 3), y + r * Math.sin(j * Math.PI / 3)]));
    v.circle(x, y, nut ? d / 2 : 0.46 * s, 2);
    v.line(x - d * 1.4, y, x + d * 1.4, y, 3).line(x, y - d * 1.4, x, y + d * 1.4, 3);
  }
  // Проекция шестигранной головки. Локальная ось y направлена от опоры.
  function hexSide(v, x, y, s, h, nx = 0, ny = 1) {
    const p = (a, b) => [x + ny * a + nx * b, y - nx * a + ny * b], c = Math.min(1.6, h / 4);
    v.poly([p(-s / 2, 0), p(-s / 2, h - c), p(-s / 2 + c, h), p(s / 2 - c, h), p(s / 2, h - c), p(s / 2, 0)]);
    for (const sign of [-1, 1]) v.line(...p(sign * s / 4, 0), ...p(sign * s / 4, h), 2);
  }

  const motorRadius = m => Math.min(m.d30 * 0.4, m.b10 / 2 - 1.2 * m.d10, m.h * 0.78);
  function airMotor(v, F, plan) {
    const m = F.m, Y = plan ? F.axY : F.tr + F.Hin, x = F.mSh, l = m.l30 - m.l1, end = x + l;
    const r = motorRadius(m);
    const fan = m.d30 / 2, a = x + 0.115 * l, b = x + 0.74 * l, f = x + 0.805 * l;
    const foot = F.tm + F.raise, d = m.d10, boxL = 0.305 * l, left = x + 0.273 * l, right = left + boxL, half = r * 0.66;
    const boltRows = F.motHoles.filter(q => q.fy > F.axY).map(q => q.fx);
    const deck = foot + m.h31, cap = deck - 8, floor = Y + r + 10;
    const ss = (xa, xb, rad) => box(v, xa, Y - rad, xb, Y + rad);
    // Подшипниковый щит, наружная крышка, прилив и фланец статора.
    ss(x, x + 7, r * 0.54);
    for (const u of [-1, 1]) {
      v.poly([[x + 7, Y + u * r * 0.49], [x + 11, Y + u * r * 0.61], [a - 9, Y + u * r * 0.88], [a - 9, Y + u * r * 1.04]], 1, false);
      hexSide(v, a - 9, Y + u * 0.92 * r, 9, 4, -1, 0);
    }
    ss(a - 9, a, r * 1.04);
    ss(a, b, r);
    ss(b, b + 8, r * 1.04);
    ss(b + 8, f, r * 0.89);
    // Пары продольных кромок рёбер. На плане их закрывают коробка и ввод кабеля.
    const n = Math.max(5, Math.round(r / 13)), dx = 0.032 * l, inlet = Math.min(25, 0.085 * l);
    for (let i = -n; i <= n; i++) {
      if (!i) continue;
      const y = r * Math.sin(i / (n + 1.5) * Math.PI / 2);
      const gap = plan && Math.abs(y) < half + 2;
      for (const sign of [-1, 1]) {
        const yy = Y + y + sign * 1.15;
        if (gap) {
          v.line(a + dx, yy, left - (Math.abs(y) < 16 ? inlet : 0), yy, 2);
          v.line(right, yy, b - dx, yy, 2);
        } else v.line(a + dx, yy, b - dx, yy, 2);
      }
      for (const q of [a + dx, b - dx]) v.line(q, Y + y - 1.15, q, Y + y + 1.15, 2);
    }
    // Кожух вентилятора: отбортовка, радиус гиба, щели жалюзи с закруглениями.
    const bend = 0.15 * fan;
    ss(f, f + 9, fan);
    v.line(end, Y - fan + bend, end, Y + fan - bend);
    for (const sign of [-1, 1]) {
      v.line(f + 9, Y + sign * fan, end - bend, Y + sign * fan);
      v.arc(end - bend, Y + sign * (fan - bend), bend, sign > 0 ? 0 : 270, sign > 0 ? 90 : 360);
    }
    for (let i = -5; i <= 5; i++) {
      if (!i) continue;
      const y = Y + i * fan * 0.151, xa = f + 18, xb = end - 14, rr = 2.1;
      v.line(xa, y - rr, xb, y - rr, 2).line(xa, y + rr, xb, y + rr, 2);
      v.arc(xa, y, rr, 90, 270, 2).arc(xb, y, rr, -90, 90, 2);
    }
    if (plan) {
      // Крышка коробки с четырьмя винтами и кабельным вводом.
      box(v, left, Y - half, right, Y + half);
      box(v, left + 4, Y - half + 4, right - 4, Y + half - 4, 2);
      for (const xx of [left + 10, right - 10]) for (const yy of [Y - half + 10, Y + half - 10]) {
        v.circle(xx, yy, 3.8).line(xx - 2.5, yy - 2.5, xx + 2.5, yy + 2.5, 2);
      }
      for (const q of F.motHoles) {
        const sign = Math.sign(q.fy - F.axY), edge = Y + sign * m.b11 / 2, w = Math.min(23, F.padsM[0].x2 - F.padsM[0].x1 - 15);
        const pad = F.padsM.find(p => q.fx >= p.x1 && q.fx <= p.x2), stop = Y + sign * r;
        if (pad) {
          const outer = sign > 0 ? pad.y2 : pad.y1;
          v.poly([[pad.x1, stop], [pad.x1, outer], [pad.x2, outer], [pad.x2, stop]], 1, false);
        }
        v.poly([[q.fx - w, stop], [q.fx - w, edge - sign * 4], [q.fx - w + 4, edge],
          [q.fx + w - 4, edge], [q.fx + w, edge - sign * 4], [q.fx + w, stop]], 1, false);
        hexTop(v, q.fx, q.fy, d);
      }
    } else {
      box(v, left + 12, Y + r, right - 12, floor);
      box(v, left + 3, floor, right - 3, cap);
      v.poly([[left, cap], [left, deck - 4], [left + 4, deck], [right - 4, deck], [right, deck - 4], [right, cap]]);
      for (const q of [left + 10, right - 10]) v.circle(q, cap - 7, 2.5);
      // Лапы, ребра опор и головки болтов на подкладках.
      const leg = foot + 0.12 * m.h;
      for (const xx of boltRows) {
        box(v, xx - 23, foot, xx + 23, leg);
        for (const sign of [-1, 1]) v.line(xx + sign * 21, leg, xx + sign * 14, Y - r);
        box(v, xx - d, leg, xx + d, leg + 2);
        hexSide(v, xx, leg + 2, 1.6 * d, d * 0.65);
      }
    }
    const cy = plan ? Y : (cap + floor) / 2;
    box(v, left - inlet, cy - 9, left - 4 - 0.48 * inlet, cy + 9);
    box(v, left - 4, cy - 9, plan ? left : left + 3, cy + 9);
    hexSide(v, left - 4, cy, 25, 0.48 * inlet, -1, 0);
  }

  // Два конца валов заходят в полумуфты вплоть до торцов с зазором C.
  function coupling(v, F, plan, g) {
    const y = plan ? F.axY : F.tr + F.Hin, end = F.mEnd, r = g.D / 2, hub = g.Dst / 2;
    const n = (F.R.cp.dims || F.R.cp.c.pins).z || 6, dl = g.dp;
    const pinY = [...new Set(Array.from({ length: n }, (_, j) => Math.round(100 * g.D0 / 2 * Math.cos(2 * Math.PI * j / n + (plan ? Math.PI / 2 : 0))) / 100))];
    for (const sign of [-1, 1]) {
      const split = sign < 0 ? end - g.C : end, back = split + sign * g.b, far = split + sign * g.l;
      const d = sign < 0 ? g.d : F.m.d1;
      for (const u of [-1, 1]) {
        v.poly([[split, y + u * (r - 2)], [split + sign * 2, y + u * r], [back - sign * 2, y + u * r],
          [back, y + u * (r - 2)], [back, y + u * (hub + 3)], [back + sign * 3, y + u * hub],
          [far - sign * 2, y + u * hub], [far, y + u * (hub - 2)], [far, y]], 1, false);
        v.line(far, y + u * d / 2, split, y + u * d / 2, 4);
      }
      v.line(split, y - r + 2, split, y + r - 2).line(back, y - hub - 3, back, y + hub + 3);
      if (sign > 0 && far < F.mSh) box(v, far, y - d / 2, F.mSh, y + d / 2);
    }
    pinY.forEach(py => {
      const a = end - g.C - g.b, b = end + g.b, yy = y + py;
      if (Math.abs(py) < 0.9 * dl) return; // скрыт ступицей
      for (const u of [-1, 1]) {
        v.line(a, yy + u * dl / 2, end - g.C, yy + u * dl / 2, 4);
        v.line(end - g.C, yy + u * dl / 2, end, yy + u * dl / 2);
        v.line(end, yy + u * dl / 2, b, yy + u * dl / 2, 4);
        v.line(a + 2, yy + u * dl, end - g.C - 2, yy + u * dl, 4);
      }
      if (Math.abs(py) - 0.9 * dl < hub) return;
      box(v, b, yy - 0.9 * dl, b + 2, yy + 0.9 * dl);
      hexSide(v, b + 2, yy, 1.5 * dl, 0.7 * dl, 1, 0);
      box(v, b + 2 + 0.7 * dl, yy - dl / 2, b + 5 + 0.7 * dl, yy + dl / 2);
      v.line(a - 5, yy, b + 10 + 0.7 * dl, yy, 3);
    });
  }

  function driveHousing(v, L, end) {
    const { F, H3 } = L, g = H3.geo, top = g.yTop, f = g.flR;
    const foot = g.yBot + g.pF, lo = g.ys - g.tf, hi = g.ys + g.tf;
    const x1 = g.xW1, x2 = g.xW2, wf = g.K1;
    // Отдельные пояса лап и разъёма проходят по всей длине коробки.
    box(v, x1 - wf, g.yFeet, x2 + wf, foot);
    box(v, x1, foot, x2, lo);
    box(v, f.x1, lo, f.x2, hi);
    v.line(f.x1, g.ys, f.x2, g.ys);
    box(v, x1, hi, x2, top);
    for (const [x, z] of g.holes) {
      if (z > 0) continue;
      const d = g.d3;
      hexSide(v, x, hi, d * 1.6, 0.65 * d);
      box(v, x - d, lo - 2, x + d, lo);
      hexSide(v, x, lo - 2, d * 1.6, d * 0.8, 0, -1);
      box(v, x - d / 2, lo - 0.8 * d - 5, x + d / 2, lo - 0.8 * d - 2);
    }
    for (const [x, z] of g.feetH) {
      if (z > 0) continue;
      const d = g.d1 - 2;
      box(v, x - 0.85 * d, foot, x + 0.85 * d, foot + 2.5);
      hexSide(v, x, foot + 2.5, 1.55 * d, 0.65 * d);
      v.line(x, g.yFeet - 7, x, foot + d + 6, 3);
    }
    for (const cover of g.covers.filter(q => q.out[1] > 0)) {
      const x = cover.pos[0], r = cover.g.Df / 2, h = top + cover.g.tf;
      box(v, x - r, top, x + r, h);
      v.line(x, g.yFeet - 6, x, h + 14, 3);
    }
    // Крепёж крышек подшипников по той же окружности, что на плане.
    const drawn = new Set();
    H3.extra.filter(it => /^screw_M/.test(it.file) && it.axes[1] < -0.9 && it.pos[1] > top).forEach(it => {
      const [x, y] = it.pos, key = Math.round(x * 10);
      if (drawn.has(key)) return;
      drawn.add(key);
      const screw = H3.parts.find(p => p.file === it.file).geom;
      hexSide(v, x, y, screw.s, screw.k);
    });
    const h = g.hatch;
    if (h) {
      box(v, h.x1, top, h.x2, top + 5);
      box(v, h.x1 - 12, top + 5, h.x2 + 12, top + 11);
    }
    if (g.vent) {
      const [x, y] = g.vent.at;
      box(v, x - 8, y, x + 8, y + 10);
      box(v, x - 5, y + 10, x + 5, y + 22);
      box(v, x - 12.5, y + 22, x + 12.5, y + 35);
      v.line(x, top - 7, x, y + 42, 3);
    }
    // Пробка, спрятанная за передней лапой и её болтом, здесь не видна.
    if (g.plugAt && g.plugAt.face[1] > foot + g.d1 + 12) {
      const [x, y] = g.plugAt.face;
      box(v, x - 2, y - 12, x, y + 12);
      hexSide(v, x - 2, y, 22, 9, -1, 0);
    }
    const a = g.S.inPlane.find(s => s.horiz), t = a.tube, fl = a.tubeFl;
    const cap = g.covers.find(c => c.out[0] > 0), r = cap.g.Df / 2, face = cap.pos[0] + cap.g.tf;
    if (t && fl) {
      box(v, x2, t.y1, fl.x1, t.y2);
      box(v, fl.x1, fl.y1, fl.x2, fl.y2);
    } else box(v, x2, -r, cap.pos[0], r);
    box(v, cap.pos[0], -r, face, r);
    const seal = a.segs.find(q => q.role === 'seal');
    box(v, face, -seal.d / 2, end, seal.d / 2);
    const bolt = cap.g.dks, offset = (cap.g.Df + cap.g.D) / 4 / Math.SQRT2;
    for (const sign of [-1, 1]) hexSide(v, face, sign * offset, 1.6 * bolt, 0.65 * bolt, 1, 0);
    v.line(L.A.shafts[1].pos[0] - 8, 0, F.mSh + F.m.l30 - F.m.l1 + 8, 0, 3);
  }

  function verticalDriveViews(R, L, k) {
    const { F, H3, A, out } = L;
    const c = root.DRWDETAILS1.couplingGeom(R), sp = root.DRWDETAILS1.sprocketGeom(R);
    const axZ = F.Hin + F.tr, start = F.mEnd - c.l - c.C;
    const fr = new Sheet('A1', true);
    fr.frame = { x1: -1e5, y1: -1e5, x2: 1e5, y2: 1e5 };
    const tp = root.DRWVERT.topView(A, R, H3.geo, k, { drive: true, reverse: true, shaftEnd: start }).sh;
    const f = new C.View(fr, 0, 0, k), p = new C.View(tp, 0, 0, k);
    driveHousing(new C.View(fr, 0, L.zOff * k, k), L, start);
    box(f, F.fx0, -F.hc, F.fx1, 0);
    // Край плиты за электродвигателем закрыт его корпусом.
    const u = (F.fx1 - F.mSh) / (F.m.l30 - F.m.l1), mr = motorRadius(F.m);
    const edge = u >= 1 ? 0 : u >= 0.805 ? F.m.d30 / 2 : u > 0.74 ? mr * 0.89 : mr;
    p.poly([[F.fx1, -edge], [F.fx1, -F.Wf / 2], [F.fx0, -F.Wf / 2],
      [F.fx0, F.Wf / 2], [F.fx1, F.Wf / 2], [F.fx1, edge]], 1, false);
    for (const pad of F.padsR.slice(0, 1).concat(F.padsM)) {
      box(f, pad.x1, 0, pad.x2, pad.t);
      const hs = pad === F.padsR[0] ? F.redHoles : F.motHoles, d = (hs === F.redHoles ? F.dRed : F.dMot) / 2;
      for (const q of hs.filter(q => q.fy < 0 && q.fx > pad.x1 && q.fx < pad.x2)) {
        for (const s of [-1, 1]) f.line(q.fx + s * d, -F.hc, q.fx + s * d, pad.t, 4);
        f.line(q.fx, -F.hc - 5, q.fx, pad.t + 8, 3);
      }
    }
    // Подкладки частично перекрыты лапами и фланцем редуктора.
    const g = H3.geo, xl = g.flR.x1, xr = g.flR.x2;
    for (const pad of F.padsR) {
      const outer = pad.y1 < 0 ? pad.y1 : pad.y2, inner = pad.y1 < 0 ? pad.y2 : pad.y1;
      p.poly([[xl, inner], [pad.x1, inner], [pad.x1, outer], [pad.x2, outer], [pad.x2, inner], [xr, inner]], 1, false);
    }
    const d = F.dF / 2;
    for (const q of F.floor) {
      p.circle(q.fx, q.fy, d);
      p.line(q.fx - d - 5, q.fy, q.fx + d + 5, q.fy, 3).line(q.fx, q.fy - d - 5, q.fx, q.fy + d + 5, 3);
      if (q.fy < 0) {
        f.line(q.fx - d, 0, q.fx - d, -F.hc, 4).line(q.fx + d, 0, q.fx + d, -F.hc, 4);
        f.line(q.fx, 6, q.fx, -F.hc - 6, 3);
      }
    }
    // Звёздочка посажена на выходной конец, выполнен проход в плите.
    const x = out.pos[0], y = out.pos[1] + L.zOff - 2, yc = y + sp.centerFromBottom;
    const yb = yc - sp.b / 2, yt = yc + sp.b / 2, radius = sp.D / 2, hub = sp.Dst / 2;
    for (const s of [-1, 1]) {
      const r = x + s * hub;
      f.line(x + s * F.bore.d / 2, 0, x + s * F.bore.d / 2, -F.hc, 4);
      f.line(r, -F.hc, r, y + sp.l, 4).line(r, -F.hc, r, yt);
      f.line(r, yb, r, y + 2).line(r, y + 2, r - s * 2, y);
      f.line(x + s * sp.d / 2, y + 2, x + s * sp.d / 2, y + sp.l, 4);
      for (const u of [0.69, 0.93]) f.line(x + s * radius * u, yb, x + s * radius * u, yt);
    }
    f.line(x - hub + 2, y, x + hub - 2, y);
    box(f, x - radius, yb, x + radius, yt);
    box(f, x - sp.Dwasher / 2, y - sp.tw, x + sp.Dwasher / 2, y);
    hexSide(f, x, y - sp.tw, sp.S, sp.H, 0, -1);
    f.line(x, y - sp.tw - sp.H - 7, x, 8, 3);
    for (const [v, plan] of [[f, false], [p, true]]) {
      airMotor(v, F, plan);
      coupling(v, F, plan, c);
    }
    p.line(start, F.axY, F.mSh + F.m.l30 - F.m.l1 + 8, F.axY, 3);
    const point = (kind, a, b) => ({ kind, pt: [a * k, b * k] });
    const items = {
      front: [
        point('red', g.xW1 + 0.19 * (g.xW2 - g.xW1), axZ + g.yTop * 0.35),
        point('frame', F.mEnd + 52, -F.hc / 2),
        point('motor', F.mSh + (F.m.l30 - F.m.l1) * 0.63, axZ + F.m.h * 0.35),
        point('coupling', F.mEnd + c.b * 0.52, axZ + c.D * 0.31),
        point('sprocket', x - radius * 0.81, yc)
      ],
      top: [point('foundation', F.floor[0].fx, F.floor[0].fy)]
    };
    return { res: { front: { sh: fr }, top: { sh: tp } }, items, axZ };
  }


  function views(R, P, T, L, k, rot) {
    if (R.task === 1) return verticalDriveViews(R, L, k);
    if (rot) return viewsRot(R, L, k);
    const { F, M, up, zOff, fyAx, sT } = L;
    const TY = fy => sT * fy;
    const m = R.motor || {}, cp = (R.cp && R.cp.c) || {};
    const res = {};
    const mk = () => { const sh = new Sheet('A1', true); sh.frame = { x1: -1e5, y1: -1e5, x2: 1e5, y2: 1e5 }; return sh; };
    const axZ = F.Hin + F.tr;                         // высота оси входного вала над верхом рамы
    const zM0 = F.raise + F.tm;                       // опорная плоскость лап двигателя
    const items = { front: [], top: [] };
    for (const vw of ['front', 'top']) {
      const sh = mk();
      // ось листа: x = fx; y = fz (вид спереди, смотрим вдоль +fy) или −fy (вид сверху)
      const view = vw === 'front' ? { ex: [k, 0, 0], ey: up.map(v => v * k), ed: fyAx, ox: 0, oy: zOff * k } : { ex: [k, 0, 0], ey: fyAx.map(v => sT * v * k), ed: up, ox: 0, oy: 0 };
      const P2 = (fx, a) => [fx * k, a * k];          // a — fz (спереди) или −fy (сверху)
      const rect = (x1, a1, x2, a2, st) => sh.poly([P2(x1, a1), P2(x2, a1), P2(x2, a2), P2(x1, a2)], st === undefined ? 1 : st);
      // редуктор — силуэт по 3D-модели
      const sil = projectReducer(M, view, 1.2);
      sil.edges.forEach(e => sh.line(...e, 1));
      sil.arcs.forEach(a => drawArc(sh, a, 1));
      (sil.det || []).forEach(q => q[0] === 'L' ? sh.line(q[1], q[2], q[3], q[4], 1) : sh.circle(q[1], q[2], q[3], 1));
      const rb = sh.bbox(0);
      items[vw].push({ kind: 'red', pt: [(rb.x1 + rb.x2) / 2, vw === 'front' ? rb.y2 - (rb.y2 - rb.y1) * 0.25 : (rb.y1 + rb.y2) / 2] });
      // рама
      const b2 = F.bc / 2;
      if (vw === 'front') {
        rect(F.fx0, -F.hc, F.fx1, 0);
        F.padsR.slice(0, 1).forEach(p => rect(p.x1, 0, p.x2, p.t));
        F.cross.filter(c => c.top).forEach(c => rect(c.x - b2, 0, c.x + b2, F.hc));
        F.padsM.forEach(p => rect(p.x1, p.z0, p.x2, p.z0 + p.t));
        items.front.push({ kind: 'frame', pt: P2((F.fx0 + F.fx1) / 2, -F.hc / 2) });
      } else {
        [F.yL, F.yR].forEach(y => rect(F.fx0, TY(y - b2), F.fx1, TY(y + b2), 2));
        F.cross.forEach(c => c.top ? rect(c.x - b2, TY(F.yL - b2), c.x + b2, TY(F.yR + b2), 2) : rect(c.x - b2, TY(F.yL + b2), c.x + b2, TY(F.yR - b2), 2));
        F.floor.forEach(h => { sh.circle(h.fx * k, TY(h.fy) * k, F.dF / 2 * k, 1); sh.line((h.fx - F.dF) * k, TY(h.fy) * k, (h.fx + F.dF) * k, TY(h.fy) * k, 3).line(h.fx * k, (TY(h.fy) - F.dF) * k, h.fx * k, (TY(h.fy) + F.dF) * k, 3); });
      }
      // двигатель
      const Lb = (m.l30 || 400) - (m.l1 || 80), d30 = m.d30 || 2 * (m.h || 100) * 0.95, h = m.h || 100, b10 = m.b10 || 160, b11 = m.b11 || b10 + 40, d1 = m.d1 || 28;
      const x0 = F.mSh, xm1 = x0 + Lb;
      const footRows = [...new Set(F.motHoles.map(hole => hole.fx))];
      if (vw === 'front') {
        const ax = zM0 + h;
        rect(F.mEnd, ax - d1 / 2, x0, ax + d1 / 2);                               // вал
        rect(x0, ax - d30 / 2, xm1 - Lb * 0.18, ax + d30 / 2);                   // корпус
        rect(xm1 - Lb * 0.18, ax - d30 * 0.44, xm1, ax + d30 * 0.44);             // кожух вентилятора
        // Лапы поставлены на подкладки у двух рядов крепёжных отверстий.
        const footTop = zM0 + Math.max(10, h * 0.14), bodyBottom = ax - d30 / 2;
        for (const x of footRows) {
          rect(x - 22, zM0, x + 22, footTop);
          if (bodyBottom > footTop) {
            sh.line(...P2(x - 13, footTop), ...P2(x - 9, bodyBottom));
            sh.line(...P2(x + 13, footTop), ...P2(x + 9, bodyBottom));
          }
        }
        for (const ratio of [-0.28, -0.14, 0.14, 0.28]) {
          sh.line(...P2(x0 + Lb * 0.09, ax + d30 * ratio), ...P2(xm1 - Lb * 0.22, ax + d30 * ratio), 2);
        }
        rect(x0 + Lb * 0.25, ax + d30 / 2, x0 + Lb * 0.55, zM0 + (m.h31 || h + d30 / 2 + 40));  // коробка выводов
        sh.line((F.mEnd - 10) * k, ax * k, (xm1 + 10) * k, ax * k, 3);
        items.front.push({ kind: 'motor', pt: P2(x0 + Lb * 0.6, ax) });
      } else {
        const y = TY(F.axY);
        rect(F.mEnd, y - d1 / 2, x0, y + d1 / 2);
        rect(x0, y - d30 / 2, xm1 - Lb * 0.18, y + d30 / 2);
        rect(xm1 - Lb * 0.18, y - d30 * 0.44, xm1, y + d30 * 0.44);
        for (const x of footRows) {
          for (const side of [-1, 1]) {
            const a = y + side * d30 * 0.4, b = y + side * b11 / 2;
            rect(x - 22, Math.min(a, b), x + 22, Math.max(a, b));
          }
        }
        F.motHoles.forEach(q => sh.circle(q.fx * k, TY(q.fy) * k, F.dMot / 2 * k, 1));
        rect(x0 + Lb * 0.25, y - d30 * 0.3, x0 + Lb * 0.55, y + d30 * 0.3);
        sh.line((F.mEnd - 10) * k, y * k, (xm1 + 10) * k, y * k, 3);
        items.top.push({ kind: 'motor', pt: P2(x0 + Lb * 0.7, y) });
      }
      // муфта — между концами валов
      const gc = F.mEnd - 2, Lc = Math.min(cp.L1 || 2 * (cp.l1 || 60), (F.mSh - F.mEnd) * 2 + 40), Dc = cp.D || 120;
      const ac = vw === 'front' ? axZ : TY(F.axY);
      rect(gc - Lc / 2, ac - Dc / 2, gc - 2, ac + Dc / 2); rect(gc + 2, ac - Dc / 2, gc + Lc / 2, ac + Dc / 2);
      items[vw].push({ kind: 'coupling', pt: P2(gc + Lc / 4, ac + Dc * 0.3) });
      res[vw] = { sh, view };
    }
    // цепная передача / выходной вал
    const out = L.out, sp = M.parts.find(p => p.kind === 'sprocket'), spIt = sp && M.asm.items.find(i => i.file === sp.file);
    const W2F = w => ({ fx: w[0], fy: dot(w, fyAx), fz: dot(w, up) + zOff });
    if (sp && spIt && R.chn) {
      const c1 = W2F(spIt.pos), r1 = R.chn.De1 / 2, r2 = R.chn.De2 / 2, a = R.chn.a, b = sp.geom.b;
      const axv = spIt.axes.slice(0, 3);
      const alongFx = Math.abs(axv[0]) > 0.9;
      // ведомая звёздочка: задание 6 — на валу барабана (поперёк рамы), задание 3 — к кантователю (вдоль рамы, от двигателя)
      // Звёздочки размещены на расчётном межосевом расстоянии.
      const c2 = alongFx ? { fx: c1.fx, fy: c1.fy + a, fz: c1.fz } : { fx: c1.fx - a, fy: c1.fy, fz: c1.fz };
      const draw = (vw) => {
        const sh = res[vw].sh;
        const pt = q => vw === 'front' ? [q.fx * k, q.fz * k] : [q.fx * k, TY(q.fy) * k];
        const seesFace = vw === 'front' ? !alongFx : false;
        const behind = vw === 'front' && alongFx;   // ведомая звёздочка за редуктором — на виде спереди не показывается
        if (seesFace) {
          const pitch1 = R.chn.dd1 * k / 2, pitch2 = R.chn.dd2 * k / 2;
          const p1 = pt(c1), p2 = pt(c2);
          sh.circle(...p1, r1 * k, 1).circle(...p2, r2 * k, 1);
          sh.circle(...p1, pitch1, 3).circle(...p2, pitch2, 3);
          chainBranches(p1, p2, pitch1, pitch2).forEach(e => sh.line(...e, 3));
        } else {
          // вид сбоку звёздочек — прямоугольники толщиной b
          [[c1, r1, 1], [c2, r2, 2]].filter((q, i) => !(behind && i === 1)).forEach(([c, r, st]) => {
            const p = pt(c);
            if (vw === 'front') sh.poly([[p[0] - b / 2 * k, p[1] - r * k], [p[0] + b / 2 * k, p[1] - r * k], [p[0] + b / 2 * k, p[1] + r * k], [p[0] - b / 2 * k, p[1] + r * k]], st);
            else if (alongFx) sh.poly([[p[0] - b / 2 * k, p[1] - r * k], [p[0] + b / 2 * k, p[1] - r * k], [p[0] + b / 2 * k, p[1] + r * k], [p[0] - b / 2 * k, p[1] + r * k]], st);
            else sh.poly([[p[0] - r * k, p[1] - b / 2 * k], [p[0] + r * k, p[1] - b / 2 * k], [p[0] + r * k, p[1] + b / 2 * k], [p[0] - r * k, p[1] + b / 2 * k]], st);
          });
          const p1 = pt(c1), p2 = pt(c2);
          if (!behind) sh.line(p1[0], p1[1], p2[0], p2[1], 3);
        }
        const q1 = pt(c1), q2 = pt(c2);
        if (seesFace || (vw === 'top' && alongFx)) sh.attempt([1, -1].map(sg => () => { const off = (Math.max(r1, r2) + 14) * k * sg; return Math.abs(q2[0] - q1[0]) > Math.abs(q2[1] - q1[1]) ? sh.dimH(q1[0], q1[1], q2[0], q2[1], q1[1] + off, nf(a)) : sh.dimV(q1[0], q1[1], q2[0], q2[1], q1[0] + off, nf(a)); }));
        items[vw].push({ kind: 'chain', pt: [(pt(c1)[0] + pt(c2)[0]) / 2, (pt(c1)[1] + pt(c2)[1]) / 2 + (seesFace ? (r1 + r2) / 2 * k : 0)] });
      };
      draw('front'); draw('top');
      if (R.task === 3) drawClamp(k, c2, r2, b, 0, TY, res, items);
      // вал конвейера с барабаном (задание 6)
      if (R.drum && alongFx) {
        const dr = R.drum, Lw = dr.l4 + 2 * 60, D = dr.Db, B = dr.Bb;
        ['top'].forEach(vw => {
          const sh = res[vw].sh, st = 1;
          const ctr = { fx: c2.fx, fy: c2.fy, fz: c2.fz };
          const pt = q => vw === 'front' ? [q.fx * k, q.fz * k] : [q.fx * k, TY(q.fy) * k];
          const p = pt(ctr), sg = -1;   // барабан — в сторону от звёздочки
          const xm = p[0] + sg * (dr.ak4 || 100) * k + sg * dr.l4 / 2 * k;
          const yA = vw === 'front' ? p[1] : p[1];
          sh.poly([[xm - B / 2 * k, yA - D / 2 * k], [xm + B / 2 * k, yA - D / 2 * k], [xm + B / 2 * k, yA + D / 2 * k], [xm - B / 2 * k, yA + D / 2 * k]], st);
          sh.line(Math.min(p[0], xm - sg * Lw / 2 * k) - 6, yA, Math.max(p[0], xm + sg * Lw / 2 * k) + 6, yA, 3);
          [xm - dr.l4 / 2 * k, xm + dr.l4 / 2 * k].forEach(x => sh.poly([[x - 30 * k, yA - (dr.dp / 2 + 40) * k], [x + 30 * k, yA - (dr.dp / 2 + 40) * k], [x + 30 * k, yA + (dr.dp / 2 + 40) * k], [x - 30 * k, yA + (dr.dp / 2 + 40) * k]], st));
          sh.poly([[p[0], yA - dr.dv / 2 * k], [xm + sg * (dr.l4 / 2 + 40) * k, yA - dr.dv / 2 * k], [xm + sg * (dr.l4 / 2 + 40) * k, yA + dr.dv / 2 * k], [p[0], yA + dr.dv / 2 * k]], st);
          items[vw].push({ kind: 'drum', pt: [xm, yA + D / 4 * k] });
        });
      }
    }
    // ---- остальные основные виды (ГОСТ 2.305): слева, справа, снизу, сзади — по сцене из ящиков и цилиндров
    //      с удалением невидимых линий; какие строить — настройка DRWCORE.opts.views.vo
    const VO = (C.opts.views && C.opts.views.vo) || {};
    const want = ['left', 'right', 'bottom', 'back'].filter(v => VO[v]);
    if (want.length) {
      const scn = driveScene(R, L, { sp, spIt, W2F });
      want.forEach(vw => { const g = genericView(L, M, scn, vw, k); res[vw] = { sh: g.sh }; items[vw] = g.items; });
    }
    return { res, items, axZ, zM0 };
  }

  /* общая сборка листа общего вида: виды → размеры → позиции → техтребования и характеристика → раскладка на А1.
     build.views(k) → { res: { front: { sh }, top: { sh } }, items }, build.dims(V, k) — размеры на видах */
  // Общие внешние касательные к делительным окружностям звёздочек.
  function chainBranches([x1, y1], [x2, y2], r1, r2) {
    const dx = x2 - x1, dy = y2 - y1, d = Math.hypot(dx, dy);
    if (d <= Math.abs(r1 - r2)) return [];
    const ux = dx / d, uy = dy / d, t = (r1 - r2) / d, h = Math.sqrt(1 - t * t);
    return [-h, h].map(s => {
      const nx = t * ux - s * uy, ny = t * uy + s * ux;
      return [x1 + nx * r1, y1 + ny * r1, x2 + nx * r2, y2 + ny * r2];
    });
  }

  // Условный габарит зажима и его опоры: исходное задание не задаёт их размеров.
  function clampBoxes([x, y, z], r, b, base) {
    const w = Math.max(28, r * 0.32), h = Math.max(12, r * 0.12), f = y - b / 2;
    return [
      [[x - w / 2, f - 2 * h, base + h], [x + w / 2, f - h, z - h]],
      [[x - r * 0.7, f - 3 * h, z - h], [x + r * 0.7, f - 2 * h, z + h]],
      [[x - h / 2, f - 2 * h, z - h / 2], [x + h / 2, y, z + h / 2]],
      [[x - w, f - 3 * h, base], [x + w, f + h, base + h]]
    ];
  }

  function drawClamp(k, c, r, b, base, topY, res, items) {
    const boxes = clampBoxes([c.fx, c.fy, c.fz], r, b, base);
    for (const vw of ['front', 'top']) {
      const pt = q => [q[0] * k, (vw === 'front' ? q[2] : topY(q[1])) * k];
      boxes.forEach(([lo, hi], i) => {
        if (vw === 'front' && i === 2) return;
        const a = pt(lo), d = pt(hi);
        res[vw].sh.rect(a[0], Math.min(a[1], d[1]), d[0], Math.max(a[1], d[1]), 1);
        if (i === 1) items[vw].push({ kind: 'clamp', pt: [d[0], (a[1] + d[1]) / 2] });
      });
    }
  }

  function compose(R, P, T, drvSpec, build, meta) {
    if (R.task === 1 && build.vertical && /^eskiz_vo(_do)?$/.test(meta.id)) {
      const sheet = root.DRWA1.drive(R, P, T, drvSpec, build.vertical, build.views);
      return sheet && Object.assign(sheet, meta);
    }
    const findPos = re => { let p = ''; drvSpec.sections.forEach(sc => sc.items.forEach(it => { if (!p && it.pos && re.test(it.name)) p = it.pos; })); return p; };
    const POS = { red: findPos(/^Редуктор/), frame: findPos(/^Рама/), drum: findPos(/барабан/), clamp: findPos(/^Ведущий зажим/), motor: findPos(/Электродвигатель/), coupling: findPos(/Муфта/), chain: findPos(/^Цепь/) };
    const K = R.K || {};
    const last = R.task === 6 ? { T: K.TIV, n: R.nOut || K.nIV } : R.task === 3 ? { T: K.TIII, n: R.nOut || K.nIII } : { T: K.T2T, n: K.n2T };
    const tech = [`1. Мощность электродвигателя ${nf((R.motor || {}).P, 1)} кВт, частота вращения ${nf((R.motor || {}).n)} мин⁻¹.`, `2. Электродвигатель ${(R.motor || {}).type || ''}.`,
      `3. Вращающий момент на выходном валу ${nf(last.T || 0, 1)} Н·м, частота вращения ${nf(last.n || 0, 1)} мин⁻¹.`, `4. Общее передаточное число привода ${nf((R.motor && last.n) ? R.motor.n / last.n : 0, 2)}.`];
    const req = ['1. *Размеры для справок.', `2. Смещение осей валов электродвигателя и редуктора не более ${R.cp && R.cp.c ? nf(R.cp.c.dr, 1) : '0,3'} мм, перекос — не более ${R.cp && R.cp.c ? R.cp.c.da : '1°'}.`,
      ...(R.chn ? [`3. Звёздочки цепной передачи установить в одной плоскости; отклонение — не более 0,2 мм на 100 мм межосевого расстояния. Стрела провисания цепи ${nf(0.02 * R.chn.a, 0)} мм.`] : []),
      `${R.chn ? 4 : 3}. Ограждения муфты${R.chn ? ' и цепной передачи' : ''} условно не показаны.`, `${R.chn ? 5 : 4}. Раму крепить к полу фундаментными болтами М${(R.H && R.H.d1) || 16}.`];
    // формат — из настройки (по умолчанию А1): масштаб уменьшается, пока блок видов не поместится
    const PLAN = []; for (const fmt of C.fmts()) for (const [k, kt] of C.scales(0.5)) PLAN.push([k, kt, fmt]);
    // на каждом масштабе — сначала привычная ориентация, затем повёрнутая на 90° (если build.rot): длинный привод ложится вдоль листа
    for (const [k, kt, fmt] of PLAN) for (const rot of (build.rot ? [false, true] : [false])) for (const land of (fmt === 'A4' ? [false] : [true, false])) {
      const V = build.views(k, rot);
      const VO = (meta.id === 'obshiy_vid' && C.opts.views && C.opts.views.vo) || { top: true };
      if (VO.top === false) delete V.res.top;
      const fr = V.res.front.sh, tp = V.res.top && V.res.top.sh;
      build.dims(V, k);
      // позиции: каждая — один раз, на первом виде, где деталь видна (главный, сверху, слева, справа, снизу, сзади)
      const usedPos = new Set();
      ['front', 'top', 'left', 'right', 'bottom', 'back'].forEach(vw => {
        if (!V.res[vw] || !V.items[vw]) return;
        const list = V.items[vw].map(it => Object.assign({ pos: POS[it.kind] || '' }, it)).filter(it => it.pos && !usedPos.has(it.pos) && usedPos.add(it.pos));
        if (list.length) root.DRWASM.positions(V.res[vw].sh, list);
      });
      if (build.post) build.post(V, k);
      const sh = new Sheet(fmt, land), f = sh.frame;
      sh.occupy(sh.stamp, 2); sh.occupy(sh.reserved(), 2);
      const W = 185, hT = (arr) => { let n = 0; arr.forEach(t => { n += C.wrap(String(t), W - 8, 3.5).length; }); return n * 3.5 * 1.65; };
      let y0 = sh.stamp.y2 + 8;
      sh.notes(sh.stamp.x1 + 2, y0, W - 4, req, { title: 'Технические требования' }); const rq = { x1: sh.stamp.x1, y1: y0 - 2, x2: f.x2 - 2, y2: y0 + hT(req) + 9 }; sh.occupy(rq, 2);
      y0 = rq.y2 + 8;
      sh.notes(sh.stamp.x1 + 2, y0, W - 4, tech, { title: 'Техническая характеристика' }); sh.occupy({ x1: sh.stamp.x1, y1: y0 - 2, x2: f.x2 - 2, y2: y0 + hT(tech) + 9 }, 2);
      // расположение видов по ГОСТ 2.305: сверху — под главным, снизу — над ним, слева — справа от главного,
      // справа — слева от него, сзади — правее вида слева; все в проекционной связи
      // виды ставятся единым блоком: каждый вплотную к главному в проекционной связи, затем блок — на свободное место листа
      const G = vw => V.res[vw] && V.res[vw].sh;
      const vs = [{ p: fr.p }];
      if (G('top')) vs.push({ p: G('top').p, rel: 'below', of: 0 });
      if (G('bottom')) vs.push({ p: G('bottom').p, rel: 'above', of: 0 });
      let iL = -1;
      if (G('left')) { iL = vs.length; vs.push({ p: G('left').p, rel: 'right', of: 0 }); }
      if (G('right')) vs.push({ p: G('right').p, rel: 'left', of: 0 });
      if (G('back')) vs.push({ p: G('back').p, rel: 'right', of: iL >= 0 ? iL : 0 });
      if (!DR.placeViews(sh, vs, { gapGeo: 20 })) continue;
      return { id: meta.id, file: meta.file, name: (root.DATA.TASKS[P.task] || {}).title || 'Привод', nameSub: meta.nameSub, scale: kt, fmt, landscape: land, sh };
    }
    return null;
  }

  function driveSheet(R, P, T, drvSpec) {
    const L = layout(R, P, T); if (!L) return null;
    if (R.task === 1) return root.DRWA1.drive(R, P, T, drvSpec, L, k => views(R, P, T, L, k, false));
    const { F, sT } = L, TY = fy => sT * fy;
    // размеры повёрнутого привода: главный вид — габариты и высота оси, вид сверху — габарит и разметка отверстий под фундаментные болты
    const dimsRot = (V, k) => {
      const fr = V.res.front.sh, tp = V.res.top && V.res.top.sh, sg = L.sig;
      {
        const b = fr.geoBox();
        fr.dimH(b.x1, b.y1, b.x2, b.y1, b.y1 - 14, nf((b.x2 - b.x1) / k) + '*');
        fr.dimV(b.x2, b.y1, b.x2, b.y2, b.x2 + 14, nf((b.y2 - b.y1) / k) + '*');
        const xe = Math.min(sg * F.yL, sg * F.yR) * k;
        fr.dimV(xe, -F.hc * k, xe, V.axZ * k, Math.min(b.x1, xe) - 12, nf(V.axZ + F.hc));
      }
      if (tp) {
        const b = tp.geoBox(), PT = (fx, fy) => [sg * fy * k, fx * k];
        const fl = F.floor.slice().sort((p, q) => p.fx - q.fx || p.fy - q.fy);
        const xs = [...new Set(fl.map(h => Math.round(h.fx)))];
        const yB = sg * F.yR > sg * F.yL ? F.yR : F.yL;   // швеллер, что правее на листе — размер справа от вида
        const a = PT(xs[0], yB), c = PT(xs[xs.length - 1], yB);
        tp.dimV(a[0], a[1], c[0], c[1], Math.max(b.x2, a[0] + F.bc / 2 * k) + 12, nf(xs[xs.length - 1] - xs[0]));
        const l = PT(xs[0], F.yL), r = PT(xs[0], F.yR);
        tp.dimH(l[0], l[1], r[0], r[1], Math.min(b.y1, l[1] - F.bc / 2 * k) - 12, nf(Math.abs(F.yR - F.yL)));
        tp.dimV(b.x1, b.y1, b.x1, b.y2, b.x1 - 14, nf((b.y2 - b.y1) / k) + '*');   // габарит по глубине (длина вдоль листа — на главном виде)
        const h = fl[0], p = PT(h.fx, h.fy);
        tp.attempt([[-14, -14], [14, -14], [-14, 14], [14, 14]].map(([dx, dy]) => () => tp.leader(p[0] + Math.sign(dx) * F.dF / 2 * k * 0.7, p[1] + Math.sign(dy) * F.dF / 2 * k * 0.7, p[0] + dx, p[1] + dy, `⌀${F.dF}`, `${F.floor.length} отв.`)));
      }
      // вид слева/справа — габарит по ширине, только если его нет на виде сверху (размер не повторяется, ГОСТ 2.307)
      if (!tp) ['left', 'right'].forEach(vw => { if (!V.res[vw]) return; const sd = V.res[vw].sh, b = sd.geoBox(); sd.dimH(b.x1, b.y1, b.x2, b.y1, b.y1 - 14, nf((b.x2 - b.x1) / k) + '*'); });
    };
    return compose(R, P, T, drvSpec, { rot: true, views: (k, rot) => views(R, P, T, L, k, rot), dims: (V, k) => {
      const fr = V.res.front.sh, tp = V.res.top && V.res.top.sh;
      if (V.rot) { dimsRot(V, k); return; }
      {
        const b = fr.geoBox();
        fr.dimH(b.x1, b.y1, b.x2, b.y1, b.y1 - 14, nf((b.x2 - b.x1) / k) + '*');
        fr.dimV(b.x2, b.y1, b.x2, b.y2, b.x2 + 14, nf((b.y2 - b.y1) / k) + '*');
        fr.dimV(F.fx0 * k, -F.hc * k, F.fx0 * k, V.axZ * k, F.fx0 * k - 12, nf(V.axZ + F.hc));
      }
      if (tp) {
        const b = tp.geoBox();
        tp.dimV(b.x1, b.y1, b.x1, b.y2, b.x1 - 14, nf((b.y2 - b.y1) / k) + '*');
        const fl = F.floor.slice().sort((p, q) => p.fx - q.fx || p.fy - q.fy);
        const xs = [...new Set(fl.map(h => Math.round(h.fx)))];
        const yB = TY(F.yR) < TY(F.yL) ? F.yR : F.yL;     // швеллер, что ниже на листе — размер под видом
        tp.dimH(xs[0] * k, TY(yB) * k, xs[xs.length - 1] * k, TY(yB) * k, Math.min(b.y1, (TY(yB) - F.bc / 2) * k) - 12, nf(xs[xs.length - 1] - xs[0]));
        tp.dimV(xs[xs.length - 1] * k, TY(F.yL) * k, xs[xs.length - 1] * k, TY(F.yR) * k, b.x2 + 12, nf(F.yR - F.yL));
        const h = fl[0];
        tp.attempt([[-14, 14], [-14, -14], [14, -14]].map(([dx, dy]) => () => tp.leader(h.fx * k + Math.sign(dx) * F.dF / 2 * k * 0.7, TY(h.fy) * k + Math.sign(dy) * F.dF / 2 * k * 0.7, h.fx * k + dx, TY(h.fy) * k + dy, `⌀${F.dF}`, `${F.floor.length} отв.`, { side: dx > 0 ? 'r' : 'l' })));
        if (R.chn) { /* межосевое расстояние цепной передачи */ }
      }
      // вид слева/справа — габарит по ширине, только если его нет на виде сверху (размер не повторяется, ГОСТ 2.307)
      if (!tp) ['left', 'right'].forEach(vw => { if (!V.res[vw]) return; const sd = V.res[vw].sh, b = sd.geoBox(); sd.dimH(b.x1, b.y1, b.x2, b.y1, b.y1 - 14, nf((b.x2 - b.x1) / k) + '*'); });
    } }, { id: 'obshiy_vid', file: 'privod_VO.cdw', nameSub: 'Чертёж общего вида' });
  }

  root.DRWDRIVE = { driveSheet, compose, projectReducer, Raster, drawClamp, chainBranches };
})(typeof window !== 'undefined' ? window : globalThis);
