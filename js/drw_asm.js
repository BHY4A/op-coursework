/* drw_asm.js — сборочный чертёж редуктора (А1): разрез по плоскости осей валов и вид сбоку.
   Геометрия берётся из 3D-компоновки (KOMPAS.model): валы, колёса, подшипники; корпус строится объединением
   прямоугольников (стенки, бобышки, стакан) с вычитанием расточек. */
(function (root) {
  'use strict';
  const C = root.DRWCORE, DR = root.DRAWINGS;
  const { Sheet, tw } = C;
  const D2R = Math.PI / 180;
  const mark = (sh, start, item) => root.REDUCER_GUIDE?.mark(sh, start, item);
  const nf = (x, d) => C.fmtNum(x, d === undefined ? 1 : d);
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

  /* ---------------------------------------------------------------- исходные данные сборки */
  function asmData(R, P, T) {
    const M = root.KOMPAS.model(R, P, T || {});
    const brg = [R.b1, R.b2, R.b3];
    const shafts = [], wheels = [], sprockets = [];
    let si = 0;
    const keyOf = joint => (R.keys || []).find(k => k.joint === joint);
    for (const it of M.asm.items) {
      const pd = M.parts.find(p => p.file === it.file);
      if (!pd) continue;
      const ax = it.axes.slice(0, 3);
      if (pd.kind === 'shaft') shafts.push({ pd, pos: it.pos, ax, segs: DR.prepSegsPublic(pd), b: brg[si++] });
      else if (pd.kind === 'housing') continue;
      else if (pd.kind === 'sprocket') { sprockets.push({ pd, pos: it.pos, ax: it.axes.slice(0, 3), g: pd.geom }); continue; }
      else wheels.push({ pd, pos: it.pos, ax, g: pd.geom, kind: pd.kind });
    }
    void keyOf;
    return { M, shafts, wheels, sprockets };
  }

  /* ---------------------------------------------------------------- объединение прямоугольников на сетке */
  function RectSet() { this.ops = []; }
  RectSet.prototype.add = function (r) { if (r.x2 - r.x1 > 0.01 && r.y2 - r.y1 > 0.01) this.ops.push([1, r]); return this; };
  RectSet.prototype.sub = function (r) { if (r.x2 - r.x1 > 0.01 && r.y2 - r.y1 > 0.01) this.ops.push([0, r]); return this; };
  RectSet.prototype.solve = function () {
    const xs = new Set(), ys = new Set();
    this.ops.forEach(([, r]) => { xs.add(+r.x1.toFixed(3)); xs.add(+r.x2.toFixed(3)); ys.add(+r.y1.toFixed(3)); ys.add(+r.y2.toFixed(3)); });
    const X = [...xs].sort((a, b) => a - b), Y = [...ys].sort((a, b) => a - b);
    const nx = X.length - 1, ny = Y.length - 1;
    const cell = new Uint8Array(Math.max(nx * ny, 0));
    for (const [op, r] of this.ops) {
      const i1 = X.indexOf(+r.x1.toFixed(3)), i2 = X.indexOf(+r.x2.toFixed(3)), j1 = Y.indexOf(+r.y1.toFixed(3)), j2 = Y.indexOf(+r.y2.toFixed(3));
      for (let i = i1; i < i2; i++) for (let j = j1; j < j2; j++) cell[i * ny + j] = op;
    }
    const filled = (i, j) => i >= 0 && j >= 0 && i < nx && j < ny && cell[i * ny + j] === 1;
    // контур: границы заполненных клеток, слитые в отрезки
    const edges = [];
    for (let j = 0; j <= ny; j++) { let st = null; for (let i = 0; i <= nx; i++) { const e = i < nx && filled(i, j) !== filled(i, j - 1); if (e && st === null) st = i; if (!e && st !== null) { edges.push([X[st], Y[j], X[i], Y[j]]); st = null; } } }
    for (let i = 0; i <= nx; i++) { let st = null; for (let j = 0; j <= ny; j++) { const e = j < ny && filled(i, j) !== filled(i - 1, j); if (e && st === null) st = j; if (!e && st !== null) { edges.push([X[i], Y[st], X[i], Y[j]]); st = null; } } }
    // прямоугольники для штриховки: слияние по строкам
    const rects = [];
    for (let j = 0; j < ny; j++) { let st = null; for (let i = 0; i <= nx; i++) { const f = i < nx && filled(i, j); if (f && st === null) st = i; if (!f && st !== null) { rects.push({ x1: X[st], x2: X[i], y1: Y[j], y2: Y[j + 1] }); st = null; } } }
    return { edges, rects };
  }

  /* ---------------------------------------------------------------- разрез по осям валов */
  function bearingPlaces(sh) {
    const L = sh.segs[sh.segs.length - 1].x1, W = sh.b ? (sh.b.T || sh.b.B) : 15;
    const gearX = (() => { const gs = sh.segs.filter(s => s.gear || s.role === 'hub'); if (!gs.length) return L / 2; return gs.reduce((a, s) => a + (s.x0 + s.x1) / 2, 0) / gs.length; })();
    const out = [];
    sh.segs.forEach(s => {
      if (s.role !== 'bearing') return;
      const left = (s.x0 + s.x1) / 2 < gearX;
      const a = left ? s.x0 : s.x1 - W, b = a + W;
      out.push({ seg: s, a, b, left, sleeve: s.l > W + 1 ? (left ? [b, s.x1] : [s.x0, a]) : null });
    });
    // У консольной конической шестерни оба подшипника справа от венца,
    // но конические ролики направлены навстречу друг другу.
    if (out.length === 2 && sh.segs[0].gear?.kind === 'bevel') {
      out[0].left = true;
      out[0].sleeve = [out[0].b, out[1].a];
    }
    return out;
  }

  /* section(view) — строит главный разрез в координатах модели (мм), возвращает группы примитивов на «черновом» листе */
  function sectionView(A, R, view, k, opt) {
    opt = opt || {};
    const sh = new Sheet('A1', true); sh.frame = { x1: -1e5, y1: -1e5, x2: 1e5, y2: 1e5 };
    const U = view.u, V = view.v, N = view.n;
    const prj = p => [dot(p, U) * k, dot(p, V) * k];
    const H = R.H || {};
    const dks = H.dks || 8, del = H.del || 8, gap = H.gap || 10;
    const items = [];       // объекты для позиций и размеров
    // валы в плоскости
    const inPlane = A.shafts.filter(s => Math.abs(dot(s.ax, N)) < 0.1).map(s => {
      const o = prj(s.pos), d = [dot(s.ax, U), dot(s.ax, V)];
      const n2 = [-d[1], d[0]];
      const P = (x, r) => [o[0] + (x * d[0] + r * n2[0]) * k, o[1] + (x * d[1] + r * n2[1]) * k];
      return Object.assign({}, s, { o, d, n2, P, horiz: Math.abs(d[0]) > 0.5, places: bearingPlaces(s) });
    });
    const endOn = A.shafts.filter(s => Math.abs(dot(s.ax, N)) >= 0.9);
    const wheelsIn = A.wheels.filter(w => Math.abs(dot(w.ax, N)) < 0.1).map(w => {
      const o = prj(w.pos), d = [dot(w.ax, U), dot(w.ax, V)], n2 = [-d[1], d[0]];
      return Object.assign({}, w, { o, d, n2, P: (x, r) => [o[0] + (x * d[0] + r * n2[0]) * k, o[1] + (x * d[1] + r * n2[1]) * k] });
    });
    const wheelsEnd = A.wheels.filter(w => Math.abs(dot(w.ax, N)) >= 0.9);
    const box = (pts) => { const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]); return { x1: Math.min(...xs), y1: Math.min(...ys), x2: Math.max(...xs), y2: Math.max(...ys) }; };
    const union = (a, b) => a ? { x1: Math.min(a.x1, b.x1), y1: Math.min(a.y1, b.y1), x2: Math.max(a.x2, b.x2), y2: Math.max(a.y2, b.y2) } : b;
    // ---------- вращающиеся детали: габарит
    let rot = null;
    wheelsIn.forEach(w => {
      let pr = DR.wheelProfile(Object.assign({}, w.g, { noHoles: true }), w.kind);
      if (w.kind === 'bevel') {
        // ступица — по центру посадочной ступени, вершина делительного конуса — в сторону шестерни (к оси вала-шестерни)
        const xc = (pr.x0 + pr.x1) / 2;
        const toPin = (() => { const sI = A.shafts.find(s => s.segs.some(g => g.gear && g.gear.kind === 'bevel')); if (!sI) return 1; const t = (dot(sI.pos, w.ax) - dot(w.pos, w.ax)); return t >= 0 ? 1 : -1; })();
        const f = x => toPin * (x - xc) * -1;
        const mp = pc => pc.map(([x, y]) => [f(x), y]);
        pr = Object.assign({}, pr, { pieces: pr.pieces.map(mp), x0: Math.min(f(pr.x0), f(pr.x1)), x1: Math.max(f(pr.x0), f(pr.x1)) });
      }
      const pts = []; pr.pieces.forEach(pc => pc.forEach(([x, y]) => { pts.push(w.P(x, y), w.P(x, -y)); })); w.prof = pr; w.bb = box(pts); rot = union(rot, w.bb); w.rb = w.bb;
    });
    inPlane.forEach(s => s.segs.forEach(sg => { if (sg.gear) { const rr = sg.gear.kind === 'bevel' ? sg.gear.da / 2 : sg.r; rot = union(rot, box([s.P(sg.x0, rr), s.P(sg.x1, -rr)])); } }));
    const endPts = [];
    wheelsEnd.forEach(w => { const c = prj(w.pos), ra = (w.g.daM || w.g.da || w.g.dae) / 2 * k; endPts.push([c[0] - ra, c[1] - ra], [c[0] + ra, c[1] + ra]); });
    endOn.forEach(s => { const c = prj(s.pos); endPts.push(c); });
    if (endPts.length) rot = union(rot, box(endPts));
    // ---------- полость корпуса: объединение габаритов колёс и полос между подшипниками каждого вала
    const G = gap * k, Dl = del * k;
    const rotBoxes = [];
    wheelsIn.forEach(w => rotBoxes.push(w.bb));
    inPlane.forEach(s => s.segs.forEach(sg => { if (sg.gear) { const rr = sg.gear.kind === 'bevel' ? sg.gear.da / 2 : sg.r; rotBoxes.push(box([s.P(sg.x0, rr), s.P(sg.x1, -rr)])); } }));
    wheelsEnd.forEach(w => { const c = prj(w.pos), ra = (w.g.daM || w.g.da || w.g.dae) / 2 * k; rotBoxes.push({ x1: c[0] - ra, y1: c[1] - ra, x2: c[0] + ra, y2: c[1] + ra }); });
    endOn.forEach(s => { const c = prj(s.pos), g = s.segs.find(q => q.gear) || s.segs[0], r = (g.gear ? g.gear.da / 2 : g.r) * k; rotBoxes.push({ x1: c[0] - r, y1: c[1] - r, x2: c[0] + r, y2: c[1] + r }); });
    // У вертикальных валов зазор до боковой стенки отсчитывается от
    // вершин зубьев. Дно картера задано плоскостью нижних опор валов II и III.
    const radial = R.task === 1 ? R.L.y1 * k : G;
    const cavs = rotBoxes.map(b => ({ x1: b.x1 - radial, y1: b.y1 - G, x2: b.x2 + radial, y2: b.y2 + G }));
    const cav0 = cavs.reduce((a, b) => union(a, b), null);
    inPlane.forEach(s => {
      const pl = s.places.map(p => ({ a: s.P(p.a, 0), b: s.P(p.b, 0), p }));
      const c = s.horiz ? 0 : 1, lo = s.horiz ? 'x1' : 'y1', hi = s.horiz ? 'x2' : 'y2';
      const inner = pl.map(q => { const v1 = q.a[c], v2 = q.b[c]; return { lo: Math.min(v1, v2), hi: Math.max(v1, v2), q }; });
      const beyondHi = inner.filter(q => q.lo >= cav0[hi] - 1), beyondLo = inner.filter(q => q.hi <= cav0[lo] + 1);
      s.cartridge = (beyondHi.length === inner.length && inner.length > 0) ? 'hi' : (beyondLo.length === inner.length && inner.length > 0) ? 'lo' : '';
      // Оба подшипника консольной конической шестерни находятся в одном
      // стакане независимо от того, пересекает ли его расчётный зазор колеса.
      if (R.task === 1 && s.horiz && inner.length && s.segs.some(q => q.gear && q.gear.kind === 'bevel')) {
        s.cartridge = s.d[0] > 0 ? 'hi' : 'lo';
      }
      s.inner = inner;
      if (s.cartridge || inner.length < 2) return;
      const sorted = inner.slice().sort((a, b) => a.lo - b.lo);
      s.wlo = sorted[0].hi; s.whi = sorted[sorted.length - 1].lo;
      const ax = s.o[1 - c];
      const rMax = Math.max(...s.segs.map(g => g.r)) * k + G;
      cavs.push(c === 0 ? { x1: s.wlo, x2: s.whi, y1: ax - rMax, y2: ax + rMax } : { y1: s.wlo, y2: s.whi, x1: ax - rMax, x2: ax + rMax });
    });
    // У коробчатого корпуса общая полость обеих ступеней. Стакан входного
    // вала — отдельный местный прилив, поэтому габарит фланца в неё не входит.
    const cav = cavs.reduce((a, b) => union(a, b), null);
    if (R.task === 1) inPlane.filter(s => s.horiz && s.cartridge).forEach(s => {
      const r = (s.b ? s.b.D / 2 : s.segs[0].r + 15) * k + Dl * 0.2;
      cav.y2 = Math.max(cav.y2, s.o[1] + r);
    });
    cavs.length = 0;
    cavs.push(Object.assign({}, cav));
    const RS = new RectSet();
    cavs.forEach(cv => RS.add({ x1: cv.x1 - Dl, y1: cv.y1 - Dl, x2: cv.x2 + Dl, y2: cv.y2 + Dl }));
    cavs.forEach(cv => RS.sub(cv));
    // дополнительные элементы корпуса в плоскости разреза (фланец горизонтального разъёма у редуктора с вертикальными валами)
    if (opt.extra && opt.extra.length) { opt.extra.forEach(r => RS.add(r)); cavs.forEach(cv => RS.sub(cv)); }
    const bores = [], covers = [], bosses = [];
    const coverDepth = 8 * k, flT = 9 * k;
    const cavAlong = (s, side) => { // граница полости вдоль оси вала на его линии
      const c = s.horiz ? 0 : 1, ax = s.o[1 - c];
      const hit = cavs.filter(cv => c === 0 ? (cv.y1 <= ax && cv.y2 >= ax) : (cv.x1 <= ax && cv.x2 >= ax));
      const arr = hit.length ? hit : cavs;
      return side > 0 ? Math.max(...arr.map(cv => c === 0 ? cv.x2 : cv.y2)) : Math.min(...arr.map(cv => c === 0 ? cv.x1 : cv.y1));
    };
    const pend = [];
    inPlane.forEach(s => {
      const D = (s.b ? s.b.D : 2 * s.segs[0].r + 30) / 2 * k;
      const bossR = D + (2.1 * dks + 6) * k;
      const c = s.horiz ? 0 : 1, ax = s.o[1 - c];
      if (s.cartridge) {
        const qs = s.inner;
        const cup = R.task === 1 && s.horiz ? R.inputCup : null;
        const ext = cup ? cup.ext : 0, depth = coverDepth + ext * k;
        const far = s.cartridge === 'hi' ? Math.max(...qs.map(q => q.hi)) + depth : Math.min(...qs.map(q => q.lo)) - depth;
        const wall = cavAlong(s, s.cartridge === 'hi' ? 1 : -1);
        // Внутреннее кольцо и наружная обойма должны помещаться на всей ширине
        // посадки, в том числе когда зазор колеса чуть выступает за начало опоры.
        const seat = s.cartridge === 'hi' ? Math.min(...qs.map(q => q.lo)) : Math.max(...qs.map(q => q.hi));
        const lip = cup ? cup.lip * k : 0;
        const near = R.task !== 1 ? wall : s.cartridge === 'hi' ? Math.min(wall, seat - lip) : Math.max(wall, seat + lip);
        const t1 = Math.min(near, far), t2 = Math.max(near, far);
        const tube = c === 0 ? { x1: t1, x2: t2, y1: ax - D - Dl * 1.2, y2: ax + D + Dl * 1.2 } : { y1: t1, y2: t2, x1: ax - D - Dl * 1.2, x2: ax + D + Dl * 1.2 };
        RS.add(tube);
        const fl = c === 0 ? { x1: s.cartridge === 'hi' ? far - flT : far, x2: s.cartridge === 'hi' ? far : far + flT, y1: ax - bossR, y2: ax + bossR } : { y1: s.cartridge === 'hi' ? far - flT : far, y2: s.cartridge === 'hi' ? far : far + flT, x1: ax - bossR, x2: ax + bossR };
        RS.add(fl); s.tubeFl = fl;
        if (cup) {
          // Отверстие со стороны шестерни меньше посадки наружного кольца.
          const r = cup.dStop * k / 2, hi = s.cartridge === 'hi';
          bores.push({ c, x1: hi ? t1 - Dl * 2 : seat, x2: hi ? seat : t2 + Dl * 2, y1: ax - r, y2: ax + r, r });
          bores.push({ c, x1: hi ? seat : t1 - 0.01, x2: hi ? t2 + 0.01 : seat, y1: ax - D, y2: ax + D });
        } else bores.push(c === 0 ? { c, x1: t1 - Dl * 2, x2: t2 + 0.01, y1: ax - D, y2: ax + D } : { c, y1: t1 - Dl * 2, y2: t2 + 0.01, x1: ax - D, x2: ax + D });
        const outerQ = s.cartridge === 'hi' ? qs.reduce((a, b) => a.hi > b.hi ? a : b) : qs.reduce((a, b) => a.lo < b.lo ? a : b);
        covers.push({ s, q: outerQ.q.p, face: far, dir: s.cartridge === 'hi' ? 1 : -1, D, bossR, ext });
        s.tube = tube;
        return;
      }
      s.inner.forEach(q => {
        const outerSide = (q.lo + q.hi) / 2 < ((s.wlo + s.whi) / 2) ? -1 : 1;
        const face = outerSide < 0 ? q.lo - coverDepth : q.hi + coverDepth;
        const wallIn = outerSide < 0 ? s.wlo : s.whi;
        pend.push({ s, q, c, ax, D, bossR, outerSide, face, wallIn });
      });
    });
    // торцы соседних приливов на одной стенке — в одной плоскости (обрабатываются за один проход, и крышка
    // одного вала не упирается в выступающий прилив соседнего); недостающее расстояние до подшипника
    // выбирает удлинённый центрирующий поясок крышки (ext)
    pend.forEach(a => { a.face0 = a.face; });
    // крышка не должна садиться ниже соседней, более высокой стенки (уступ полости): торец прилива — не ниже её
    pend.forEach(a => cavs.forEach(cv => {
      const lo = (a.c === 0 ? cv.y1 : cv.x1) - Dl, hi = (a.c === 0 ? cv.y2 : cv.x2) + Dl;
      if (hi <= a.ax - a.bossR || lo >= a.ax + a.bossR) return;
      const ext = a.outerSide > 0 ? (a.c === 0 ? cv.x2 : cv.y2) + Dl : (a.c === 0 ? cv.x1 : cv.y1) - Dl;
      if (a.outerSide > 0 ? ext > a.face : ext < a.face) a.face = ext;
    }));
    for (let it = 0; it < 3; it++) pend.forEach(a => pend.forEach(b => {
      if (a === b || a.c !== b.c || a.outerSide !== b.outerSide || Math.abs(a.wallIn - b.wallIn) > 40 * k) return;
      if (Math.abs(a.ax - b.ax) > a.bossR + b.bossR + 4 * k) return;
      const f = a.outerSide < 0 ? Math.min(a.face, b.face) : Math.max(a.face, b.face);
      a.face = f; b.face = f;
    }));
    pend.forEach(({ s, q, c, ax, D, bossR, outerSide, face, face0, wallIn }) => {
      const t1 = Math.min(face, wallIn), t2 = Math.max(face, wallIn);
      const bossRect = c === 0 ? { x1: t1, x2: t2, y1: ax - bossR, y2: ax + bossR } : { y1: t1, y2: t2, x1: ax - bossR, x2: ax + bossR };
      // Длинная внутренняя опора верхнего подшипника: вблизи венца
      // оставляем только стенку расточки, а под резьбу крышки — широкий пояс.
      const shoulder = R.task === 1 && c === 1 && outerSide > 0 && t2 - t1 > (3.25 * dks + 2 * del) * k
        ? { y: t2 - 3.25 * dks * k, r: D + Dl } : null;
      if (shoulder) {
        RS.add({ ...bossRect, y1: shoulder.y });
        RS.add({ x1: ax - shoulder.r, x2: ax + shoulder.r, y1: t1, y2: shoulder.y });
        // На малом межосевом расстоянии оставляем выборку под венец
        // со стороны соседнего вала, сохраняя сплошную посадку подшипника.
        const cone = wheelsIn.find(w => w.kind === 'bevel' && w.bb.x1 > ax + D && w.bb.x1 < ax + shoulder.r + k);
        if (cone) {
          const x = Math.max(ax + D + 1.5 * k, cone.bb.x1 - k);
          if (x < ax + shoulder.r) {
            shoulder.relief = { x1: x, x2: ax + shoulder.r + k, y1: t1, y2: Math.min(shoulder.y, cone.bb.y2 + k) };
            RS.sub(shoulder.relief);
          }
        }
      } else RS.add(bossRect);
      bosses.push({ s, rect: bossRect, ax, c, D, bossR, wallIn, face, shoulder });
      bores.push(c === 0 ? { c, x1: t1 - 1, x2: t2 + 1, y1: ax - D, y2: ax + D } : { c, y1: t1 - 1, y2: t2 + 1, x1: ax - D, x2: ax + D });
      covers.push({ s, q: q.q.p, face, dir: outerSide, D, bossR, ext: Math.abs(face - face0) / k });
    });
    bores.forEach(b => RS.sub(b));
    if (opt.geo) {
      const { hatch, bolts, holes, ys, tf, screws } = opt.geo;
      if (hatch) {
        const { x1, x2, z1, z2, y } = hatch;
        if (z1 <= 0 && z2 >= 0) {
          RS.add({ x1: (x1 - 12) * k, x2: (x2 + 12) * k, y1: y * k - Dl, y2: (y + 5) * k });
          RS.sub({ x1: x1 * k, x2: x2 * k, y1: y * k - Dl, y2: (y + 5) * k });
        } else if (z1 > 0) sh.rect((x1 - 12) * k, y * k, (x2 + 12) * k, (y + 5) * k);
      }
      // Стяжной болт в плоскости разреза. Ствол и гайка остаются без штриховки.
      if (bolts) for (const [x, z] of holes) {
        if (Math.abs(z) > 0.1) continue;
        const { d, L, hex: [s, h, m] } = bolts, u = ys + tf, v = ys - tf, t = d / 4;
        const P = (dx, y) => [(x + dx) * k, y * k];
        const r = s / Math.sqrt(3);
        const hex = (y, H) => {
          sh.rect(...P(-r, y), ...P(r, y + H));
          for (const sg of [-1, 1]) sh.line(...P(sg * r / 2, y), ...P(sg * r / 2, y + H), 2);
        };
        RS.sub({ x1: (x - d / 2) * k, x2: (x + d / 2) * k, y1: v * k, y2: u * k });
        const head = sh.p.length;
        hex(u, h);
        mark(sh, head, {kind:'boltSet', d, L});
        const washer = sh.p.length;
        sh.rect(...P(-0.875 * d, v - t), ...P(0.875 * d, v));
        mark(sh, washer, {kind:'washer', d});
        const nut = sh.p.length;
        hex(v - t - m, m);
        mark(sh, nut, {kind:'nut', d});
        const stem = sh.p.length;
        sh.rect(...P(-d / 2, u - L), ...P(d / 2, v - t - m));
        mark(sh, stem, {kind:'boltSet', d, L});
        sh.line(...P(0, u - L - 4), ...P(0, u + h + 4), 3);
        items.push({ kind: 'boltSet', d, L, pt: P(0, u + h / 2) });
      }
      // В плоскости разреза стержни винтов занимают место материала прилива.
      // У винтов за плоскостью видны только выступающие головки.
      covers.forEach((cv, i) => {
        const { g, out } = opt.geo.covers[i], { D, Df, n, phi, tf } = g;
        cv.geom = g;
        cv.heads = [];
        for (let j = 0; j < n; j++) {
          const a = (phi ?? Math.PI / n) + 2 * Math.PI * j / n, rb = (D + Df) / 4;
          const z = rb * (cv.s.horiz ? Math.sin(a) : Math.cos(a));
          if (z < -0.01) continue;
          const r = rb * (cv.s.horiz ? Math.cos(a) : -out[1] * Math.sin(a));
          cv.heads.push({ r, section: z < 0.01 });
          if (z >= 0.01) continue;
          const u = cv.face, v = u - cv.dir * (screws.L - tf) * k;
          const p = cv.s.o[cv.s.horiz ? 1 : 0] + r * k, h = screws.d * k / 2;
          RS.sub(cv.s.horiz
            ? { x1: Math.min(u, v), x2: Math.max(u, v), y1: p - h, y2: p + h }
            : { y1: Math.min(u, v), y2: Math.max(u, v), x1: p - h, x2: p + h });
        }
      });
    }
    const hs = RS.solve(), housingStart = sh.p.length;
    // штриховка корпуса
    const hatchOf = (st) => ({ ang: st.ang, step: st.step });
    const hK = { ang: 45, step: 4 };
    if (opt.model) {
      // корпус — сечение 3D-модели (основание и крышка — разные детали: штриховка в разные стороны)
      const sc = L => L.map(lp => lp.map(([x, y]) => [x * k, y * k]));
      const b = sc(opt.model.base), c = sc(opt.model.cover);
      if (b.length) sh.hatch(b, hK);
      if (c.length) sh.hatch(c, { ang: 135, step: 4 });
      b.forEach(lp => sh.poly(lp, 1));
      mark(sh, housingStart, 'housing');
      const lidStart = sh.p.length;
      c.forEach(lp => sh.poly(lp, 1));
      mark(sh, lidStart, 'lid');
    } else if (opt.split === undefined) hs.rects.forEach(r => sh.hatch([[[r.x1, r.y1], [r.x2, r.y1], [r.x2, r.y2], [r.x1, r.y2]]], hK));
    else {
      // корпус и крышка корпуса — разные детали: штриховка в разные стороны, линия разъёма
      const ysp = opt.split;
      hs.rects.forEach(r => {
        if (r.y1 < ysp - 0.01) sh.hatch([[[r.x1, r.y1], [r.x2, r.y1], [r.x2, Math.min(r.y2, ysp)], [r.x1, Math.min(r.y2, ysp)]]], hK);
        if (r.y2 > ysp + 0.01) sh.hatch([[[r.x1, Math.max(r.y1, ysp)], [r.x2, Math.max(r.y1, ysp)], [r.x2, r.y2], [r.x1, r.y2]]], { ang: 135, step: 4 });
        if (r.y1 < ysp - 0.01 && r.y2 > ysp + 0.01) sh.line(r.x1, ysp, r.x2, ysp, 1);
      });
    }
    let housingBox;
    if (opt.model) {
      const all = opt.model.base.concat(opt.model.cover).flat();
      housingBox = { x1: Math.min(...all.map(p => p[0])) * k, y1: Math.min(...all.map(p => p[1])) * k, x2: Math.max(...all.map(p => p[0])) * k, y2: Math.max(...all.map(p => p[1])) * k };
      const pb = innerPoint(opt.model.base), pc = innerPoint(opt.model.cover);
      if (pb) items.push({ kind: 'housing', pt: [pb[0] * k, pb[1] * k] });
      if (pc) items.push({ kind: 'lid', pt: [pc[0] * k, pc[1] * k] });
    } else {
      hs.edges.forEach(e => sh.line(e[0], e[1], e[2], e[3], 1));
      mark(sh, housingStart, opt.split === undefined ? 'housing' : { kind:'split', y:opt.split });
      housingBox = (() => { let b = null; hs.rects.forEach(r => { b = union(b, r); }); return b; })();
      if (opt.split !== undefined) {
        // основание и крышка корпуса — по разные стороны плоскости разъёма
        const lo = hs.rects.filter(q => q.y2 <= opt.split + 0.01 && (q.x2 - q.x1) > 4 && (q.y2 - q.y1) > 4), hi = hs.rects.filter(q => q.y1 >= opt.split - 0.01 && (q.x2 - q.x1) > 4 && (q.y2 - q.y1) > 4);
        const big = arr => arr.reduce((a, q) => !a || (q.x2 - q.x1) * (q.y2 - q.y1) > (a.x2 - a.x1) * (a.y2 - a.y1) ? q : a, null);
        const rb = big(lo) || hs.rects[0], rc = big(hi);
        items.push({ kind: 'housing', pt: [(rb.x1 + rb.x2) / 2, (rb.y1 + rb.y2) / 2] });
        if (rc) items.push({ kind: 'lid', pt: [(rc.x1 + rc.x2) / 2, (rc.y1 + rc.y2) / 2] });
      } else items.push({ kind: 'housing', pt: (() => { const r = hs.rects.find(q => (q.x2 - q.x1) > 6 && (q.y2 - q.y1) > 4) || hs.rects[0]; return [(r.x1 + r.x2) / 2, (r.y1 + r.y2) / 2]; })() });
    }
    // ---------- фланец основания (видимый контур под плоскостью разъёма) и болты
    const K2 = (H.K2 || 34) * k, K = (H.K || 24) * k;
    const flg = { x1: housingBox.x1 - K * 0.15, y1: housingBox.y1 - K * 0.15, x2: housingBox.x2 + K * 0.15, y2: housingBox.y2 + K * 0.15 };
    void K2;
    // ---------- валы
    const hatchSeq = [{ ang: 135, step: 2.5 }, { ang: 45, step: 2 }, { ang: 135, step: 3 }, { ang: 45, step: 3.5 }, { ang: 135, step: 1.8 }];
    let hs_i = 0;
    inPlane.forEach(s => {
      const P = s.P, shaftStart = sh.p.length;
      // контур вала (не рассекается)
      for (const sg of [1, -1]) s.segs.forEach(g => {
        if (g.gear && g.gear.kind === 'bevel') return;
        const p1 = P(g.x0 + g.cL, sg * g.r), p2 = P(g.x1 - g.cR, sg * g.r); sh.line(p1[0], p1[1], p2[0], p2[1], 1);
        if (g.cL) { const a = P(g.x0, sg * (g.r - g.cL)); sh.line(a[0], a[1], p1[0], p1[1], 1); }
        if (g.cR) { const a = P(g.x1, sg * (g.r - g.cR)); sh.line(p2[0], p2[1], a[0], a[1], 1); }
      });
      s.segs.forEach((g, i) => {
        const pv = s.segs[i - 1];
        if (g.gear && g.gear.kind === 'bevel') {
          const gg = g.gear, dl = gg.delta * D2R, Re = gg.d / 2 / Math.sin(dl), Rae = gg.da / 2, Rai = Rae * (Re - gg.b) / Re;
          for (const sgn of [1, -1]) { const a = P(g.x0, sgn * Rai), b = P(g.x1, sgn * Rae); sh.line(a[0], a[1], b[0], b[1], 1); }
          const a = P(g.x0, -Rai), b = P(g.x0, Rai); sh.line(a[0], a[1], b[0], b[1], 1);
          const c = P(g.x1, -Rae), d = P(g.x1, Rae); sh.line(c[0], c[1], d[0], d[1], 1);
          return;
        }
        const rl = pv && !(pv.gear && pv.gear.kind === 'bevel') ? Math.max(pv.r - (pv.cR || 0), g.r - g.cL) : g.r - g.cL;
        const a = P(g.x0, -rl), b = P(g.x0, rl); sh.line(a[0], a[1], b[0], b[1], 1);
        if (g.gear) { for (const sgn of [1, -1]) { const p1 = P(g.x0 - 2, sgn * g.gear.d / 2), p2 = P(g.x1 + 2, sgn * g.gear.d / 2); sh.line(p1[0], p1[1], p2[0], p2[1], 3); if (g.gear.kind === 'worm') { const q1 = P(g.x0 + 2, sgn * g.gear.df / 2), q2 = P(g.x1 - 2, sgn * g.gear.df / 2); sh.line(q1[0], q1[1], q2[0], q2[1], 2); } } }
      });
      const last = s.segs[s.segs.length - 1], L = last.x1;
      { const a = P(L, -(last.r - last.cR)), b = P(L, last.r - last.cR); sh.line(a[0], a[1], b[0], b[1], 1); }
      {
        let lo = 0, hi = L;
        // Линия оси продолжается до наружной поверхности глухой крышки,
        // даже если торец вала находится глубоко внутри коробки.
        if (opt.geo) covers.filter(q => q.s === s).forEach(q => {
          const c = s.horiz ? 0 : 1, end = ((q.face - s.o[c]) / k + q.dir * q.geom.tf) / s.d[c];
          lo = Math.min(lo, end); hi = Math.max(hi, end);
        });
        sh.line(...P(lo - 6, 0), ...P(hi + 6, 0), 3);
      }
      items.push({ kind: 'shaft', s, pt: P(s.segs.reduce((a, g) => (g.role === 'free' || g.role === 'collar') && g.l > a.l ? g : a, s.segs[0]).x0 + 3, s.segs[0].r * 0.4) });
      mark(sh, shaftStart, items.at(-1));
      // подшипники, втулки
      s.places.forEach(pl => {
        const d = pl.seg.r, b = s.b || { D: 2 * d + 30, kind: 'ball' };
        const Dh = b.D / 2, W = pl.b - pl.a;
        const bearingStart = sh.p.length;
        drawBearing(sh, P, pl.a, pl.b, d, Dh, b.kind, pl.left, k);
        mark(sh, bearingStart, { kind:'bearing', s });
        items.push({ kind: 'bearing', s, pt: P((pl.a + pl.b) / 2, (d + Dh) / 2 + (Dh - d) * 0.32) });
        if (pl.sleeve) {
          const sleeveStart = sh.p.length;
          const t = Math.max(3, (Dh - d) * 0.32);
          const [a, b] = pl.sleeve;
          const ring = [P(a, d), P(b, d), P(b, d + t), P(a, d + t)];
          const ring2 = [P(a, -d), P(b, -d), P(b, -d - t), P(a, -d - t)];
          sh.poly(ring, 1); sh.poly(ring2, 1);
          sh.hatch([ring, ring2], { ang: 45, step: 1.5 });
          // Сохраняем размеры до проецирования. У каждой втулки своя
          // посадка на вал и длина от внутреннего кольца подшипника.
          const shaft = { val_shesternya: 'I', val_II: 'II', val_III: 'III' }[s.pd.id];
          const name = R.task === 1 ? 'Втулка распорная вала ' + shaft : 'Втулка распорная';
          mark(sh, sleeveStart, { kind: 'sleeve', name });
          items.push({ kind: 'sleeve', name, s, shaft, a, b, d: 2 * d, D: 2 * (d + t),
            pt: [(ring[0][0] + ring[2][0]) / 2, (ring[0][1] + ring[2][1]) / 2] });
        }
        void W;
      });
      if (s.cartridge && s.horiz && R.task === 1) for (const q of R.inputRings || []) {
        const start = sh.p.length, ri = q.d / 2, ro = q.D / 2, rm = (ri + ro) / 2;
        for (const sign of [-1, 1]) {
          const p = [[q.x0, ri], [q.x1, ri], [q.x1, ro], [q.x0, ro]].map(([x, r]) => P(x, sign * r));
          sh.poly(p, 1);
          if (q.kind === 'inputWasher') sh.hatch([p], { ang: 135, step: 1.4 });
        }
        // Дно двух пазов для ключа в плоскости продольного разреза.
        if (q.slot) for (const sign of [-1, 1]) sh.line(...P(q.x0, sign * (ro - q.depth)), ...P(q.x1, sign * (ro - q.depth)), 1);
        items.push({ kind: q.kind, name: q.name, s, pt: P((q.x0 + q.x1) / 2, rm) });
        mark(sh, start, { kind: q.kind, name: q.name });
      }
      // шпонки в ступицах (видны в разрезе ступицы)
      s.segs.forEach(g => {
        if (!g.key || g.role !== 'hub') return;
        const start = sh.p.length;
        const xc = (g.x0 + g.x1) / 2, kd = g.key;
        const pts = [P(xc - kd.l / 2, g.r - kd.t1 * 0 ), P(xc + kd.l / 2, g.r), P(xc + kd.l / 2, g.r + kd.h - kd.t1), P(xc - kd.l / 2, g.r + kd.h - kd.t1)];
        sh.poly(pts, 1);
        mark(sh, start, { kind:'key', kd });
        items.push({ kind: 'key', s, kd, pt: [(pts[0][0] + pts[2][0]) / 2, (pts[0][1] + pts[2][1]) / 2] });
      });
      // шпонка на выходном конце (под муфту) — вид на шпонку в пазу; под звёздочкой — в её разрезе
      const sprOn = (A.sprockets || []).some(q => { const w = [0, 1, 2].map(i => q.pos[i] - s.pos[i]), al = dot(w, s.ax); return Math.hypot(w[0] - al * s.ax[0], w[1] - al * s.ax[1], w[2] - al * s.ax[2]) < 1; });
      s.segs.forEach(g => {
        if (!g.key || g.role !== 'out' || sprOn) return;
        const start = sh.p.length;
        const kd = g.key, xc = (g.x0 + g.x1) / 2, a = xc - kd.l / 2, b = xc + kd.l / 2, rr = kd.b / 2, ang = Math.atan2(s.d[1], s.d[0]) / D2R;
        const p1 = s.P(a + rr, rr), p2 = s.P(b - rr, rr), p3 = s.P(a + rr, -rr), p4 = s.P(b - rr, -rr), cb = s.P(b - rr, 0), ca = s.P(a + rr, 0);
        sh.line(p1[0], p1[1], p2[0], p2[1], 1).line(p3[0], p3[1], p4[0], p4[1], 1);
        sh.arc(cb[0], cb[1], rr * k, ang - 90, ang + 90, 1); sh.arc(ca[0], ca[1], rr * k, ang + 90, ang + 270, 1);
        items.push({ kind: 'key', s, kd, pt: s.P(xc, 0) });
        mark(sh, start, items.at(-1));
      });
      void hatchOf;
    });
    // ---------- звёздочка на выходном конце (разрез): ступица, диск, зубья до De; шпонка в ступице
    (A.sprockets || []).filter(q => Math.abs(dot(q.ax, N)) < 0.1).forEach(q => {
      const start = sh.p.length;
      const g = q.g, o = prj(q.pos), d = [dot(q.ax, U), dot(q.ax, V)], n2 = [-d[1], d[0]];
      const Pq = (x, r) => [o[0] + (x * d[0] + r * n2[0]) * k, o[1] + (x * d[1] + r * n2[1]) * k];
      const hl = (g.lst || g.b) / 2, hb = g.b / 2, rb = g.dbore / 2, rs = g.dst / 2, rf = g.dd / 2 - (g.d1 || 10) / 2, re = (g.De || g.dd) / 2;
      [1, -1].forEach(sg => {
        const prof = [Pq(-hl, sg * rb), Pq(hl, sg * rb), Pq(hl, sg * rs), Pq(hb, sg * rs), Pq(hb, sg * rf), Pq(-hb, sg * rf), Pq(-hb, sg * rs), Pq(-hl, sg * rs)];
        sh.poly(prof, 1); sh.hatch([prof], { ang: sg > 0 ? 45 : 45, step: 2.2 });
        sh.poly([Pq(-hb, sg * rf), Pq(-hb * 0.8, sg * re), Pq(hb * 0.8, sg * re), Pq(hb, sg * rf)], 1, false);
        const a = Pq(-hb - 3, sg * g.dd / 2), b = Pq(hb + 3, sg * g.dd / 2); sh.line(a[0], a[1], b[0], b[1], 3);
      });
      mark(sh, start, 'sprocket');
      if (g.key) {
        const keyStart = sh.p.length, kd = g.key;
        const pts = [Pq(-kd.l / 2, rb), Pq(kd.l / 2, rb), Pq(kd.l / 2, rb + kd.h - kd.t1), Pq(-kd.l / 2, rb + kd.h - kd.t1)];
        sh.poly(pts, 1);
        mark(sh, keyStart, { kind:'key', kd });
        items.push({ kind: 'key', kd, pt: Pq(0, rb + (kd.h - kd.t1) / 2) });
      }
      items.push({ kind: 'sprocket', pt: Pq(0, (rs + rf) / 2) });
    });
    // ---------- колёса в разрезе
    wheelsIn.forEach(w => {
      const start = sh.p.length;
      const pr = w.prof, hset = hatchSeq[hs_i++ % hatchSeq.length];
      const up = pr.pieces.map(pc => pc.map(([x, y]) => w.P(x, y)));
      const lowPc = pr.pieces.map(pc => pc.map(([x, y]) => [x, y === pr.rb + pr.kb ? pr.rb : (Math.abs(y - (pr.rb + pr.kb + (pr.cb || 0))) < 1e-9 ? pr.rb + (pr.cb || 0) : y)]));
      const lo = lowPc.map(pc => pc.map(([x, y]) => w.P(x, -y)));
      up.concat(lo).forEach(pc => sh.poly(pc, 1));
      sh.hatch(up.concat(lo), hset);
      mark(sh, start, { kind:'wheel', w });
      // делительная линия
      if (w.kind !== 'bevel') for (const sg of [1, -1]) { const a = w.P(-pr.hb - 2, sg * pr.pitchR), b = w.P(pr.hb + 2, sg * pr.pitchR); sh.line(a[0], a[1], b[0], b[1], 3); }
      items.push({ kind: 'wheel', w, pt: (() => { const pc = up[up.length - 1]; const cx = pc.reduce((a, p) => a + p[0], 0) / pc.length, cy = pc.reduce((a, p) => a + p[1], 0) / pc.length; return [cx, cy]; })() });
    });
    // колёса и валы, перпендикулярные плоскости
    wheelsEnd.forEach(w => {
      const start = sh.p.length;
      const c = prj(w.pos), g = w.g;
      const ra = (g.daM || g.da) / 2 * k;
      sh.circle(c[0], c[1], (g.da || g.dae) / 2 * k, 1);
      if (g.daM) sh.circle(c[0], c[1], ra, 2);
      sh.circle(c[0], c[1], g.d / 2 * k, 3);
      sh.circle(c[0], c[1], g.dst / 2 * k, 1);
      mark(sh, start, { kind:'wheel', w });
      items.push({ kind: 'wheel', w, pt: [c[0] + (g.d / 2 + g.dst / 2) / 2 * k * 0.7, c[1] + (g.d / 2 + g.dst / 2) / 2 * k * 0.7] });
    });
    endOn.forEach(s => {
      const start = sh.p.length;
      const c = prj(s.pos);
      const hub = s.segs.find(g => g.gear) || s.segs.find(g => g.role === 'hub') || s.segs[0];
      const r = (hub.gear ? hub.gear.da / 2 : hub.r) * k;
      sh.circle(c[0], c[1], r, 1);
      if (hub.gear) { sh.circle(c[0], c[1], hub.gear.d / 2 * k, 3); sh.circle(c[0], c[1], hub.gear.df / 2 * k, 2); sh.hatch([circlePts(c, hub.gear.df / 2 * k)], { ang: 45, step: 2 }); }
      else sh.hatch([circlePts(c, r)], { ang: 45, step: 2 });
      mark(sh, start, { kind:'shaft', s });
      items.push({ kind: 'shaft', s, pt: [c[0] + r * 0.3, c[1] + r * 0.3] });
      sh.line(c[0] - r - 5, c[1], c[0] + r + 5, c[1], 3).line(c[0], c[1] - r - 5, c[0], c[1] + r + 5, 3);
    });
    // ---------- крышки подшипников: соседние крышки на одной стенке срезаются по линии между осями
    covers.forEach(cv => {
      cv.lim = [Infinity, Infinity];
      covers.forEach(o => {
        if (o === cv || o.s.horiz !== cv.s.horiz || o.dir !== cv.dir || Math.abs(o.face - cv.face) > 40 * k) return;
        const dlt = (o.s.o[0] - cv.s.o[0]) * cv.s.n2[0] + (o.s.o[1] - cv.s.o[1]) * cv.s.n2[1];
        const half = Math.abs(dlt) / 2 / k - 0.5;
        if (dlt > 0) cv.lim[0] = Math.min(cv.lim[0], half); else cv.lim[1] = Math.min(cv.lim[1], half);
      });
    });
    covers.forEach(cv => {
      const s = cv.s, P = s.P, b = s.b || {};
      const sealSeg = s.segs.find(g => g.role === 'seal');
      const outSide = cv.dir;
      const through = !!sealSeg && (() => { const sx = (sealSeg.x0 + sealSeg.x1) / 2; const bx = (cv.q.a + cv.q.b) / 2; return Math.sign(sx - bx) === Math.sign(s.horiz ? outSide * s.d[0] : outSide * s.d[1]); })();
      // координата вдоль оси вала: наружный торец подшипника и торец бобышки
      const bOut = Math.sign(s.horiz ? outSide * s.d[0] : outSide * s.d[1]) > 0 ? cv.q.b : cv.q.a;
      const dirL = Math.sign(s.horiz ? outSide * s.d[0] : outSide * s.d[1]);
      const xFace = bOut + dirL * (coverDepth / k + (cv.ext || 0));
      const Dh = (b.D || 60) / 2, Rk = cv.bossR / k;
      const seal = through ? root.MECH.seal(sealSeg.d) : null;
      const inputSeal = seal && R.task === 1 && s.cartridge && s.horiz;
      const tF = cv.geom ? cv.geom.tf : 9, rIn = inputSeal ? seal.D / 2 : through ? sealSeg.r + 1 : 0;
      if (cv.geom) {
        const { Df, ls } = cv.geom, { d, L, hex: [size, height] } = opt.geo.screws;
        const Q = (x, y) => P(xFace + dirL * x, y);
        const hset = hatchSeq[hs_i++ % hatchSeq.length], body = new RectSet();
        const rc = Dh - Math.max(5, 0.16 * Dh), rf = Df / 2;
        // Сплошное дно глухой крышки, полый поясок до наружного кольца.
        body.add({ x1: 0, x2: tF, y1: -rf, y2: rf })
          .add({ x1: -ls, x2: 0, y1: -Dh, y2: Dh })
          .sub({ x1: -ls, x2: -3, y1: -rc, y2: rc });
        if (seal) {
          const sealStart = sh.p.length;
          body.sub({ x1: -3, x2: tF, y1: -rIn, y2: rIn });
          body.sub({ x1: tF - seal.h, x2: tF, y1: -seal.D / 2, y2: seal.D / 2 });
          for (const sign of [-1, 1]) {
            const a = Q(tF - seal.h, sign * sealSeg.r), b = Q(tF, sign * seal.D / 2);
            sh.rect(...a, ...b).line(...a, ...b, 2).line(a[0], b[1], b[0], a[1], 2);
          }
          items.push({ kind: 'seal', s, pt: Q(tF - seal.h / 2, (sealSeg.r + seal.D / 2) / 2) });
          mark(sh, sealStart, items.at(-1));
        }
        const headStart = sh.p.length;
        for (const { r, section } of cv.heads) {
          const w = size / Math.sqrt(3);
          // Проекция головки заднего ряда может быть частично закрыта валом.
          const hide = through && !section ? sealSeg.r : 0;
          if (Math.abs(r) + w <= hide) continue;
          const lo = hide && r > 0 ? Math.max(r - w, hide) : r - w;
          const hi = hide && r < 0 ? Math.min(r + w, -hide) : r + w;
          sh.rect(...Q(tF, lo), ...Q(tF + height, hi));
          for (const sg of [-1, 1]) {
            const u = r + sg * w / 2;
            if (u > lo + 0.5 && u < hi - 0.5) sh.line(...Q(tF, u), ...Q(tF + height, u), 2);
          }
          if (section) {
            body.sub({ x1: 0, x2: tF, y1: r - d / 2, y2: r + d / 2 });
            sh.line(...Q(tF - L - 3, r), ...Q(tF + height + 3, r), 3);
            for (const sg of [-1, 1]) sh.line(...Q(tF - L, r + sg * 0.37 * d), ...Q(0, r + sg * 0.37 * d), 2);
          }
          if (!items.some(q => q.kind === 'screw')) items.push({ kind: 'screw', s, pt: Q(tF + height / 2, r) });
        }
        mark(sh, headStart, 'screw');
        const shape = body.solve(), coverStart = sh.p.length;
        shape.edges.forEach(([a, b, c, e]) => sh.line(...Q(a, b), ...Q(c, e)));
        shape.rects.forEach(({ x1, x2, y1, y2 }) => sh.hatch([[Q(x1, y1), Q(x2, y1), Q(x2, y2), Q(x1, y2)]], hset));
        mark(sh, coverStart, through ? 'coverT' : 'coverB');
        const shimStart = sh.p.length;
        for (const sign of [-1, 1]) {
          const b = cv.heads.find(q => q.section && q.r * sign > 0);
          if (b) sh.line(...Q(0.8, sign * Dh), ...Q(0.8, b.r - sign * d / 2), 2)
            .line(...Q(0.8, b.r + sign * d / 2), ...Q(0.8, sign * rf), 2);
          else sh.line(...Q(0.8, sign * Dh), ...Q(0.8, sign * rf), 2);
        }
        items.push({ kind: through ? 'coverT' : 'coverB', s, pt: Q(tF / 2, through ? Dh : Dh / 2) });
        items.push({ kind: 'shim', s, pt: Q(0.4, rf - 3) });
        mark(sh, shimStart, 'shim');
        return;
      }
      // фланец
      const fl = [[xFace, rIn], [xFace + dirL * tF, rIn], [xFace + dirL * tF, Rk], [xFace, Rk]];
      // центрирующий поясок до подшипника
      const sp = [[bOut, Math.max(rIn, Dh - 7)], [xFace, Math.max(rIn, Dh - 7)], [xFace, Dh], [bOut, Dh]];
      const parts = [];
      for (const sg of [1, -1]) {
        const lim = cv.lim[sg > 0 ? 0 : 1];
        const flP = fl.map(([x, r]) => P(x, sg * Math.min(r, lim))), spP = sp.map(([x, r]) => P(x, sg * Math.min(r, lim)));
        if (through) {
          // гнездо манжеты в крышке
          const sx2 = xFace + dirL * (inputSeal ? tF : tF - 1), sx1 = sx2 - dirL * seal.h;
          const poc = [[sx1, sealSeg.r], [sx2, sealSeg.r], [sx2, seal.D / 2], [sx1, seal.D / 2]].map(([x, r]) => P(x, sg * r));
          parts.push({ seal: poc });
        }
        parts.push({ fl: flP, sp: spP });
      }
      const hset = hatchSeq[hs_i++ % hatchSeq.length];
      const rings = [], coverStart = sh.p.length;
      parts.forEach(p => { if (p.fl) { sh.poly(p.fl, 1); sh.poly(p.sp, 1); rings.push(p.fl, p.sp); } });
      mark(sh, coverStart, through ? 'coverT' : 'coverB');
      if (through) {
        const sealStart = sh.p.length;
        // фланец крышки с вырезом под манжету: штриховку не наносим в гнезде — рисуем манжету отдельно
        parts.forEach(p => { if (p.seal) { sh.poly(p.seal, 1); sh.line(p.seal[0][0], p.seal[0][1], p.seal[2][0], p.seal[2][1], 2); sh.line(p.seal[1][0], p.seal[1][1], p.seal[3][0], p.seal[3][1], 2); } });
        sh.hatch(rings.concat(parts.filter(p => p.seal).map(p => p.seal)), hset);
        mark(sh, sealStart, { kind:'seal', s });
        items.push({ kind: 'seal', s, pt: (() => { const q = parts.find(p => p.seal).seal; return [(q[0][0] + q[2][0]) / 2, (q[0][1] + q[2][1]) / 2]; })() });
      } else sh.hatch(rings, hset);
      items.push({ kind: through ? 'coverT' : 'coverB', s, pt: (() => { const q = parts.find(p => p.fl).fl; return [(q[1][0] + q[2][0]) / 2 * 0.5 + (q[0][0] + q[3][0]) / 2 * 0.5, (q[1][1] * 0.3 + q[2][1] * 0.7)]; })() });
      // прокладки (набор) между фланцем и корпусом
      const shimStart = sh.p.length;
      for (const sg of [1, -1]) { const a = P(xFace + dirL * 0.8, sg * Dh), b = P(xFace + dirL * 0.8, sg * Math.min(Rk, cv.lim[sg > 0 ? 0 : 1])); sh.line(a[0], a[1], b[0], b[1], 2); }
      items.push({ kind: 'shim', s, pt: P(xFace + dirL * 0.4, (Dh + Rk) / 2 + 2) });
      mark(sh, shimStart, 'shim');
      // винты крепления крышки (два в плоскости разреза)
      const headStart = sh.p.length;
      const rb = (Dh + Rk) / 2 + 1, dsc = dks;
      for (const sg of [1, -1]) {
        if (rb + 0.8 * dsc > cv.lim[sg > 0 ? 0 : 1]) continue;
        const hx = xFace + dirL * tF, hh = 0.7 * dsc, hw = 1.6 * dsc;
        const head = [[hx, sg * (rb - hw / 2)], [hx + dirL * hh, sg * (rb - hw / 2)], [hx + dirL * hh, sg * (rb + hw / 2)], [hx, sg * (rb + hw / 2)]].map(([x, r]) => P(x, r));
        sh.poly(head, 1);
        const sl = 2.2 * dsc;
        for (const e of [-1, 1]) { const a = P(hx, sg * rb + e * dsc / 2), bb = P(hx - dirL * (tF + sl), sg * rb + e * dsc / 2); sh.line(a[0], a[1], bb[0], bb[1], 1); }
        const c1 = P(hx + dirL * (hh + 2), sg * rb), c2 = P(hx - dirL * (tF + sl + 2), sg * rb); sh.line(c1[0], c1[1], c2[0], c2[1], 3);
        if (!items.some(q => q.kind === 'screw' && q.s === s)) items.push({ kind: 'screw', s, pt: [(head[0][0] + head[2][0]) / 2, (head[0][1] + head[2][1]) / 2] });
      }
      mark(sh, headStart, 'screw');
    });
    return { sh, items, cav, cavs, housingBox, flg, inPlane, wheelsIn, covers, bosses, bores, hs, k };
  }
  // точка внутри области (чётно-нечётное правило), подальше от границы — для выноски позиции
  function innerPoint(loops) {
    if (!loops || !loops.length) return null;
    const pts = loops.flat(), x1 = Math.min(...pts.map(p => p[0])), x2 = Math.max(...pts.map(p => p[0])), y1 = Math.min(...pts.map(p => p[1])), y2 = Math.max(...pts.map(p => p[1]));
    const inside = (u, v) => { let c = false; loops.forEach(P => { for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > v) !== (b[1] > v) && u < (b[0] - a[0]) * (v - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } }); return c; };
    const segD = (u, v) => { let m = Infinity; loops.forEach(P => { for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[j], b = P[i], dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy || 1e-9, t = Math.max(0, Math.min(1, ((u - a[0]) * dx + (v - a[1]) * dy) / L2)); m = Math.min(m, Math.hypot(u - a[0] - t * dx, v - a[1] - t * dy)); } }); return m; };
    let best = null, bd = 0;
    for (let i = 1; i < 60; i++) for (let j = 1; j < 60; j++) { const u = x1 + (x2 - x1) * i / 60, v = y1 + (y2 - y1) * j / 60; if (!inside(u, v)) continue; const d = Math.min(segD(u, v), 12); if (d > bd + 0.5) { bd = d; best = [u, v]; } }
    return best;
  }
  function circlePts(c, r) { const p = []; for (let i = 0; i < 48; i++) { const a = i / 48 * 2 * Math.PI; p.push([c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]); } return p; }

  /* подшипник в разрезе (верх и низ), x — вдоль вала от a до b; d, D — радиусы (мм модели) */
  function drawBearing(sh, P, a, b, d, D, kind, left, k) {
    const W = b - a, h = D - d;
    for (const sg of [1, -1]) {
      const R = (x, r) => P(x, sg * r);
      const tIn = h * 0.28, tOut = h * 0.28;
      if (kind === 'taper') {
        const dirW = left ? 1 : -1; // широкий торец наружного кольца — к середине вала при установке «враспор»
        const xw = left ? a : b, xn = left ? b : a;
        const fi = x => x === xw ? 1.25 : 1, fo = x => x === xn ? 1.25 : 0.9;
        const inner = [R(a, d), R(b, d), R(b, d + tIn * fi(b)), R(a, d + tIn * fi(a))];
        const outer = [R(a, D), R(b, D), R(b, D - tOut * fo(b)), R(a, D - tOut * fo(a))];
        sh.poly(inner, 1); sh.poly(outer, 1);
        sh.hatch([inner], { ang: 45, step: 1.2 }); sh.hatch([outer], { ang: 135, step: 1.2 });
        // ролик: прямоугольник, наклонённый на 14° к оси вала
        const rm = (d + tIn + D - tOut) / 2, rr = (h - tIn - tOut) * 0.38;
        const cx = (a + b) / 2, th = 14 * D2R * dirW * -1;
        const ux = Math.cos(th), uy = Math.sin(th), nx = -uy, ny = ux, L2 = W * 0.34;
        const roll = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([p, q]) => R(cx + p * L2 * ux + q * rr * nx, rm + p * L2 * uy + q * rr * ny));
        sh.poly(roll, 1);
      } else {
        const inner = [R(a + 0.6, d), R(b - 0.6, d), R(b - 0.6, d + tIn), R(a + 0.6, d + tIn)];
        const outer = [R(a + 0.6, D - tOut), R(b - 0.6, D - tOut), R(b - 0.6, D), R(a + 0.6, D)];
        sh.poly(inner, 1); sh.poly(outer, 1);
        sh.hatch([inner], { ang: 45, step: 1.2 }); sh.hatch([outer], { ang: 135, step: 1.2 });
        const c = R((a + b) / 2, (d + D) / 2), rb = Math.min(W * 0.36, (h - tIn - tOut) * 0.62) * k;
        sh.circle(c[0], c[1], rb, 1);
        // контур подшипника
        sh.poly([R(a, d), R(b, d), R(b, D), R(a, D)], 1);
      }
    }
  }

  /* ---------------------------------------------------------------- вид сбоку (снаружи) */
  // На задаче 6 соседние крышки имеют лыски, параллельные вертикали.
  // Радиус и расстояние до плоскости среза берём из той же трёхмерной детали.
  function coverFace(v, x, y, g, sign) {
    const radius = g.Df / 2;
    let left = radius, right = radius;
    for (const [angle, d] of g.flats || []) {
      if (Math.cos(angle) * sign < 0) left = Math.min(left, d);
      else right = Math.min(right, d);
    }
    if (v) {
      if (left === radius && right === radius) v.circle(x, y, radius);
      else {
        const a = Math.acos(right / radius) / D2R, b = Math.acos(left / radius) / D2R;
        v.arc(x, y, radius, a, 180 - b).arc(x, y, radius, 180 + b, 360 - a);
        for (const d of [-left, right]) if (Math.abs(d) < radius) {
          const h = Math.sqrt(radius * radius - d * d);
          v.line(x + d, y - h, x + d, y + h);
        }
      }
    }
    return [x - left, x + right];
  }


  function sideView(A, R, S1, view1, side, k, M) {
    const sh = new Sheet('A1', true); sh.frame = { x1: -1e5, y1: -1e5, x2: 1e5, y2: 1e5 };
    const H = R.H || {}, del = (H.del || 8) * k, gap = (H.gap || 10) * k, gB = (H.gapBot || 30) * k;
    const items = [];
    const ih = Math.abs(dot(side.h, view1.u)) > 0.5 ? 0 : 1;           // горизонталь вида = ось главного вида №ih
    const hOf = p => dot(p, side.h) * k, uOf = p => dot(p, side.up) * k;
    // габарит основного корпуса по горизонтали (без стакана)
    const cavs = S1.cavs;
    const hx1 = Math.min(...cavs.map(c => ih === 0 ? c.x1 : c.y1)) - del, hx2 = Math.max(...cavs.map(c => ih === 0 ? c.x2 : c.y2)) + del;
    // валы, параллельные направлению взгляда
    const par = A.shafts.filter(s => Math.abs(dot(s.ax, side.along)) > 0.9).map(s => {
      const wl = A.wheels.filter(w => Math.abs(dot(w.ax, side.along)) > 0.9 && Math.abs(hOf(w.pos) - hOf(s.pos)) < 1);
      const rW = Math.max(0, ...wl.map(w => ((w.g.daM || w.g.da || w.g.dae) / 2) * k), ...s.segs.filter(g => g.gear).map(g => g.r * k));
      const cv = S1.covers.find(c => c.s.pd === s.pd);
      return { s, h: hOf(s.pos), u: uOf(s.pos), rW, bossR: cv ? cv.bossR : (s.b ? s.b.D / 2 * k + 25 * k : 40 * k), D: s.b ? s.b.D / 2 * k : 30 * k };
    });
    const v = new C.View(sh, 0, 0, k);
    if (R.task === 6 && M) for (const p of par) {
      const match = M.extra.find(it => it.axes[0] < -0.9 && Math.abs(hOf(it.pos) - p.h) < 0.01 &&
        M.parts.some(q => q.kind === 'cover' && q.file === it.file));
      if (match) {
        p.cap = M.parts.find(q => q.file === match.file).geom;
        p.sign = Math.sign(dot(match.axes.slice(3), side.h));
      }
    }
    const u0 = 0;
    const rBot = Math.max(...par.map(p => p.rW), ...A.wheels.map(w => ((w.g.daM || w.g.da || w.g.dae) / 2) * k)) + gB;
    const yb = u0 - rBot - del, pF = (H.p || 18) * k, K = (H.K || 24) * k, K1 = (H.K1 || 20) * k + 8 * k;
    const tf = 1.5 * del;
    let env = null, top = null;
    if (M && M.sil) {
      // корпус — вид 3D-модели: контур (объединение проекций основания и крышки), фланцы разъёма и опорная плита
      const L = M.sil.loops.map(lp => lp.map(([x, y]) => [x * k, y * k]));
      if (M.dv) drawHousingEdges(sh, M.dv, k);
      else L.forEach(lp => sh.poly(lp, 1));
      const fr = M.sil.rects.filter(r => /фланцы разъёма/.test(r[4]));
      if (fr.length) {
        let start = Math.min(...fr.map(r => r[0]));
        const end = Math.max(...fr.map(r => r[2]));
        for (const p of par.filter(p => p.cap).sort((a, b) => a.h - b.h)) {
          const [a, b] = coverFace(null, p.h / k, p.u / k, p.cap, p.sign);
          if (a > start) v.line(start, M.us, a, M.us);
          start = Math.max(start, b);
        }
        if (end > start) v.line(start, M.us, end, M.us);
      }
      const pts = L.flat();
      M.bb = { x1: Math.min(...pts.map(p => p[0])), y1: Math.min(...pts.map(p => p[1])), x2: Math.max(...pts.map(p => p[0])), y2: Math.max(...pts.map(p => p[1])) };
      const pc = innerPoint(L.map(lp => lp.filter(p => p[1] > M.us * k + tf + 2 * k)).filter(lp => lp.length > 2));
      items.push({ kind: 'lid', pt: pc || [(M.bb.x1 + M.bb.x2) / 2, (M.bb.y2 + M.us * k) / 2] });
    } else {
      // основание: стенки от дна до разъёма
      sh.poly([[hx1, yb], [hx2, yb], [hx2, u0], [hx1, u0]], 1);
      // лапы (опорный фланец)
      sh.poly([[hx1 - K1, yb], [hx2 + K1, yb], [hx2 + K1, yb + pF], [hx1 - K1, yb + pF]], 1);
      // фланцы разъёма (основание и крышка)
      sh.poly([[hx1 - K, u0 - tf], [hx2 + K, u0 - tf], [hx2 + K, u0 + tf], [hx1 - K, u0 + tf]], 1);
      sh.line(hx1 - K, u0, hx2 + K, u0, 1);
      // крышка корпуса: огибающая окружностей вокруг колёс
      env = x => { let m = 0; par.forEach(p => { const R0 = Math.max(p.rW + gap + del, p.bossR + 4 * k); const dx = x - p.h; if (Math.abs(dx) < R0) m = Math.max(m, Math.sqrt(R0 * R0 - dx * dx)); }); return Math.max(m, tf + 18 * k); };
      top = [];
      const n = 80;
      for (let i = 0; i <= n; i++) { const x = hx1 + (hx2 - hx1) * i / n; top.push([x, u0 + env(x)]); }
      sh.poly([[hx1, u0 + tf]].concat(top).concat([[hx2, u0 + tf]]), 1, false);
      items.push({ kind: 'lid', pt: [(hx1 + hx2) / 2, u0 + env((hx1 + hx2) / 2) * 0.6] });
    }
    mark(sh, 0, { kind:'split', y:(M?.us || 0) * k });
    // смотровой люк, ручка-отдушина и пробка — по 3D-модели (accessories)
    // бобышки и крышки подшипников, винты
    const N = [side.h[1] * side.up[2] - side.h[2] * side.up[1], side.h[2] * side.up[0] - side.h[0] * side.up[2], side.h[0] * side.up[1] - side.h[1] * side.up[0]];
    par.forEach(p => {
      const coverStart = sh.p.length;
      if (p.cap) coverFace(v, p.h / k, p.u / k, p.cap, p.sign);
      else sh.circle(p.h, p.u, p.bossR + 3 * k, 1);
      if (!M || !M.dv) sh.circle(p.h, p.u, p.bossR, 1);
      const fromEnd = dot(p.s.ax, N) > 0 ? p.s.segs.at(-1) : p.s.segs[0];
      mark(sh, coverStart, fromEnd.role === 'out' ? 'coverT' : 'coverB');
      if (fromEnd.role === 'out') {
        sh.circle(p.h, p.u, fromEnd.r * k, 1);
        mark(sh, sh.p.length - 1, { kind:'shaft', s:p.s });
        const sprocket = A.sprockets.find(q => Math.abs(hOf(q.pos) - p.h) < 0.5);
        if (sprocket) {
          sh.circle(p.h, p.u, sprocket.g.De * k / 2, 1);
          mark(sh, sh.p.length - 1, 'sprocket');
          sh.circle(p.h, p.u, sprocket.g.dd * k / 2, 3);
        }
      }
      const rb = p.cap ? (p.cap.D + p.cap.Df) / 4 * k : (p.D + p.bossR) / 2 + k;
      const ns = p.cap ? p.cap.n : p.D > 50 * k ? 6 : 4;
      const phi = p.cap ? p.cap.phi ?? Math.PI / ns : 45 * D2R;
      const headStart = sh.p.length;
      for (let i = 0; i < ns; i++) {
        const a = phi + i * 2 * Math.PI / ns;
        hexagon(sh, p.h + rb * Math.cos(a), p.u + rb * Math.sin(a), 0.85 * (p.cap?.dks || H.dks || 8) * k);
      }
      sh.circle(p.h, p.u, rb, 3);
      mark(sh, headStart, 'screw');
      sh.line(p.h - p.bossR - 6 * k, p.u, p.h + p.bossR + 6 * k, p.u, 3).line(p.h, p.u - p.bossR - 6 * k, p.h, p.u + p.bossR + 6 * k, 3);
      // стяжные болты у подшипников (вид сбоку: головка над фланцем крышки, гайка под фланцем основания)
      const d2 = (H.d2 || 12) * k;
      if (!(M && M.sil)) for (const sg of [-1, 1]) {
        const bx = p.h + sg * (p.bossR + 1.2 * d2);
        if (bx < hx1 - K + d2 || bx > hx2 + K - d2) continue;
        const hw = 0.9 * d2;
        sh.poly([[bx - hw, u0 + tf], [bx + hw, u0 + tf], [bx + hw, u0 + tf + 0.7 * d2], [bx - hw, u0 + tf + 0.7 * d2]], 1);
        sh.poly([[bx - hw, u0 - tf], [bx + hw, u0 - tf], [bx + hw, u0 - tf - 0.8 * d2], [bx - hw, u0 - tf - 0.8 * d2]], 1);
        sh.line(bx, u0 + tf + 0.7 * d2 + 2, bx, u0 - tf - 0.8 * d2 - 2, 3);
        if (!items.some(q => q.kind === 'bolt2')) items.push({ kind: 'bolt2', pt: [bx, u0 + tf + 0.35 * d2] });
      }
    });
    if (M && M.sil) {
      extraFasteners(sh, k, M, side.h, side.up, items, {});
      const X = p => dot(p, side.h) * k, Y = p => dot(p, side.up) * k;
      // фундаментные отверстия (невидимые) в лапах
      const start = sh.p.length;
      (M.feet.holes || []).forEach(p => { const x = X(p), d1 = M.feet.d * k, y0 = Y(p), y1 = y0 + (M.zFoot - M.feet.bottom) * k; sh.line(x - d1 / 2, y0, x - d1 / 2, y1, 4).line(x + d1 / 2, y0, x + d1 / 2, y1, 4).line(x, y0 - 3, x, y1 + 3, 3); });
      mark(sh, start, 'housing');
    } else for (const x of [hx1 - K1 / 2, hx2 + K1 / 2]) { const d1 = (H.d1 || 16) * k; sh.line(x - d1 / 2, yb, x - d1 / 2, yb + pF, 4).line(x + d1 / 2, yb, x + d1 / 2, yb + pF, 4).line(x, yb - 3, x, yb + pF + 3, 3); }
    if (!(M && M.sil)) items.push({ kind: 'bolt3', pt: [(hx1 + hx2) / 2, u0 + tf * 0.5] });
    // вал-шестерня в стакане, перпендикулярный направлению взгляда (задание 1): контур стакана
    const perp = S1.inPlane.filter(s => s.cartridge && Math.abs(dot(s.ax, side.h)) > 0.9);
    perp.forEach(s => {
      const t = s.tube; const x1 = ih === 0 ? t.x1 : t.y1, x2 = ih === 0 ? t.x2 : t.y2, hh = (ih === 0 ? (t.y2 - t.y1) : (t.x2 - t.x1)) / 2;
      const xa = Math.max(x1, hx2), xb2 = x2;
      sh.poly([[xa, u0 - hh], [xb2, u0 - hh], [xb2, u0 + hh], [xa, u0 + hh]], 1);
      sh.line(xa - 4, u0, xb2 + 30 * k, u0, 3);
    });
    // размеры: высота оси, габаритная высота, ширина по лапам
    if (M && M.sil) {
      const b = M.bb, yF = M.feet.bottom * k, xr = b.x2;
      const fh = (M.feet.holes || []).map(p => dot(p, side.h) * k).sort((a, c) => a - c);
      sh.dimV(xr, yF, par.length ? par[par.length - 1].h : xr, M.us * k, xr + 12, nf(M.us - M.feet.bottom, 0));
      sh.dimV(xr, yF, (b.x1 + b.x2) / 2, b.y2, xr + 22, nf((b.y2 - yF) / k, 0) + '*');
      sh.dimH(b.x1, yF, b.x2, yF, yF - 12, nf((b.x2 - b.x1) / k, 0) + '*');
      if (fh.length >= 2 && fh[fh.length - 1] - fh[0] > 1) sh.dimH(fh[0], yF, fh[fh.length - 1], yF, yF - 20, nf((fh[fh.length - 1] - fh[0]) / k, 0));
    } else {
      const yTop = u0 + Math.max(...top.map(p => p[1] - u0));
      const xr = hx2 + K1;
      sh.dimV(xr, yb, par.length ? par[par.length - 1].h : hx2, u0, xr + 12, nf((u0 - yb) / k, 0));
      sh.dimV(xr, yb, (hx1 + hx2) / 2, yTop, xr + 22, nf((yTop - yb) / k, 0) + '*');
      sh.dimH(hx1 - K1, yb, hx2 + K1, yb, yb - 12, nf((hx2 - hx1 + 2 * K1) / k, 0) + '*');
      sh.dimH(hx1 - K1 / 2, yb, hx2 + K1 / 2, yb, yb - 20, nf((hx2 - hx1 + K1) / k, 0));
    }
    return { sh, items };
  }
  /* навесные элементы корпуса по 3D-модели (M3D.housing3d().fasteners):
     крышка люка с ручкой-отдушиной, сливная пробка. Вид: лист x = (p·U)·k, y = (p·V)·k, наблюдатель — со стороны U×V.
     cut — положение секущей плоскости вдоль U×V (на разрезе всё, что ближе к наблюдателю, удалено); null — вид без разреза. */
  function drawHousingEdges(sh, view, k) {
    view.lines.forEach(pl => sh.poly(pl.map(([x, y]) => [x * k, y * k]), 1, false));
    for (const [x, y, r, a, b] of view.arcs || []) {
      if (b - a >= 359.5) sh.circle(x * k, y * k, r * k, 1);
      else sh.arc(x * k, y * k, r * k, a, b, 1);
    }
  }

  /* вид снаружи по описанию корпуса (U — вправо, V — вверх; наблюдатель со стороны U×V): видимые рёбра корпуса,
     выступающие концы валов, крышки подшипников в профиль, звёздочка, навесные элементы, крепёж */
  function modelView(A, R, MV, F, U, V, k) {
    const sh = new Sheet('A1', true); sh.frame = { x1: -1e5, y1: -1e5, x2: 1e5, y2: 1e5 };
    const items = [], N = [U[1] * V[2] - U[2] * V[1], U[2] * V[0] - U[0] * V[2], U[0] * V[1] - U[1] * V[0]];
    const X = p => dot(p, U) * k, Y = p => dot(p, V) * k;
    const dvKey = U.join() + '|' + V.join(); MV._dv = MV._dv || {};
    const dv = MV._dv[dvKey] || (MV._dv[dvKey] = root.M3D.depthView(MV.ops, U, V));
    const owner = (s, tt) => { const d = dv.depth(s, tt); if (d < -1e8) return 0; const p = [0, 1, 2].map(i => s * U[i] + tt * V[i] + (d - 0.4) * N[i]); return MV.inBase(p) ? 1 : MV.inCover(p) ? 2 : 0; };
    drawHousingEdges(sh, dv, k);
    if (R.task === 6) mark(sh, 0, {kind:'split', y:0});
    else if (R.task === 3) mark(sh, 0, {kind:'plan', owner, k});
    const vis = (p, r) => { const d = dv.depth(dot(p, U), dot(p, V)); return d < -1e8 || dot(p, N) + (r || 0) >= d - 0.5; };
    const prof = (p0, ax, t0, t1, r, st) => { const w = [dot(ax, U), dot(ax, V)], n2 = [-w[1], w[0]], a = p0.map((v, i) => v + ax[i] * t0), b = p0.map((v, i) => v + ax[i] * t1);
      sh.poly([[X(a) + n2[0] * r * k, Y(a) + n2[1] * r * k], [X(b) + n2[0] * r * k, Y(b) + n2[1] * r * k], [X(b) - n2[0] * r * k, Y(b) - n2[1] * r * k], [X(a) - n2[0] * r * k, Y(a) - n2[1] * r * k]], st || 1); };
    // крышки подшипников (в профиль): фланец; винты — по сборке
    MV.extra.forEach(it => {
      const pd = MV.parts.find(q => q.file === it.file); if (!pd || pd.kind !== 'cover') return;
      const x = it.axes.slice(0, 3); if (Math.abs(dot(x, N)) > 0.1) return;
      const g = pd.geom, mid = it.pos.map((v, i) => v + x[i] * g.tf / 2);
      if (!vis(mid, g.Df / 2)) return;
      const start = sh.p.length;
      prof(it.pos, x, 0, g.tf, g.Df / 2);
      mark(sh, start, g.dSeal ? 'coverT' : 'coverB');
      items.push({ kind: g.dSeal ? 'coverT' : 'coverB', pt: [X(mid), Y(mid) + g.Df / 2 * 0.6 * k] });
    });
    // валы: ступени, видимые снаружи корпуса
    A.shafts.filter(s => Math.abs(dot(s.ax, N)) < 0.1).forEach(s => {
      const start = sh.p.length;
      s.segs.forEach(g => { const mid = s.pos.map((v, i) => v + s.ax[i] * (g.x0 + g.x1) / 2); if (!vis(mid, g.r)) return; prof(s.pos, s.ax, g.x0, g.x1, g.r); items.push({ kind: 'shaft', s, pt: [X(mid), Y(mid)] }); });
      mark(sh, start, {kind:'shaft', s});
      const a = s.pos.map((v, i) => v - s.ax[i] * 8), b = s.pos.map((v, i) => v + s.ax[i] * (s.segs[s.segs.length - 1].x1 + 8)); sh.line(X(a), Y(a), X(b), Y(b), 3);
    });
    // звёздочка
    const sprocketStart = sh.p.length;
    (A.sprockets || []).filter(q => Math.abs(dot(q.ax, N)) < 0.1).forEach(q => { const g = q.g; prof(q.pos, q.ax, -(g.lst || g.b) / 2, (g.lst || g.b) / 2, g.dst / 2); prof(q.pos, q.ax, -g.b / 2, g.b / 2, (g.De || g.dd) / 2); items.push({ kind: 'sprocket', pt: [X(q.pos), Y(q.pos) + g.dd / 2 * 0.7 * k] }); });
    mark(sh, sprocketStart, 'sprocket');
    accessories(sh, k, F, U, V, items, {});
    extraFasteners(sh, k, Object.assign({}, MV, { solid: null, depthVis: vis }), U, V, items, {});
    // точки для позиций корпуса и крышки: видимая поверхность принадлежит этой детали и вокруг — она же
    const best = { 1: null, 2: null };
    const bx = dv.box, cx = (bx.x1 + bx.x2) / 2, cy = (bx.y1 + bx.y2) / 2;
    for (let i = 1; i < 40; i++) for (let j = 1; j < 40; j++) {
      const s = bx.x1 + (bx.x2 - bx.x1) * i / 40, tt = bx.y1 + (bx.y2 - bx.y1) * j / 40, w = owner(s, tt); if (!w) continue;
      let n = 0; for (let a = 0; a < 8; a++) if (owner(s + 7 * Math.cos(a * Math.PI / 4), tt + 7 * Math.sin(a * Math.PI / 4)) === w) n++;
      const sc = n * 1000 - Math.hypot(s - cx, tt - cy); if (!best[w] || sc > best[w].sc) best[w] = { sc, p: [s, tt] };
    }
    if (best[1]) items.push({ kind: 'housing', pt: [best[1].p[0] * k, best[1].p[1] * k] });
    if (best[2]) items.push({ kind: 'lid', pt: [best[2].p[0] * k, best[2].p[1] * k] });
    // размеры: габариты*, высота оси (разъёма) над опорой
    const b = dv.box, bb = sh.geoBox(), yF = MV.feetBottom * k;
    sh.dimH(bb.x1, yF, bb.x2, yF, bb.y1 - 12, nf((bb.x2 - bb.x1) / k, 0) + '*');
    void b;
    return { sh, items };
  }
  /* крепёж из сборки 3D-модели (болты с шайбами и гайками, штифты, винты М6 люка):
     болты, гайки, шайбы с осью в плоскости вида — контуры; видимость — луч к наблюдателю не встречает корпус. */
  function extraFasteners(sh, k, M, U, V, items, o) {
    o = o || {};
    if (!M || !M.extra) return;
    const N = [U[1] * V[2] - U[2] * V[1], U[2] * V[0] - U[0] * V[2], U[0] * V[1] - U[1] * V[0]];
    const X = p => dot(p, U) * k, Y = p => dot(p, V) * k;
    const cutOk = p => o.cut === undefined || o.cut === null || dot(p, N) <= o.cut + 0.5;
    const visible = p => { if (M.depthVis) return M.depthVis(p, 0); if (!M.solid) return true; for (let t = 1.5; t < 400; t += 2) { const q = p.map((v, i) => v + N[i] * t); if (!cutOk(q)) return true; if (M.solid(q)) return false; } return true; };
    const seen = new Set(), got = {}, hidden = [];
    const H = M.H || {};
    M.extra.forEach(it => {
      const pd = M.parts.find(q => q.file === it.file); if (!pd) return;
      const x = it.axes.slice(0, 3), g = pd.geom, at = t => it.pos.map((v, i) => v + x[i] * t);
      if (pd.kind === 'pin') { const c = it.pos; if (!got.pin && cutOk(c)) { got.pin = true; items.push({ kind: 'pin', pt: [X(c), Y(c)] }); } return; }
      if (!/^(bolt|nut|washer)$/.test(pd.kind) || !(/^(bolt_|nut_|washer_|screw_M6)/.test(pd.id) || (o.coverScrews && /^screw_/.test(pd.id)))) return;
      const head = pd.kind === 'bolt' ? at(-g.k / 2) : at((pd.kind === 'nut' ? g.m : g.t) / 2);
      if (!cutOk(head)) { if (o.hiddenFallback && pd.kind === 'bolt' && Math.abs(dot(x, N)) < 0.1) hidden.push({ it, pd, x, g, head }); return; }
      const inPl = Math.abs(dot(x, N)) < 0.1;
      if (o.coverScrews && /^screw_/.test(pd.id) && !(/^screw_M6/.test(pd.id) && (M.H.dks || 8) !== 6)) { if (visible(head) && Math.abs(dot(x, N)) < 0.1) { const w = [dot(x, U), dot(x, V)], n2 = [-w[1], w[0]], a = at(-g.k), b = at(0), hw = g.s / 2 * 1.1; sh.poly([[X(a) + n2[0] * hw * k, Y(a) + n2[1] * hw * k], [X(b) + n2[0] * hw * k, Y(b) + n2[1] * hw * k], [X(b) - n2[0] * hw * k, Y(b) - n2[1] * hw * k], [X(a) - n2[0] * hw * k, Y(a) - n2[1] * hw * k]], 1); } return; }
      if (/^screw_M6/.test(pd.id)) { const key = 's' + g.L; if (!got[key] && visible(head)) { got[key] = true; items.push({ kind: 'screwSet', d: g.d, L: g.L, pt: [X(head), Y(head)] }); } return; }
      if (!visible(head)) { if (o.hiddenFallback && pd.kind === 'bolt' && Math.abs(dot(x, N)) < 0.1) hidden.push({ it, pd, x, g, head }); return; }
      const key = pd.id + ':' + Math.round(X(it.pos) * 10) + ':' + Math.round(Y(it.pos) * 10); if (seen.has(key)) return; seen.add(key);
      if (o.draw !== false) {
        const start = sh.p.length;
        if (inPl) {
          const w = [dot(x, U), dot(x, V)], n2 = [-w[1], w[0]];
          const seg = (t0, t1, hw) => { const a = at(t0), b = at(t1); sh.poly([[X(a) + n2[0] * hw * k, Y(a) + n2[1] * hw * k], [X(b) + n2[0] * hw * k, Y(b) + n2[1] * hw * k], [X(b) - n2[0] * hw * k, Y(b) - n2[1] * hw * k], [X(a) - n2[0] * hw * k, Y(a) - n2[1] * hw * k]], 1); };
          if (pd.kind === 'bolt') { seg(-g.k, 0, g.s / 2 * 1.1); const a = at(-g.k - 2), b = at(g.L + 2); sh.line(X(a), Y(a), X(b), Y(b), 3); }
          else if (pd.kind === 'nut') seg(0, g.m, g.s / 2 * 1.1);
          else seg(0, g.t, g.D / 2);
        } else if (pd.kind === 'bolt' && dot(x, N) < 0) hexagon(sh, X(it.pos), Y(it.pos), g.s / 2 * k * 1.1);
        mark(sh, start, pd.kind === 'bolt' ? {kind:'boltSet', d:g.d, L:g.L} : {kind:pd.kind, d:Math.round(g.d)});
      }
      if (pd.kind === 'bolt') { const kk = 'b' + g.d + 'x' + g.L; if (!got[kk]) { got[kk] = true; items.push({ kind: 'boltSet', d: g.d, L: g.L, pt: [X(head), Y(head)] }); } }
    });
    // болты, которых не видно ни на одном виде, — одно соединение показывается невидимыми линиями с позицией
    hidden.forEach(({ it, x, g, head }) => {
      const kk = 'b' + g.d + 'x' + g.L; if (got[kk] || (o.skip && o.skip.has(kk))) return; got[kk] = true;
      const w = [dot(x, U), dot(x, V)], n2 = [-w[1], w[0]], at = t => it.pos.map((v, i) => v + x[i] * t);
      const seg = (t0, t1, hw) => { const a = at(t0), b = at(t1); sh.poly([[X(a) + n2[0] * hw * k, Y(a) + n2[1] * hw * k], [X(b) + n2[0] * hw * k, Y(b) + n2[1] * hw * k], [X(b) - n2[0] * hw * k, Y(b) - n2[1] * hw * k], [X(a) - n2[0] * hw * k, Y(a) - n2[1] * hw * k]], 4); };
      const start = sh.p.length;
      seg(-g.k, 0, g.s / 2 * 1.1); seg(0, g.L, g.d / 2);
      mark(sh, start, {kind:'boltSet', d:g.d, L:g.L});
      items.push({ kind: 'boltSet', d: g.d, L: g.L, pt: [X(head), Y(head)] });
    });
  }
  function accessories(sh, k, F, U, V, items, o) {
    o = o || {};
    if (!F) return;
    const N = [U[1] * V[2] - U[2] * V[1], U[2] * V[0] - U[0] * V[2], U[0] * V[1] - U[1] * V[0]];
    const X = p => dot(p, U) * k, Y = p => dot(p, V) * k;
    const add = (p, d, t) => p.map((v, i) => v + d[i] * t);
    const front = (p, r) => o.cut !== undefined && o.cut !== null && dot(p, N) - (r || 0) > o.cut + 0.5;
    // тело вращения вдоль оси d от точки p0: участки [t0, t1, r]; в профиль — контуры, вдоль взгляда — окружности
    const solidRev = (p0, d, segs, st) => {
      const along = dot(d, N);
      if (Math.abs(along) > 0.9) { segs.forEach(([, , r]) => sh.circle(X(p0), Y(p0), r * k, st || 1)); return; }
      const w0 = [U, V].map(e => dot(e, d)), wl = Math.hypot(w0[0], w0[1]) || 1, ax = [w0[0] / wl, w0[1] / wl], pr = [-ax[1], ax[0]];
      const P = (t, s) => [X(p0) + (ax[0] * t + pr[0] * s) * k, Y(p0) + (ax[1] * t + pr[1] * s) * k];
      segs.forEach(([t0, t1, r]) => sh.poly([P(t0, -r), P(t1, -r), P(t1, r), P(t0, r)], st || 1));
      return P;
    };
    const Vn = F.vent;
    if (Vn) {
      const xs = Vn.box.map(X), ys = Vn.box.map(Y), x1 = Math.min(...xs), x2 = Math.max(...xs), y1 = Math.min(...ys), y2 = Math.max(...ys);
      if (!front(Vn.box.reduce((a, q) => dot(q, N) < dot(a, N) ? q : a))) {
        const lidStart = sh.p.length;
        const top = Math.abs(dot(Vn.up, N)) > 0.9;
        if (o.lid !== false) sh.poly([[x1, y1], [x2, y1], [x2, y2], [x1, y2]], 1);
        mark(sh, lidStart, 'hatchLid');
        const screwStart = sh.p.length;
        if (o.lid !== false) Vn.scr.forEach(q => { if (top) { hexagon(sh, X(q), Y(q), 5 * k); } else { const h = add(q, Vn.up, 4); const xa = X(q), ya = Y(q), xb = X(h), yb = Y(h), w0 = [U, V].map(e => 1 - Math.abs(dot(e, Vn.up))); sh.poly([[xa - 5 * k * w0[0], ya - 5 * k * w0[1]], [xb - 5 * k * w0[0], yb - 5 * k * w0[1]], [xb + 5 * k * w0[0], yb + 5 * k * w0[1]], [xa + 5 * k * w0[0], ya + 5 * k * w0[1]]], 1); } });
        if (F.lid) mark(sh, screwStart, {kind:'screwSet', d:F.lid.d, L:F.lid.L});
        const ventStart = sh.p.length;
        const P = solidRev(Vn.at, Vn.up, [[0, 10, 8], [10, 22, 5], [22, 35, 12.5]]);
        mark(sh, ventStart, 'vent');
        if (o.lid !== false) items.push({ kind: 'hatchLid', pt: [(x1 + x2) / 2 + (x2 - x1) * 0.3, (y1 + y2) / 2] });
        items.push({ kind: 'vent', pt: P ? P(28, 0) : [X(Vn.at) + 6 * k, Y(Vn.at)] });
      }
    }
    const pg = F.plugAt;
    if (pg && o.plug !== false && !front(pg.face, 12) && dot(pg.d, N) > -0.9) {
      const plugStart = sh.p.length;
      const dp = pg.dp || 16, s = (dp * 1.5 + 1) / 2;
      const P = solidRev(pg.face, pg.d, pg.k ? [[0, pg.k, pg.s / Math.sqrt(3)]] : [[0, 2, s + 1], [2, 11, s]]);
      items.push({ kind: 'plug', pt: P ? P(6, 0) : [X(pg.face), Y(pg.face)] });
      mark(sh, plugStart, 'plug');
    }
  }
  function hexagon(sh, x, y, s) { const pts = []; for (let i = 0; i < 6; i++) { const a = (30 + i * 60) * D2R; pts.push([x + s * Math.cos(a), y + s * Math.sin(a)]); } sh.poly(pts, 1); }

  /* ---------------------------------------------------------------- размеры и позиции на разрезе */
  /* предельные отклонения межосевого расстояния ±fa, мм.
     Цилиндрические передачи — ГОСТ 1643-81, табл. 13: вид сопряжения B (на чертежах колёс «8-B») → класс отклонений V (п. 1.7).
     Червячные — ГОСТ 3675-81, табл. 13 (нормы контакта), по степени точности передачи. */
  const FA_CYL_B = [[80, 0.060], [125, 0.070], [180, 0.080], [250, 0.090], [315, 0.100], [400, 0.110]];
  const FA_WORM = { 7: [[80, 0.045], [120, 0.050], [180, 0.060], [250, 0.067], [315, 0.075], [400, 0.080], [500, 0.085]],
    8: [[80, 0.071], [120, 0.080], [180, 0.090], [250, 0.105], [315, 0.110], [400, 0.125], [500, 0.130]],
    9: [[80, 0.110], [120, 0.130], [180, 0.150], [250, 0.160], [315, 0.180], [400, 0.200], [500, 0.210]] };
  const pick = (tab, aw) => (tab.find(([lim]) => aw <= lim) || tab[tab.length - 1])[1];
  const FA = (aw, worm, deg) => worm ? pick(FA_WORM[deg] || FA_WORM[8], aw) : pick(FA_CYL_B, aw);
  /* межосевое расстояние с предельным отклонением: точное значение из расчёта (223,5; 112,5; 196,875), а не округлённое до целого */
  function awText(R, aw) {
    const calc = [R.g, R.gB, R.gT, R.gC].filter(g => g && g.aw > 0).map(g => g.aw);
    const m = calc.find(v => Math.abs(v - aw) < 0.3), v = m !== undefined ? m : Math.round(aw * 10) / 10;
    // червячная передача: по ГОСТ 3675-81 (по умолчанию) или, по требованию преподавателя, как цилиндрическая по ГОСТ 1643-81 (настройка)
    const worm = R.task === 3 && R.g && Math.abs(R.g.aw - v) < 0.3 && (C.opts || {}).wormFa !== '1643', deg = (R.st && R.st.deg) || 8;
    return nf(v, 3) + '±' + nf(FA(v, worm, deg), 3);
  }
  /* установочные размеры в плане: отверстия в лапах (⌀, количество), расстояния между крайними отверстиями */
  function feetPlanDims(sh, k, U, V, feet, o) {
    o = o || {};
    if (!feet || !feet.holes || !feet.holes.length) return;
    const N = [U[1] * V[2] - U[2] * V[1], U[2] * V[0] - U[0] * V[2], U[0] * V[1] - U[1] * V[0]];
    if (Math.abs(dot(N, feet.up)) < 0.9) return;
    const P = h => [dot(h, U) * k, dot(h, V) * k], pts = feet.holes.map(P), r = feet.d / 2 * k;
    // опорная плита лап — видимая часть за контуром корпуса (на разрезе в плане она ниже плоскости разреза)
    const start = sh.p.length;
    (o.plate || []).forEach(loop => {
      const q = loop.map(P), RS = new RectSet();
      RS.add({ x1: Math.min(...q.map(t => t[0])), x2: Math.max(...q.map(t => t[0])), y1: Math.min(...q.map(t => t[1])), y2: Math.max(...q.map(t => t[1])) });
      (o.occl || []).forEach(b => RS.sub(b));
      RS.solve().edges.forEach(([x1, y1, x2, y2]) => sh.line(x1, y1, x2, y2, 1));
    });
    if (o.draw) pts.forEach(([x, y]) => { sh.circle(x, y, r, 1); sh.line(x - r - 2, y, x + r + 2, y, 3).line(x, y - r - 2, x, y + r + 2, 3); });
    mark(sh, start, 'housing');
    const bb = sh.geoBox(), ob = sh.bbox(0);
    const xs = [...new Set(pts.map(p => Math.round(p[0] * 100) / 100))].sort((a, b) => a - b), ys = [...new Set(pts.map(p => Math.round(p[1] * 100) / 100))].sort((a, b) => a - b);
    const real = v => nf(v / k, 0);
    if (xs.length > 1 && !o.spanOnSide) { const y = ys[0]; sh.attempt([12, 21, 30].map(d => () => sh.dimH(xs[0], y, xs[xs.length - 1], y, Math.min(bb.y1, ob.y1, y - r) - d, real(xs[xs.length - 1] - xs[0])))); }
    if (ys.length > 1) { const x = xs[xs.length - 1]; sh.attempt([12, 21, 30].map(d => () => sh.dimV(x, ys[0], x, ys[ys.length - 1], Math.max(bb.x2, ob.x2, x + r) + d, real(ys[ys.length - 1] - ys[0])))); }
    const h0 = pts.reduce((a, p) => (p[0] + p[1] < a[0] + a[1] ? p : a), pts[0]);
    sh.attempt([[-14, -14], [-14, 14], [14, -14], [-20, -8]].map(([dx, dy]) => () => sh.leader(h0[0] + Math.sign(dx) * r * 0.7, h0[1] + Math.sign(dy) * r * 0.7, h0[0] + dx, h0[1] + dy, `⌀${nf(feet.d, 0)}`, `${pts.length} отв.`, { side: dx > 0 ? 'r' : 'l' })));
  }
  /* высоты осей валов над опорной плоскостью лап — на виде, где вертикаль листа совпадает с вертикалью редуктора */
  function axisHeights(sh, k, U, V, feet, shafts, o) {
    o = o || {};
    if (!feet) return;
    const s = dot(V, feet.up); if (Math.abs(s) < 0.9) return;
    const N = [U[1] * V[2] - U[2] * V[1], U[2] * V[0] - U[0] * V[2], U[0] * V[1] - U[1] * V[0]];
    const yF = s * feet.bottom * k, bb = sh.geoBox(), ob = sh.bbox(0);   // ob — с обозначениями: размер за номерами позиций
    const seen = [];
    shafts.filter(q => Math.abs(dot(q.ax, V)) < 0.1).forEach(q => {
      const h = dot(q.pos, feet.up) - feet.bottom; if (seen.some(v => Math.abs(v - h) < 0.5) || (o.skip || []).some(v => Math.abs(v - h) < 0.5)) return;
      seen.push(h);
      const endOn = Math.abs(dot(q.ax, N)) > 0.9;
      const L = q.segs[q.segs.length - 1].x1, ends = endOn ? [q.pos] : [q.pos, q.pos.map((v, i) => v + q.ax[i] * L)];
      // размер — с той стороны вида, к которой ближе конец вала: выносная линия не пересекает изображение
      const opts = [];
      ends.forEach(pa => { const xa = dot(pa, U) * k, ya = dot(pa, V) * k, left = xa - bb.x1 <= bb.x2 - xa, i = seen.length - 1;
        [0, 9, 18, 27].forEach(d => opts.push(left ? () => sh.dimV(bb.x1, yF, xa, ya, Math.min(bb.x1, ob.x1) - 12 - 9 * i - d, nf(h, 1)) : () => sh.dimV(bb.x2, yF, xa, ya, Math.max(bb.x2, ob.x2) + 12 + 9 * i + d, nf(h, 1)))); });
      sh.attempt(opts);
    });
  }
  /* part: 'fits' — только посадки (по изображению, до номеров позиций), 'outer' — межосевые и габаритные (за позициями), без part — всё */
  function sectionDims(S, R, task, k, part) {
    const sh = S.sh, inPlane = S.inPlane;
    const bb0 = sh.geoBox ? sh.geoBox() : sh.bbox(0);
    // межосевые расстояния между параллельными валами
    const par = inPlane.filter(s => !s.cartridge);
    const groups = {};
    if (part !== 'fits') par.forEach(s => { const key = s.horiz ? 'h' : 'v'; (groups[key] = groups[key] || []).push(s); });
    Object.values(groups).forEach(list => {
      if (list.length < 2) return;
      const horiz = list[0].horiz;
      const chain = sh.bbox(0);
      list.sort((a, b) => horiz ? a.o[1] - b.o[1] : a.o[0] - b.o[0]);
      for (let i = 0; i + 1 < list.length; i++) {
        const a = list[i], b = list[i + 1];
        const aw = Math.abs(horiz ? (b.o[1] - a.o[1]) : (b.o[0] - a.o[0])) / k;
        const txt = awText(R, aw);
        const ob = task === 6 ? chain : sh.bbox(0);   // межосевые одной цепочкой за номерами позиций
        if (horiz) { const x = Math.min(bb0.x1, ob.x1) - 12 - i * 0; sh.attempt([0, 9, 18].map(d => () => sh.dimV(Math.min(a.P(-2, 0)[0], b.P(-2, 0)[0]), a.o[1], Math.min(a.P(-2, 0)[0], b.P(-2, 0)[0]), b.o[1], x - d, txt))); }
        else { const y = Math.min(bb0.y1, ob.y1) - 12; sh.attempt([0, 9, 18].map(d => () => sh.dimH(a.o[0], Math.min(a.P(-2, 0)[1], a.o[1]), b.o[0], Math.min(b.P(-2, 0)[1], b.o[1]), y - d, txt))); }
      }
    });
    // посадки: подшипники (наружное кольцо — H7, внутреннее — k6), колёса, выходные концы
    if (part !== 'outer') inPlane.forEach(s => {
      // размер поперёк вала в сечении x; xa…xb — участок, в пределах которого размер можно сдвинуть
      const across = (x, r, txt, xa, xb) => {
        const xs = [x]; if (xa !== undefined) [0.3, 0.7, 0.4, 0.6, 0.15, 0.85, 0.25, 0.75].forEach(f => xs.push(xa + (xb - xa) * f)); else [1.5, -1.5, 3, -3].forEach(d => xs.push(x + d));
        const opts = [];
        if ((task === 1 || task === 6) && xa !== undefined) [0.1,0.2,0.35,0.45,0.55,0.65,0.8,0.9].forEach(t => xs.push(xa + (xb - xa) * t));
        for (const xx of xs) {
          const p1 = s.P(xx, -r), p2 = s.P(xx, r);
          // размерная линия — через сам диаметр (fixed: без отодвигания вдоль оси — иначе размер «уплывает» от поверхности на длинных выносных линиях)
          if (s.horiz) opts.push(() => sh.dimV(p1[0], p1[1], p2[0], p2[1], p1[0], txt, { fixed: true }), () => sh.dimV(p1[0], p1[1], p2[0], p2[1], p1[0], txt, { out: 'above', fixed: true }), () => sh.dimV(p1[0], p1[1], p2[0], p2[1], p1[0], txt, { out: 'below', fixed: true }));
          else opts.push(() => sh.dimH(p1[0], p1[1], p2[0], p2[1], p1[1], txt, { fixed: true }), () => sh.dimH(p1[0], p1[1], p2[0], p2[1], p1[1], txt, { out: 'left', fixed: true }), () => sh.dimH(p1[0], p1[1], p2[0], p2[1], p1[1], txt, { out: 'right', fixed: true }));
        }
        // последним — число на полке линии-выноски (когда на продолжении размерной линии всё занято изображением)
        if (C.opts.shelf !== false) xs.slice(0, 3).forEach(xx => { const p1 = s.P(xx, -r), p2 = s.P(xx, r); opts.push(s.horiz ? () => sh.dimV(p1[0], p1[1], p2[0], p2[1], p1[0], txt, { out: 'shelf', fixed: true }) : () => sh.dimH(p1[0], p1[1], p2[0], p2[1], p1[1], txt, { out: 'shelf', fixed: true })); });
        sh.attempt(opts);
      };
      const gearAt = s.segs.filter(g => g.gear || g.role === 'gear' || g.role === 'hub');
      s.places.forEach(pl => {
        const b = s.b || {};
        // На одинаковых опорах одного вала размер посадки наносят один раз.
        if (task === 1 && part === 'fits' && pl !== s.places[s.places.length - 1]) return;
        if (task !== 1 && s.places.some(q => q.a > pl.a && q.seg.d === pl.seg.d)) return;
        across((pl.a + pl.b) / 2, pl.seg.r, `⌀${nf(pl.seg.d, 0)}k6`, pl.a, pl.b);
        const xo = pl.left ? pl.a - 3 : pl.b + 3;
        // крышка подшипника есть со стороны, где за подшипником нет зубчатого венца/ступицы и других подшипников (консольная шестерня — без крышки)
        const outer = pl.left ? !s.places.some(q => q !== pl && q.a < pl.a) && !gearAt.some(g => g.x1 <= pl.a + 0.5) : !s.places.some(q => q !== pl && q.b > pl.b) && !gearAt.some(g => g.x0 >= pl.b - 0.5);
        if (b.D) {
          if (outer) {
            if (task === 1 || task === 6) {
              const edge = pl.left ? pl.a : pl.b, step = pl.left ? -1 : 1;
              across(edge + step * 4, b.D / 2, `⌀${nf(b.D, 0)}H7/h8`, edge, edge + step * 8);
            } else across(xo, b.D / 2, `⌀${nf(b.D, 0)}H7/h8`);
            across((pl.a + pl.b) / 2, b.D / 2, `⌀${nf(b.D, 0)}H7`, pl.a, pl.b);
          }
          else across(xo, b.D / 2, `⌀${nf(b.D, 0)}H7`);
        }
      });
      s.segs.forEach(g => {
        if (g.role === 'hub') across((g.x0 + g.x1) / 2, g.r, `⌀${nf(g.d, 0)}H7/${task === 1 ? 'p6' : 'k6'}`, g.x0, g.x1);
        if (g.role === 'out') {
          // Разносим надписи длины конца и диаметра с полем допуска в КОМПАС.
          const fraction = task === 3 && s.horiz ? 0.74 : 0.6;
          across(g.x0 + g.l * fraction, g.r, `⌀${nf(g.d, 0)}${task === 1 ? 'k6' : 'm6'}`, g.x0, g.x1);
          // присоединительный размер: длина выходного конца
          const opts = [];
          [1, -1].forEach(sd => (task === 6 ? [9, 15, 22, 28, 35] : [9, 15, 22]).forEach(o => { const p1 = s.P(g.x0, sd * g.r), p2 = s.P(g.x1, sd * g.r);
            // У уступа вала кромка плиты может уже вести до размерной
            // линии. В этом случае не дублируем её выносной линией.
            const xd = p1[0] + sd * Math.sign(s.n2[0] || 1) * o;
            const onEdge = p => S.padEdges?.some(e => Math.min(p[0], xd) >= e.left && Math.max(p[0], xd) <= e.right &&
              Math.min(Math.abs(p[1] - e.low), Math.abs(p[1] - e.high)) < 0.25);
            const edge = S.feetY !== undefined && Math.abs(p2[1] - S.feetY) < 0.6;
            opts.push(s.horiz ? () => sh.dimH(p1[0], p1[1], p2[0], p2[1], p1[1] + sd * Math.sign(s.n2[1] || 1) * o, nf(g.l, 0)) : () => sh.dimV(p1[0], p1[1], p2[0], p2[1], xd, nf(g.l, 0), task === 6
              ? { noExt1: onEdge(p1), noExt2: onEdge(p2) } : edge ? {noExt2:true} : {})); }));
          sh.attempt(opts);
        }
      });
    });
    // габаритные размеры разреза
    if (part === 'fits') return;
    const bb = sh.bbox(0);
    sh.dimH(bb0.x1, bb0.y1, bb0.x2, bb0.y1, bb.y1 - 12, nf((bb0.x2 - bb0.x1) / k, 0) + '*');
    if (task === 6 && part === 'outer') S.overall = bb0;
    else sh.dimV(bb0.x2, bb0.y1, bb0.x2, bb0.y2, bb.x2 + 12, nf((bb0.y2 - bb0.y1) / k, 0) + '*');
  }

  /* номера позиций: полки по краям изображения, без пересечения выносок */
  let PGSEQ = 0;
  function positions(sh, list, o) {
    o = o || {};
    if (!list.length) return;
    const bb = sh.bbox(0), cx = (bb.x1 + bb.x2) / 2, cy = (bb.y1 + bb.y2) / 2;
    const wide = (bb.x2 - bb.x1) > (bb.y2 - bb.y1) * 1.1;
    const sides = wide ? ['t', 'b'] : ['l', 'r'];
    const by = { t: [], b: [], l: [], r: [] };
    list.forEach(it => { const s = wide ? (it.pt[1] >= cy ? 't' : 'b') : (it.pt[0] < cx ? 'l' : 'r'); by[s].push(it); });
    // уравновешивание сторон
    sides.forEach(sd => {
      const arr = by[sd];
      const key = sd === 't' || sd === 'b' ? (p => p.pt[0]) : (p => p.pt[1]);
      arr.sort((a, b) => key(a) - key(b));
      const n = arr.length; if (!n) return;
      const lo = sd === 't' || sd === 'b' ? bb.x1 : bb.y1, hi = sd === 't' || sd === 'b' ? bb.x2 : bb.y2;
      const nums = a => String(a.pos).split('/');
      const stepMin = sd === 't' || sd === 'b' ? Math.max(11, ...arr.map(a => Math.max(...nums(a).map(q => tw(q, C.opts.cutFmt==='A3' ? 5 : 7))) + 6)) : 11;
      const gapAfter = i => sd === 'l' || sd === 'r' ? Math.max(stepMin, 9 * (nums(arr[i]).length - 1) + 11) : stepMin;
      let slots = arr.map(a => key(a));
      for (let i = 1; i < n; i++) slots[i] = Math.max(slots[i], slots[i - 1] + gapAfter(i - 1));
      const over = slots[n - 1] - hi; if (over > 0) for (let i = n - 1; i >= 0; i--) slots[i] = Math.min(slots[i], (i === n - 1 ? hi : slots[i + 1] - stepMin));
      for (let i = 0; i < n; i++) slots[i] = Math.max(slots[i], lo + i * stepMin);
      if (C.opts.cutFmt==='A3' && slots[n-1]>hi) {
        const shift=(slots[n-1]-hi)/2;
        slots=slots.map(x=>x-shift);
      }
      // каждая позиция — с вариантами: полка на своём месте ряда, сдвиг вдоль ряда, второй/третий ряд дальше от вида,
      // противоположная или боковая сторона. Выбирается вариант, у которого линия-выноска не пересекает размеры,
      // другие выноски и надписи (ГОСТ 2.109 п. 7.6); номера по возможности остаются в одном ряду
      const at = (sd2, slot, off) => sd2 === 't' ? [slot, bb.y2 + off, 'r'] : sd2 === 'b' ? [slot, bb.y1 - off, 'r'] : sd2 === 'l' ? [bb.x1 - off, slot, 'l'] : [bb.x2 + off, slot, 'r'];
      const other = wide ? (sd === 't' ? ['b', 'l', 'r'] : ['t', 'l', 'r']) : (sd === 'l' ? ['r', 't', 'b'] : ['l', 't', 'b']);
      arr.forEach((it, i) => {
        const ns = String(it.pos).split('/'), opts = [];
        const mk = (sd2, slot, off) => () => { const [sx, sy, side] = at(sd2, slot, off); sh.posMark(it.pt[0], it.pt[1], sx, sy, ns, side, sd2 === 'b' ? -1 : 1, 'p' + (++PGSEQ)); };
        for (const off of [14, 26, 38]) for (const dv of [0, 6, -6, 12, -12, 18, -18, 27, -27]) opts.push(mk(sd, slots[i] + dv, off));
        for (const sd2 of other) { const kp = sd2 === 't' || sd2 === 'b' ? it.pt[0] : it.pt[1]; for (const off of [14, 26]) for (const dv of [0, 8, -8, 16, -16]) opts.push(mk(sd2, kp + dv, off)); }
        for (const off of (o.compact ? [14, 26, 38] : [14, 26, 38, 50])) for (const dv of [36, -36, 45, -45, 56, -56]) opts.push(mk(sd, slots[i] + dv, off));   // последним — дальше вдоль своего ряда
        sh.attempt(opts);
      });
    });
  }

  /* сопоставление объектов чертежа с позициями спецификации */
  function posFinder(spec) {
    const all = [];
    spec.sections.forEach(sc => sc.items.forEach(it => { if (it.pos) all.push(it); }));
    const by = f => { const it = all.find(f); return it ? it.pos : ''; };
    return (it) => {
      switch (it.kind) {
        case 'housing': return by(x => x.name === 'Корпус');
        case 'lid': return by(x => x.name === 'Крышка корпуса');
        case 'shaft': return by(x => x.name === it.s.pd.name);
        case 'wheel': return by(x => x.name === it.w.pd.name);
        case 'coverB': return by(x => /Крышка подшипника глухая/.test(x.name));
        case 'coverT': return by(x => /Крышка подшипника сквозная/.test(x.name));
        case 'shim': return by(x => /прокладок/.test(x.name));
        case 'sleeve':
        case 'inputNut':
        case 'inputWasher': return by(x => x.name === it.name);
        case 'vent': return by(x => /Ручка-отдушина/.test(x.name));
        case 'hatchLid': return by(x => /смотрового люка/.test(x.name));
        case 'screw': return by(x => /^Винт М(?!6×)/.test(x.name)) || by(x => /^Винт/.test(x.name));
        case 'bolt2': return by(x => /^Болт/.test(x.name));
        case 'bolt3': return by((x, i) => /^Болт/.test(x.name) && all.filter(y => /^Болт/.test(y.name)).indexOf(x) === 1);
        case 'plug': return by(x => /^Пробка/.test(x.name));
        case 'boltSet': { const b = by(x => x.name.startsWith(`Болт М${it.d}×${it.L} `)) || by(x => x.name.startsWith(`Болт М${it.d}×`)); if (!b) return ''; return [b, by(x => x.name.startsWith(`Шайба ${it.d} `)), by(x => x.name.startsWith(`Гайка М${it.d} `))].filter(Boolean).join('/'); }
        case 'screwSet': return by(x => x.name.startsWith(`Винт М${it.d}×${it.L} `));
        case 'washer': return by(x => x.name.startsWith(`Шайба ${it.d} `));
        case 'nut': return by(x => x.name.startsWith(`Гайка М${it.d} `));
        case 'pin': return by(x => /^Штифт/.test(x.name));
        case 'sprocket': return by(x => /^Звёздочка/.test(x.name));
        case 'bearing': return it.s.b ? by(x => x.name.includes('Подшипник ' + it.s.b.id)) : '';
        case 'seal': { const sg = it.s.segs.find(g => g.role === 'seal'); if (!sg) return ''; const sl = root.MECH.seal(sg.d); return by(x => x.name.includes(`Манжета 1-${sl.d}×${sl.D}`)); }
        case 'key': return by(x => x.name.includes(`Шпонка ${it.kd.b}×${it.kd.h}×${it.kd.l}`));
        default: return '';
      }
    };
  }

  const VIEWS = {
    1: { main: { u: [1, 0, 0], v: [0, 1, 0], n: [0, 0, 1] }, top: true },
    // По умолчанию два изображения. Дополнительная проекция включается в настройках.
    // задание 6: разрез по плоскости разъёма (основной) и над ним — вид вдоль валов (наблюдатель со стороны −X)
    6: { main: { u: [0, -1, 0], v: [1, 0, 0], n: [0, 0, 1] }, side: { h: [0, -1, 0], up: [0, 0, 1], along: [1, 0, 0] }, extra: { u: [-1, 0, 0], v: [0, 0, 1] } },
    // задание 3: разрез по оси червяка (основной), справа — разрез Б–Б по оси колеса (в проекционной связи по высоте)
    3: { main: { u: [1, 0, 0], v: [0, 0, 1], n: [0, 1, 0] }, second: { u: [0, 1, 0], v: [0, 0, 1], n: [1, 0, 0] }, extra: { u: [1, 0, 0], v: [0, 1, 0] } }
  };

  // Границы снимаем до добавления линии Б–Б. Смещение известно только
  // после окончательного выбора масштаба и размещения каждого вида.
  function assemblyProjection(src, U, V, k) {
    const u = U.findIndex(Boolean), v = V.findIndex(Boolean), box = src.geoBox();
    src.bindAssemblyView = (sh, dx, dy) => {
      (sh.cutViews ||= []).push(DR.cutView('@assembly', { dx, dy }, u, v, k * U[u], k * V[v], box));
    };
  }

  /* лист сборочного чертежа редуктора */
  function asmSheet(R, P, T, spec, opt) {
    opt = opt || {};
    const A = asmData(R, P, T);
    const V = R.task === 1 ? {
      main: { u: [-1, 0, 0], v: [0, 1, 0], n: [0, 0, -1] }
    } : VIEWS[R.task];
    const find = posFinder(spec);
    const notes = asmNotes(R, spec);
    // задание 3: корпус на разрезах — сечения 3D-модели (основание и крышка), чтобы чертёж и модель совпадали
    let MS = null;
    if (R.task === 3 && root.M3D && root.M3D.section2d) {
      try {
        const H3 = root.M3D.housing3d(R, P, T || {});
        const keep = ops => ops.filter(o => !/отверсти[ея] под (болт|штифт)/.test(o.n));
        const cr = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
        const sec = (view, cut) => { const N = cr(view.u, view.v); return { base: root.M3D.section2d(keep(H3.baseOps), view.u, view.v, N, cut), cover: root.M3D.section2d(keep(H3.coverOps), view.u, view.v, N, cut) }; };
        const w = A.wheels.find(q => q.kind === 'wormwheel');
        MS = { main: sec(V.main, A.shafts.length ? dot(A.shafts[0].pos, cr(V.main.u, V.main.v)) : 0), second: V.second ? sec(V.second, w ? dot(w.pos, cr(V.second.u, V.second.v)) : 0) : null };
      } catch (e) { console.error(e); MS = null; }
    }
    const mfOf = H3 => { const sb = H3.baseOps.filter(o => !/отверсти|срез по разъёму/.test(o.n) || o.n === 'срез по разъёму'), sc = H3.coverOps.filter(o => !/отверсти/.test(o.n)); return { parts: H3.parts, extra: H3.extra, H: R.H || {}, solid: q => root.M3D.inOps(sb, q) || root.M3D.inOps(sc, q), inBase: q => root.M3D.inOps(sb, q), inCover: q => root.M3D.inOps(sc, q) }; };
    let MF = null; try { MF = root.M3D && root.M3D.inOps ? mfOf(root.M3D.housing3d(R, P, T || {})) : null; } catch (e) { MF = null; }
    // задание 6: вид сбоку — контур 3D-модели корпуса, крепёж — по сборке
    let MV = null;
    if (V.side && root.M3D && root.M3D.silhouette2d) {
      try {
        const H3 = root.M3D.housing3d(R, P, T || {}), sd = V.side;
        const N = [sd.h[1] * sd.up[2] - sd.h[2] * sd.up[1], sd.h[2] * sd.up[0] - sd.h[0] * sd.up[2], sd.h[0] * sd.up[1] - sd.h[1] * sd.up[0]];
        const allOps = H3.baseOps.concat(H3.coverOps.filter(o => !/лап/.test(o.n)));
        MV = Object.assign({ sil: root.M3D.silhouette2d(allOps, sd.h, sd.up, N), dv: root.M3D.depthView(allOps, sd.h, sd.up), us: H3.lvl.us, zFoot: H3.lvl.zFoot, feet: H3.feet }, mfOf(H3));
      } catch (e) { console.error(e); MV = null; }
    }
    // виды снаружи (задание 6 — спереди, задание 3 — сверху): по тому же описанию корпуса
    let Fx = null; try { Fx = root.M3D.housing3d(R, P, T || {}).fasteners; } catch (e) { Fx = null; }
    const extView = (vw) => {
      if (!vw || !root.M3D || !root.M3D.depthView) return null;
      try {
        const H3 = root.M3D.housing3d(R, P, T || {}), N = [vw.u[1] * vw.v[2] - vw.u[2] * vw.v[1], vw.u[2] * vw.v[0] - vw.u[0] * vw.v[2], vw.u[0] * vw.v[1] - vw.u[1] * vw.v[0]];
        const cov = H3.coverOps.filter(o => !/лап/.test(o.n));
        void N;
        return Object.assign({ ops: H3.baseOps.concat(cov), feetBottom: H3.lvl.zBot }, mfOf(H3));
      } catch (e) { console.error(e); return null; }
    };
    const sb = C.opts.views?.sb || {};
    const MX = sb.extra === true ? extView(V.extra) : null;
    // масштабы: основной вид (разрез) — как можно крупнее; неосновные виды при нехватке места — в уменьшенном масштабе
    // с сохранением проекционной связи (методичка, разд. 2.2), над ними — их масштаб
    const SC = C.scales(1);
    const Hfeet = (() => { try { return root.M3D.housing3d(R, P, T || {}); } catch (e) { return null; } })();
    const F0 = Hfeet?.fasteners, FEET = Hfeet?.feet;
    const plate = (Hfeet?.baseOps || []).filter(op => !op.cut && /опорная плита|^лапы/.test(op.n) && op.base === 'XOY')
      .flatMap(op => op.loops.filter(l => l.p).map(l => l.p.map(([x, y]) => [x, y, op.a])));
    const geo = R.task === 1 && root.M3D ? (root.M3D.housing3d(R, P, T || {}) || {}).geo : null;
    const cr = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    // hook(S) — после изображения и до размеров: позиции ставятся ближе к виду, наружные размеры — за ними
    // (линии-выноски позиций пересекают только выносные линии этих размеров, что допускает ГОСТ 2.109 п. 7.6)
    // Без плана расстояния между рядами отверстий в лапах читаются
    // на двух существующих проекциях. Секущие плоскости проходят между
    // рядами, поэтому образующие отверстий показываем штриховыми.
    function wormFeet(sh, view, k, diameter) {
      if (R.task !== 3 || MX || !FEET?.holes.length) return;
      const start = sh.p.length;
      const xs = [...new Set(FEET.holes.map(h => dot(h, view.u)))].sort((a, b) => a - b);
      const r = FEET.d * k / 2, y = FEET.bottom * k, top = Hfeet.lvl.zFoot * k;
      for (const x of xs.map(x => x * k)) {
        sh.line(x - r, y, x - r, top, 4).line(x + r, y, x + r, top, 4);
        sh.line(x, y - 3, x, top + 3, 3);
      }
      const a = xs[0] * k, b = xs[xs.length - 1] * k;
      mark(sh, start, 'housing');
      if (diameter) {
        const label = '⌀' + nf(FEET.d), count = FEET.holes.length + ' отв.';
        sh.attempt([14, 21, 28].flatMap(d => [[a, 1], [b, -1], [a, -1], [b, 1]].map(([x, s]) =>
          () => sh.leader(x + s * r, (top + y) / 2, x + s * d, y - 11, label, count, { side: s > 0 ? 'r' : 'l' }))));
      }
      const base = Math.min(sh.bbox(0).y1, y);
      sh.attempt([10, 17, 24].map(offset => () => sh.dimH(a, y, b, y, base - offset, nf((b - a) / k, 0))));
    }


    const mainSec = (k, hook) => {
      const S = geo ? sectionView(A, R, VIEWS[1].main, k, { geo, extra: [{ x1: geo.flR.x1 * k, x2: geo.flR.x2 * k, y1: (geo.ys - geo.tf) * k, y2: (geo.ys + geo.tf) * k }], split: geo.ys * k }) : sectionView(A, R, V.main, k, MS ? { model: MS.main } : {});
      if (geo) {
        // лапы корпуса (за плоскостью разреза): видимый контур ниже стенок
        const feetStart = S.sh.p.length;
        const x1 = (geo.xW1 - geo.footX) * k, x2 = (geo.xW2 + geo.footX) * k, yF = geo.yFeet * k, yT = geo.foot.b * k;
        // нижние приливы и крышки подшипников закрывают лапы (они ближе к наблюдателю) — там линии не проводятся
        const gaps = geo.S.bosses.filter(b => b.c === 1 && b.face < b.wallIn).map(b => [(b.ax - b.bossR - 12) * k, (b.ax + b.bossR + 12) * k]);
        const pg = geo.plugAt;
        if (pg?.d[0] && Math.abs(geo.foot.b - pg.face[1]) < pg.s / Math.sqrt(3)) {
          const x = pg.face[0], end = x + pg.d[0] * pg.k;
          gaps.push([Math.min(x, end) * k, Math.max(x, end) * k]);
        }
        const hline = (xa, xb, y) => { let segs = [[xa, xb]]; gaps.forEach(([a, b]) => { segs = segs.flatMap(([p, q]) => (b <= p || a >= q) ? [[p, q]] : [[p, a], [b, q]].filter(([u, v]) => v - u > 0.3)); }); segs.forEach(([p, q]) => S.sh.line(p, y, q, y, 1)); };
        // Нижняя образующая дальней лапы прерывается у выступающего конца вала.
        const out = S.inPlane.find(s=>!s.horiz && s.segs[0].role === 'out');
        if (out) {
          const end = out.segs[0], radius = (Math.abs(out.o[1] + end.x1 * k - yF) < 1 ? out.segs[1].r : end.r) * k;
          S.sh.line(x1, yF, out.o[0] - radius, yF).line(out.o[0] + radius, yF, x2, yF);
        } else S.sh.line(x1, yF, x2, yF, 1);
        hline(x1, x2, yT);
        for (const x of [geo.xW1, geo.xW2]) S.sh.line(x * k, yT, x * k, geo.yBot * k, 1);
        S.sh.line(x1, yF, x1, yT, 1).line(x2, yF, x2, yT, 1);
        S.feetY = yF;
        mark(S.sh, feetStart, 'housing');
        root.DRWA1.section(S);
      }
      if (R.task === 6) S.padEdges = plate.map(loop => {
        const xs = loop.map(p => dot(p, V.main.u) * k), ys = loop.map(p => dot(p, V.main.v) * k);
        return { left: Math.min(...xs), right: Math.max(...xs), low: Math.min(...ys), high: Math.max(...ys) };
      });
      if (hook) hook(S);
      if (geo && hook) return S;
      wormFeet(S.sh, V.main, k, true);
      sectionDims(S, R, R.task, k, hook ? 'outer' : undefined);
      // установочные размеры: высоты осей над опорной плоскостью (вид-фасад) или отверстия в лапах (разрез в плане)
      axisHeights(S.sh, k, V.main.u, V.main.v, FEET, A.shafts);
      if (FEET && Math.abs(dot(cr(V.main.u, V.main.v), FEET.up)) > 0.9) {
        feetPlanDims(S.sh, k, V.main.u, V.main.v, FEET, { draw: true, plate, spanOnSide: V.side && sb.second !== false && MV?.feet, occl: [S.housingBox, S.flg].filter(Boolean) });
      }
      // привязка выходных концов валов (методичка: «длина и посадочный диаметр входного и выходного валов, их привязка к оси редуктора»):
      // от торца выходного конца — до оси перпендикулярного вала, а если такого нет — до оси отверстий в лапах
      {
        const U0 = V.main.u, V0 = V.main.v, N0 = cr(U0, V0), P2 = q => [dot(q, U0) * k, dot(q, V0) * k];
        A.shafts.filter(s => Math.abs(dot(s.ax, N0)) < 0.1).forEach(s => {
          const out = s.segs.find(g => g.role === 'out'); if (!out) return;
          const end = out === s.segs[0] ? out.x0 : out.x1;
          const tip = s.pos.map((v, i) => v + s.ax[i] * end), tA = dot(tip, s.ax);
          const other = A.shafts.filter(o => o !== s && Math.abs(dot(o.ax, s.ax)) < 0.1);
          let ref = null;
          if (other.length) { const o = other.reduce((a, b) => Math.abs(dot(b.pos, s.ax) - tA) < Math.abs(dot(a.pos, s.ax) - tA) ? b : a); ref = s.pos.map((v, i) => v + s.ax[i] * (dot(o.pos, s.ax) - dot(s.pos, s.ax))); }
          else if (FEET && FEET.holes.length) { const h = FEET.holes.reduce((a, b) => Math.abs(dot(b, s.ax) - tA) < Math.abs(dot(a, s.ax) - tA) ? b : a); ref = s.pos.map((v, i) => v + s.ax[i] * (dot(h, s.ax) - dot(s.pos, s.ax))); }
          if (!ref) return;
          const a = P2(tip), b = P2(ref), L = Math.abs(dot(tip, s.ax) - dot(ref, s.ax)); if (L < 5) return;
          const hor = Math.abs(dot(s.ax, U0)) > 0.9, bb = S.sh.bbox(0);
          if (hor) S.sh.attempt([12, 21, 30].flatMap(d => [() => S.sh.dimH(a[0], a[1], b[0], b[1], bb.y2 + d, nf(L, 1)), () => S.sh.dimH(a[0], a[1], b[0], b[1], bb.y1 - d, nf(L, 1))]));
          else if (R.task === 6 && FEET?.holes.length) {
            // Отсчёт от ближайшего ряда отверстий. Выносная начинается
            // на оси крайнего отверстия выбранной стороны.
            const xs = FEET.holes.filter(h => Math.abs(P2(h)[1] - b[1]) < 0.1).map(h => P2(h)[0]);
            const right = Math.max(...xs), left = Math.min(...xs);
            S.sh.attempt([12, 21, 30].flatMap(d => [
              () => S.sh.dimV(a[0], a[1], right, b[1], bb.x2 + d, nf(L, 1)),
              () => S.sh.dimV(a[0], a[1], left, b[1], bb.x1 - d, nf(L, 1))]));
          }
          else S.sh.attempt([12, 21, 30].flatMap(d => [() => S.sh.dimV(a[0], a[1], b[0], b[1], bb.x2 + d, nf(L, 1)), () => S.sh.dimV(a[0], a[1], b[0], b[1], bb.x1 - d, nf(L, 1))]));
        });
      }
      // Самый длинный размер выносим за установочные.
      if (S.overall) {
        const b = S.overall;
        S.sh.dimV(b.x2, b.y1, b.x2, b.y2, S.sh.bbox(0).x2 + 10, nf((b.y2 - b.y1) / k, 0) + '*');
      }
      // червячная передача: межосевое расстояние — от оси червяка до оси колеса
      if (R.task === 3 && R.g) {
        const w = A.wheels.find(q => q.kind === 'wormwheel'), s0 = A.shafts[0];
        if (w && s0) {
          const xw = dot(w.pos, V.main.u) * k, yw = dot(w.pos, V.main.v) * k, y0 = dot(s0.pos, V.main.v) * k;
          S.sh.attempt([40, -40, 60, -60, 25, -25].map(d => () => S.sh.dimV(xw, yw, xw, y0, xw + d, awText(R, R.g.aw))));
        }
      }
      return S;
    };
    // все виды при масштабах k1 (основной) и k2 (неосновные); позиции — без повторов между видами
    const build = (k1, k2, compact) => {
      const used = new Set(), list = [], list2 = [], listE = [];
      const take = (items, arr) => items.forEach(it => { const p = find(it); if (p && !used.has(p)) { used.add(p); arr.push(Object.assign({ pos: p }, it)); } });
      const Nm = cr(V.main.u, V.main.v);
      const S = mainSec(k1, S => {
        const cutM = A.shafts.length ? dot(A.shafts[0].pos, Nm) : 0;
        accessories(S.sh, k1, F0, V.main.u, V.main.v, S.items, { cut: cutM });
        if (!geo) extraFasteners(S.sh, k1, MF, V.main.u, V.main.v, S.items, { cut: cutM, draw: R.task === 3 });
        // посадки — до позиций: у выносок позиций вариантов больше, они обходят размеры
        sectionDims(S, R, R.task, k1, 'fits');
        if (R.task === 6) {
          // На разрезе манжета и глухая крышка симметричны. Выноску
          // тихоходной манжеты ведём с противоположной от шпонки стороны.
          for (const it of S.items) if (it.kind === 'coverB' || (it.kind === 'seal' && it.s.segs[0].role === 'out'))
            it.pt = [2 * it.s.o[0] - it.pt[0], it.pt[1]];
        }
        take(S.items, list);
        if (geo) root.DRWA1.front(S, R, geo, list, k1, compact);
        else positions(S.sh, list, { compact: R.task === 6 });
      });
      let G2 = null;
      const SBV = (C.opts.views && C.opts.views.sb) || {};
      if (SBV.second === false) { /* второй вид выключен в настройках */ }
      else if (V.side) G2 = sideView(A, R, k2 === k1 ? S : sectionView(A, R, V.main, k2), V.main, V.side, k2, MV);
      else if (geo && root.DRWVERT) G2 = root.DRWVERT.topView(A, R, geo, k2, { lid:F0?.lid });
      else if (V.second) { G2 = sectionView(A, R, V.second, k2, MS && MS.second ? { model: MS.second } : {});
        wormFeet(G2.sh, V.second, k2, false);
        sectionDims(G2, R, R.task, k2);
      }
      if (G2 && V.side) accessories(G2.sh, k2, F0, V.side.h, V.side.up, G2.items, {});
      else if (G2 && geo) extraFasteners(G2.sh, k2, MF, G2.u, G2.v, G2.items, { draw: false });
      else if (G2 && V.second) { const w = A.wheels.find(q => q.kind === 'wormwheel'); const N2 = cr(V.second.u, V.second.v); accessories(G2.sh, k2, F0, V.second.u, V.second.v, G2.items, { cut: w ? dot(w.pos, N2) : 0 }); const skip = new Set(S.items.filter(q => q.kind === 'boltSet').map(q => 'b' + q.d + 'x' + q.L)); extraFasteners(G2.sh, k2, MF, V.second.u, V.second.v, G2.items, { cut: w ? dot(w.pos, N2) : 0, hiddenFallback: true, skip }); }
      if (G2) take(G2.items, list2);
      const E = MX && V.extra && SBV.extra !== false ? modelView(A, R, MX, Fx, V.extra.u, V.extra.v, k2) : null;
      if (E) { take(E.items, listE); feetPlanDims(E.sh, k2, V.extra.u, V.extra.v, FEET, { draw: false }); }
      assemblyProjection(S.sh, V.main.u, V.main.v, k1);
      if (G2) {
        const second = V.side || V.second || G2;
        assemblyProjection(G2.sh, second.h || second.u, second.up || second.v, k2);
      }
      if (E) assemblyProjection(E.sh, V.extra.u, V.extra.v, k2);
      if (V.second && G2) { const w = A.wheels.find(q => q.kind === 'wormwheel'); if (w) { const bbm = S.sh.bbox(0); const x = dot(w.pos, V.main.u) * k1; S.sh.cutV(x, bbm.y1 - 2, bbm.y2 + 2, 'Б', 'r'); } }
      if (G2 && geo) root.DRWA1.plan(G2.sh, list2);
      else if (G2) positions(G2.sh, list2);
      if (E) positions(E.sh, listE);
      // надписи над неосновными видами: Б–Б и масштаб, если он отличается от масштаба основного вида
      const lab = (sh2, txt) => { if (!txt) return; const bb = sh2.bbox(0); sh2.text((bb.x1 + bb.x2) / 2, bb.y2 + 4, txt, { h: 7, anchor: 'cb' }); };
      const kt2 = k2 !== k1 ? '(' + (SC.find(q => q[0] === k2) || [0, ''])[1] + ')' : '';
      if (G2) lab(G2.sh, V.second ? 'Б–Б' + (kt2 ? ' ' + kt2 : '') : kt2);
      if (E) lab(E.sh, kt2);
      return { S, G2, E, onlyE: listE.length > 0 };
    };
    if (geo && !C.opts.cutFmt) return root.DRWA1.reducer(R, P, T, build, notes, geo);
    // Учитываем высоту обоих изображений до перебора выносок. Если сами
    // детали не влезают в поле листа, пробовать натуральную величину незачем.
    const fmt = C.opts.cutFmt || 'A1', pair = !MX && sb.second !== false;
    const scales = SC.filter(([k, kt]) => {
      if (C.opts.cutFmt && k<0.1) return false;
      if (/[,.]/.test(kt)) return false;
      if (k !== 1 || !pair) return true;
      const box = sectionView(A, R, V.main, k, MS ? { model: MS.main } : {}).sh.geoBox();
      if (V.side) return box.x2 - box.x1 < 500 && box.y2 - box.y1 < 350;
      return box.y2 - box.y1 < 475;
    });
    const plans = scales.flatMap(([k, kt]) => (C.opts.cutFmt && k!==0.2 || C.opts.scaleUniform || sb.second === false && !MX ? [[k, kt, k]]
      : scales.filter(([kk]) => kk <= k && kk >= k / 2).map(([kk]) => [k, kt, kk])));
    for (const [k, kt, k2] of plans) {
      const B = build(k, k2, !!C.opts.cutFmt);
      const { S, G2, E } = B;
      if (C.opts.cutFmt) for (const v of [S,G2,E]) if (v) {
        v.sh.repair(3,false);
        v.sh._repaired=true;
      }
      if (pair && G2 && k === k2 && !C.opts.cutFmt) {
        const sh = assemblyPair(S.sh, G2.sh, notes, !!V.second);
        if (sh) return { sh, scale: kt, k, fmt };
        continue;
      }
      for (const withE of (E ? [true, false] : [false])) for (const landscape of [true, false]) {
        if (!withE && B.onlyE) break;                 // без третьего вида пропали бы позиции
        const sh = new Sheet(fmt, landscape);
        const f = sh.frame;
        sh.occupy(sh.stamp, 2); sh.occupy(sh.reserved(), 2);
        // технические требования и характеристика над основной надписью
        if (C.opts.cutFmt==='A3') sh.compactNotes(notes);
        else {
          const W = 185, h1 = notesH(notes.tech, W), h2 = notesH(notes.req, W);
          let y0 = sh.stamp.y2 + 8;
          sh.notes(sh.stamp.x1 + 2, y0, W - 4, notes.req, { title: 'Технические требования' }); const rq = { x1: sh.stamp.x1, y1: y0 - 2, x2: f.x2 - 2, y2: y0 + h2 + 9 }; sh.occupy(rq, 2);
          y0 = rq.y2 + 8;
          sh.notes(sh.stamp.x1 + 2, y0, W - 4, notes.tech, { title: 'Техническая характеристика' }); sh.occupy({ x1: sh.stamp.x1, y1: y0 - 2, x2: f.x2 - 2, y2: y0 + h1 + 9 }, 2);
        }
        const views = [{ p: S.sh.p }];
        let near;
        if (R.task === 6 && G2) {
          // основной разрез по разъёму — внизу слева, над ним вид вдоль валов, справа от него — вид слева
          views.push({ p: G2.sh.p, rel: 'above', of: 0 });
          if (withE) views.push({ p: E.sh.p, rel: 'right', of: 1 });
          near = (w, h) => [f.x1 + 10 + w / 2, f.y1 + 10 + h / 2];
        } else {
          if (G2) views.push({ p: G2.sh.p, rel: geo ? 'below' : 'right', of: 0 });
          if (withE) views.push({ p: E.sh.p, rel: R.task === 1 ? 'right' : 'below', of: 0 });
        }
        const groups = [S, G2, withE && E].filter(Boolean);
        if (k === k2) {
          const placed = DR.placeViews(sh, views, { near, gapGeo: 10, gap: 5 });
          if (!placed) continue;
          placed.forEach(({ dx, dy }, i) => groups[i].sh.bindAssemblyView(sh, dx, dy));
        } else {
          // При разных масштабах размещаем подписанные виды отдельно, чтобы использовать
          // свободное поле рядом с разрезом и над основной надписью.
          if (!groups.every((g, i) => {
            const pl = DR.placeGroup(sh, g.sh.p, i ? undefined : { near: [f.x1 + 220, f.y2 - 200] });
            if (!pl) return false;
            g.sh.bindAssemblyView(sh, pl.dx, pl.dy);
            return true;
          })) continue;
        }
        return { sh, scale: kt, k, fmt };
      }
    }
    return null;
  }
  // При общем масштабе привязываем оба чертежа к одной оси, включая
  // в расчёт места для выносок, размеров и текста фактические границы.
  function assemblyPair(main, second, notes, landscape) {
    for (const src of [main, second]) {
      src.repair(3, false);
      if (root.DRWLINT && root.DRWLINT.lint(src).length) src.repair(2);
    }
    const a = main.bbox(), b = second.bbox();
    const paste = (sh, src, x, y) => {
      for (const q of src.p) sh.p.push(DR.shiftPrim(q, x, y));
      src.bindAssemblyView(sh, x, y);
    };
    for (const h of [5, 3.5]) {
      const sh = new Sheet('A1', landscape), f = sh.frame;
      const req = (x, y, w) => sh.notes(x, y, w, notes.req, { title: 'Технические требования', h });
      const tech = (x, y, w) => sh.notes(x, y, w, notes.tech, { title: 'Техническая характеристика', h: 3.5 });
      if (landscape) {
        tech(36, 16, 200);
        req(252, 16, 378);
        const lo = Math.max(sh.bbox().y2, sh.stamp.y2) + 8, hi = sh.reserved().y1 - 4;
        const y0 = Math.min(a.y1, b.y1), y1 = Math.max(a.y2, b.y2);
        const spare = f.x2 - f.x1 - (a.x2 - a.x1) - (b.x2 - b.x1);
        if (spare < 20 || y1 - y0 > hi - lo) continue;
        const y = (lo + hi - y0 - y1) / 2, margin = (spare - 8) / 3;
        paste(sh, main, f.x1 + margin - a.x1, y);
        paste(sh, second, f.x2 - margin - b.x2, y);
      } else {
        if (h === 5) { req(31, 15, 358); tech(410, 69, 171); }
        else { tech(26, 10, 124); req(160, 10, 235); }
        const lo = Math.max(sh.bbox().y2, sh.stamp.y2) + 3;
        const spare = f.y2 - lo - (a.y2 - a.y1) - (b.y2 - b.y1);
        const left = f.x1 + 4 - Math.min(a.x1, b.x1);
        const right = Math.min(f.x2 - a.x2, sh.reserved().x1 - b.x2) - 4;
        if (spare < 12 || right < left) continue;
        const x = (left + right) / 2, margin = (spare - 6) / 3;
        paste(sh, main, x, lo + margin - a.y1);
        paste(sh, second, x, f.y2 - margin - b.y2);
      }
      return sh;
    }
    return null;
  }
  function notesH(items, W) { let n = 0; items.forEach(t => { n += C.wrap(String(t), W - 8, 3.5).length; }); return n * 3.5 * 1.65; }
  function asmNotes(R, spec) {
    const K = R.K || {};
    const last = root.DRWA1.actual(R, false), u = last.u;
    const shim = (() => { let p = ''; spec.sections.forEach(sc => sc.items.forEach(it => { if (/прокладок/.test(it.name)) p = it.pos; })); return p; })();
    const req = ['1. *Размеры для справок.',
      '2. Плоскость разъёма покрыть тонким слоем герметика УТ-34 ГОСТ 24285-80 при окончательной сборке.',
      '3. После сборки валы редуктора должны проворачиваться свободно, без стуков и заеданий.',
      `4. Осевую игру подшипников регулировать набором прокладок${shim ? ' поз. ' + shim : ''}.`,
      '5. Наружные поверхности корпуса красить серой эмалью ПФ-115 ГОСТ 6465-76.',
      `6. В редуктор залить масло ${R.oil || 'И-Г-А-46'}${R.oil === 'И-70А' ? '' : ' ГОСТ 17479.4-87'}${R.V ? ' в количестве ' + nf(R.V, 1) + ' л' : ''}.`,
      '7. Перед эксплуатацией обкатать без нагрузки не менее 1 ч; течь масла и нагрев подшипниковых узлов выше 80 °C не допускаются.'];
    const nFast = (R.motor && R.motor.n) || K.nI || K.n1;
    // техническая характеристика редуктора — по методичке: частота быстроходного вала, момент на тихоходном, передаточное отношение
    const tech = [`1. Частота вращения быстроходного вала ${nf(nFast, 0)} мин⁻¹.`, `2. Вращающий момент на тихоходном валу ${nf(last.T, 1)} Н·м.`, `3. Передаточное отношение ${nf(u, 2)}.`, `4. Частота вращения тихоходного вала ${nf(last.n, 1)} мин⁻¹.`];
    return { req, tech };
  }

  /* ================================================================ КОРПУС И КРЫШКА КОРПУСА */
  const PLAN = { 1: { u: [1, 0, 0], v: [0, 0, 1], n: [0, 1, 0] }, 6: { u: [0, 1, 0], v: [-1, 0, 0], n: [0, 0, 1] }, 3: { u: [1, 0, 0], v: [0, 1, 0], n: [0, 0, 1] } };
  const ELEV = { 1: { h: [1, 0, 0], up: [0, 1, 0], along: [0, 0, 1] }, 6: { h: [0, 1, 0], up: [0, 0, 1], along: [1, 0, 0] }, 3: { h: [1, 0, 0], up: [0, 0, 1], along: [0, 1, 0] } };
  function splitHeight(A, R, side) { // высота плоскости разъёма: ось тихоходного вала (задание 3 — ось колеса)
    const w = A.wheels.find(q => q.kind === 'wormwheel');
    if (w) return dot(w.pos, side.up);
    return 0;
  }
  function housingGeom(A, R, k) {
    // в плоскость разъёма попадают только валы, лежащие в ней (червяк — ниже разъёма)
    const us = splitHeight(A, R, ELEV[R.task]);
    const A2 = Object.assign({}, A, { shafts: A.shafts.filter(s => Math.abs(dot(s.pos, ELEV[R.task].up) - us) < 1) });
    const S = sectionView(A2, R, PLAN[R.task], k);
    const H = R.H || {};
    const Kf = (H.K || 24) * k, Dl = (H.del || 8) * k;
    // фланец разъёма: полость, расширенная на δ + K
    const FS = new RectSet();
    S.cavs.forEach(cv => FS.add({ x1: cv.x1 - Dl - Kf, y1: cv.y1 - Dl - Kf, x2: cv.x2 + Dl + Kf, y2: cv.y2 + Dl + Kf }));
    S.bosses.forEach(b => FS.add(b.rect));
    // приливы фланца под стяжные болты у подшипниковых гнёзд: ширина K ≈ 3·d от наружной стенки (методичка, п. 1.8),
    // d — диаметр этих болтов (dкп)
    { const K2 = 3 * (H.d2 || 12) * k, dh2_ = ((H.d2 || 12) + 1) * k;
      S.bosses.forEach(b => { const dir = Math.sign(b.face - b.wallIn) || 1, w0 = b.wallIn + dir * Dl, w1 = w0 + dir * K2, lat = b.bossR + 2.2 * dh2_;
        FS.add(b.c === 0 ? { x1: Math.min(w0, w1), x2: Math.max(w0, w1), y1: b.ax - lat, y2: b.ax + lat } : { y1: Math.min(w0, w1), y2: Math.max(w0, w1), x1: b.ax - lat, x2: b.ax + lat }); }); }
    // фланец не должен выступать за торцы приливов: там садятся крышки подшипников (и проходят концы валов) —
    // перед каждым торцом прилива фланец вырезается на ширину прилива
    S.bosses.forEach(b => {
      const dir = Math.sign(b.face - b.wallIn) || 1, f = b.face, far = f + dir * 1000 * k, w = b.bossR + 1 * k;
      const a1 = Math.min(f, far), a2 = Math.max(f, far);
      FS.sub(b.c === 0 ? { x1: a1, x2: a2, y1: b.ax - w, y2: b.ax + w } : { y1: a1, y2: a2, x1: b.ax - w, x2: b.ax + w });
    });
    S.bosses.forEach(b => FS.add(b.rect));
    const fl = FS.solve();
    let fb = null; fl.rects.forEach(r => { fb = fb ? { x1: Math.min(fb.x1, r.x1), y1: Math.min(fb.y1, r.y1), x2: Math.max(fb.x2, r.x2), y2: Math.max(fb.y2, r.y2) } : Object.assign({}, r); });
    const inWall = (x, y) => S.cavs.some(cv => x > cv.x1 - Dl - 0.5 && x < cv.x2 + Dl + 0.5 && y > cv.y1 - Dl - 0.5 && y < cv.y2 + Dl + 0.5);
    const inFl = (x, y) => fl.rects.some(r => x >= r.x1 && x <= r.x2 && y >= r.y1 && y <= r.y2);
    // отверстия под стяжные болты у подшипников (через приливы) и по фланцу
    const d2 = (H.d2 || 12), d3 = (H.d3 || 10), dh2 = d2 + 1, dh3 = d3 + 1;
    const holes2 = [], holes3 = [], pins = [];
    // отверстие допустимо, если вся окружность (с запасом под шайбу) лежит во фланце и не задевает стенки полости
    const holeOk = (p, dh) => {
      // m — зазор от стенки до оси отверстия: под шайбу и гайку (D шайбы ≈ 1,75d)
      const r = (dh * 0.9) * k, m = (dh * 0.9 + 1) * k;
      if (S.cavs.some(cv => p[0] > cv.x1 - Dl - m && p[0] < cv.x2 + Dl + m && p[1] > cv.y1 - Dl - m && p[1] < cv.y2 + Dl + m)) return false;
      // не задевать расточки под подшипники (у соседних валов приливы могут сходиться)
      if (S.bores.some(b => p[0] > b.x1 - r - 2 * k && p[0] < b.x2 + r + 2 * k && p[1] > b.y1 - r - 2 * k && p[1] < b.y2 + r + 2 * k)) return false;
      // и стакан вала-шестерни
      if (S.inPlane.some(sf => sf.tube && p[0] > sf.tube.x1 - r && p[0] < sf.tube.x2 + r && p[1] > sf.tube.y1 - r && p[1] < sf.tube.y2 + r)) return false;
      for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; if (!inFl(p[0] + r * Math.cos(a), p[1] + r * Math.sin(a))) return false; }
      return true;
    };
    S.bosses.forEach(b => {
      // стяжной болт у подшипника: сразу за наружной поверхностью стенки (зазор под шайбу и гайку), сбоку от расточки
      const dir = Math.sign(b.face - b.wallIn) || 1, mm = (dh2 * 0.9 + 1.5) * k, along = b.wallIn + dir * (Dl + mm), off = b.D + 1.15 * d2 * k;
      for (const sg of [-1, 1]) for (const o2 of [off, b.bossR + 0.9 * dh2 * k, b.bossR + 1.2 * dh2 * k]) { const p = b.c === 0 ? [along, b.ax + sg * o2] : [b.ax + sg * o2, along]; if (holeOk(p, dh2) && !holes2.some(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < 2.2 * dh2 * k)) { holes2.push(p); break; } }
    });
    const step = Math.max(120, 12 * d3) * k;
    // болты dк по длинным сторонам — по середине основного фланца (ширина K от стенки), не по приливам
    const cb = S.cavs.reduce((a, c) => a ? { x1: Math.min(a.x1, c.x1), y1: Math.min(a.y1, c.y1), x2: Math.max(a.x2, c.x2), y2: Math.max(a.y2, c.y2) } : Object.assign({}, c), null);
    const fr = { x1: cb.x1 - Dl - Kf, y1: cb.y1 - Dl - Kf, x2: cb.x2 + Dl + Kf, y2: cb.y2 + Dl + Kf };
    [[fr.y1 + Kf / 2, 'x'], [fr.y2 - Kf / 2, 'x']].forEach(([yy]) => {
      const n = Math.max(2, Math.round((fr.x2 - fr.x1 - Kf) / step) + 1);
      for (let i = 0; i < n; i++) { const x = fr.x1 + Kf / 2 + (fr.x2 - fr.x1 - Kf) * i / (n - 1); const p = [x, yy]; if (holeOk(p, dh3) && !holes2.concat(holes3).some(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < 3 * dh3 * k)) holes3.push(p); }
    });
    [[fr.x1 + Kf / 2, 'y'], [fr.x2 - Kf / 2, 'y']].forEach(([xx]) => {
      const n = Math.max(2, Math.round((fr.y2 - fr.y1 - Kf) / step) + 1);
      for (let i = 1; i < n - 1; i++) { const y = fr.y1 + Kf / 2 + (fr.y2 - fr.y1 - Kf) * i / (n - 1); const p = [xx, y]; if (holeOk(p, dh3) && !holes2.concat(holes3).some(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < 3 * dh3 * k)) holes3.push(p); }
    });
    // штифты — по диагонали
    const cand = [[fb.x1 + Kf * 0.5, fb.y1 + Kf * 0.5], [fb.x2 - Kf * 0.5, fb.y2 - Kf * 0.5], [fb.x1 + Kf * 0.5, fb.y2 - Kf * 0.5], [fb.x2 - Kf * 0.5, fb.y1 + Kf * 0.5]];
    // штифты — как можно дальше друг от друга по диагонали; кандидаты — углы и точки вдоль кромок фланца
    for (let t = 0; t <= 1.0001; t += 0.025) { const x = fb.x1 + (fb.x2 - fb.x1) * t, y = fb.y1 + (fb.y2 - fb.y1) * t; cand.push([x, fb.y1 + Kf * 0.5], [x, fb.y2 - Kf * 0.5], [fb.x1 + Kf * 0.5, y], [fb.x2 - Kf * 0.5, y]); }
    const okPin = p => holeOk(p, 9) && !holes2.concat(holes3).some(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < 2.5 * dh3 * k);
    const pc = cand.filter(okPin);
    if (pc.length) {
      const a = pc.reduce((m, p) => (p[0] + p[1] < m[0] + m[1] ? p : m));
      const b = pc.reduce((m, p) => (Math.hypot(p[0] - a[0], p[1] - a[1]) > Math.hypot(m[0] - a[0], m[1] - a[1]) ? p : m));
      pins.push(a); if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 50 * k) pins.push(b);
    }
    return { S, fl, fb, holes2, holes3, pins, dh2, dh3, Kf, Dl };
  }

  /* вид на плоскость разъёма (сверху для корпуса, снизу для крышки) */
  function housingPlan(G, R, k, part) {
    const sh = new Sheet('A1', true); sh.frame = { x1: -1e5, y1: -1e5, x2: 1e5, y2: 1e5 };
    const S = G.S, H = R.H || {};
    // плоскость разъёма: фланец и стенки минус полость и расточки
    const JS = new RectSet();
    G.fl.rects.forEach(r => JS.add(r)); S.hs.rects.forEach(r => JS.add(r));
    S.cavs.forEach(cv => JS.sub(cv)); S.bores.forEach(b => JS.sub(b));
    JS.solve().edges.forEach(e => sh.line(e[0], e[1], e[2], e[3], 1));
    G.holes2.forEach(p => { sh.circle(p[0], p[1], G.dh2 / 2 * k, 1); sh.line(p[0] - G.dh2 * k * 0.8, p[1], p[0] + G.dh2 * k * 0.8, p[1], 3).line(p[0], p[1] - G.dh2 * k * 0.8, p[0], p[1] + G.dh2 * k * 0.8, 3); });
    G.holes3.forEach(p => { sh.circle(p[0], p[1], G.dh3 / 2 * k, 1); sh.line(p[0] - G.dh3 * k * 0.8, p[1], p[0] + G.dh3 * k * 0.8, p[1], 3).line(p[0], p[1] - G.dh3 * k * 0.8, p[0], p[1] + G.dh3 * k * 0.8, 3); });
    G.pins.forEach(p => { sh.circle(p[0], p[1], 4 * k, 1); });
    // осевые линии расточек
    S.inPlane.forEach(s => { const L = s.segs[s.segs.length - 1].x1; const a = s.P(-10, 0), b = s.P(L + 10, 0); sh.line(a[0], a[1], b[0], b[1], 3); });
    if (part === 'cover') {
      // смотровой люк
      const fb = G.fb, cx = (fb.x1 + fb.x2) / 2, cy = (fb.y1 + fb.y2) / 2, w = Math.min(100 * k, (fb.x2 - fb.x1) * 0.25), h = Math.min(70 * k, (fb.y2 - fb.y1) * 0.25);
      sh.rect(cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2, 4);
      sh.rect(cx - w / 2 - 10 * k, cy - h / 2 - 10 * k, cx + w / 2 + 10 * k, cy + h / 2 + 10 * k, 1);
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) sh.circle(cx + sx * (w / 2 + 5 * k), cy + sy * (h / 2 + 5 * k), 3 * k, 1);
      sh.leader(cx + w / 2 + 5 * k, cy + h / 2 + 5 * k, cx + w / 2 + 25, cy + h / 2 + 20, 'М6–7Н', '4 отв.');
    }
    // размеры
    const fb = G.fb;
    sh.dimH(fb.x1, fb.y1, fb.x2, fb.y1, fb.y1 - 14, nf((fb.x2 - fb.x1) / k, 0));
    sh.dimV(fb.x2, fb.y1, fb.x2, fb.y2, fb.x2 + 14, nf((fb.y2 - fb.y1) / k, 0));
    const par = S.inPlane.filter(s => !s.cartridge);
    // привязка первой оси к краю фланца
    if (par[0]) { const s0 = par[0]; if (s0.horiz) sh.dimV(fb.x1, fb.y1, fb.x1, s0.o[1], fb.x1 - 22, nf((s0.o[1] - fb.y1) / k, 0)); else sh.dimH(fb.x1, fb.y1, s0.o[0], fb.y1, fb.y1 - 22, nf((s0.o[0] - fb.x1) / k, 0)); }
    // выноски отверстий
    const call = (list, d, txt2) => { if (!list.length) return; const p = list[0]; sh.attempt([[14, 14], [-14, 14], [14, -14], [-14, -14]].map(([dx, dy]) => () => sh.leader(p[0] + Math.sign(dx) * d / 2 * k * 0.7, p[1] + Math.sign(dy) * d / 2 * k * 0.7, p[0] + dx, p[1] + dy, `⌀${nf(d, 0)}`, `${list.length} ${txt2}`, { side: dx > 0 ? 'r' : 'l' }))); };
    call(G.holes2, G.dh2, 'отв.'); call(G.holes3, G.dh3, 'отв.');
    if (G.pins.length) { const p = G.pins[0]; sh.attempt([[14, 14], [-14, 14], [14, -14], [-14, -14]].map(([dx, dy]) => () => sh.leader(p[0] + Math.sign(dx) * 2.8 * k, p[1] + Math.sign(dy) * 2.8 * k, p[0] + dx, p[1] + dy, '⌀8H7', `${G.pins.length} отв.`, { side: dx > 0 ? 'r' : 'l' }))); }
    // шероховатость плоскости разъёма, плоскостность
    // знак на полке линии-выноски, стрелка — на контур плоскости разъёма (ГОСТ 2.309, п. 2.4)
    sh.attempt([0.3, 0.55, 0.75, 0.2].flatMap(fx => [[fx, 1], [fx, -1]]).map(([fx, sg]) => () => { const x = fb.x1 + (fb.x2 - fb.x1) * fx, y = sg > 0 ? fb.y2 : fb.y1; sh.roughLeader(x, y, x + 8, y + sg * 12, 'Ra 1,6'); }));
    return { sh };
  }

  /* вид спереди (вдоль осей валов): основание или крышка с расточками */
  function housingElev(G, A, R, k, part) {
    const sh = new Sheet('A1', true); sh.frame = { x1: -1e5, y1: -1e5, x2: 1e5, y2: 1e5 };
    const side = ELEV[R.task], view1 = PLAN[R.task], S = G.S;
    const H = R.H || {}, del = (H.del || 8) * k, gap = (H.gap || 10) * k, gB = (H.gapBot || 30) * k;
    const ih = Math.abs(dot(side.h, view1.u)) > 0.5 ? 0 : 1;
    const hOf = p => dot(p, side.h) * k;
    const us = splitHeight(A, R, side) * k;
    const uOf = p => dot(p, side.up) * k - us;
    const hx1 = Math.min(...S.cavs.map(c => ih === 0 ? c.x1 : c.y1)) - del, hx2 = Math.max(...S.cavs.map(c => ih === 0 ? c.x2 : c.y2)) + del;
    const par = A.shafts.filter(s => Math.abs(dot(s.ax, side.along)) > 0.9).map(s => {
      const wl = A.wheels.filter(w => Math.abs(dot(w.ax, side.along)) > 0.9 && Math.abs(hOf(w.pos) - hOf(s.pos)) < 1);
      const rW = Math.max(0, ...wl.map(w => ((w.g.daM || w.g.da || w.g.dae) / 2) * k), ...s.segs.filter(g => g.gear).map(g => g.r * k));
      const D = s.b ? s.b.D / 2 * k : 30 * k, bossR = D + (2.1 * (H.dks || 8) + 6) * k;
      return { s, h: hOf(s.pos), u: uOf(s.pos), rW, D, bossR };
    });
    const allR = Math.max(...A.wheels.map(w => ((w.g.daM || w.g.da || w.g.dae) / 2) * k), ...par.map(p => p.rW));
    const minU = Math.min(0, ...par.map(p => p.u - p.rW), ...A.shafts.map(q => uOf(q.pos) - Math.max(...q.segs.map(g => g.r)) * k), ...A.wheels.map(w => uOf(w.pos) - ((w.g.daM || w.g.da || w.g.dae) / 2) * k * (Math.abs(dot(w.ax, side.along)) > 0.9 ? 1 : 0)));
    // крышки подшипников валов, лежащих ниже разъёма (червяк), не должны садиться на опорную плиту: плита — ниже их
    const covLow = Math.min(Infinity, ...A.shafts.filter(q => q.b && Math.abs(dot(q.ax, side.h)) > 0.9).map(q => uOf(q.pos) - (q.b.D / 2 + 2.2 * (H.dks || 8) + 4) * k));
    const yb = Math.min(minU - gB - del, covLow - (H.p || 18) * k - 3 * k), pF = (H.p || 18) * k, K = (H.K || 24) * k, K1 = (H.K1 || 20) * k + 8 * k, tf = 1.5 * del;
    void allR;
    const bores = par.filter(p => Math.abs(p.u) < 1);      // расточки в плоскости разъёма — полуокружности
    const full = par.filter(p => Math.abs(p.u) >= 1);      // ниже разъёма (червяк) — полные окружности в основании
    const cutLine = (y, x1, x2, st) => { // отрезок с разрывами под расточки
      let segs = [[x1, x2]];
      bores.forEach(b => { segs = segs.flatMap(([a, c]) => { const l = b.h - b.D, r = b.h + b.D; if (r <= a || l >= c) return [[a, c]]; const o = []; if (l > a) o.push([a, l]); if (r < c) o.push([r, c]); return o; }); });
      segs.forEach(([a, c]) => sh.line(a, y, c, y, st));
    };
    if (part === 'base') {
      sh.line(hx1, yb + pF, hx1, -tf, 1).line(hx2, yb + pF, hx2, -tf, 1);
      sh.poly([[hx1 - K1, yb], [hx2 + K1, yb], [hx2 + K1, yb + pF], [hx1 - K1, yb + pF]], 1);
      sh.line(hx1 - K, -tf, hx2 + K, -tf, 1).line(hx1 - K, -tf, hx1 - K, 0, 1).line(hx2 + K, -tf, hx2 + K, 0, 1);
      cutLine(0, hx1 - K, hx2 + K, 1);
      bores.forEach(b => { sh.arc(b.h, 0, b.D, 180, 360, 1); sh.arc(b.h, 0, b.bossR + 3 * k, 180, 360, 1); sh.line(b.h, b.D + 6, b.h, -b.bossR - 8 * k, 3); sh.line(b.h - b.bossR - 8 * k, 0, b.h + b.bossR + 8 * k, 0, 3); });
      full.forEach(b => { sh.circle(b.h, b.u, b.D, 1); sh.circle(b.h, b.u, b.bossR + 3 * k, 1); sh.line(b.h - b.bossR - 8 * k, b.u, b.h + b.bossR + 8 * k, b.u, 3).line(b.h, b.u - b.bossR - 8 * k, b.h, b.u + b.bossR + 8 * k, 3); });
      // расточки валов ниже разъёма, перпендикулярных виду (червяк): невидимые линии в торцевых стенках
      A.shafts.filter(q => Math.abs(dot(q.ax, side.h)) > 0.9 && uOf(q.pos) < -1).forEach(q => {
        const u = uOf(q.pos), D = q.b ? q.b.D / 2 * k : 30 * k;
        // внутренние приливы торцевых стенок под подшипники червяка (как в 3D-модели)
        const hq = hOf(q.pos), sg = dot(q.ax, side.h), bp = bearingPlaces(q).map(p => [hq + sg * p.a * k, hq + sg * p.b * k].sort((a, b) => a - b));
        const lb = bp.filter(b => (b[0] + b[1]) / 2 < (hx1 + hx2) / 2), rb = bp.filter(b => (b[0] + b[1]) / 2 >= (hx1 + hx2) / 2);
        const xL = lb.length ? Math.max(...lb.map(b => b[1])) + 6 * k : hx1 + del * 1.5, xR = rb.length ? Math.min(...rb.map(b => b[0])) - 6 * k : hx2 - del * 1.5;
        const yTopB = u + D + 2.5 * del, yBotB = yb + pF + del * 0.4;
        sh.line(xL, yBotB, xL, yTopB, 4).line(hx1 + del, yTopB, xL, yTopB, 4).line(xR, yBotB, xR, yTopB, 4).line(xR, yTopB, hx2 - del, yTopB, 4);
        for (const x of [[hx1 - 8 * k, xL], [xR, hx2 + 8 * k]]) { sh.line(x[0], u - D, x[1], u - D, 4).line(x[0], u + D, x[1], u + D, 4); }
        sh.line(hx1 - 14 * k, u, hx2 + 14 * k, u, 3);
        sh.attempt([20, 32, 44].map(dx => () => sh.dimV(hx2 + 8 * k, u - D, hx2 + 8 * k, u + D, hx2 + dx, `⌀${nf(2 * D / k, 0)}H7`)));
      });
      // невидимый контур полости
      sh.line(hx1 + del, yb + pF + del * 0.4, hx2 - del, yb + pF + del * 0.4, 4).line(hx1 + del, yb + pF + del * 0.4, hx1 + del, -tf, 4).line(hx2 - del, yb + pF + del * 0.4, hx2 - del, -tf, 4);
      // фундаментные отверстия
      const d1 = (H.d1 || 16) + 2;
      for (const x of [hx1 - K1 / 2, hx2 + K1 / 2]) { sh.line(x - d1 / 2 * k, yb, x - d1 / 2 * k, yb + pF, 4).line(x + d1 / 2 * k, yb, x + d1 / 2 * k, yb + pF, 4).line(x, yb - 3, x, yb + pF + 3, 3); }
      // сливное отверстие с резьбой
      const dp = (H.dpr || 16) * k, xp = hx1 + del + dp * 1.5, yp = yb + pF + dp * 0.9;
      sh.circle(xp, yp, dp / 2, 1); sh.arc(xp, yp, dp / 2 * 1.15, 0, 270, 2);
      sh.attempt([[18, 16], [18, 30], [26, -14], [40, 22]].map(([dx, dy]) => () => sh.leader(xp + dp * 0.4 * Math.sign(dx), yp + dp * 0.4 * Math.sign(dy), xp + dx, yp + dy, `М${H.dpr || 16}×1,5–7Н`, '')));
      sh.feet = { hx1, hx2, K1, yb, pF, d1, us };
      // размеры
      const xr = hx2 + K1;
      sh.dimV(xr, yb, (bores[0] || par[0] || { h: hx2 }).h, 0, xr + 12, nf(Math.round(-yb / k * 10) / 10, 1) + '±0,2');
      sh.dimV(xr, yb, xr, yb + pF, xr + 22, nf(pF / k, 0));
      sh.dimV(hx1 - K, -tf, hx1 - K, 0, Math.min(hx1 - K, sh.geoBox().x1) - 12, nf(tf / k, 0));
      sh.dimH(hx1 - K1, yb, hx2 + K1, yb, yb - 12, nf((hx2 - hx1 + 2 * K1) / k, 0));
      sh.dimH(hx1 - K1 / 2, yb, hx2 + K1 / 2, yb, yb - 21, nf((hx2 - hx1 + K1) / k, 0));
      sh.leader(hx1 - K1 / 2 + d1 / 2 * k, yb + pF * 0.6, hx1 - K1 / 2 - 14, yb + pF + 14, `⌀${d1}`, '4 отв.', { side: 'l' });
    } else {
      const env = x => { let m = 0; par.forEach(p => { const R0 = Math.max(p.rW + gap + del, p.bossR + 4 * k); const dx = x - p.h; if (Math.abs(dx) < R0) m = Math.max(m, Math.sqrt(R0 * R0 - (dx) * (dx)) + p.u); }); return Math.max(m, tf + 18 * k); };
      const top = []; const n = 80;
      for (let i = 0; i <= n; i++) { const x = hx1 + (hx2 - hx1) * i / n; top.push([x, env(x)]); }
      sh.poly([[hx1, tf]].concat(top).concat([[hx2, tf]]), 1, false);
      const inner = top.map(([x, y]) => [x, y - del]).filter(([x]) => x > hx1 + del && x < hx2 - del);
      if (inner.length > 1) sh.poly(inner, 4, false);
      sh.line(hx1 - K, tf, hx2 + K, tf, 1).line(hx1 - K, 0, hx1 - K, tf, 1).line(hx2 + K, 0, hx2 + K, tf, 1);
      cutLine(0, hx1 - K, hx2 + K, 1);
      bores.forEach(b => { sh.arc(b.h, 0, b.D, 0, 180, 1); sh.arc(b.h, 0, b.bossR + 3 * k, 0, 180, 1); sh.line(b.h, -6, b.h, b.bossR + 8 * k, 3); sh.line(b.h - b.bossR - 8 * k, 0, b.h + b.bossR + 8 * k, 0, 3); });
      // смотровой люк
      const xm = par.length ? (par[0].h + par[par.length - 1].h) / 2 : (hx1 + hx2) / 2, w = Math.min(100 * k, (hx2 - hx1) * 0.3), yt = env(xm);
      sh.poly([[xm - w / 2 - 10 * k, yt], [xm + w / 2 + 10 * k, yt], [xm + w / 2 + 10 * k, yt + 4 * k], [xm - w / 2 - 10 * k, yt + 4 * k]], 1);
      // размеры
      const yTop = Math.max(...top.map(p => p[1]));
      sh.dimV(hx2 + K, 0, (hx1 + hx2) / 2, yTop, hx2 + K + 14, nf(yTop / k, 0));
      sh.dimV(hx1 - K, 0, hx1 - K, tf, Math.min(hx1 - K, sh.geoBox().x1) - 12, nf(tf / k, 0));
      sh.dimH(hx1 - K, 0, hx2 + K, 0, -14, nf((hx2 - hx1 + 2 * K) / k, 0));
    }
    // расточки: диаметры, межосевые, база и допуски
    bores.forEach((b, i) => {
      const y = part === 'base' ? 6 + (i % 2) * 7 : -6 - (i % 2) * 7;
      sh.attempt([y, y + (part === 'base' ? 14 : -14)].map(yy => () => sh.dimH(b.h - b.D, 0, b.h + b.D, 0, yy, `⌀${nf(2 * b.D / k, 0)}H7`)));
    });
    full.forEach(b => sh.attempt([0, 1].map(q => () => sh.dimH(b.h - b.D, b.u, b.h + b.D, b.u, b.u + b.D + 8 + q * 8, `⌀${nf(2 * b.D / k, 0)}H7`))));
    if (bores.length) {
      const b0 = bores[0];
      sh.datum(b0.h - b0.D, 0, part === 'base' ? 270 : 90, 'А', { len: 10 });
      bores.slice(1).forEach(b => { const tx = b.h + b.D * 0.7, ty = part === 'base' ? -b.D * 0.71 : b.D * 0.71; sh.attempt([[10, -18], [10, 18], [-30, -18]].map(([dx, dy]) => () => sh.tol(tx + dx, ty + dy, ['par', '0,03', 'А'], { from: dx > 0 ? 'l' : 'r', to: [tx, ty] }))); });
      for (let i = 0; i + 1 < bores.length; i++) { const a = bores[i], b = bores[i + 1]; sh.attempt([0, 9].map(d => () => sh.dimH(a.h, 0, b.h, 0, (part === 'base' ? yb - 30 : 0) - d - (part === 'base' ? 0 : 26), awText(R, Math.abs(b.h - a.h) / k)))); }
    }
    // плоскостность разъёма
    sh.attempt([[-30, 10], [-30, -18], [10, 12]].map(([dx, dy]) => () => sh.tol(hx1 - K + dx, dy, ['flat', '0,05'], { from: dx < 0 ? 'r' : 'l', to: [hx1 - K * 0.4, 0] })));
    bores.forEach(b => sh.attempt([0.3, -0.3].map(q => () => sh.rough(b.h + b.D * Math.cos((part === 'base' ? 270 : 90) * D2R + q) , (part === 'base' ? -1 : 1) * b.D * 0.999, 'Ra 1,6', { rot: 0 }))));
    return { sh, feet: sh.feet };
  }

  /* ================================================================ КОРПУС И КРЫШКА (задания 3, 6) — по описанию корпуса
     Те же операции, по которым строится деталь в КОМПАС (M3D.housing3d): точные виды с учётом вырезов (rayView)
     и разрез (section2d). Главный вид — вдоль валов, под ним — вид сверху, справа — разрез А–А по оси расточки. */
  const crs = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const NRMI = { XOY: 2, XOZ: 1, YOZ: 0 }, CANI = { XOY: [0, 1], XOZ: [0, 2], YOZ: [1, 2] };
  // круглые вырезы, видимые вдоль N: [{op, c: мировой центр (на торце), r}]
  function holesAlong(ops, N) {
    const out = [];
    ops.forEach(op => {
      if (!op.cut) return;
      const n = NRMI[op.base], c = CANI[op.base];
      if (Math.abs(N[n]) < 0.9) return;
      op.loops.forEach(l => { if (!l.c) return; const p = [0, 0, 0]; p[c[0]] = l.c[0]; p[c[1]] = l.c[1]; p[n] = N[n] > 0 ? op.b : op.a; out.push({ op, c: p, r: l.c[2] }); });
    });
    return out;
  }
  function holeText(name, r) {
    const d = 2 * r, M = [4, 5, 6, 8, 10, 12, 14, 16, 18, 20, 24];
    const md = M.reduce((a, q) => Math.abs(q * 0.42 * 2 - d) < Math.abs(a * 0.42 * 2 - d) ? q : a, M[0]);
    if (/пробк/.test(name)) return `М${nf(d, 0)}×1,5–7Н`;
    if (/резьбов/.test(name)) return `М${md}–7Н`;
    if (/штифт/.test(name)) return `⌀${nf(d, 0)}H7`;
    return `⌀${nf(d, d % 1 ? 1 : 0)}`;
  }
  function housingPartSheet(R, P, T, H3, part, code) {
    const A = asmData(R, P, T), H = R.H || {}, EV = ELEV[R.task];
    const ops = part === 'base' ? H3.baseOps : H3.coverOps;
    const Um = EV.h, Vm = EV.up, Nm = crs(Um, Vm), Ut = Um, Vt = crs(Vm, Um), Us = Nm, Vs = Vm, Ns = Um.map(x => -x);
    const vM = root.M3D.rayView(ops, Um, Vm), vT = root.M3D.rayView(ops, Ut, Vt);
    const us = H3.lvl.us, zB = H3.lvl.zBot;
    // расточки, видимые на главном виде (по одной на вал)
    const bores = [];
    holesAlong(ops, Nm).filter(h => /^расточка/.test(h.op.n)).forEach(h => { const s = dot(h.c, Um); if (!bores.some(b => Math.abs(dot(b.c, Um) - s) < 1 && Math.abs(dot(b.c, Vm) - dot(h.c, Vm)) < 1)) bores.push(h); });
    bores.sort((a, b) => dot(a.c, Um) - dot(b.c, Um));
    const big = bores.reduce((a, b) => (!a || b.r > a.r) ? b : a, null);
    const cutS = big ? dot(big.c, Ns) : dot(A.shafts[0].pos, Ns);
    const secOps = ops.filter(o => !/отверсти[ея] под (болт|штифт)/.test(o.n));
    const sec = root.M3D.section2d(secOps, Us, Vs, crs(Us, Vs), cutS);
    const callouts = new Set();
    const make = (k) => {
      const mk = () => { const s = new Sheet('A1', true); s.frame = { x1: -1e5, y1: -1e5, x2: 1e5, y2: 1e5 }; return s; };
      const draw = (sh, rv) => { rv.lines.forEach(pl => sh.poly(pl.map(([x, y]) => [x * k, y * k]), 1, false)); (rv.arcs || []).forEach(([cx, cy, r, a1, a2]) => { if (a2 - a1 >= 359.5) sh.circle(cx * k, cy * k, r * k, 1); else sh.arc(cx * k, cy * k, r * k, a1, a2, 1); }); };
      const callHoles = (sh, rv, U, V, N, skipBores) => {
        const X = p => dot(p, U) * k, Y = p => dot(p, V) * k;
        const groups = new Map();
        holesAlong(ops, N).forEach(h => {
          if (skipBores && /^расточка/.test(h.op.n)) return;
          if (/срез|полость|люк$|лапах/.test(h.op.n)) return;
          // видна: внутри глубже, чем вокруг (или насквозь)
          const s = dot(h.c, U), t = dot(h.c, V), din = rv.depth(s, t), dout = Math.max(rv.depth(s + h.r + 1.2, t), rv.depth(s - h.r - 1.2, t), rv.depth(s, t + h.r + 1.2), rv.depth(s, t - h.r - 1.2));
          if (dout < -1e8 || !(din < dout - 0.8)) return;
          const txt = holeText(h.op.n, h.r), key = txt + '|' + h.op.n.replace(/\s\d+$/, '');
          // видимое отверстие должно быть изображено окружностью — иначе выноске не на что указывать
          if (!sh.p.some(q => (q.t === 'C' || q.t === 'A') && q.g === undefined && Math.hypot(q.a[0] - X(h.c), q.a[1] - Y(h.c)) < 0.3 && Math.abs(q.a[2] - h.r * k) < Math.max(0.3, 0.1 * h.r * k))) sh.circle(X(h.c), Y(h.c), h.r * k, 1);
          if (/резьбов/.test(h.op.n) || /пробк/.test(h.op.n)) sh.arc(X(h.c), Y(h.c), (/пробк/.test(h.op.n) ? h.r * 1.08 : h.r / 0.84) * k, 0, 270, 2);
          if (!groups.has(key)) groups.set(key, { txt, list: [] });
          const g = groups.get(key); if (!g.list.some(q => Math.hypot(dot(q.c, U) - s, dot(q.c, V) - t) < 0.5)) g.list.push(h);
        });
        groups.forEach((g, key) => {
          if (callouts.has(key)) return; callouts.add(key);
          const h = g.list[0], x = X(h.c), y = Y(h.c), r = h.r * k;
          const n = g.list.length;
          // В КОМПАС размер расточки с обрывом может продолжаться за стрелкой.
          // Выноску резьбы на приливе отводим от этого продолжения.
          const reach = R.task === 3 && part === 'base' && rv === vM &&
            bores.some(b => 2*b.r*k <= 50) && /^М\d+–7Н/.test(g.txt)
            ? [[18,24],[24,28]] : [[16,14],[24,24]];
          const offsets = reach.flatMap(([dx,dy])=>[[dx,dy],[-dx,dy],[dx,-dy],[-dx,-dy]]);
          sh.attempt(offsets.map(([dx, dy]) => () => sh.leader(x + Math.sign(dx) * r * 0.7, y + Math.sign(dy) * r * 0.7, x + dx, y + dy, g.txt, n > 1 ? `${n} отв.` : '', { side: dx > 0 ? 'r' : 'l' })));
        });
      };
      // ---------- главный вид
      const sM = mk(), XM = p => dot(p, Um) * k, YM = p => dot(p, Vm) * k;
      draw(sM, vM);
      const pM = vM.lines.flat(), bxM = { x1: Math.min(...pM.map(q => q[0])) * k, x2: Math.max(...pM.map(q => q[0])) * k, y1: Math.min(...pM.map(q => q[1])) * k, y2: Math.max(...pM.map(q => q[1])) * k };
      // осевые линии расточек
      bores.forEach(b => { const x = XM(b.c), y = YM(b.c), L = (b.r + 2.1 * (H.dks || 8) + 12) * k; sM.line(x - L, y, x + L, y, 3).line(x, part === 'base' ? y - L : y - 4, x, part === 'base' ? y + 4 : y + L, 3); });
      callHoles(sM, vM, Um, Vm, Nm, true);
      // диаметры расточек, межосевые расстояния, база А и параллельность осей, шероховатость
      // диаметры расточек — размером с обрывом внутри полуокружности (линия за центр): не пересекают межосевые размеры под видом
      bores.forEach(b => { const x = XM(b.c), y = YM(b.c), r = b.r * k, up = part === 'base' ? -1 : 1; sM.attempt([135, 45, 120, 60, 150, 30, 105, 75].map(a => () => sM.dimBreak(x, y, r, up * a, Math.min(8, r * 0.3), `⌀${nf(2 * b.r, 0)}H7`))); });
      for (let i = 0; i + 1 < bores.length; i++) { const a = bores[i], b = bores[i + 1], aw = Math.abs(dot(b.c, Um) - dot(a.c, Um)); const yOut = part === 'base' ? Math.max(...bores.map(q => YM(q.c) + q.r * k)) + 32 : bxM.y1 - 12; sM.attempt([0, 9, 18].map(d => () => sM.dimH(XM(a.c), YM(a.c), XM(b.c), YM(b.c), yOut + (part === 'base' ? d : -d), awText(R, aw)))); }
      if (bores.length) {
        const b0 = bores[0], r0 = b0.r * k;
        // база А — ось расточки: знак на поверхности расточки, рамка внутри отверстия (не на стенках корпуса)
        { const up = part === 'base' ? -1 : 1; const alt = [65, 115, 50, 130].flatMap(a => [3, 6].map(len => () => sM.datum(XM(b0.c) + r0 * Math.cos(up * a * D2R), YM(b0.c) + r0 * Math.sin(up * a * D2R), up * a + 180, 'А', { len })));
          // малая расточка (рамка внутри не помещается) — знак на оси расточки за дугой (ГОСТ 2.308: база — ось)
          const rB = (b0.r + 2.1 * (H.dks || 8)) * k;   // за приливом под крышку подшипника
          if (r0 < 18) alt.length = 0;   // в малой расточке рамка у стенки задевает ось — сразу на ось за приливом
          [6, 12].forEach(d => [0, 180].forEach(a => alt.push(() => { const yd = YM(b0.c) + up * (rB + d); sM.line(XM(b0.c), YM(b0.c), XM(b0.c), yd + up * 3, 3); sM.datum(XM(b0.c), yd, a, 'А', { len: 3 }); })));
          // рамка у вертикальной оси расточки пересекла бы осевую — эти положения последними
          if (r0 < 18) [65, 115, 50, 130].forEach(a => [3, 6].forEach(len => alt.push(() => sM.datum(XM(b0.c) + r0 * Math.cos(up * a * D2R), YM(b0.c) + r0 * Math.sin(up * a * D2R), up * a + 180, 'А', { len }))));
          [80, 100].forEach(a => [3, 6].forEach(len => alt.push(() => sM.datum(XM(b0.c) + r0 * Math.cos(up * a * D2R), YM(b0.c) + r0 * Math.sin(up * a * D2R), up * a + 180, 'А', { len }))));
          sM.attempt(alt); }
        bores.slice(1).forEach(b => { const tx = XM(b.c) + b.r * k * 0.7, ty = YM(b.c) + (part === 'base' ? -1 : 1) * b.r * k * 0.71; sM.attempt([[10, -18], [10, 18], [-30, -18], [-30, 18]].map(([dx, dy]) => () => sM.tol(tx + dx, ty + dy, ['par', '0,03', 'А'], { from: dx > 0 ? 'l' : 'r', to: [tx, ty] }))); });
        bores.forEach(b => sM.attempt([0.35, -0.35, 0.6].map(q => () => sM.rough(XM(b.c) + b.r * k * Math.cos((part === 'base' ? 270 : 90) * D2R + q), YM(b.c) + (part === 'base' ? -1 : 1) * b.r * k * Math.abs(Math.sin((part === 'base' ? 270 : 90) * D2R + q)), 'Ra 1,6'))));
      }
      // плоскость разъёма: плоскостность и шероховатость
      const yJ = us * k;
      sM.attempt([[-34, 10], [-34, -18], [12, 12]].map(([dx, dy]) => () => sM.tol(bxM.x1 + dx, yJ + dy, ['flat', '0,05'], { from: dx < 0 ? 'r' : 'l', to: [bxM.x1 + 6, yJ] })));
      if (part === 'base') sM.attempt([0.18, 0.82].map(fx => () => sM.rough(bxM.x1 + (bxM.x2 - bxM.x1) * fx, yJ, 'Ra 1,6')));
      else sM.attempt([0.12, 0.88].map(fx => () => { const x = bxM.x1 + (bxM.x2 - bxM.x1) * fx; sM.roughLeader(x, yJ, x + 8, yJ - 12, 'Ra 1,6'); }));
      // габариты и высоты
      sM.dimH(bxM.x1, bxM.y1, bxM.x2, bxM.y1, Math.min(bxM.y1, sM.bbox(0).y1) - 12, nf((bxM.x2 - bxM.x1) / k, 0) + '*');
      { const hv = (bxM.y2 - bxM.y1) / k, hp = us - zB; sM.dimV(bxM.x2, bxM.y1, bxM.x2, bxM.y2, bxM.x2 + 24, (part === 'base' && Math.abs(hv - hp) < 1 ? nf(hp, 1) : nf(hv, 0)) + '*'); }   // габарит основания = высота разъёма, без расхождения в округлении
      if (part === 'base') {
        sM.dimV(bxM.x2, zB * k, bxM.x2, yJ, bxM.x2 + 12, nf(us - zB, 1) + '±0,2');
        // задание 3: червяк ниже разъёма — ось расточки под червяк, межосевое расстояние до оси колеса и высота оси червяка
        if (R.task === 3 && R.g && bores.length) {
          const yW = (us - R.g.aw) * k, xw = XM(bores[0].c);
          sM.line(bxM.x1 - 6, yW, bxM.x2 + 6, yW, 3);
          // Если обе стрелки уже опираются на ось червяка и плоскость
          // разъёма, выносная продублировала бы контур фланца.
          const inner = [30,-30,50,-50].filter(d => xw+d>bxM.x1+5 && xw+d<bxM.x2-5);
          sM.attempt([...inner.map(d => () => sM.dimV(xw+d,yW,xw+d,yJ,xw+d,awText(R,R.g.aw),
            {fixed:true,noExt1:true,noExt2:true})),
            ...[36,48].map(d => () => sM.dimV(bxM.x2,yW,bxM.x2,yJ,bxM.x2+d,awText(R,R.g.aw)))]);
          sM.attempt([0, 9].map(d => () => sM.dimV(bxM.x1, zB * k, bxM.x1 + 2, yW, bxM.x1 - 20 - d, nf(us - R.g.aw - zB, 1) + '±0,2')));
        }
        sM.dimV(bxM.x1, zB * k, bxM.x1, H3.lvl.zFoot * k, bxM.x1 - 10, nf(H3.lvl.zFoot - zB, 0));
      } else {
        const tf = 1.5 * (H.del || 8);
        sM.dimV(bxM.x1, yJ, bxM.x1, yJ + tf * k, bxM.x1 - 10, nf(tf, 0));
      }
      // линия разреза А–А по оси самой большой расточки
      if (big) sM.cutV(XM(big.c), bxM.y1 - 2, bxM.y2 + 2, 'А', 'r');
      // ---------- вид сверху
      const sT = mk();
      draw(sT, vT);
      const pT = vT.lines.flat(), bxT = { x1: Math.min(...pT.map(q => q[0])) * k, x2: Math.max(...pT.map(q => q[0])) * k, y1: Math.min(...pT.map(q => q[1])) * k, y2: Math.max(...pT.map(q => q[1])) * k };
      bores.forEach(b => { const x = dot(b.c, Ut) * k; sT.line(x, bxT.y1 - 6, x, bxT.y2 + 6, 3); });
      callHoles(sT, vT, Ut, Vt, crs(Ut, Vt), false);
      sT.dimV(bxT.x2, bxT.y1, bxT.x2, bxT.y2, bxT.x2 + 12, nf((bxT.y2 - bxT.y1) / k, 0) + '*');
      if (part === 'base' && H3.feet && H3.feet.holes.length >= 2) {
        const fh = H3.feet.holes.map(p => [dot(p, Ut) * k, dot(p, Vt) * k]), rF = H3.feet.d / 2 * k;
        // отверстия в лапах под фланцем — невидимыми линиями
        fh.forEach(([x, y]) => { if (vT.depth(x / k, y / k) > H3.lvl.zFoot + 0.5) sT.circle(x, y, rF, 4); sT.line(x - rF - 3, y, x + rF + 3, y, 3).line(x, y - rF - 3, x, y + rF + 3, 3); });
        sT.attempt([[16, 14], [-16, 14], [16, -14], [-16, -14]].map(([dx, dy]) => () => sT.leader(fh[0][0] + Math.sign(dx) * rF * 0.7, fh[0][1] + Math.sign(dy) * rF * 0.7, fh[0][0] + dx, fh[0][1] + dy, `⌀${nf(H3.feet.d, 0)}`, `${fh.length} отв.`, { side: dx > 0 ? 'r' : 'l' })));
        const xs = [...new Set(fh.map(q => Math.round(q[0] * 10) / 10))].sort((a, b) => a - b), ys = [...new Set(fh.map(q => Math.round(q[1] * 10) / 10))].sort((a, b) => a - b);
        if (xs.length > 1) sT.dimH(xs[0], ys[0], xs[xs.length - 1], ys[0], bxT.y1 - 12, nf((xs[xs.length - 1] - xs[0]) / k, 0));
        if (ys.length > 1) sT.dimV(xs[0], ys[0], xs[0], ys[ys.length - 1], bxT.x1 - 12, nf((ys[ys.length - 1] - ys[0]) / k, 0));
      }
      // смотровой люк: размеры проёма
      if (part === 'cover') {
        const hl = ops.find(o => o.n === 'смотровой люк');
        if (hl && hl.loops[0] && hl.loops[0].p) {
          const n = NRMI[hl.base], c = CANI[hl.base], W3 = q => { const p = [0, 0, 0]; p[c[0]] = q[0]; p[c[1]] = q[1]; p[n] = hl.b; return p; };
          const P2 = hl.loops[0].p.map(q => W3(q)).map(p => [dot(p, Ut) * k, dot(p, Vt) * k]);
          const x1 = Math.min(...P2.map(q => q[0])), x2 = Math.max(...P2.map(q => q[0])), y1 = Math.min(...P2.map(q => q[1])), y2 = Math.max(...P2.map(q => q[1]));
          sT.attempt([8, 14].map(d => () => sT.dimH(x1, y2, x2, y2, y2 + d, nf((x2 - x1) / k, 0))));
          sT.attempt([8, 14].map(d => () => sT.dimV(x2, y1, x2, y2, x2 + d, nf((y2 - y1) / k, 0))));
        }
      }
      // ---------- разрез А–А
      const sA = mk(), sc = L => L.map(lp => lp.map(([x, y]) => [x * k, y * k]));
      const SL = sc(sec);
      if (SL.length) { sA.hatch(SL, { ang: part === 'base' ? 45 : 135, step: 3 }); SL.forEach(lp => sA.poly(lp, 1)); }
      const pA = SL.flat();
      if (pA.length) {
        const bxA = { x1: Math.min(...pA.map(q => q[0])), x2: Math.max(...pA.map(q => q[0])), y1: Math.min(...pA.map(q => q[1])), y2: Math.max(...pA.map(q => q[1])) };
        if (big) { const y = dot(big.c, Vs) * k; sA.line(bxA.x1 - 6, y, bxA.x2 + 6, y, 3); }
        sA.dimH(bxA.x1, bxA.y1, bxA.x2, bxA.y1, bxA.y1 - 12, nf((bxA.x2 - bxA.x1) / k, 0));
        // толщина стенки δ — у нижней (основание) или верхней (крышка) стенки посередине
        const del = H.del || 8, xm = (bxA.x1 + bxA.x2) / 2;
        const inside = (x, y) => { let c = false; SL.forEach(P2 => { for (let i = 0, j = P2.length - 1; i < P2.length; j = i++) { const a = P2[i], b = P2[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } }); return c; };
        const yW = part === 'base' ? (() => { for (let y = bxA.y1 + 0.2; y < bxA.y2; y += 0.25) if (!inside(xm, y)) return y; return null; })() : (() => { for (let y = bxA.y2 - 0.2; y > bxA.y1; y -= 0.25) if (!inside(xm, y)) return y; return null; })();
        // толщина стенки — размерная линия поперёк стенки, без выносных линий
        if (yW !== null) { const yo = part === 'base' ? bxA.y1 : bxA.y2; if (Math.abs(Math.abs(yW - yo) / k - del) < 3) sA.attempt([0, 0.2, -0.2, 0.35].map(f => () => { const x = xm + f * (bxA.x2 - bxA.x1); sA.dimV(x, yo, x, yW, x, nf(Math.abs(yW - yo) / k, 0)); })); }
      }
      callHoles(sA, { depth: () => 0 }, Us, Vs, crs(Us, Vs), true);
      { const bb = sA.bbox(0); sA.text((bb.x1 + bb.x2) / 2, bb.y2 + 5, 'А–А', { h: 7, anchor: 'cb' }); }
      return { sM, sT, sA, bxM, bxT };
    };
    const notes = [
      '1. Отливка СЧ15 ГОСТ 1412-85. Неуказанные литейные радиусы 3…5 мм, формовочные уклоны 1…2°.',
      '2. Отливка не должна иметь раковин, трещин и других дефектов, снижающих прочность и герметичность.',
      `3. Отверстия под подшипники обрабатывать совместно с ${part === 'cover' ? 'корпусом' : 'крышкой корпуса'} после затяжки стяжных болтов и установки штифтов.`,
      '4. *Размеры для справок. Неуказанные предельные отклонения размеров: отверстий H14, валов h14, остальных ±IT14/2.',
      '5. Внутренние необработанные поверхности окрасить маслостойкой краской.'];
    for (const fmt of C.fmts()) for (const [k, kt] of C.scales(1)) {
      callouts.clear();
      const V3 = make(k);
      const sh = new Sheet(fmt, true), f = sh.frame;
      sh.occupy(sh.stamp, 2); sh.occupy(sh.reserved(), 2);
      sh.roughCorner('', { cast: true });   // корпусные отливки: остальные поверхности не обрабатываются
      sh.occupy({ x1: f.x2 - 62, y1: f.y2 - 28, x2: f.x2, y2: f.y2 }, 0);
      const hN = notesH(notes, 185);
      sh.notes(sh.stamp.x1 + 2, sh.stamp.y2 + 6, 180, notes); sh.occupy({ x1: sh.stamp.x1, y1: sh.stamp.y2 + 4, x2: f.x2 - 2, y2: sh.stamp.y2 + 8 + hN }, 2);
      // главный вид, вид сверху (под ним) и разрез А–А (справа) — единым блоком в проекционной связи
      const placed = DR.placeViews(sh, [{ p: V3.sM.p }, { p: V3.sT.p, rel: 'below', of: 0 }, { p: V3.sA.p, rel: 'right', of: 0 }], { gapGeo: 20 });
      if (!placed) continue;
      // Те же базисные векторы, что и при проецировании операций корпуса.
      const id = part === 'base' ? 'korpus' : 'kryshka_korpusa';
      const view = (pl, U, V, box) => {
        const u = U.findIndex(Boolean), v = V.findIndex(Boolean);
        return DR.cutView(id, pl, u, v, k * U[u], k * V[v], box);
      };
      sh.cutViews = [view(placed[0], Um, Vm, V3.bxM), view(placed[1], Ut, Vt, V3.bxT)];
      const name = part === 'base' ? 'Корпус' : 'Крышка корпуса';
      return { id, file: id + '.cdw', code, name, material: 'СЧ15 ГОСТ 1412-85', mass: '', scale: kt, fmt, landscape: sh.landscape, sh };
    }
    return null;
  }

  /* o.part ('base' | 'cover') — только один лист по 3D-модели (для поэтапного построения); null — нужен общий путь */
  function housingSheets(R, P, T, spec, o) {
    if (R.task === 1 && root.DRWVERT) return o && o.part ? null : root.DRWVERT.housingSheets(R, P, T, spec);
    if (o && o.part) {
      if (!(root.M3D && root.M3D.rayView)) return null;
      try {
        const H3 = root.M3D.housing3d(R, P, T || {});
        const codeOf = name => { let c = ''; spec.sections.forEach(sc => sc.items.forEach(it => { if (it.name === name) c = it.code; })); return c; };
        const d = housingPartSheet(R, P, T, H3, o.part, codeOf(o.part === 'base' ? 'Корпус' : 'Крышка корпуса'));
        return d ? [d] : null;
      } catch (e) { console.error(e); return null; }
    }
    if (root.M3D && root.M3D.rayView) {
      try {
        const H3 = root.M3D.housing3d(R, P, T || {});
        const codeOf = name => { let c = ''; spec.sections.forEach(sc => sc.items.forEach(it => { if (it.name === name) c = it.code; })); return c; };
        const out = ['base', 'cover'].map(part => housingPartSheet(R, P, T, H3, part, codeOf(part === 'base' ? 'Корпус' : 'Крышка корпуса'))).filter(Boolean);
        if (out.length === 2) return out;
      } catch (e) { console.error(e); }
    }
    const A = asmData(R, P, T);
    const codeOf = name => { let c = ''; spec.sections.forEach(sc => sc.items.forEach(it => { if (it.name === name) c = it.code; })); return c; };
    const out = [];
    const notesBase = (cover) => [
      '1. Отливка СЧ15 ГОСТ 1412-85. Неуказанные литейные радиусы 3…5 мм, формовочные уклоны 1…2°.',
      '2. Отливка не должна иметь раковин, трещин и других дефектов, снижающих прочность и герметичность.',
      `3. Отверстия под подшипники обрабатывать совместно с ${cover ? 'корпусом' : 'крышкой корпуса'} после затяжки стяжных болтов и установки штифтов.`,
      '4. Неуказанные предельные отклонения размеров: отверстий H14, валов h14, остальных ±IT14/2.',
      '5. Внутренние необработанные поверхности окрасить маслостойкой краской.'];
    for (const part of ['base', 'cover']) {
      let done = null;
      for (const fmt of C.fmts()) for (const [k, kt] of C.scales(1)) {
        if (done) break;
        const G = housingGeom(A, R, k);
        const Pl = housingPlan(G, R, k, part), El = housingElev(G, A, R, k, part);
        {
          const sh = new Sheet(fmt, true), f = sh.frame;
          const notes = notesBase(part === 'cover');
          if (C && sh) {
            sh.occupy(sh.stamp, 2); sh.occupy(sh.reserved(), 2);
            sh.roughCorner('', { cast: true });   // корпусные отливки: остальные поверхности не обрабатываются
            sh.occupy({ x1: f.x2 - 62, y1: f.y2 - 28, x2: f.x2, y2: f.y2 }, 0);
            const hN = notesH(notes, 185);
            sh.notes(sh.stamp.x1 + 2, sh.stamp.y2 + 6, 180, notes); sh.occupy({ x1: sh.stamp.x1, y1: sh.stamp.y2 + 4, x2: f.x2 - 2, y2: sh.stamp.y2 + 8 + hN }, 2);
          }
          if (!DR.placeViews(sh, [{ p: El.sh.p }, { p: Pl.sh.p, rel: 'below', of: 0 }])) continue;
          done = { sh, scale: kt, fmt };
          break;
        }
        if (done) break;
      }
      if (!done) continue;
      const name = part === 'base' ? 'Корпус' : 'Крышка корпуса';
      out.push({ id: part === 'base' ? 'korpus' : 'kryshka_korpusa', file: part === 'base' ? 'korpus.cdw' : 'kryshka_korpusa.cdw', code: codeOf(name), name, material: 'СЧ15 ГОСТ 1412-85', mass: '', scale: done.scale, fmt: done.fmt, landscape: done.sh.landscape, sh: done.sh });
    }
    return out;
  }

  // Рисунок для пояснительной записки. Положение колёс, валов и опор
  // берётся из той же компоновки, что и сборочный чертёж.
  const reportLayouts = new WeakMap();
  function reportLayout(R, P, T) {
    if (reportLayouts.has(R)) return reportLayouts.get(R);
    const model = asmData(R, P, T), views = VIEWS[R.task];
    const sections = [views.main, views.second].filter(Boolean).map(view => {
      const section = sectionView(model, R, view, 0.65);
      if (R.task === 1) root.DRWA1.section(section);
      sectionDims(section, R, R.task, section.k);
      if (R.task === 3 && view === views.main) {
        const worm = model.shafts[0], wheel = model.shafts[1], k = section.k;
        const x = dot(wheel.pos, view.u) * k;
        const y1 = dot(worm.pos, view.v) * k, y2 = dot(wheel.pos, view.v) * k;
        section.sh.dimV(x, y1, x, y2, section.sh.bbox(0).x2 + 12, awText(R, R.g.aw));
      }
      return section.sh;
    });
    const sheet = new Sheet('A0', true);
    const viewsOnSheet = sections.map((sh, i) => i ? { p: sh.p, rel: 'right', of: 0 } : { p: sh.p });
    if (!DR.placeViews(sheet, viewsOnSheet)) throw new Error('Не удалось разместить разрезы компоновки редуктора');
    sheet.finalize();
    const { x1, y1, x2, y2 } = sheet.bbox(0);
    const box = { x1: x1 - 5, y1: y1 - 5, x2: x2 + 5, y2: y2 + 5 };
    const svg = C.toSVG(sheet, { box, px: 1500 }).replace('<svg ', '<svg role="img" ');
    reportLayouts.set(R, svg);
    return svg;
  }

  root.DRWASM = { reportLayout, awText, bearingPlaces, housingElev, PLAN, ELEV, splitHeight, housingSheets, housingGeom, asmData, sectionView, sideView, coverFace, sectionDims, positions, posFinder, asmSheet, RectSet, drawBearing, accessories, VIEWS };

})(typeof window !== 'undefined' ? window : globalThis);
