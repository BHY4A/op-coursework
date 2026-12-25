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
  const mark = C.markDrivePart;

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
  function projectReducer(M, view, cell, drive) {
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
      if (!['cover', 'shaft'].includes(p.kind)) return; // Звёздочки строятся вместе с цепью.
      const ax = it.axes.slice(0, 3), b = p.bbox || root.KOMPAS.partBox(p); if (!b) return;
      const c0 = it.pos;
      if (Math.abs(dot(ax, view.ed)) > 0.9) { const w = c0.map((v, i) => v + ax[i] * (b[0] + b[3]) / 2); circles.push([X(w), Y(w), b[4] * SC]); }
      else if (p.kind === 'shaft') {
        // Входной конец внутри ступицы показывается штриховым контуром муфты.
        const segs = drive && it.file === drive.A.shafts[0].pd.file ? p.geom.segs.slice(0, -1) : p.geom.segs;
        segs.reduce((x0, s) => { const w1 = c0.map((v, i) => v + ax[i] * x0), w2 = c0.map((v, i) => v + ax[i] * (x0 + s.l)); const r = s.d / 2; const dv = cross(ax, view.ed); const off = dv.map(q => q * r); R.poly([[X(w1) + dot(off, view.ex), Y(w1) + dot(off, view.ey)], [X(w2) + dot(off, view.ex), Y(w2) + dot(off, view.ey)], [X(w2) - dot(off, view.ex), Y(w2) - dot(off, view.ey)], [X(w1) - dot(off, view.ex), Y(w1) - dot(off, view.ey)]]); return x0 + s.l; }, 0);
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
    if (drive && view.ed[2] === 1) {
      // Ступица расположена выше подошвы редуктора. В плане она прерывает
      // кромку подошвы, но у червячного редуктора сама уходит под фланец.
      const g = inputCoupling(drive), f = drive.F;
      const a = [f.mEnd - g.C - g.l, f.axY - g.Dst / 2, 0];
      const b = [f.mEnd - g.C, f.axY + g.Dst / 2, 0];
      mask.rect(X(a), Y(a), X(b), Y(b));
    }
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
    const { F } = L, m = F.m, o = [];
    let part = 'frame';
    const box = (lo, hi, st, item) => o.push({ t: 'b', lo, hi, st: st || 1, item, part });
    const cyl = (ax, c, a1, a2, r, st, item, inner) => { const lo = c.slice(), hi = c.slice(); for (let i = 0; i < 3; i++) { if (i === ax) { lo[i] = Math.min(a1, a2); hi[i] = Math.max(a1, a2); } else { lo[i] = c[i] - r; hi[i] = c[i] + r; } } o.push({ t: 'c', ax, c, lo, hi, r, st: st || 1, item, inner, part }); };
    // Для торцевых проекций разделяем кожух, щиты, статор и лапы,
    // чтобы каждый узел закрывал только фактическую область проекции.
    const b2 = F.bc / 2, ax = F.Hin + F.tr, zM0 = F.raise + F.tm;
    for (const y of [F.yL, F.yR]) box([F.fx0, y - b2, -F.hc], [F.fx1, y + b2, 0], 1, 'frame');
    F.cross.forEach(c => c.top ? box([c.x - b2, F.yL - b2, 0], [c.x + b2, F.yR + b2, F.hc]) : box([c.x - b2, F.yL + b2, -F.hc], [c.x + b2, F.yR - b2, 0]));
    if (F.padC) {
      const {x1,x2,y1,y2,t}=F.padC;
      box([x1,y1,-t],[x2,y2,0]);
    }
    for (const p of F.padsR.concat(F.padsM)) box([p.x1, p.y1, p.z0 || 0], [p.x2, p.y2, (p.z0 || 0) + p.t]);
    part = 'motor';
    const l = m.l30 - m.l1, x = F.mSh, y = F.axY, r = motorRadius(m);
    const rotor = (a, b, rad, item, inner) => cyl(0, [0, y, ax], a, b, rad, 1, item, inner);
    rotor(x, x + l * 0.115 - 9, 0.54 * r);
    rotor(x + l * 0.115 - 9, x + l * 0.74 + 8, 1.04 * r, 'motor', [r, r * 0.89, r * 0.62]);
    rotor(x + l * 0.74 + 8, x + l * 0.805, 0.89 * r);
    rotor(x + l * 0.805, x + l, m.d30 / 2, null, [m.d30 / 2 - 9]);
    const base = x + 0.273 * l, half = r * 0.66, deck = zM0 + m.h31;
    box([base, y - half, deck - 8], [base + l * 0.305, y + half, deck]);
    box([base + 3, y - half + 3, ax + r], [base + l * 0.305 - 3, y + half - 3, deck - 8]);
    cyl(0, [0, y, (deck + ax + r + 2) / 2], base - Math.min(25, 0.085 * l), base + 3, 12);
    for (const h of F.motHoles) {
      const ext = y + Math.sign(h.fy - y) * m.b11 / 2, z = zM0 + 0.12 * m.h;
      box([h.fx - 23, Math.min(ext, y), zM0], [h.fx + 23, Math.max(ext, y), z]);
      box([h.fx - m.d10, h.fy - m.d10, z], [h.fx + m.d10, h.fy + m.d10, z + 2]);
      box([h.fx - 8, h.fy - 0.8 * m.d10, z + 2], [h.fx + 8, h.fy + 0.8 * m.d10, z + 2 + 0.65 * m.d10]);
    }
    part = 'coupling';
    const g = inputCoupling(L);
    for (const sign of [-1, 1]) {
      const end = sign > 0 ? F.mEnd : F.mEnd - g.C;
      rotor(end, end + sign * g.b, g.D / 2, sign < 0 ? 'coupling' : null);
      rotor(end + sign * g.b, end + sign * g.l, g.Dst / 2);
    }
    o.forEach(q => { q.input = true; });

    // редуктор
    o.push({ t: 'red', item: 'red' });
    // цепная передача, барабан
    const { sp, spIt, W2F } = ch || {};
    if (sp && spIt && R.chn) o.push(root.DRWTRANSMISSION.scene(R, sp, spIt, W2F));
    return o;
  }

  /* основной вид по ГОСТ 2.305 в координатах рамы: оси листа (индекс оси рамы и знак), ось взгляда, сторона наблюдателя.
     sig = +1, если наблюдатель главного вида — со стороны +fy (знак T·fy) */
  function viewDef(vw, sig) {
    return {
      left: { u: [1, sig], v: [2, 1], d: 0, near: -1 }, right: { u: [1, -sig], v: [2, 1], d: 0, near: 1 },
      bottom: { u: [0, 1], v: [1, sig], d: 2, near: -1 }, back: { u: [0, -1], v: [2, 1], d: 1, near: -sig },
      bottom3: { u: [0, -1], v: [1, -sig], d: 2, near: -1 },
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
    const red = projectReducer(M, view, 0.3, vw === 'topR' ? L : undefined);
    // глубина редуктора — по его 3D-модели (габарит силуэтов в координатах рамы)
    const RB = L.redBox || (L.redBox = (() => {
      const bb = lp => { const xs = [], ys = []; lp.forEach(l => l.forEach(p => { xs.push(p[0]); ys.push(p[1]); })); return [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]; };
      const f = bb(projectReducer(M, { ex: [1, 0, 0], ey: up, ed: fyAx, ox: 0, oy: zOff }, 2)), t = bb(projectReducer(M, { ex: [1, 0, 0], ey: fyAx, ed: up, ox: 0, oy: 0 }, 2));
      return { lo: [f[0], t[2], f[2]], hi: [f[1], t[3], f[3]] };
    })());
    const nearOf = q => { const lo = q.t === 'red' ? RB.lo : q.lo, hi = q.t === 'red' ? RB.hi : q.hi; return VD.near > 0 ? hi[VD.d] : -lo[VD.d]; };
    const list = scn.filter(q => q.t !== 'chain' && !(vw === 'topR' && q.input)).slice().sort((a, b) => nearOf(b) - nearOf(a));
    const U = new Raster(0.3), items = [];
    const seg = (x1, y1, x2, y2, st) => U.clip(x1, y1, x2, y2).forEach(q => sh.line(q[0], q[1], q[2], q[3], st));
    const hidden = (x, y) => U.inside(x, y);
    const circ = (x, y, r, st) => circleArcs(x, y, r, hidden).forEach(a => drawArc(sh, a, st));
    list.forEach(q => {
      const from = sh.p.length;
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
        if (vw === 'left' || vw === 'topR') housingDetails(L, sh, k, vw === 'topR', true);
        else (red.det || []).forEach(d => d[0] === 'L' ? seg(d[1], d[2], d[3], d[4], 1) : circ(d[1], d[2], d[3], 1));
        if (red.length) { const xs = [], ys = []; red.forEach(l => l.forEach(p => { xs.push(p[0]); ys.push(p[1]); })); ctr = [(Math.min(...xs) + Math.max(...xs)) / 2, Math.min(...ys) + (Math.max(...ys) - Math.min(...ys)) * 0.75]; }
        red.raster.rows.forEach((spans, j) => spans.forEach(([a, b]) => U.rect(a * red.raster.c, j * red.raster.c, b * red.raster.c, (j + 1) * red.raster.c)));
      } else if (q.t === 'c' && q.ax === VD.d) {
        const [cx, cy] = P(q.c);
        ctr = [cx, cy + q.r * k * 0.5];
        if (!U.inside(cx, cy) || q.r * k > 3) { circ(cx, cy, q.r * k, q.st); (q.inner || []).forEach(r => circ(cx, cy, r * k, 2)); }
        if (q.item === 'motor' && vw === 'left') {
          const r = q.r * k;
          for (let i = 0; i < 12; i++) {
            const a = i * Math.PI / 6, x = Math.cos(a), y = Math.sin(a);
            seg(cx + x * 0.6 * r, cy + y * 0.6 * r, cx + x * 0.85 * r, cy + y * 0.85 * r, 2);
            if (i % 3 === 0) circ(cx + x * 0.92 * r, cy + y * 0.92 * r, 3 * k, 1);
          }
        }
        U.circle(cx, cy, q.r * k);
      } else {
        const a = P(q.lo), b = P(q.hi), x1 = Math.min(a[0], b[0]), x2 = Math.max(a[0], b[0]), y1 = Math.min(a[1], b[1]), y2 = Math.max(a[1], b[1]);
        ctr = [(x1 + x2) / 2, (y1 + y2) / 2];
        if (vw === 'left' && q.item === 'frame') {
          const f = L.F, s = q.lo[1] < f.yL ? 1 : -1;
          const wall = s > 0 ? x1 : x2, edge = s > 0 ? x2 : x1, inner = wall + s * f.sc * k;
          const lo = y1 + f.tc * k, hi = y2 - f.tc * k;
          const section = [[wall, y1], [wall, y2], [edge, y2], [edge, hi], [inner, hi], [inner, lo], [edge, lo], [edge, y1]];
          section.forEach((p, i) => seg(...p, ...section[(i + 1) % section.length], 1));
          ctr = [(wall + edge) / 2, (y1 + lo) / 2];
        } else {
          [[x1, y1, x2, y1], [x2, y1, x2, y2], [x2, y2, x1, y2], [x1, y2, x1, y1]].forEach(e => seg(...e, q.st));
          if (q.input && vw === 'left' && (q.lo[2] === -L.F.hc || q.hi[2] === L.F.hc))
            for (const z of [y1 + L.F.tc * k, y2 - L.F.tc * k]) seg(x1, z, x2, z, 4);
        }
        U.rect(x1, y1, x2, y2);
      }
      mark(sh, from, q.part || q.item);
      if (q.item && ctr) items.push({ kind: q.item, pt: ctr });
    });
    if (vw === 'topR') inputView(L, sh, items, k, true, true, U);
    // ветви цепи (поверх — тонкими линиями, где не закрыты)
    scn.filter(q => q.t === 'chain').forEach(q => root.DRWTRANSMISSION.draw(q, VD, k, sh, items, U));
    return { sh, items };
  }

  /* виды повёрнутого привода: главный — со стороны бывшего вида слева, остальные — по ГОСТ 2.305 относительно него */
  const ROT = { front: 'left', top: 'topR', left: 'back', right: 'front', back: 'right', bottom: 'bottomR' };
  // Поворот наблюдателя вокруг вертикали на 180° относительно исходной
  // системы редуктора. В задании 3 со стороны звёздочек двигатель слева.
  const WELDER = { front:'back', left:'right', right:'left', back:'front', bottom:'bottom3' };
  function viewsRot(R, L, k, shorten) {
    const { F, M, up, zOff, fyAx } = L;
    const sp = M.parts.find(p => p.kind === 'sprocket'), spIt = sp && M.asm.items.find(i => i.file === sp.file);
    const W2F = w => ({ fx: w[0], fy: dot(w, fyAx), fz: dot(w, up) + zOff });
    const scn = driveScene(R, L, { sp, spIt, W2F });
    const VO = (C.opts.views && C.opts.views.vo) || {};
    const res = {}, items = {};
    ['front', 'top'].concat(['left', 'right', 'bottom', 'back'].filter(v => VO[v])).forEach(vw => { const g = genericView(L, M, scn, ROT[vw], k); res[vw] = { sh: g.sh }; items[vw] = g.items; });
    // цепная передача: межосевое расстояние — один раз, на виде, где звёздочки видны плашмя, иначе сверху
    const ch = scn.find(q => q.t === 'chain');
    const cut = shorten && ch && L.sig < 0 ? root.DRWTRANSMISSION.shortenPair(ch, res, items, k) : 0;
    if (ch) {
      const a = R.chn.a;
      const faceVw = viewDef(ROT.front, L.sig).d === ch.ax ? 'front' : 'top';
      ['front', 'top'].forEach(vw => {
        const VD = viewDef(ROT[vw], L.sig), sh = res[vw].sh, P = f => [VD.u[1] * f[VD.u[0]] * k, VD.v[1] * f[VD.v[0]] * k];
        const q1 = P(ch.c1), q2 = P(ch.c2);
        q2[0] += cut;
        if (Math.hypot(q2[0] - q1[0], q2[1] - q1[1]) < 5) return;   // цепь — вдоль взгляда
        if (vw !== faceVw) return;
        const off = (Math.max(ch.r1, ch.r2) + ch.R.chn.chain.h / 2) * k + 9;
        sh.attempt([1, -1].map(sg => () => Math.abs(q2[0] - q1[0]) > Math.abs(q2[1] - q1[1]) ? sh.dimH(q1[0], q1[1], q2[0], q2[1], q1[1] + off * sg, nf(a)) : sh.dimV(q1[0], q1[1], q2[0], q2[1], q1[0] + off * sg, nf(a))));
      });
    }
    return { res, items, axZ: F.Hin + F.tr, zM0: F.raise + F.tm, cut, rot: true };
  }

  /* Задание 1. Проекции привода в системе рамы. Все элементы задаются в
     натуральных миллиметрах, у обоих видов одна абсцисса оси каждого узла.
     Внешние элементы, которых нет в каталоге АИР, показаны условно. */
  function box(v, x1, y1, x2, y2, style) {
    v.poly([[x1, y1], [x2, y1], [x2, y2], [x1, y2]], style);
  }
  function clippedLines(v, mask) {
    return {
      line(a, b, c, d, st) { mask.clip(a, b, c, d).forEach(p => v.line(...p, st)); return this; },
      poly(pts, st, close) {
        pts.forEach((p, i) => { if (i || close !== false) this.line(...pts[(i || pts.length) - 1], ...p, st); });
      }
    };
  }
  function hexTop(v, x, y, d, bolt) {
    const s = bolt ? bolt.s : 1.55 * d, r = s / Math.sqrt(3);
    v.circle(x, y, bolt ? bolt.washerD / 2 : d * 1.06);
    v.poly(Array.from({ length: 6 }, (_, j) => [x + r * Math.cos(j * Math.PI / 3), y + r * Math.sin(j * Math.PI / 3)]));
    v.circle(x, y, 0.46 * s, 2);
    v.line(x - d * 1.4, y, x + d * 1.4, y, 3).line(x, y - d * 1.4, x, y + d * 1.4, 3);
  }
  // Проекция шестигранной головки. Локальная ось y направлена от опоры.
  function hexSide(v, x, y, s, h, nx = 0, ny = 1) {
    const p = (a, b) => [x + ny * a + nx * b, y - nx * a + ny * b], c = Math.min(1.6, h / 4);
    v.poly([p(-s / 2, 0), p(-s / 2, h - c), p(-s / 2 + c, h), p(s / 2 - c, h), p(s / 2, h - c), p(s / 2, 0)]);
    for (const sign of [-1, 1]) v.line(...p(sign * s / 4, 0), ...p(sign * s / 4, h), 2);
  }

  // Лапа сверху и плита снизу стянуты одним болтом.
  function footSide(v, x, foot, under, bolt) {
    const {d, s, k, m, tw, washerD, L: len} = bolt;
    const tip = foot + tw - len, w = 2 * s / Math.sqrt(3);
    box(v, x - washerD / 2, foot, x + washerD / 2, foot + tw);
    hexSide(v, x, foot + tw, w, k);
    box(v, x - washerD / 2, under - tw, x + washerD / 2, under);
    hexSide(v, x, under - tw, w, m, 0, -1);
    box(v, x - d / 2, tip, x + d / 2, under - tw - m);
    for (const dx of [-d / 2, d / 2]) v.line(x + dx, under, x + dx, foot, 4);
    v.line(x, tip - 4, x, foot + tw + k + 4, 3);
  }

  const motorRadius = m => Math.min(m.d30 * 0.4, m.b10 / 2 - 1.2 * m.d10, m.h * 0.78);
  function airMotor(v, F, plan, sketch = false) {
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
    if (!sketch) for (let i = -n; i <= n; i++) {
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
    if (!sketch) for (let i = -5; i <= 5; i++) {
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
        const pad = F.padsM.find(p => q.fx >= p.x1 && q.fx <= p.x2);
        // У фланца щита край подкладки или лапы скрывается раньше, чем у станины.
        const stop = xx => Y + sign * (F.motorBolt && ((xx >= a-9 && xx <= a) ||
          (xx >= b && xx <= b+8)) ? 1.04 * r : r);
        if (pad) {
          const outer = sign > 0 ? pad.y2 : pad.y1;
          const from = v.sh.p.length;
          v.poly([[pad.x1, stop(pad.x1)], [pad.x1, outer], [pad.x2, outer], [pad.x2, stop(pad.x2)]], 1, false);
          mark(v.sh, from, 'frame');
        }
        v.poly([[q.fx - w, stop(q.fx - w)], [q.fx - w, edge - sign * 4], [q.fx - w + 4, edge],
          [q.fx + w - 4, edge], [q.fx + w, edge - sign * 4], [q.fx + w, stop(q.fx + w)]], 1, false);
        hexTop(v, q.fx, q.fy, F.motorBolt?.d ?? d, F.motorBolt);
      }
    } else {
      box(v, left + 12, Y + r, right - 12, floor);
      box(v, left + 3, floor, right - 3, cap);
      v.poly([[left, cap], [left, deck - 4], [left + 4, deck], [right - 4, deck], [right, deck - 4], [right, cap]]);
      for (const q of [left + 10, right - 10]) v.circle(q, cap - 7, 2.5);
      // Лапы, ребра опор и головки болтов на подкладках.
      const leg = foot + (F.motorBolt?.footHeight ?? 0.12 * m.h);
      for (const xx of boltRows) {
        box(v, xx - 23, foot, xx + 23, leg);
        for (const sign of [-1, 1]) v.line(xx + sign * 21, leg, xx + sign * 14, Y - r);
        if (F.motorBolt) footSide(v, xx, leg, -F.hc, F.motorBolt);
        else {
          box(v, xx - d, leg, xx + d, leg + 2);
          hexSide(v, xx, leg + 2, 1.6 * d, d * 0.65);
        }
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
    const foot = H3.lvl.zFoot, lo = g.ys - g.tf, hi = g.ys + g.tf;
    const x1 = g.xW1, x2 = g.xW2, wf = g.footX;
    // Отдельные пояса лап и разъёма проходят по всей длине коробки.
    box(v, x1 - wf, g.yFeet, x2 + wf, foot);
    box(v, x1, foot, x2, lo);
    box(v, f.x1, lo, f.x2, hi);
    v.line(f.x1, g.ys, f.x2, g.ys);
    box(v, x1, hi, x2, top);
    for (const x of new Set(g.holes.map(([x]) => x))) {
      const {d, L: len, hex: [s, k, m]} = g.bolts;
      const {D, t} = H3.parts.find(p => p.file === 'washer_' + d + '.m3d').geom;
      hexSide(v, x, hi, s, k);
      box(v, x - D / 2, lo - t, x + D / 2, lo);
      hexSide(v, x, lo - t, s, m, 0, -1);
      box(v, x - d / 2, hi - len, x + d / 2, lo - t - m);
    }
    for (const [x, z] of g.feetH) if (z <= 0) footSide(v, x, foot, -F.hc - L.zOff, F.footBolt);
    // У каждой опоры свой прилив. Крышка опирается на его торец,
    // а головки винтов — на наружную плоскость крышки.
    // На тесной компоновке смотровой люк находится за опорами.
    const h = g.hatch, mask = new Raster(0.1);
    const lid = h && h.z1 > 0 ? clippedLines(v, mask) : v;
    for (const b of g.S.bosses) {
      if (b.c !== 1 || b.face <= top) continue;
      box(v, b.ax - b.bossR, top, b.ax + b.bossR, b.face);
      mask.rect(b.ax - b.bossR, top, b.ax + b.bossR, b.face);
    }
    const covers = g.covers.filter(q => q.out[1] > 0);
    for (const cover of covers) {
      const [x, seat] = cover.pos, r = cover.g.Df / 2, face = seat + cover.g.tf;
      box(v, x - r, seat, x + r, face);
      mask.rect(x - r, seat, x + r, face);
      v.line(x, g.yFeet - 6, x, face + 14, 3);
    }
    // Координаты крепежа в сборке округлены до сотых миллиметра.
    // На виде совмещаем основание головки с точной кромкой крышки.
    const drawn = new Set();
    H3.extra.filter(it => /^screw_M/.test(it.file) && it.axes[1] < -0.9 && it.pos[1] > top).forEach(it => {
      const [x, y] = it.pos;
      const cover = covers.find(c => Math.abs(c.pos[1] + c.g.tf - y) < 0.01 && Math.abs(x - c.pos[0]) < c.g.Df / 2);
      const seat = cover ? cover.pos[1] + cover.g.tf : y;
      const key = Math.round(x * 10) + ':' + seat;
      if (drawn.has(key)) return;
      drawn.add(key);
      const screw = H3.parts.find(p => p.file === it.file).geom;
      hexSide(cover ? v : lid, x, seat, screw.s, screw.k);
      if (cover) mask.rect(x - screw.s / 2, seat, x + screw.s / 2, seat + screw.k);
    });
    if (g.vent) {
      const xs = g.vent.box.map(p => p[0]), ys = g.vent.box.map(p => p[1]);
      const left = Math.min(...xs), right = Math.max(...xs), base = Math.min(...ys);
      const [x, y] = g.vent.at;
      box(lid, left, top, right, base);
      box(lid, left, base, right, y);
      // Профиль ручки-отдушины по той же геометрии, что и в сборке.
      for (const op of H3.parts.find(p => p.id === 'ruchka_otdushina').geom.ops) {
        if (op.cut || op.b <= y + 0.01) continue;
        const [cx, , r] = op.loops[0].c;
        box(lid, cx - r, op.a, cx + r, op.b);
      }
      lid.line(x, top - 7, x, y + g.vent.H + 7, 3);
    }
    if (g.plugAt?.d[0]) {
      const {face: [x, y], s, k, d} = g.plugAt;
      // Передняя лапа скрывает только нижнюю часть головки пробки.
      const pad = new Raster(0.1);
      pad.rect(x1 - wf, g.yFeet, x2 + wf, foot);
      hexSide(clippedLines(v, pad), x, y, 2 * s / Math.sqrt(3), k, d[0], 0);
    }
    const a = g.S.inPlane.find(s => s.horiz), t = a.tube, fl = a.tubeFl;
    const cap = g.covers.find(c => c.out[0] > 0), r = cap.g.Df / 2, face = cap.pos[0] + cap.g.tf;
    if (t && fl) {
      // Нижнюю кромку стакана до края фланца может закрывать сам фланец.
      v.poly([[t.y1 <= hi ? f.x2 : x2, t.y1], [fl.x1, t.y1], [fl.x1, t.y2], [x2, t.y2]], 1, false);
      box(v, fl.x1, fl.y1, fl.x2, fl.y2);
    } else box(v, x2, -r, cap.pos[0], r);
    box(v, cap.pos[0], -r, face, r);
    const seal = a.segs.find(q => q.role === 'seal');
    box(v, face, -seal.d / 2, end, seal.d / 2);
    const bolt = cap.g.dks, offset = (cap.g.Df + cap.g.D) / 4 / Math.SQRT2;
    for (const sign of [-1, 1]) hexSide(v, face, sign * offset, 1.6 * bolt, 0.65 * bolt, 1, 0);
    v.line(L.A.shafts[1].pos[0] - 8, 0, F.mSh + F.m.l30 - F.m.l1 + 8, 0, 3);
  }

  function verticalDriveViews(R, L, k, sketch = false) {
    const { F, H3, A, out } = L;
    const c = root.DRWDETAILS1.couplingGeom(R), sp = root.DRWDETAILS1.sprocketGeom(R);
    const axZ = F.Hin + F.tr, start = F.mEnd - c.l - c.C;
    const fr = new Sheet('A1', true);
    fr.frame = { x1: -1e5, y1: -1e5, x2: 1e5, y2: 1e5 };
    const tp = root.DRWVERT.topView(A, R, H3.geo, k, { drive: true, reverse: true, shaftEnd: start }).sh;
    const f = new C.View(fr, 0, 0, k), p = new C.View(tp, 0, 0, k);
    driveHousing(new C.View(fr, 0, L.zOff * k, k), L, start);
    const redFront = mark(fr, 0, 'red'), redTop = mark(tp, 0, 'red');
    box(f, F.fx0, -F.hc, F.fx1, 0);
    // Край плиты за электродвигателем закрыт его корпусом.
    const u = (F.fx1 - F.mSh) / (F.m.l30 - F.m.l1), mr = motorRadius(F.m);
    const edge = u >= 1 ? 0 : u >= 0.805 ? F.m.d30 / 2 : u > 0.74 ? mr * 0.89 : mr;
    p.poly([[F.fx1, -edge], [F.fx1, -F.Wf / 2], [F.fx0, -F.Wf / 2],
      [F.fx0, F.Wf / 2], [F.fx1, F.Wf / 2], [F.fx1, edge]], 1, false);
    // Сквозной крепёж показан вместе с соответствующей лапой.
    for (const pad of F.padsR.slice(0, 1).concat(F.padsM)) box(f, pad.x1, 0, pad.x2, pad.t);
    // Подкладки частично перекрыты лапами и фланцем редуктора.
    const g = H3.geo;
    for (const pad of F.padsR) {
      const outer = pad.y1 < 0 ? pad.y1 : pad.y2, inner = pad.y1 < 0 ? pad.y2 : pad.y1;
      const edge = Math.abs(inner) >= g.zB - g.del ? F.redFoot : g.flR;
      const xl = edge.x1, xr = edge.x2;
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
    const frameEnd = mark(fr, redFront, 'frame');
    mark(tp, redTop, 'frame');
    // Звёздочка посажена на выходной конец, выполнен проход в плите.
    const x = out.pos[0], y = out.pos[1] + L.zOff - sp.projection, yc = y + sp.centerFromBottom;
    const yb = yc - sp.b / 2, yt = yc + sp.b / 2, radius = sp.D / 2, hub = sp.Dst / 2;
    for (const s of [-1, 1]) {
      const r = x + s * hub;
      const boreStart = fr.p.length;
      f.line(x + s * F.bore.d / 2, 0, x + s * F.bore.d / 2, -F.hc, 4);
      mark(fr, boreStart, 'frame');
      f.line(r, -F.hc, r, y + sp.l, 4).line(r, -F.hc, r, yt);
      f.line(r, yb, r, y + 2).line(r, y + 2, r - s * 2, y);
      f.line(x + s * sp.d / 2, y + sp.projection, x + s * sp.d / 2, y + sp.l, 4);
      for (const u of [0.69, 0.93]) f.line(x + s * radius * u, yb, x + s * radius * u, yt);
    }
    f.line(x - hub + 2, y, x + hub - 2, y);
    box(f, x - radius, yb, x + radius, yt);
    box(f, x - sp.Dwasher / 2, y - sp.tw, x + sp.Dwasher / 2, y);
    hexSide(f, x, y - sp.tw, sp.S, sp.H, 0, -1);
    f.line(x, y - sp.tw - sp.H - 7, x, 8, 3);
    mark(fr, frameEnd, 'sprocket');
    for (const [v, plan] of [[f, false], [p, true]]) {
      const from = v.sh.p.length;
      airMotor(v, F, plan, sketch);
      const end = mark(v.sh, from, 'motor');
      coupling(v, F, plan, c);
      mark(v.sh, end, 'coupling');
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


  // Наружная арматура корпуса на общем виде. Используем те же операции,
  // оси крышек и координаты крепежа, что и при формировании 3D-сборки.
  function housingDetails(L, sh, k, plan, turn) {
    const { H3, M } = L, { vent, lid, plugAt } = H3.fasteners;
    const v = new C.View(sh, 0, plan ? 0 : L.zOff * k, k);
    const u = p => turn ? -p[1] : p[0], xy = p => [u(p), turn ? p[0] : p[1]];
    const span = pts => [Math.min(...pts.map(u)), Math.max(...pts.map(u))];
    const cover = H3.coverOps.find(o => o.n === 'стенки');
    const flange = H3.coverOps.find(o => o.n === 'фланцы разъёма');
    const bolts = H3.extra.filter(it => /^bolt_M/.test(it.file));
    const dia = it => +it.file.match(/_M(\d+)/)[1];
    if (plan) {
      const heads = new Raster(0.5);
      for (const it of bolts) {
        hexTop(v, ...xy(it.pos), dia(it));
        heads.circle(...xy(it.pos), 1.06 * dia(it));
      }
      const rim = flange.loops[0].p.map(xy);
      rim.forEach((p, i) => heads.clip(...p, ...rim[(i + 1) % rim.length]).forEach(q => v.line(...q)));
      v.poly(cover.loops[0].p.map(xy));
      if (vent) {
        const [left, right] = span(vent.box), ys = vent.box.map(p => xy(p)[1]);
        box(v, left, Math.min(...ys), right, Math.max(...ys));
        const [x, y] = xy(vent.at), r = vent.D / 2;
        v.circle(x, y, r).circle(x, y, 0.68 * r, 2);
        v.line(x - r - 5, y, x + r + 5, y, 3).line(x, y - r - 5, x, y + r + 5, 3);
        for (const p of vent.scr) {
          const [a, b] = xy(p), t = 0.5 * lid.d;
          v.circle(a, b, lid.d * 0.78).line(a - t, b - t, a + t, b + t, 2);
        }
      }
      return;
    }
    const axis = turn ? 0 : 1, facing = new Raster(0.5);
    const near = L.F.R.task===3 && !turn ? 1 : -1;
    const [xa, xb] = span(flange.loops[0].p), [wa, wb] = span(cover.loops[0].p);
    const z = H3.lvl.zFoot, [fa, fb] = span(H3.feet.holes);
    const cut = (x1, y1, x2, y2) => facing.clip(x1, y1, x2, y2).forEach(p => v.line(...p));
    for (const it of H3.extra.filter(it => near*it.axes[axis] > 0.9)) {
      const part = M.parts.find(p => p.file === it.file);
      if (!part || part.kind !== 'cover') continue;
      const x = u(it.pos), y = it.pos[2], r = part.geom.Df / 2;
      facing.circle(x, y, r);
      if (turn && L.F.R.task === 6) root.DRWASM.coverFace(v, x, y, part.geom, -Math.sign(it.axes[4]));
      else v.circle(x, y, r);
      v.circle(x, y, part.geom.D / 2 - 6);
      v.line(x - r - 6, y, x + r + 6, y, 3).line(x, y - r - 6, x, y + r + 6, 3);
    }
    for (const it of H3.extra.filter(it => /^screw_M/.test(it.file) && near*it.axes[axis] < -0.9)) {
      const x = u(it.pos), y = it.pos[2];
      if (facing.inside(x, y)) hexTop(v, x, y, dia(it));
    }
    cut(fa, z, fb, z);
    if (turn) for (const x of [fa, fb]) {
      const d = L.F.dRed - 3;
      box(v, x - d, z, x + d, z + 3);
      hexSide(v, x, z + 3, 1.55 * d, 0.65 * d);
    }
    for (const h of [flange.a, H3.lvl.us, flange.b]) cut(xa, h, xb, h);
    for (const x of [wa, wb]) {
      cut(x, z, x, flange.a);
      cut(x, flange.b, x, cover.b);
    }
    if (vent) {
      const [a, b] = span(vent.box), h = vent.at[2], x = u(vent.at);
      v.line(a, h, b, h).line(a, h - 6, b, h - 6).line(a, cover.b, b, cover.b);
      for (const s of new Set(vent.scr.map(u))) hexSide(v, s, h, 1.55 * lid.d, 0.65 * lid.d);
      v.line(x, h - 4, x, h + vent.H + 4, 3);
    }
    const seen = new Set();
    for (const it of bolts.slice().sort((a, b) => a.pos[axis] - b.pos[axis])) {
      const x = u(it.pos), h = it.pos[2], d = dia(it);
      if (near*it.pos[axis] <= Math.max(...cover.loops[0].p.map(p => near*p[axis])) ||
        seen.has(x) || facing.inside(x, h)) continue;
      seen.add(x);
      const bot = 2 * H3.lvl.us - h;
      if (h > flange.b) for (const s of [-1, 1]) {
        const left = x + s * 0.9 * d;
        cut(left, flange.b, left, h); cut(left, flange.a, left, bot);
        cut(left, h, x + s * 1.55 * d / 2, h);
      }
      hexSide(v, x, h, 1.55 * d, 0.65 * d);
      box(v, x - d, bot - 2, x + d, bot);
      hexSide(v, x, bot - 2, 1.55 * d, 0.8 * d, 0, -1);
    }
    if (plugAt && near*plugAt.d[axis] > 0.9) hexTop(v, u(plugAt.face), plugAt.face[2], plugAt.dp);
  }


  // В заданиях 3 и 6 посадку определяет последняя ступень входного вала.
  // Между валами оставляем зазор, с которым рассчитаны координаты рамы.
  function inputCoupling(L) {
    const { F } = L, shaft = L.A.shafts[0], end = shaft.segs[shaft.segs.length - 1];
    const c = F.R.cp.c, { D0, dp, lvt } = F.R.cp.dims || c.pins;
    return { D: c.D, D0, dp, d: end.d, l: end.l, C: F.mEnd - shaft.pos[0] - end.x1 * shaft.ax[0],
      Dst: Math.min(2 * Math.max(end.d, F.m.d1), D0 - 2 * dp - 4), b: lvt + 4 };
  }

  // Продольные проекции. Для повёрнутого плана (задание 6) преобразуем и
  // дуги, и отрезки, и точки позиционных выносок одним поворотом на 90°.
  function inputView(L, sh, items, k, plan, turn, red) {
    const { F, H3 } = L, { m, bc, tc, hc, sc } = F, b = bc / 2;
    const P = (x, y) => turn ? [-y * k, x * k] : [x * k, y * k];
    const v = {
      sh,
      line(x, y, a, b, st) { sh.line(...P(x, y), ...P(a, b), st); return this; },
      poly(pts, st, close) { sh.poly(pts.map(p => P(...p)), st, close); return this; },
      circle(x, y, r, st) { sh.circle(...P(x, y), k * r, st); return this; },
      arc(x, y, r, a, b, st) { const add = turn ? 90 : 0; sh.arc(...P(x, y), k * r, a + add, b + add, st); return this; }
    };
    const g = inputCoupling(L), start = F.mEnd - g.C - g.l, y = plan ? F.axY : F.tr + F.Hin;
    const x = F.mSh, l = m.l30 - m.l1, r = motorRadius(m);
    const from = sh.p.length;
    airMotor(v, F, plan, L.sketch);
    const motorEnd = mark(sh, from, 'motor');
    if (plan && F.R.task === 3) {
      const fl = H3.coverOps.find(o => o.n === 'фланцы разъёма');
      const upper = new Raster(0.5);
      upper.poly(fl.loops[0].p);
      coupling(clippedLines(v, upper), F, plan, g);
    } else coupling(v, F, plan, g);
    mark(sh, motorEnd, 'coupling');
    v.line(start - 8, y, x + l + 8, y, 3);
    const frameStart = sh.p.length;
    items.push({ kind: 'motor', pt: P(x + 0.63 * l, y + r * 0.46) },
      { kind: 'coupling', pt: P(F.mEnd + g.b / 2, y + 0.33 * g.D) });
    const zFeet = H3.lvl.zFoot + L.zOff, d = F.dRed - 3;
    if (!plan) {
      // Стенка и полки швеллера, торцы верхних поперечин и приварные подкладки.
      box(v, F.fx0, -hc, F.fx1, 0);
      for (const z of [-tc, -hc + tc]) v.line(F.fx0, z, F.fx1, z, 4);
      for (const c of F.cross) {
        const a = c.x - b, e = c.x + b;
        if (c.top) v.poly([[a, 0], [a, hc], [e, hc], [e, hc - tc], [a + sc, hc - tc],
          [a + sc, tc], [e, tc], [e, 0]]);
        else for (const xx of [a, e]) if (xx > F.fx0) v.line(xx, -tc, xx, -hc + tc, 4);
      }
      for (const pad of F.padsM.concat(F.padsR[0])) {
        const z = pad.z0 || 0;
        box(v, pad.x1, z, pad.x2, z + pad.t);
      }
      // Сквозные отверстия в полках, стержни болтов и шайбы под головками.
      const hole = (x, dia, z1, z2) => {
        for (const s of [-1, 1]) v.line(x + s * dia / 2, z1, x + s * dia / 2, z2, 4);
        v.line(x, z1 - 5, x, z2 + 5, 3);
      };
      for (const q of F.floor.filter(q => q.fy === F.yL)) hole(q.fx, F.dF, -hc, F.padC ? -hc+tc : 0);
      if (F.padC) {
        const {x1,x2,t}=F.padC;
        v.line(x1,-t,x2,-t,4).line(x2,-t,x2,0,4);
        for(const x of new Set(F.clampHoles.map(q=>q.fx))) hole(x,F.dClamp,-t,F.R.clamp.tb);
      }
      for (const q of F.motHoles.filter(q => q.fy < F.axY))
        hole(q.fx, m.d10, F.raise - tc, F.raise + F.tm + 0.12 * m.h);
      for (const q of F.redHoles.filter(q => q.fy === Math.min(...F.redHoles.map(h => h.fy)))) {
        hole(q.fx, d, -tc, zFeet);
        box(v, q.fx - d, zFeet, q.fx + d, zFeet + 3);
        hexSide(v, q.fx, zFeet + 3, 1.55 * d, 0.65 * d);
      }
      items.push({ kind: 'frame', pt: P(F.padC ? F.fx1-160 : (F.fx0 + F.fx1) / 2, -hc / 2) });
      mark(sh, frameStart, 'frame');
      return;
    }

    // На плане линии опор обрываются у контура редуктора и двигателя.
    // Маска привода отдельная: маска редуктора также нужна при выводе цепи.
    const mask = new Raster(0.3);
    const hide = (a, y1, e, y2) => mask.rect(...P(a, y1), ...P(e, y2));
    const seg = (a, y1, e, y2, st) => red.clip(...P(a, y1), ...P(e, y2)).forEach(s =>
      mask.clip(...s).forEach(t => sh.line(...t, st)));
    const block = (a, y1, e, y2) => {
      seg(a, y1, e, y1); seg(e, y1, e, y2); seg(e, y2, a, y2); seg(a, y2, a, y1);
      hide(a, y1, e, y2);
    };
    const cover = (a, e, radius) => hide(a, y - radius, e, y + radius);
    cover(start, x, g.Dst / 2);
    cover(F.mEnd - g.C - g.b, F.mEnd + g.b, g.D / 2);
    cover(x, x + 0.115 * l, 0.54 * r);
    cover(x + 0.115 * l - 9, x + 0.74 * l + 8, r);
    cover(x + 0.74 * l, x + 0.805 * l, r * 0.89);
    cover(x + 0.805 * l, x + l, m.d30 / 2);
    for (const p of F.padsM) hide(p.x1, p.y1, p.x2, p.y2);
    for (const p of F.padsR) block(p.x1, p.y1, p.x2, p.y2);
    if (F.padC) block(F.padC.x1,F.padC.y1,F.padC.x2,F.padC.y2);
    for (const c of F.cross) {
      const ext = c.top ? b : -b;
      seg(c.x - b + sc, F.yL - ext, c.x - b + sc, F.yR + ext, 4);
      block(c.x - b, F.yL - ext, c.x + b, F.yR + ext);
    }
    for (const yy of [F.yL, F.yR]) {
      const web = yy + (yy === F.yL ? 1 : -1) * (b - sc);
      seg(F.fx0, web, F.fx1, web, 4);
      for (const side of [-1, 1]) {
        const xx = side < 0 ? F.fx0 : F.fx1;
        seg(xx, yy - b, xx, yy + b);
        seg(F.fx0, yy + side * b, F.fx1, yy + side * b);
      }
    }
    for (const { fx, fy } of F.floor) {
      const a = F.dF / 2;
      if ([a, -a].some(h => mask.inside(...P(fx + h, fy)) || red.inside(...P(fx + h, fy)))) continue;
      v.circle(fx, fy, a,F.padC ? 4 : 1).line(fx - a - 5, fy, fx + a + 5, fy, 3).line(fx, fy - a - 5, fx, fy + a + 5, 3);
    }
    items.push({ kind: 'frame', pt: P(F.mSh, F.yR) });
    mark(sh, frameStart, 'frame');
  }


  function views(R, P, T, L, k, rot, shorten) {
    if (rot) return viewsRot(R, L, k, shorten);
    const { F, M, up, zOff, fyAx, sT } = L;
    const welder = R.task===3;
    const TY = fy => sT * fy;
    const res = {};
    const mk = () => { const sh = new Sheet('A1', true); sh.frame = { x1: -1e5, y1: -1e5, x2: 1e5, y2: 1e5 }; return sh; };
    const axZ = F.Hin + F.tr;                         // высота оси входного вала над верхом рамы
    const zM0 = F.raise + F.tm;                       // опорная плоскость лап двигателя
    const items = { front: [], top: [] };
    for (const vw of ['front', 'top']) {
      const sh = mk();
      // ось листа: x = fx; y = fz (вид спереди, смотрим вдоль +fy) или −fy (вид сверху)
      const view = vw === 'front' ? { ex: [k, 0, 0], ey: up.map(v => v * k), ed: fyAx, ox: 0, oy: zOff * k } : { ex: [k, 0, 0], ey: fyAx.map(v => sT * v * k), ed: up, ox: 0, oy: 0 };
      // редуктор — силуэт по 3D-модели
      const sil = projectReducer(M, view, 0.3, L);
      sil.edges.forEach(e => sh.line(...e, 1));
      sil.arcs.forEach(a => drawArc(sh, a, 1));
      housingDetails(L, sh, k, vw === 'top', false);
      mark(sh, 0, 'red');
      const rb = sh.bbox(0);
      items[vw].push({ kind: 'red', pt: [welder && vw==='front' ? rb.x2-(rb.x2-rb.x1)*0.18 : (rb.x1 + rb.x2)/2,
        vw === 'front' ? rb.y2 - (rb.y2 - rb.y1) * (welder ? 0.14 : 0.25) : (rb.y1 + rb.y2)/2] });
      inputView(L, sh, items[vw], k, vw === 'top', false, sil.raster);
      res[vw] = { sh, view, reducerMask: sil.raster };
    }
    // цепная передача / выходной вал
    const out = L.out, sp = M.parts.find(p => p.kind === 'sprocket'), spIt = sp && M.asm.items.find(i => i.file === sp.file);
    const W2F = w => ({ fx: w[0], fy: dot(w, fyAx), fz: dot(w, up) + zOff });
    if (sp && spIt && R.chn) {
      const q = root.DRWTRANSMISSION.scene(R, sp, spIt, W2F);
      for (const vw of ['front','top']) {
        const vd = vw === 'front' ? viewDef('front', L.sig) : {u:[0,1], v:[1,sT], d:2, near:1};
        const {sh, reducerMask} = res[vw];
        if (welder && vw==='front') vd.near=1;
        root.DRWTRANSMISSION.draw(q, vd, k, sh, items[vw], reducerMask);
        if (welder) {
          if (vw==='front' && !L.sketch && C.opts.views?.vo?.top===false)
            items.front.push({kind:'clamp',pt:[q.c2[0]*k,q.c2[2]*k]});
          // В плане меняются обе координаты. Поворачиваем геометрию,
          // пока на листе нет размеров, выносок и надписей.
          if (vw==='front') root.DRWA1.faceLeft(sh,items[vw]);
          else {
            for(const p of sh.p) {
              const a=p.a;
              if(p.t==='L')p.a=a.map(v=>-v);
              if(p.t==='C')p.a=[-a[0],-a[1],a[2]];
              if(p.t==='A')p.a=[-a[0],-a[1],a[2],a[3]+180,a[4]+180];
            }
            for(const it of items[vw]) it.pt=it.pt.map(v=>-v);
          }
        }
        if ((vw === 'front') !== (q.ax === 1)) continue;
        const center = p => [(welder?-1:1)*p[0]*k,(vw === 'front' ? p[2] : TY(p[1]))*k];
        const p = center(q.c1), t = center(q.c2);
        // Межосевое расстояние на одной из ортогональных проекций.
        const off = vw === 'front' ? q.r2*k + 10 : 10 + k*(q.g.lst/2 + 5);
        if (welder) sh.dimH(...p,...t,sh.geoBox().y1-10,nf(R.chn.a,2),{fixed:true});
        else sh.attempt([1,-1].map(sg => () => vw === 'front'
          ? sh.dimH(...p,...t,p[1]+off*sg,nf(R.chn.a))
          : sh.dimV(...p,...t,p[0]+off*sg,nf(R.chn.a))));
      }
    }
    // ---- остальные основные виды (ГОСТ 2.305): слева, справа, снизу, сзади — по сцене из ящиков и цилиндров
    //      с удалением невидимых линий; какие строить — настройка DRWCORE.opts.views.vo
    const VO = !L.sketch && C.opts.views && C.opts.views.vo || {};
    const want = ['left', 'right', 'bottom', 'back'].filter(v => VO[v]);
    if (want.length) {
      const scn = driveScene(R, L, { sp, spIt, W2F });
      want.forEach(vw => { const g = genericView(L, M, scn, welder ? WELDER[vw] : vw, k); res[vw] = { sh: g.sh }; items[vw] = g.items; });
    }
    return { res, items, axZ, zM0 };
  }

  // Смещения из окончательной раскладки. Оси привода — из privod.a3d:
  // у задания 1 (−fx, fz, fy), у 3 (fx, fz, −fy), у 6 (−fy, fz, −fx).
  // Для повёрнутых видов используем тот же базис, что и при отрисовке.
  function driveCuts(sh, V, k, placed, L) {
    const { F, sig } = L, task = F.R.task;
    const labels = { front:'Спереди', top:'Сверху', bottom:'Снизу', left:'Слева', right:'Справа', back:'Сзади' };
    const names = Object.keys(labels).filter(name => V.res[name]);
    const frame = task === 6 ? [[2,-1],[0,-1],[1,1]] : task === 1 ? [[0,-1],[2,1],[1,1]] : [[0,1],[2,-1],[1,1]];
    const coord = ([axis,sign]) => [frame[axis][0],k*sign*frame[axis][1]];
    // У цепных приводов центр габарита часто приходится на пустой пролёт.
    const motor = [F.mSh + 0.45*(F.m.l30-F.m.l1), F.axY, V.axZ];
    sh.cutViews = placed.flatMap((pl,i) => {
      const name = names[i], label = labels[name], src = V.res[name].sh;
      // В первом задании faceLeft развернул X на обоих видах. Сама
      // сборка повёрнута на 180° вокруг Y, поэтому вверх на плане идёт −Z.
      const def = task === 1 ? {u:[0,-1], v:name==='front' ? [2,1] : [1,-1]}
        : task===3 ? (name==='top' ? {u:[0,-1],v:[1,sig]} : viewDef(WELDER[name],sig))
        : V.rot ? viewDef(ROT[name],sig) : name === 'top' ? {u:[0,1],v:[1,-sig]} : viewDef(name,sig);
      const [u,ku] = coord(def.u), [v,kv] = coord(def.v);
      function view(box,dx,title,center=motor) {
        const info = DR.cutView('@drive',pl,u,v,ku,kv,box,dx);
        const project = ([axis,sign]) => center[axis]*k*sign;
        return {...info,label:title,focus:[info.x+project(def.u),info.y+project(def.v)]};
      }
      if (!src.chainBreak) return [view(src.geoBox(),0,label)];
      // Интервал вырезанной ветви не соответствует ни одной точке модели.
      // Учитываем реальный сдвиг ведомой части и оставляем разрыв неактивным.
      const {left,right,cut,drum} = src.chainBreak;
      const area = fn => Sheet.prototype.geoBox.call({p:src.p.filter(q => q.a && fn(q.a[0]))});
      const input = area(x => x>=right), output = area(x => x<=left);
      input.x1=right; output.x2=left;
      return [view(input,0,label+' · привод'),view(output,cut,label+' · барабан',drum)];
    });
  }

  /* общая сборка листа общего вида: виды → размеры → позиции → техтребования и характеристика → раскладка на А1.
     build.views(k) → { res: { front: { sh }, top: { sh } }, items }, build.dims(V, k) — размеры на видах */
  function compose(R, P, T, drvSpec, build, meta) {
    const findPos = re => { let p = ''; drvSpec.sections.forEach(sc => sc.items.forEach(it => { if (!p && it.pos && re.test(it.name)) p = it.pos; })); return p; };
    const POS = { red: findPos(/^Редуктор/), frame: findPos(/^Рама/), drum: findPos(/барабан/), clamp: findPos(/^Ведущий зажим/), motor: findPos(/Электродвигатель/), coupling: findPos(/Муфта/), chain: findPos(/^Цепь/) };
    const last = root.DRWA1.actual(R);
    const tech = [`1. Электродвигатель ${R.motor.type}, ${nf(R.motor.P, 1)} кВт.`,
      `2. Частота вращения двигателя ${nf(R.motor.n)} об/мин.`,
      `3. Момент на выходном валу ${nf(last.T, 1)} Н·м.`,
      `4. Частота вращения выходного вала ${nf(last.n, 1)} об/мин.`,
      `5. Общее передаточное число привода ${nf(last.u, 2)}.`];
    const req = ['1. *Размеры для справок.', `2. Смещение осей валов электродвигателя и редуктора не более ${R.cp && R.cp.c ? nf(R.cp.c.dr, 1) : '0,3'} мм, перекос — не более ${R.cp && R.cp.c ? R.cp.c.da : '1°'}.`,
      ...(R.chn ? [`3. Звёздочки цепной передачи установить в одной плоскости; отклонение — не более 0,2 мм на 100 мм межосевого расстояния. Стрела провисания цепи ${nf(0.02 * R.chn.a, 0)} мм.`] : []),
      `${R.chn ? 4 : 3}. Ограждения муфты${R.chn ? ' и цепной передачи' : ''} условно не показаны.`, `${R.chn ? 5 : 4}. Раму крепить к полу фундаментными болтами М${F.dF === 18 ? 16 : 20}.`];
    const fmt = C.opts.cutFmt || 'A1';
    const VO = (meta.id === 'obshiy_vid' && C.opts.views && C.opts.views.vo) || { top: true };
    const pair = VO.top !== false && !['left','right','bottom','back'].some(key => VO[key]);
    // Для барабана главный вид смотрит вдоль выходного вала. Так обе
    // звёздочки видны в профиль цепной передачи, а барабан — в плане.
    const scales = C.scales(0.5).filter(([,label]) => /^1:\d+$/.test(label));
    const attempts = [];
    if (build.rot && R.task === 6 && pair) {
      // Сначала обе звёздочки без разрыва. При нехватке места на 1:5
      // убираем часть прямых ветвей, сохраняя действительные размеры.
      for (const [k,kt] of scales) if (k >= 0.2) attempts.push([k,kt,true,false]);
      for (const [k,kt] of scales) if (kt === '1:5') attempts.push([k,kt,true,true]);
      for (const [k,kt] of scales) {
        if (k < 0.2) attempts.push([k,kt,true,false]);
        if (meta.id === 'obshiy_vid') attempts.push([k,kt,false,false]);
      }
    } else {
      const turns = !build.rot ? [false] : R.task === 6 ? [true,false] : [false,true];
      for (const [k,kt] of scales) for (const rot of turns) attempts.push([k,kt,rot,false]);
    }
    for (const [k,kt,rot,shorten] of attempts) {
      if (!shorten && R.chn && k*(R.chn.a+(R.chn.De1+R.chn.De2)/2)>824) continue;
      const V = build.views(k, rot, shorten);
      if (shorten && !V.cut) continue;
      if (VO.top === false) delete V.res.top;
      const fr = V.res.front.sh, tp = V.res.top && V.res.top.sh;
      if(pair){
        const a=fr.geoBox(), b=tp.geoBox(), w=Math.max(a.x2,b.x2)-Math.min(a.x1,b.x1), h=a.y2-a.y1+b.y2-b.y1;
        if (w>808 || h>809 || (w>562 && h>562)) continue;
      }
      build.dims(V, k);
        // Вдоль вала муфта и мотор могут быть закрыты узлами привода.
        // На плане их выноски попадают на видимые контуры.
        if (V.rot && tp) {
          const plan = new Set(V.items.top.map(it => it.kind));
          V.items.front = V.items.front.filter(it => !(['motor','coupling','drum'].includes(it.kind) && plan.has(it.kind)));
        }
      // позиции: каждая — один раз, на первом виде, где деталь видна (главный, сверху, слева, справа, снизу, сзади)
      const usedPos = new Set();
      ['front', 'top', 'left', 'right', 'bottom', 'back'].forEach(vw => {
        if (!V.res[vw] || !V.items[vw]) return;
        const list = V.items[vw].map(it => Object.assign({ pos: POS[it.kind] || '' }, it)).filter(it => it.pos && !usedPos.has(it.pos) && usedPos.add(it.pos));
        if (list.length) root.DRWASM.positions(V.res[vw].sh, list);
      });
      if (build.post) build.post(V, k);
      if (pair && (!C.opts.cutFmt || fmt==='A3' && R.task===6)) {
        const sh = root.DRWA1.drivePair(fr,tp,{tech,req},meta.id==='obshiy_vid'
          ? (sheet,placed)=>driveCuts(sheet,V,k,placed,build.layout) : null);
        if (!sh) continue;
        return {id:meta.id,file:meta.file,name:root.DATA.TASKS[P.task].title,nameSub:meta.nameSub,scale:kt,fmt,landscape:sh.landscape,sh};
      }
      for (const land of [true,false]) {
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
      const placed = DR.placeViews(sh, vs, { gapGeo: 20 });
      if (!placed) continue;
      if (meta.id==='obshiy_vid') driveCuts(sh,V,k,placed,build.layout);
      return { id: meta.id, file: meta.file, name: (root.DATA.TASKS[P.task] || {}).title || 'Привод', nameSub: meta.nameSub, scale: kt, fmt, landscape: land, sh };
      }
    }
    return null;
  }

  function driveSheet(R, P, T, drvSpec, sketchMeta) {
    const L = layout(R, P, T); if (!L) return null;
    if (R.task === 1) {
      const sheet = root.DRWA1.drive(R, P, T, drvSpec, L, k => verticalDriveViews(R, L, k, !!sketchMeta),
        sketchMeta ? undefined : (sh,V,k,placed) => driveCuts(sh,V,k,placed,L));
      return sheet && sketchMeta ? Object.assign(sheet, sketchMeta) : sheet;
    }
    L.sketch = !!sketchMeta;
    const welder = R.task===3, { F, sT } = L;
    const TX = fx => welder ? -fx : fx, TY = fy => sT * TX(fy);
    // размеры повёрнутого привода: главный вид — габариты и высота оси, вид сверху — габарит и разметка отверстий под фундаментные болты
    const dimsRot = (V, k) => {
      const fr = V.res.front.sh, tp = V.res.top && V.res.top.sh, sg = L.sig;
      {
        const b = fr.geoBox();
        fr.dimH(b.x1, b.y1, b.x2, b.y1, b.y1 - 14, nf((b.x2 - b.x1 + V.cut) / k) + '*');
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
    return compose(R, P, T, drvSpec, { rot: !welder, layout:L, views: (k, rot, shorten) => views(R, P, T, L, k, rot, shorten), dims: (V, k) => {
      const fr = V.res.front.sh, tp = V.res.top && V.res.top.sh;
      if (V.rot) { dimsRot(V, k); return; }
      {
        const b = fr.geoBox();
        fr.dimH(b.x1, b.y1, b.x2, b.y1, b.y1 - (welder ? 22 : 14), nf((b.x2 - b.x1) / k) + '*');
        fr.dimV(b.x2, b.y1, b.x2, b.y2, b.x2 + 14, nf((b.y2 - b.y1) / k) + '*');
        const xe = (welder ? -F.fx1 : F.fx0)*k;
        fr.dimV(xe, -F.hc * k, xe, V.axZ * k, Math.min(b.x1,xe) - 12, nf(V.axZ + F.hc));
        if (welder) {
          const x=-L.A.sprockets[0].pos[0]*k, y=(V.axZ+R.g.aw)*k;
          fr.dimV(xe,-F.hc*k,x,y,b.x1-24,nf(V.axZ+F.hc+R.g.aw,3));
          if (L.sketch) fr.dimV(x,V.axZ*k,x,y,b.x1-36,nf(R.g.aw,3),{fixed:true});
        }
      }
      if (tp) {
        const b = tp.geoBox();
        tp.dimV(b.x1, b.y1, b.x1, b.y2, b.x1 - 14, nf((b.y2 - b.y1) / k) + '*');
        const fl = F.floor.slice().sort((p, q) => p.fx - q.fx || p.fy - q.fy);
        const xs = [...new Set(fl.map(h => Math.round(TX(h.fx))))].sort((a,b)=>a-b);
        const yB = TY(F.yR) < TY(F.yL) ? F.yR : F.yL;     // швеллер, что ниже на листе — размер под видом
        tp.dimH(xs[0] * k, TY(yB) * k, xs[xs.length - 1] * k, TY(yB) * k, Math.min(b.y1, (TY(yB) - F.bc / 2) * k) - (L.sketch ? 26 : 12), nf(xs[xs.length - 1] - xs[0]));
        tp.dimV(xs[xs.length - 1] * k, TY(F.yL) * k, xs[xs.length - 1] * k, TY(F.yR) * k, b.x2 + 12, nf(F.yR - F.yL));
        const h = welder ? fl[2] : fl[0];
        const offsets=[[-14, 14], [-14, -14], [14, -14]];
        if (C.opts.cutFmt) offsets.push([14,14],[9,9],[-9,9],[9,-9],[-9,-9]);
        tp.attempt(offsets.map(([dx, dy]) => () => tp.leader(TX(h.fx) * k + Math.sign(dx) * F.dF / 2 * k * 0.7, TY(h.fy) * k + Math.sign(dy) * F.dF / 2 * k * 0.7, TX(h.fx) * k + dx, TY(h.fy) * k + dy, `⌀${F.dF}`, `${F.floor.length} отв.`, { side: dx > 0 ? 'r' : 'l' })));
        if (L.sketch && welder) {
          // Посадки валов II и III на эскизе. Координаты отсчитываются
          // от общей плоскости зубчатых венцов обеих звёздочек.
          const [sx,sy]=L.A.sprockets[0].pos, y=TY(sy)*k;
          const seat=L.out.segs[L.out.segs.length-1];
          for (const [x,d,l,out] of [[-sx*k,seat.d,seat.l,-1],[(R.chn.a-sx)*k,R.clamp.d,R.clamp.hubL,1]]) {
            const tip=y-k*l/2, r=d*k/2;
            tp.dimH(x-r,tip,x+r,tip,b.y1-10,`⌀${nf(d)}${out>0?'k6':'m6'}`);
            const edge=out>0 ? x-0.25*R.chn.a*k : b.x1-26;
            tp.dimV(x-r,tip,x-r,tip+k*l,edge,nf(l),{fixed:true,out:out>0?'below':undefined});
          }
        }
      }
      // вид слева/справа — габарит по ширине, только если его нет на виде сверху (размер не повторяется, ГОСТ 2.307)
      if (!tp) ['left', 'right'].forEach(vw => { if (!V.res[vw]) return; const sd = V.res[vw].sh, b = sd.geoBox(); sd.dimH(b.x1, b.y1, b.x2, b.y1, b.y1 - 14, nf((b.x2 - b.x1) / k) + '*'); });
    } }, sketchMeta || { id: 'obshiy_vid', file: 'privod_VO.cdw', nameSub: 'Чертёж общего вида' });
  }

  root.DRWDRIVE = { driveSheet, compose, projectReducer, Raster, layout, motorRadius, inputCoupling };
})(typeof window !== 'undefined' ? window : globalThis);
