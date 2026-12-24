/* drw_vert.js — редуктор с вертикальными валами (задание 1, рис. 2.12): вид сверху на сборочном чертеже,
   чертежи корпуса и крышки корпуса. Геометрия — из 3D-модели корпуса (M3D.housing3d(...).geo), чтобы чертежи и модель совпадали. */
(function (root) {
  'use strict';
  const C = root.DRWCORE, DR = root.DRAWINGS;
  const { Sheet } = C;
  const nf = (x, d) => C.fmtNum(x, d === undefined ? 0 : d);
  const scratch = () => { const sh = new Sheet('A1', true); sh.frame = { x1: -1e5, y1: -1e5, x2: 1e5, y2: 1e5 }; return sh; };
  const circ = (sh, x, y, r, st) => sh.circle(x, y, r, st === undefined ? 1 : st);
  const cross = (sh, x, y, r) => { sh.line(x - r, y, x + r, y, 3).line(x, y - r, x, y + r, 3); };

  // данные: прямоугольники полости по уровням (XY) и их глубина по Z
  function levelsOf(g) { return g.S.cavs.map((c, j) => ({ c, h: g.cavZ[j] })); }

  // На всех видах сверху фланец скрывает только середину опорных полос.
  function footEdges(g, line) {
    const left = g.xW1 - g.footX, right = g.xW2 + g.footX;
    for (const sign of [-1, 1]) {
      const outer = sign * (g.zB + g.K1), inner = sign * (g.zB - g.del);
      line(left, outer, right, outer);
      line(left, outer, left, inner);
      line(right, outer, right, inner);
      line(left, inner, g.flR.x1, inner);
      line(g.flR.x2, inner, right, inner);
    }
  }

  /* Вид сверху. В сборочном чертеже смотрим с −Z на главном виде, X влево.
     В приводе отражение X применяется ко всей группе деталей одновременно. */
  function topView(A, R, g, k, opts = {}) {
    const sh = scratch(), items = [], drive = !!opts.drive;
    let start = 0;
    const mark = item => {
      if (!drive) root.REDUCER_GUIDE?.mark(sh, start, item);
      start = sh.p.length;
    };
    const X = x => (drive ? x : -x) * k, Z = z => z * k;
    const P = (x, z) => [X(x), Z(z)];
    const line = (x, z, u, v, s = 1) => sh.line(...P(x, z), ...P(u, v), s);
    const rect = (x, z, u, v, s = 1) => sh.poly([P(x, z), P(u, z), P(u, v), P(x, v)], s);
    const circle = (x, z, r, s = 1) => sh.circle(...P(x, z), r * k, s);
    const hex = (x, z, d, s = { 6: 10, 8: 13, 10: 16, 12: 18, 16: 24 }[d] || 1.5 * d) => {
      const r = s / Math.sqrt(3);
      sh.poly(Array.from({ length: 6 }, (_, i) => P(x + r * Math.cos(i * Math.PI / 3), z + r * Math.sin(i * Math.PI / 3))), 1);
      if (r * k >= 3) circle(x, z, 0.79 * r, 2);
    };
    const f = g.flR, footL = g.xW1 - g.footX, fz = g.zB + g.K1;
    const input = g.S.inPlane.find(s => s.tube && s.horiz), tubeR = input ? (input.tube.y2 - input.tube.y1) / 2 : 0;
    // Камера корпуса и фланец. Стакан закрывает середину торцевой кромки фланца.
    rect(g.xW1, -g.zB, g.xW2, g.zB);
    line(f.x1, f.z1, f.x1, f.z2);
    for (const sign of [-1, 1]) {
      const z = sign * f.z2;
      line(f.x1, z, f.x2, z);
      line(f.x2, z, f.x2, sign * tubeR);
    }
    mark('lid');
    footEdges(g, line);
    for (const [x, z] of g.feetH) {
      const r = (drive ? g.footBolt.washerD : g.d1) / 2;
      circle(x, z, r);
      if (drive) hex(x, z, g.footBolt.d, g.footBolt.s);
      cross(sh, ...P(x, z), (r + 4) * k);
    }
    mark('housing');
    for (const [x, z] of g.holes) hex(x, z, g.d3);
    mark(g.bolts && {kind:'boltSet',d:g.bolts.d,L:g.bolts.L});
    for (const [x, z] of g.pinC) { circle(x, z, 4); cross(sh, ...P(x, z), 6 * k); }
    mark('pin');
    // Глухие крышки: отверстий над торцами вертикальных валов нет.
    // Диаметры, число винтов и их угловая привязка взяты из тех же деталей, что и в КОМПАС.
    for (const cv of g.covers.filter(q => q.out[1] > 0)) {
      const [x, , z] = cv.pos, { D, Df, n, dks, phi } = cv.g, rb = (D + Df) / 4;
      circle(x, z, Df / 2);
      circle(x, z, Df / 2 - 2.2, 2);
      circle(x, z, rb, 3);
      mark('coverB');
      for (let j = 0; j < n; j++) {
        const a = (phi ?? Math.PI / n) + 2 * Math.PI * j / n;
        hex(x + rb * Math.sin(a), z + rb * Math.cos(a), dks);
      }
      line(x, -fz - 6, x, fz + 6, 3);
      mark('screw');
    }
    let shaftEnd = f.x2;
    if (input) {
      const cv = g.covers.find(q => q.out[0] > 0).g, edge = input.tubeFl.x2, face = edge + cv.tf;
      const flR = input.tubeFl.y2 - input.o[1];
      for (const sign of [-1, 1]) line(g.xW2, sign * tubeR, input.tubeFl.x1, sign * tubeR);
      rect(input.tubeFl.x1, -flR, edge, flR);
      mark('housing');
      rect(edge, -cv.Df / 2, face, cv.Df / 2);
      mark('coverT');
      for (let j = 0; j < cv.n; j++) {
        const a = (cv.phi ?? Math.PI / cv.n) + 2 * Math.PI * j / cv.n;
        if (Math.cos(a) <= 0) continue;
        const z = (cv.D + cv.Df) / 4 * Math.sin(a), h = cv.dks * 0.8;
        rect(face, z - h, face + cv.dks * 0.65, z + h);
        line(face - cv.tf - 3, z, face + cv.dks, z, 3);
      }
      mark('screw');
      const tip = input.segs[input.segs.length - 1];
      shaftEnd = Math.min(input.o[0] + tip.x1, drive ? opts.shaftEnd ?? (input.o[0] + tip.x0) : Infinity);
      for (const sg of input.segs) {
        const a = Math.max(input.o[0] + sg.x0, face), b = Math.min(input.o[0] + sg.x1, shaftEnd);
        if (b - a > 0.01) rect(a, -sg.r, b, sg.r);
      }
      mark({ kind:'shaft', s:input });
    }
    if (g.hatch) {
      const h = g.hatch;
      rect(h.x1 - 12, h.z1 - 12, h.x2 + 12, h.z2 + 12);
      rect(h.x1, h.z1, h.x2, h.z2, 4);
      mark('hatchLid');
      for (const x of [h.x1 - 6, h.x2 + 6]) for (const z of [h.z1 - 6, h.z2 + 6]) hex(x, z, 6);
      items.push({ kind: 'hatchLid', pt: P((h.x1 + h.x2) / 2, h.z2 + 6) });
      mark(opts.lid && {kind:'screwSet', d:opts.lid.d, L:opts.lid.L});
    }
    line(footL - 8, 0, shaftEnd + (drive ? 0 : 7), 0, 3);
    // Отдушина видна сверху и на приводе, и на редукторе.
    // Сливная пробка находится под торцевым фланцем.
    const u = [drive ? 1 : -1, 0, 0], v = [0, 0, 1];
    root.DRWASM.accessories(sh, k, g, u, v, items, { lid: false, plug: false });
    if (drive) return { sh, items: [] };
    const right = X(footL), xs = g.feetH.map(p => X(p[0])), zs = g.feetH.map(p => Z(p[1]));
    const xa = Math.min(...xs), xb = Math.max(...xs), za = Math.min(...zs), zb = Math.max(...zs);
    sh.dimV(right, -fz * k, right, fz * k, right + 26, nf(2 * fz) + '*');
    sh.dimH(xa, za, xb, za, -fz * k - 12, nf((xb - xa) / k, 1));
    sh.dimV(xb, za, xb, zb, right + 12, nf((zb - za) / k, 1));
    const r = g.d1 * k / (2 * Math.sqrt(2));
    sh.attempt([[14, 14], [-18, 14], [-20, -14]].map(([dx, dy]) => () =>
      sh.leader(xb + Math.sign(dx) * r, zb + Math.sign(dy) * r, xb + dx, zb + dy, `⌀${nf(g.d1)}`, '4 отв.', { side: dx > 0 ? 'r' : 'l' })));
    items.push({ kind: 'housing', pt: P((f.x1 + f.x2) / 2, f.z2 - g.K / 2) });
    return { sh, items, u, v };
  }

  /* ---------------- чертежи корпуса и крышки: вид спереди (XY) и вид на плоскость разъёма */
  function partRects(g, part) {
    const lo = part === 'base' ? -1e9 : g.ys, hi = part === 'base' ? g.ys : 1e9;
    const clip = r => ({ x1: r.x1, x2: r.x2, y1: Math.max(r.y1, lo), y2: Math.min(r.y2, hi) });
    const ok = r => r.y2 - r.y1 > 0.2 && r.x2 - r.x1 > 0.2;
    const walls = g.S.cavs.map(c => clip({ x1: c.x1 - g.del, x2: c.x2 + g.del, y1: c.y1 - g.del, y2: c.y2 + g.del })).filter(ok);
    const bosses = g.S.bosses.map(b => b.c === 1 ? clip({ x1: b.ax - b.bossR, x2: b.ax + b.bossR, y1: Math.min(b.wallIn, b.face), y2: Math.max(b.wallIn, b.face) }) : clip({ x1: Math.min(b.wallIn, b.face), x2: Math.max(b.wallIn, b.face), y1: b.ax - b.bossR, y2: b.ax + b.bossR })).filter(ok);
    // стакан: у основания нет торцевой части под фланцем (срез фланца стакана, 10 мм от торца — он весь в крышке) и части за фланцем разъёма
    const tube = g.S.inPlane.filter(s => s.tube).map(s => clip(part === 'base' ? { x1: Math.max(s.tube.x1 + (s.cartridge === 'hi' ? 0 : 10), g.flR.x1), x2: Math.min(s.tube.x2 - (s.cartridge === 'hi' ? 10 : 0), g.flR.x2), y1: s.tube.y1, y2: s.tube.y2 } : s.tube)).concat(part === 'base' ? [] : g.S.inPlane.filter(s => s.tubeFl).map(s => clip(s.tubeFl))).filter(ok);
    const fl = [clip({ x1: g.flR.x1, x2: g.flR.x2, y1: g.ys - g.tf, y2: g.ys + g.tf })].filter(ok);
    const feet = part === 'base' ? [{ x1: g.xW1 - g.footX, x2: g.xW2 + g.footX, y1: g.yFeet, y2: g.foot.b }] : [];
    if (part === 'base') walls.push({ x1: g.xW1, x2: g.xW2, y1: g.foot.b, y2: g.yBot });
    return { walls, bosses, tube, fl, feet, cav: g.S.cavs.map(clip).filter(ok), lo, hi };
  }

  function elevView(A, R, g, k, part) {
    const sh = scratch();
    const P = (x, y) => [x * k, y * k];
    const pr = partRects(g, part);
    const scaleRect = (r, s) => ({ x1: r.x1 * s, y1: r.y1 * s, x2: r.x2 * s, y2: r.y2 * s });
    const sc = r => scaleRect(r, k);
    const all = pr.walls.concat(pr.bosses, pr.tube, pr.fl, pr.feet);
    // У outline шаг сетки 0,5. Для торцов лап берём шаг модели 0,01 мм
    // до масштабирования, иначе кромки двух видов расходятся на доли миллиметра.
    const grid = part === 'base' ? 50 : k;
    const loops = root.M3D.outline(all.map(r => scaleRect(r, grid)));
    loops.forEach(lp => sh.poly(lp.map(([x, y]) => P(x / grid, y / grid)), 1));
    // невидимые: полость, расточки
    // (рёбра по плоскости разъёма совпадают с видимым контуром — не дублируются штриховой)
    root.M3D.outline(pr.cav.map(sc)).forEach(lp => lp.forEach((a, i) => { const b = lp[(i + 1) % lp.length]; if (Math.abs(a[1] - b[1]) < 0.01 && Math.abs(a[1] - g.ys * k) < 0.3) return; sh.line(a[0], a[1], b[0], b[1], 4); }));
    const bores = g.S.bores.map(b => ({ ...b, y1: Math.max(b.y1, pr.lo), y2: Math.min(b.y2, pr.hi) })).filter(r => r.y2 - r.y1 > 0.2 && r.x2 - r.x1 > 0.2);
    bores.forEach(b => {
      const q = sc(b);
      if (b.c === 0) {
        const x = g.S.cav.x2 * k;
        sh.line(x, q.y1, q.x2, q.y1, 4).line(x, q.y2, q.x2, q.y2, 4);
        sh.line(x - 5, 0, q.x2 + 5, 0, 3);
      } else sh.line(q.x1, q.y1, q.x1, q.y2, 4).line(q.x2, q.y1, q.x2, q.y2, 4);
    });
    const splitEdge = g.ys + (part === 'base' ? -g.tf : g.tf);
    sh.line(...P(g.flR.x1, splitEdge), ...P(g.flR.x2, splitEdge));
    if (part === 'base') {
      const top = g.foot.b;
      sh.line(...P(g.xW1, top), ...P(g.xW2, top));
      // Задняя пара отверстий проецируется на переднюю.
      for (const [x, z] of g.feetH) if (z > 0) {
        for (const dx of [-g.d1 / 2, g.d1 / 2]) sh.line(...P(x + dx, g.yFeet), ...P(x + dx, top), 4);
        sh.line(...P(x, g.yFeet - 5), ...P(x, top + 5), 3);
      }
    }
    for (const [x] of g.holes.filter(h => h[1] >= 0)) {
      for (const s of [-1, 1]) sh.line(...P(x + s * g.dh / 2, g.ys), ...P(x + s * g.dh / 2, splitEdge), 4);
    }
    // оси вертикальных валов и входного
    g.S.bosses.filter(b => b.c === 1).forEach(b => { const ys = pr.walls.concat(pr.bosses).filter(r => r.x1 <= b.ax && r.x2 >= b.ax); if (!ys.length) return; const y1 = Math.min(...ys.map(r => r.y1)), y2 = Math.max(...ys.map(r => r.y2)); sh.line(b.ax * k, (y1 - 8) * k, b.ax * k, (y2 + 8) * k, 3); });
    // размеры
    const bx1 = Math.min(...all.map(r => r.x1)), bx2 = Math.max(...all.map(r => r.x2)), by1 = Math.min(...all.map(r => r.y1)), by2 = Math.max(...all.map(r => r.y2));
    sh.dimH(...P(bx1, by1), ...P(bx2, by1), by1 * k - (part === 'cover' ? 25 : 10), nf(bx2 - bx1, part === 'base' ? 1 : 0) + '*');
    if (!(part === 'base' && Math.abs(by1 - g.yFeet) < 0.5 && Math.abs(by2 - g.ys - g.tf * 0) < g.tf + 0.5)) sh.dimV(...P(bx2, by1), ...P(bx2, by2), bx2 * k + 14, nf(by2 - by1) + '*');
    if (part === 'base') {
      sh.dimV(...P(bx1, g.yFeet), ...P(g.flR.x1, g.ys), bx1 * k - 17, nf(g.ys - g.yFeet, 1) + '±0,2');
      sh.dimV(...P(bx1, g.yFeet), ...P(bx1, g.foot.b), bx1 * k - 10, nf(g.foot.b - g.yFeet, 1));
    }
    // диаметры расточек вертикальных валов и межосевое расстояние
    const vb = g.S.bosses.filter(b => b.c === 1 && ((part === 'base') === (b.face < b.wallIn)));
    vb.forEach((b, i) => {
      const y = (b.face < b.wallIn ? Math.min(b.face, b.wallIn) - 6 - i * 7 : Math.max(b.face, b.wallIn) + 6 + i * 7);
      sh.attempt([0, 8, -8].map(d => () => sh.dimH((b.ax - b.D) * k, (b.face) * k, (b.ax + b.D) * k, b.face * k, (y + d) * k, `⌀${nf(2 * b.D)}H7`)));
    });
    // Привязка осей к общей плоскости разъёма. У крышки она снизу:
    // верхняя габаритная точка принадлежит фланцу стакана и не лежит на оси.
    const axs = vb.map(b => b.ax).sort((a, b) => a - b);
    for (let i = 0; i + 1 < axs.length; i++) {
      const a = axs[i], b = axs[i + 1], y = g.ys * k;
      sh.attempt([12, 17].map(d => () => sh.dimH(a * k, y, b * k, y, y + (part === 'base' ? d : -d), root.DRWASM.awText(R, b - a))));
    }
    // база — плоскость разъёма; перпендикулярность расточек к ней
    sh.datum(g.flR.x1 * k + 10, g.ys * k, part === 'base' ? 90 : 270, 'А', { len: 10 });
    // У крышки справа проходит выносная линия габарита. Сначала пробуем
    // вынести допуск влево, со стрелкой к левой кромке той же расточки.
    const tolPlaces = [[14, 10], [14, -14], [-34, 10]];
    if (part === 'cover') tolPlaces.unshift([-38, 10, -1]);
    vb.forEach(b => sh.attempt(tolPlaces.map(([dx, dy, side = 1]) => () => {
      const x = (b.ax + side * b.D) * k, y = b.face * k;
      sh.tol(x + dx, y + dy, ['perp', '0,03', 'А'], { from: dx > 0 ? 'l' : 'r', to: [x, y] });
    })));
    sh.attempt([[-30, 12], [-30, -18]].map(([dx, dy]) => () => sh.tol(g.flR.x1 * k + dx, g.ys * k + dy, ['flat', '0,05'], { from: 'r', to: [g.flR.x1 * k + 4, g.ys * k] })));
    { // шероховатость плоскости разъёма — знак на линии разъёма (ГОСТ 2.309)
      const yj = g.ys * k, segs = sh.p.filter(q => q.t === 'L' && q.g === undefined && q.s === 1 && Math.abs(q.a[1] - yj) < 0.05 && Math.abs(q.a[3] - yj) < 0.05 && Math.abs(q.a[2] - q.a[0]) > 14);
      // Под крышкой середина разъёма занята межосевым размером.
      const fractions = part === 'cover' ? [0.15, 0.3, 0.6] : [0.3, 0.6];
      const xs = segs.flatMap(q => fractions.map(f => q.a[0] + (q.a[2] - q.a[0]) * f));
      if (!xs.length) xs.push(bx1 * k + 22);
      sh.attempt(xs.map(x => () => part === 'base' ? sh.rough(x, yj, 'Ra 1,6') : sh.roughLeader(x, yj, x + 8, yj - 12, 'Ra 1,6')));
    }
    // сливное отверстие
    if (part === 'base' && g.plugAt) {
      const { face: [x, y], inner, dp, d } = g.plugAt;
      if (d[0]) {
        for (const s of [-1, 1]) sh.line(...P(x, y + s * dp / 2), ...P(inner[0], y + s * dp / 2), 4);
        sh.line(...P(x + d[0] * 5, y), ...P(inner[0] - d[0] * 5, y), 3);
      } else circ(sh, x * k, y * k, dp / 2 * k, d[2] > 0 ? 1 : 4);
      sh.attempt([[18, 16], [18, 28], [26, -14]].map(([dx, dy]) => () => sh.leader((x + inner[0]) * k / 2, (y + Math.sign(dy) * dp / 2) * k, x * k + dx, y * k + dy, `М${dp}×1,5–7Н`, '')));
    }
    return { sh };
  }

  function planView(A, R, g, k, part) {
    const sh = scratch();
    const X = x => x * k, Zs = z => -z * k;
    const rect = (x1, z1, x2, z2, st) => sh.poly([[X(x1), Zs(z1)], [X(x2), Zs(z1)], [X(x2), Zs(z2)], [X(x1), Zs(z2)]], st === undefined ? 1 : st);
    const f = g.flR;
    rect(f.x1, f.z1, f.x2, f.z2);
    // полость в плоскости разъёма
    const atS = levelsOf(g).filter(q => q.c.y1 < g.ys && q.c.y2 > g.ys);
    root.M3D.outline(atS.map(q => ({ x1: q.c.x1, y1: -q.h, x2: q.c.x2, y2: q.h }))).forEach(lp => sh.poly(lp.map(([x, z]) => [X(x), Zs(z)]), 1));
    // стенки ниже/выше фланца (невидимые)
    root.M3D.outline(levelsOf(g).filter(q => part === 'base' ? q.c.y1 < g.ys : q.c.y2 > g.ys).map(q => ({ x1: q.c.x1 - g.del, y1: -q.h - g.del, x2: q.c.x2 + g.del, y2: q.h + g.del }))).forEach(lp => sh.poly(lp.map(([x, z]) => [X(x), Zs(z)]), 4));
    // отверстия
    // В проекции на разъём видны обе расточки и внутренние пояски опор.
    for (const b of g.S.bosses.filter(b => b.c === 1 && (b.face < b.wallIn) === (part === 'base'))) {
      circ(sh, X(b.ax), 0, b.D * k);
      if (b.shoulder) circ(sh, X(b.ax), 0, b.shoulder.r * k);
      if (b.wallIn > g.S.cav.y1 + 0.5 && b.wallIn < g.S.cav.y2 - 0.5) circ(sh, X(b.ax), 0, b.bossR * k);
    }
    for (const cv of g.covers.filter(q => q.out[1] === (part === 'base' ? -1 : 1))) {
      const { D, Df, dks, n, phi } = cv.g, rb = (D + Df) / 4;
      for (let j = 0; j < n; j++) {
        const a = (phi ?? Math.PI / n) + 2 * Math.PI * j / n;
        circ(sh, X(cv.pos[0] + cv.out[1] * rb * Math.sin(a)), Zs(rb * Math.cos(a)), 0.42 * dks * k, 4);
      }
    }
    if (part === 'cover') for (const s of g.S.inPlane.filter(q => q.tube)) {
      const t = s.tube, fl = s.tubeFl;
      rect(f.x2, t.y1, fl.x1, t.y2);
      rect(fl.x1, fl.y1, fl.x2, fl.y2);
      for (const sg of [-1, 1]) sh.line(X(g.S.cav.x2), Zs(sg * s.b.D / 2), X(fl.x2), Zs(sg * s.b.D / 2), 4);
    }
    g.holes.forEach(([x, z]) => { circ(sh, X(x), Zs(z), g.dh / 2 * k); cross(sh, X(x), Zs(z), g.dh * k * 0.9); });
    g.pinC.forEach(([x, z]) => { circ(sh, X(x), Zs(z), 4 * k); cross(sh, X(x), Zs(z), 7 * k); });
    if (part === 'base') {
      footEdges(g, (x, z, u, v) => sh.line(X(x), Zs(z), X(u), Zs(v)));
      for (const [x, z] of g.feetH) {
        circ(sh, X(x), Zs(z), g.d1 / 2 * k);
        cross(sh, X(x), Zs(z), (g.d1 / 2 + 4) * k);
      }
    }
    if (part === 'cover' && g.hatch) {
      // смотровой люк (сквозной проём) с бобышкой и резьбовыми отверстиями под винты крышки люка
      const h = g.hatch; rect(h.x1, h.z1, h.x2, h.z2); rect(h.x1 - 12, h.z1 - 12, h.x2 + 12, h.z2 + 12);
      const cs = [[h.x1 - 6, h.z1 - 6], [h.x2 + 6, h.z1 - 6], [h.x2 + 6, h.z2 + 6], [h.x1 - 6, h.z2 + 6]];
      cs.forEach(([x, z]) => { circ(sh, X(x), Zs(z), 2.5 * k); sh.arc(X(x), Zs(z), 3 * k, 0, 270, 2); });
      sh.attempt([[18, 14], [-18, 14], [18, -14]].map(([dx, dy]) => () => sh.leader(X(cs[2][0]), Zs(cs[2][1]), X(cs[2][0]) + dx, Zs(cs[2][1]) + dy, 'М6–7Н', '4 отв.')));
    }
    sh.line(X(f.x1) - 6, 0, X(f.x2) + 6, 0, 3);
    g.S.bosses.filter(b => b.c === 1).forEach(b => sh.line(X(b.ax), Zs(f.z1) + 6, X(b.ax), Zs(f.z2) - 6, 3));
    // размеры
    sh.dimH(X(f.x1), Zs(f.z1), X(f.x2), Zs(f.z1), Zs(f.z1) + (part === 'base' ? 20 : 24), nf(f.x2 - f.x1));
    const right = X(part === 'base' ? g.xW2 + g.footX : f.x2);
    sh.dimV(X(f.x2), Zs(f.z2), X(f.x2), Zs(f.z1), right + (part === 'base' ? 10 : 12), nf(f.z2 - f.z1));
    if (part === 'base') {
      const xs = g.feetH.map(([x]) => x), zs = g.feetH.map(([, z]) => z);
      const xa = Math.min(...xs), xb = Math.max(...xs), za = Math.min(...zs), zb = Math.max(...zs);
      const left = X(g.xW1 - g.footX), fz = g.zB + g.K1;
      sh.dimH(X(xa), Zs(zb), X(xb), Zs(zb), Zs(fz) - 18, nf(xb - xa, 1));
      sh.dimV(X(xa), Zs(zb), X(xa), Zs(za), left - 12, nf(zb - za, 1));
      sh.dimV(right, Zs(fz), right, Zs(-fz), right + 17, nf(2 * fz, 1));
      // Привязка осей крепёжных отверстий к наружным кромкам лап.
      sh.dimH(X(xb), Zs(za), right, Zs(-fz), Zs(-fz) + 10, nf(g.xW2 + g.footX - xb, 1));
      sh.dimV(X(xa), Zs(za), left, Zs(-fz), left - 12, nf(fz + za, 1));
      const r = g.d1 * k / (2 * Math.sqrt(2));
      sh.leader(X(xa) - r, Zs(zb) - r, left - 8, Zs(fz) - 12, `⌀${nf(g.d1)}`, `${g.feetH.length} отв.`, { free: true });
    }
    const hz = g.holes.filter(h => Math.abs(h[1] - (f.z1 + g.K / 2)) < 1).sort((a, b) => a[0] - b[0]);
    for (let i = 0; i + 1 < hz.length; i++) sh.attempt([0, 8].map(d => () => sh.dimH(X(hz[i][0]), Zs(hz[i][1]), X(hz[i + 1][0]), Zs(hz[i][1]), Zs(f.z1) + 12 + d, nf(hz[i + 1][0] - hz[i][0]))));
    if (g.holes.length) { const h = g.holes[0]; sh.attempt([[14, 12], [-14, 12], [14, -12]].map(([dx, dy]) => () => sh.leader(X(h[0]) + Math.sign(dx) * g.dh / 2 * k * 0.7, Zs(h[1]) + Math.sign(dy) * g.dh / 2 * k * 0.7, X(h[0]) + dx, Zs(h[1]) + dy, `⌀${nf(g.dh)}`, `${g.holes.length} отв.`, { side: dx > 0 ? 'r' : 'l' }))); }
    if (g.pinC.length) { const h = g.pinC[0]; sh.attempt([[14, -12], [-14, -12], [14, 12]].map(([dx, dy]) => () => sh.leader(X(h[0]) + Math.sign(dx) * 2.8 * k, Zs(h[1]) + Math.sign(dy) * 2.8 * k, X(h[0]) + dx, Zs(h[1]) + dy, '⌀8H7', `${g.pinC.length} отв.`, { side: dx > 0 ? 'r' : 'l' }))); }
    { // плоскость разъёма в плане — знак на полке линии-выноски со стрелкой на контуре фланца
      const yT = Math.max(Zs(f.z1), Zs(f.z2)), yB = Math.min(Zs(f.z1), Zs(f.z2));
      // Над крышкой идёт цепочка размеров отверстий. Оставляем под нижним
      // фланцем место для полки и надписи, которую КОМПАС ставит над ней.
      const offsets = [-18, 12];
      sh.attempt([0.3, 0.55, 0.75, 0.2].flatMap(fx => offsets.map(dy => () => {
        const x = X(f.x1 + (f.x2 - f.x1) * fx), y = dy > 0 ? yT : yB;
        sh.roughLeader(x, y, x + 8, y + dy, 'Ra 1,6');
      })));
    }
    return { sh };
  }

  function housingSheets(R, P, T, spec) {
    const A = root.DRWASM.asmData(R, P, T), H3 = root.M3D.housing3d(R, P, T);
    if (!H3 || !H3.geo) return [];
    const g = H3.geo;
    const codeOf = name => { let c = ''; spec.sections.forEach(sc => sc.items.forEach(it => { if (it.name === name) c = it.code; })); return c; };
    const notesBase = (cover) => [
      '1. Отливка СЧ15 ГОСТ 1412-85. Неуказанные литейные радиусы 3…5 мм, формовочные уклоны 1…2°.',
      '2. Отливка не должна иметь раковин, трещин и других дефектов, снижающих прочность и герметичность.',
      `3. Отверстия под подшипники обрабатывать совместно с ${cover ? 'корпусом' : 'крышкой корпуса'} после затяжки стяжных болтов и установки штифтов.`,
      '4. *Размеры для справок. Неуказанные предельные отклонения размеров: отверстий H14, валов h14, остальных ±IT14/2.',
      '5. Внутренние необработанные поверхности окрасить маслостойкой краской.'];
    const out = [];
    for (const part of ['base', 'cover']) {
      let done = null;
      for (const fmt of C.fmts()) for (const [k, kt] of C.scales(1)) {
        if (done) break;
        const El = elevView(A, R, g, k, part), Pl = planView(A, R, g, k, part);
        {
          const sh = new Sheet(fmt, true), f = sh.frame;
          const notes = notesBase(part === 'cover');
          sh.occupy(sh.stamp, 2); sh.occupy(sh.reserved(), 2);
          sh.roughCorner('', { cast: true }); sh.occupy({ x1: f.x2 - 62, y1: f.y2 - 28, x2: f.x2, y2: f.y2 }, 0);
          let hN = 0; notes.forEach(t => { hN += C.wrap(String(t), 176, 3.5).length; }); hN *= 3.5 * 1.65;
          sh.notes(sh.stamp.x1 + 2, sh.stamp.y2 + 6, 180, notes); sh.occupy({ x1: sh.stamp.x1, y1: sh.stamp.y2 + 4, x2: f.x2 - 2, y2: sh.stamp.y2 + 8 + hN }, 2);
          // главный вид и вид сверху (под ним) — единым блоком в проекционной связи
          const placed = DR.placeViews(sh, [{ p: El.sh.p }, { p: Pl.sh.p, rel: 'below', of: 0 }]);
          if (!placed) continue;
          const id = part === 'base' ? 'korpus' : 'kryshka_korpusa';
          sh.cutViews = [
            DR.cutView(id, placed[0], 0, 1, k, k, El.sh.geoBox()),
            DR.cutView(id, placed[1], 0, 2, k, -k, Pl.sh.geoBox())
          ];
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

  root.DRWVERT = { topView, elevView, planView, housingSheets };
})(typeof window !== 'undefined' ? window : globalThis);
