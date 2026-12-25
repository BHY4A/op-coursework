/* drw_frame.js — рама сварная (02.00.00): компоновка по лапам двигателя и редуктора, сборочный чертёж, спецификация. */
(function (root) {
  'use strict';
  const C = root.DRWCORE, DR = root.DRAWINGS, AS = root.DRWASM;
  const { Sheet } = C;
  const nf = (x, d) => C.fmtNum(x, d === undefined ? 0 : d);
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  // швеллеры ГОСТ 8240-97 (серия У): h, b, s, t, масса 1 м
  const CH = { 10: [100, 46, 4.5, 7.6, 8.59], 12: [120, 52, 4.8, 7.8, 10.4], 14: [140, 58, 4.9, 8.1, 12.3], 16: [160, 64, 5.0, 8.4, 14.2], 18: [180, 70, 5.1, 8.7, 16.3] };
  const p2 = x => String(x).padStart(2, '0');
  // Метки присваиваем только что построенным контурам, до нанесения размеров.
  function partMarker(sh) {
    let start = sh.p.length;
    return id => { start = C.markDrivePart(sh, start, id); };
  }
  const crossId = c => c.kind === 'motor' ? 'mot' : 'end';

  // Отверстие лапы АИР d10 → резьба, размер под ключ, высоты головки
  // и гайки, диаметр и толщина шайбы, радиус торцевой головки (мм).
  const MOTOR_FIXING = {
    5.8: [5, 8, 3.5, 4, 10, 1, 6],
    7: [6, 10, 4, 5, 12, 1.6, 7],
    10: [8, 13, 5.3, 6.5, 16, 1.6, 10],
    12: [10, 16, 6.4, 8, 20, 2, 12],
    15: [12, 18, 7.5, 10, 24, 2.5, 14],
    19: [16, 24, 10, 13, 30, 3, 18],
    24: [20, 30, 12.5, 16, 37, 3, 22],
    28: [24, 36, 15, 19, 44, 4, 26]
  };
  // Длина от опорной поверхности головки, с двумя шайбами и выпуском за гайкой.
  function throughBolt(b, grip) {
    return { ...b, grip, L: 5 * Math.ceil((grip + 2 * b.tw + b.m + 4) / 5) };
  }

  /* компоновка рамы в плане: fx — вдоль оси двигателя, fy — поперёк; z — вверх от верха швеллеров */
  function frameLayout(R, P, T) {
    const A = AS.asmData(R, P, T);
    // лапы редуктора — из 3D-модели корпуса (мировые координаты): отверстия и плоскость опоры
    const H3 = root.M3D && root.M3D.housing3d(R, P, T);
    if (!H3 || !H3.feet) return null;
    const ft = H3.feet, UP = ft.up;
    const toF = w => ({ fx: w[0], fy: R.task === 1 ? w[2] : w[1] });
    const redHoles = ft.holes.map(toF);
    const g = H3.geo, K1h = 16;
    const redFoot = R.task === 1
      ? { x1: g.xW1 - g.footX, x2: g.xW2 + g.footX, y1: -g.zB - g.K1, y2: g.zB + g.K1 }
      : { x1: Math.min(...redHoles.map(h => h.fx)) - K1h, x2: Math.max(...redHoles.map(h => h.fx)) + K1h, y1: Math.min(...redHoles.map(h => h.fy)) - K1h, y2: Math.max(...redHoles.map(h => h.fy)) + K1h };
    // входной вал и двигатель
    const s0 = A.shafts[0];
    const L0 = s0.segs[s0.segs.length - 1].x1;
    const endX = s0.pos[0] + L0 * Math.sign(s0.ax[0] || 1);
    const axY = R.task === 1 ? s0.pos[2] : s0.pos[1];
    const m = R.motor || {};
    const gap = R.task === 1 ? root.DRWDETAILS1.couplingGeom(R).C :
      R.task === 3 ? (R.cp.dims || R.cp.c.pins).C : 4;
    const mEnd = endX + gap, mSh = mEnd + (m.l1 || 80);
    const motHoles = [];
    for (const x of [mSh + (m.l31 || 70), mSh + (m.l31 || 70) + (m.l10 || 140)]) for (const sg of [-1, 1]) motHoles.push({ fx: x, fy: axY + sg * (m.b10 || 190) / 2 });
    // высоты: ось входного вала над подошвой редуктора и ось двигателя над его лапами
    const Hin = dot(s0.pos, UP) - ft.bottom;     // высота оси входного вала над опорной плоскостью лап
    const Hm = m.h || 112;
    let tr = 10, tm = tr + Hin - Hm;
    if (tm < 8) { tr += 8 - tm; tm = 8; }
    // швеллер по мощности
    const no = (m.P || 4) <= 3 ? 10 : (m.P || 4) <= 7.5 ? 12 : (m.P || 4) <= 15 ? 14 : 16;
    const [hc, bc, sc, tc, qm] = CH[no];
    const allY = redHoles.map(h => h.fy).concat(motHoles.map(h => h.fy));
    const Y1 = Math.min(...redHoles.map(h => h.fy)), Y2 = Math.max(...redHoles.map(h => h.fy));
    const yL = Math.min(Y1, ...allY), yR = Math.max(Y2, ...allY);
    const xs = redHoles.map(h => h.fx).concat(motHoles.map(h => h.fx));
    // Кантователь по схеме задания № 3 стоит на общей раме с мотором и редуктором.
    const clamp = R.task === 3 && A.sprockets.length && R.clamp;
    const clampX = clamp && A.sprockets[0].pos[0] - R.chn.a;
    // У торца между лонжеронами ввариваем плиту заподлицо с верхней полкой.
    // Поперечина идёт ЗА плитой и не перекрывает гайки и шайбы стойки.
    const X1 = Math.min(Math.min(...xs) - 70, clamp ? clampX - clamp.w - bc : Infinity), X2 = Math.max(...xs) + 70;
    let fx0 = Math.floor(X1 / 5) * 5, fx1 = Math.ceil(X2 / 5) * 5;
    const Lf = fx1 - fx0, Wf = (yR - yL) + bc;
    // Нижняя огибающая ветви цепи у дальнего края рамы. В № 3 цепь
    // идёт вдоль -fx к зажиму, в № 6 — вдоль +fy к барабану.
    let padLimit = -Infinity;
    if ((R.task === 3 || R.task === 6) && R.chn && A.sprockets.length) {
      const { a, dd1, dd2, chain } = R.chn, sp = A.sprockets[0];
      const [x, y] = sp.pos, axis = dot(sp.pos, UP) - ft.bottom;
      const gap = 5, end = R.task === 3 ? x - fx0 : yR + bc / 2 - y;
      const slope = (dd2 - dd1) / (2 * a);
      // Общая касательная к делительным окружностям со смещением
      // на полувысоту пластины. У ведомой звёздочки предел задаёт её радиус.
      const depth = u => Math.min((dd2 + chain.h) / 2,
        ((dd1 + chain.h) / 2 + slope * u) / Math.sqrt(1 - slope * slope));
      const reaches = R.task === 3 ? y - chain.b / 2 <= yR + bc / 2 : x + chain.b / 2 >= fx0;
      if (reaches) {
        const lift = 5 * Math.max(0, Math.ceil((depth(end) + gap - axis - tr) / 5));
        tr += lift;
        tm += lift;
      }
      // Подъём не меняет зазор до верхней грани подкладок. Убираем
      // их свес со стороны цепи, оставляя от отверстия до торца 10 мм.
      if (R.task === 6 && axis - depth(end + 5) < gap) {
        padLimit = Math.min(Math.ceil(x + chain.b / 2 + gap),
          Math.floor(Math.min(...redHoles.map(h => h.fx)) - ((ft.d || 18) + 1) / 2 - 10));
      }
    }
    // поперечины: торцевые и под лапы двигателя
    const mx = [...new Set(motHoles.map(h => Math.round(h.fx)))];
    const cross = [{ x: fx0 + bc / 2, kind: 'end' }, { x: fx1 - bc / 2, kind: 'end' }];
    mx.forEach(x => { const near = cross.find(c => c.kind === 'end' && Math.abs(c.x - x) < bc * 2.2); if (near) { near.x = x; near.kind = 'motor'; } else cross.push({ x, kind: 'motor' }); });
    // если двигатель низкий — поперечины под него кладутся сверху на продольные швеллеры
    const raise = tm - hc >= 4 ? hc : 0; tm -= raise;
    if (raise) cross.forEach(c => { if (c.kind === 'motor') c.top = true; });
    cross.sort((a, b) => a.x - b.x);
    // подкладки
    const rx = [...new Set(redHoles.map(h => Math.round(h.fx)))].sort((a, b) => a - b);
    // У некоторых двигателей шаг лап больше, чем у редуктора. В этом
    // случае обе одинаковые подкладки расширяем внутрь до ряда отверстий.
    const dRed = (ft.d || 18) + (R.task === 1 ? 0 : 1);
    const edge = bc / 2 + 5;
    const inner = Math.max(edge, Math.ceil(Math.max(Y1 - yL, yR - Y2) + dRed / 2 + 10));
    const padsR = [yL, yR].map((y,i) => ({ x1: Math.max(rx[0] - 35, padLimit), x2: rx[rx.length - 1] + 35,
      y1: y - (i ? inner : edge), y2: y + (i ? edge : inner), t: tr }));
    const padsM = mx.map(x => ({ x1: x - bc / 2 - 5, x2: x + bc / 2 + 5, y1: axY - (m.b10 || 190) / 2 - 30, y2: axY + (m.b10 || 190) / 2 + 30, t: tm, z0: raise }));
    const mxMax = Math.max(...mx); if (fx1 < mxMax + bc / 2) fx1 = Math.ceil((mxMax + bc / 2) / 5) * 5;
    // отверстия для крепления к полу: по 4 на продольный швеллер
    const dF = (m.P || 4) > 5.5 ? 24 : 18;
    const nF = Lf > 800 ? 4 : 3;
    const floor = [];
    [yL, yR].forEach(y => { for (let i = 0; i < nF; i++) floor.push({ fx: fx0 + 40 + (Lf - 80) * i / (nF - 1), fy: y }); });
    // знак ориентации видов (ГОСТ 2.305, без зеркального отражения): +1, если наблюдатель главного вида — со стороны +fy
    const upW = (H3 && H3.feet && H3.feet.up) || [0, 0, 1], fyW = R.task === 1 ? [0, 0, 1] : [0, 1, 0];
    const sig = Math.sign(-upW[2] * fyW[1] + upW[1] * fyW[2]) || 1;
    const F = { sig, R, m, no, hc, bc, sc, tc, qm, Lf, Wf, fx0, fx1, yL, yR, axY, redHoles, motHoles, redFoot, cross, padsR, padsM, tr, tm, raise, floor, dF, dRed, dMot: (m.d10 || 12) + 1, Hin, Hm, mEnd, mSh };
    if (clamp) {
      const { hx, hy, center, w, tb } = clamp;
      const cy = A.sprockets[0].pos[1] - center;
      F.padC = { x1: fx0 + bc, x2: Math.ceil(clampX + w), y1: yL + bc / 2, y2: yR - bc / 2, t: 16 };
      F.clampHoles = [];
      for (const fx of [clampX - hx, clampX + hx]) for (const fy of [cy - hy, cy + hy]) F.clampHoles.push({fx, fy});
      F.dClamp = 18;
      F.clampBolt = throughBolt({ d: 16, s: 24, k: 10, m: 13, washerD: 30, tw: 3 }, F.padC.t + tb);
    }
    if (R.task === 1) {
      plateLayout(F, A.shafts[2]);
      F.footBolt = throughBolt(g.footBolt, H3.lvl.zFoot - ft.bottom + F.tr + F.hc);
      F.dMot = m.d10;
      const [d, s, k, nut, washerD, tw, toolR] = MOTOR_FIXING[F.dMot];
      const footHeight = 0.12 * Hm;
      F.motorBolt = throughBolt({ d, s, k, m: nut, washerD, tw, toolR, footHeight },
        footHeight + F.tm + F.hc);
    }
    return F;
  }

  // Подвесной конвейер. Нижний конец вертикального вала проходит через плиту.
  // Толщина ограничена плоскостью верхнего торца венца, а не высотой швеллера.
  function plateLayout(F, out) {
    const sp = root.DRWDETAILS1.sprocketGeom(F.R);
    const bottom = out.pos[1] + F.Hin + F.tr - sp.projection;
    const space = -bottom - sp.centerFromBottom - sp.b / 2;
    // Если вал короткий, уменьшаем высоту подкладки и толщину плиты, сохраняя соосность.
    const delta = Math.min(F.tr - 4, Math.max(0, Math.ceil(20 - space)), F.tm + F.raise - 8);
    F.tr -= delta;
    F.tm += F.raise - delta;
    F.raise = 0;
    F.hc = [30, 25, 20, 16, 12, 10, 8].find(t => space + delta >= t + 4) || 8;
    F.bore = { fx: out.pos[0], fy: out.pos[2], d: Math.ceil((sp.Dst + 18) / 5) * 5 };
    F.plate = true;
    // Подкладки выступают за торцы лап минимум на 5 мм.
    const x1 = 5 * Math.floor((F.redFoot.x1 - 5) / 5), x2 = 5 * Math.ceil((F.redFoot.x2 + 5) / 5);
    F.padsR.forEach(p => { p.x1 = x1; p.x2 = x2; p.t = F.tr; });
    F.padsM.forEach(p => { p.z0 = 0; p.t = F.tm; });
    // Ряды фундаментных отверстий оставляем снаружи опор и габарита редуктора.
    const half = Math.ceil(Math.max(F.yR + 35, F.padsR[1].y2 + 4, F.padsM[0].y2 + 18) / 5) * 5;
    F.Wf = 2 * half; F.bc = F.Wf - (F.yR - F.yL);
    const xr = Math.ceil((x2 + 45) / 5) * 5;
    const xm = Math.floor((F.padsM[0].x1 - 40) / 5) * 5;
    const edge = F.dF <= 18 ? 22 : 25;
    // У торца под редуктором оставляем место под ключ с обеих сторон
    // оси фундаментного болта и ещё 5 мм на сварной шов подкладки.
    F.fx0 = 5 * Math.floor((x1 - 2 * edge - 5) / 5);
    F.Lf = F.fx1 - F.fx0;
    const xs = [F.fx0 + edge, xr, xm, F.fx1 - edge];
    F.floor = [F.yL, F.yR].flatMap(fy => xs.map(fx => ({ fx, fy })));
    F.cross = [];
  }

  function plateParts(F) {
    const part = (key, h, b, l, qty, removed) => ({
      key, name: (key === 'plate' ? 'Плита ' : 'Подкладка ') + [h, b, l].map(t => nf(t, 1)).join('×'), note: 'Ст3', qty,
      mass: 7.85e-6 * h * (b * l * qty - removed)
    });
    const area = (d, n) => n * Math.PI * d * d / 4;
    const motor = F.padsM[0], reducer = F.padsR[0];
    const aR = area(F.dRed, F.redHoles.length), aM = area(F.dMot, F.motHoles.length);
    return [part('plate', F.hc, F.Wf, F.Lf, 1, area(F.bore.d, 1) + area(F.dF, F.floor.length) + aR + aM),
      part('padR', F.tr, reducer.y2 - reducer.y1, reducer.x2 - reducer.x1, 2, aR),
      part('padM', F.tm, motor.x2 - motor.x1, motor.y2 - motor.y1, 2, aM)];
  }

  // Две проекции в той же ориентации, что и на общем виде привода.
  function plateViews(F, k) {
    const empty = () => {
      const sh = new Sheet('A1', true);
      sh.frame = { x1: -1e5, y1: -1e5, x2: 1e5, y2: 1e5 };
      return sh;
    };
    const f = empty(), p = empty(), X = x => (F.fx1 - x) * k, Y = y => y * k;
    const front = partMarker(f), plan = partMarker(p);
    const L = F.Lf * k, W = F.Wf * k, t = F.hc * k, half = W / 2;
    const b = F.bore, h = X(b.fx), a = b.d * k / 2;
    f.rect(0, -t, L, 0).line(h - a, 0, h - a, -t, 4).line(h + a, 0, h + a, -t, 4).line(h, 6, h, -t - 6, 3);
    p.rect(0, -half, L, half);
    front('plate'); plan('plate');
    for (const [pads, id] of [[F.padsM,'padM'],[F.padsR,'padR']]) {
      pads.forEach(q => p.rect(X(q.x2), Y(q.y1), X(q.x1), Y(q.y2)));
      (id === 'padR' ? pads.slice(0,1) : pads).forEach(q => f.rect(X(q.x2), 0, X(q.x1), Y(q.t)));
      front(id); plan(id);
    }
    const mark = (q, d) => {
      const x = X(q.fx), y = Y(q.fy), r = Y(d / 2);
      p.circle(x, y, r).line(x - r - 3, y, x + r + 3, y, 3).line(x, y - r - 3, x, y + r + 3, 3);
    };
    const row = (hs, d, z) => {
      hs.forEach(q => mark(q, d));
      hs.filter(q => q.fy > 0).forEach(q => {
        const c = X(q.fx), r = Y(d / 2);
        f.line(c - r, Y(z), c - r, -t, 4).line(c + r, Y(z), c + r, -t, 4).line(c, Y(z) + 3, c, -t - 3, 3);
      });
    };
    row(F.redHoles, F.dRed, F.tr); front('padR'); plan('padR');
    row(F.motHoles, F.dMot, F.tm); front('padM'); plan('padM');
    row(F.floor, F.dF, 0);
    mark(b, b.d);
    front('plate'); plan('plate');
    f.dimV(0, -t, 0, 0, -12, nf(F.hc));
    f.dimV(X(F.padsM[1].x2), 0, X(F.padsM[1].x2), Y(F.tm), -23, nf(F.tm, 1));
    f.dimV(X(F.padsR[0].x1), 0, X(F.padsR[0].x1), Y(F.tr), L + 12, nf(F.tr, 1));
    f.dimH(0, -t, L, -t, -t - 12, nf(F.Lf));
    p.dimV(0, -half, 0, half, -12, nf(F.Wf));
    p.dimV(X(F.motHoles[2].fx), Y(F.motHoles[2].fy), X(F.motHoles[3].fx), Y(F.motHoles[3].fy), -24, nf(F.m.b10));
    p.dimV(L, Y(F.yL), L, Y(F.yR), L + 12, nf(F.yR - F.yL, 1));
    const chain = (holes, y, yd) => {
      const row = holes.filter(q => q.fy * y > 0).sort((a, b) => b.fx - a.fx);
      let prev = { x: 0, y: Math.sign(y) * half };
      for (const h of row) {
        const x = X(h.fx);
        p.dimH(prev.x, prev.y, x, Y(h.fy), yd, nf((x - prev.x) / k, 2));
        prev = { x, y: Y(h.fy) };
      }
    };
    chain(F.floor, Y(F.yL), -half - 12);
    chain(F.redHoles.concat(F.motHoles).filter(q => q.fy > 0), Y(F.yR), half + 12);
    p.dimH(h, Y(b.fy), L, -half, -a - 12, nf(b.fx - F.fx0, 2), { noExt2: true, fixed: true });
    p.line(-6, 0, h - a - 3, 0, 3).line(h + a + 3, 0, L + 6, 0, 3);
    p.dimV(h, 0, L, half, h - a - 15, nf(F.Wf / 2), { noExt2: true, fixed: true });
    const call = (q, d, n, s) => p.leader(X(q.fx) + s * Y(d) / Math.sqrt(8), Y(q.fy) + Y(d) / Math.sqrt(8),
      X(q.fx) + s * (Y(d / 2) + 14), Y(q.fy) + Y(d / 2) + 14, '⌀' + nf(d, 1), n ? n + ' отв.' : '', { side: s > 0 ? 'r' : 'l' });
    call(b, b.d, 0, 1); call(F.floor[1], F.dF, F.floor.length, -1);
    call(F.motHoles[0], F.dMot, F.motHoles.length, 1); call(F.redHoles[0], F.dRed, F.redHoles.length, -1);
    return {
      front: { sh: f, items: [{ kind: 'plate', pt: [L / 2, -t / 2] },
        { kind: 'padR', pt: [h + a + 8, Y(F.tr / 2)] },
        { kind: 'padM', pt: [X(F.padsM[1].x2) + 5, Y(F.tm / 2)] }] },
      plan: { sh: p, items: [] }
    };
  }


  function partsOf(F) {
    if (F.plate) return plateParts(F);
    const crossLen = F.yR - F.yL - F.bc, topLen = F.Wf;
    const ends = F.cross.filter(c => c.kind === 'end').length, mots = F.cross.filter(c => c.kind === 'motor').length;
    const plR = F.padsR[0], plM = F.padsM[0];
    const items = [
      { key: 'long', name: `Швеллер ${F.no} ГОСТ 8240-97`, note: `L=${nf(F.Lf)}`, qty: 2, mass: F.qm * F.Lf / 1000 * 2 },
      { key: 'end', name: `Швеллер ${F.no} ГОСТ 8240-97`, note: `L=${nf(crossLen)}`, qty: ends, mass: F.qm * crossLen / 1000 * ends },
      { key: 'mot', name: `Швеллер ${F.no} ГОСТ 8240-97`, note: `L=${nf(F.raise ? topLen : crossLen)}`, qty: mots, mass: F.qm * (F.raise ? topLen : crossLen) / 1000 * mots },
      { key: 'padR', name: `Пластина ${nf(plR.t)}×${nf(plR.y2 - plR.y1)}×${nf(plR.x2 - plR.x1)}`, note: 'Ст3 ГОСТ 19903-2015', qty: 2, mass: 7.85e-6 * plR.t * (plR.y2 - plR.y1) * (plR.x2 - plR.x1) * 2 },
      { key: 'padM', name: `Пластина ${nf(plM.t)}×${nf(plM.x2 - plM.x1)}×${nf(plM.y2 - plM.y1)}`, note: 'Ст3 ГОСТ 19903-2015', qty: F.padsM.length, mass: 7.85e-6 * plM.t * (plM.x2 - plM.x1) * (plM.y2 - plM.y1) * F.padsM.length }
    ].filter(it => it.qty > 0);
    if (F.padC) {
      const {t, x1, x2, y1, y2} = F.padC;
      const area = (x2-x1)*(y2-y1) - F.clampHoles.length*Math.PI*F.dClamp**2/4;
      items.push({key:'padC', name:`Пластина ${nf(t)}×${nf(y2-y1)}×${nf(x2-x1)}`,
        note:'Ст3 ГОСТ 19903-2015', qty:1, mass:7.85e-6*t*area});
    }
    return items;
  }

  function frameSpec(R, P, T, code) {
    const F = frameLayout(R, P, T); if (!F) return null;
    const items = partsOf(F);
    let pos = 0;
    const sp = { file: 'spec_rama.cdw', code: `${code} 02.00.00`, name: 'Рама',
      sections: [
        { title: 'Документация', num: 5, items: [{ pos: '', fmt: 'А2', code: `${code} 02.00.00 СБ`, name: 'Сборочный чертёж' }] },
        { title: 'Детали', num: 20, items: items.map((it, i) => ({ pos: String(++pos), fmt: 'БЧ', code: `${code} 02.00.${p2(i + 1)}`, name: it.name, qty: it.qty, note: it.note })) }
      ] };
    Object.defineProperty(sp, 'F', { value: F, enumerable: false });
    return sp;
  }

  /* ---------------------------------------------------------------- чертёж */
  function frameViews(F, k, posOf) {
    if (F.plate) return plateViews(F, k);
    const out = {};
    // У кантователя смотрим со стороны звёздочек: двигатель слева,
    // плита зажима справа. Крепление к полу показываем на тех же двух видах.
    const X = F.padC ? x => (F.fx1 - x) * k : x => (x - F.fx0) * k;
    // ---- вид спереди (вдоль fy): продольный швеллер, подкладки, поперечины (невидимые)
    {
      const sh = new Sheet('A1', true); sh.frame = { x1: -1e5, y1: -1e5, x2: 1e5, y2: 1e5 };
      const Z = z => z * k, dir = F.padC ? -1 : 1;
      const mark = partMarker(sh);
      sh.rect(X(F.fx0), Z(-F.hc), X(F.fx1), Z(0), 1);
      sh.line(X(F.fx0), Z(-F.tc), X(F.fx1), Z(-F.tc), 4).line(X(F.fx0), Z(-F.hc + F.tc), X(F.fx1), Z(-F.hc + F.tc), 4);
      mark('long');
      F.cross.filter(c => c.top).forEach(c => {
        const x1 = X(c.x - F.bc / 2), x2 = X(c.x + F.bc / 2);
        sh.rect(x1, Z(0), x2, Z(F.hc), 1);
        sh.line(x1 + F.sc * k, Z(F.tc), x1 + F.sc * k, Z(F.hc - F.tc), 1).line(x1 + F.sc * k, Z(F.tc), x2, Z(F.tc), 1).line(x1 + F.sc * k, Z(F.hc - F.tc), x2, Z(F.hc - F.tc), 1);
        mark(crossId(c));
      });
      F.cross.filter(c => !c.top).forEach(c => {
        sh.line(X(c.x - F.bc / 2), Z(-F.hc + 1), X(c.x - F.bc / 2), Z(-1), 4).line(X(c.x + F.bc / 2), Z(-F.hc + 1), X(c.x + F.bc / 2), Z(-1), 4);
        mark(crossId(c));
      });
      F.padsR.slice(0, 1).forEach(p => sh.rect(X(p.x1), Z(0), X(p.x2), Z(p.t), 1));
      mark('padR');
      F.padsM.forEach(p => sh.rect(X(p.x1), Z(p.z0), X(p.x2), Z(p.z0 + p.t), 1));
      mark('padM');
      [...new Set(F.redHoles.map(h => Math.round(h.fx)))].concat([...new Set(F.motHoles.map(h => Math.round(h.fx)))]).forEach(x => sh.line(X(x), Z(-F.hc - 4), X(x), Z(Math.max(F.tr, F.tm + F.raise) + 6), 3));
      sh.dimH(X(F.fx0), Z(-F.hc), X(F.fx1), Z(-F.hc), Z(-F.hc) - 22, nf(F.Lf));
      if (F.padC) {
        const {x1,x2,t} = F.padC;
        sh.line(X(x1),-t*k,X(x2),-t*k,4).line(X(x2),-t*k,X(x2),0,4);
        const bores = (holes, d, z1, z2) => {
          for (const x of new Set(holes.map(q => q.fx))) {
            for (const s of [-1,1]) sh.line(X(x+s*d/2),Z(z1),X(x+s*d/2),Z(z2),4);
            sh.line(X(x),Z(z1)-3,X(x),Z(z2)+3,3);
          }
        };
        bores(F.clampHoles,F.dClamp,-t,0); mark('padC');
        bores(F.floor,F.dF,-F.hc,-F.hc+F.tc); mark('long');
        sh.dimV(X(x1),-t*k,X(x1),0,X(F.fx0)+11,nf(t),{fixed:true,side:'below'});
      } else sh.viewArrow(X(F.fx1) - 25, Z(-F.hc) - 1, 90, 'А');
      sh.dimV(X(F.fx1), Z(-F.hc), X(F.fx1), Z(0), X(F.fx1) + 10*dir, nf(F.hc));
      const pm = F.padsM[F.padsM.length - 1]; if (pm) { if (F.raise) sh.dimV(X(pm.x2), Z(0), X(pm.x2), Z(F.raise), X(F.fx1) + 18*dir, nf(F.raise)); sh.attempt([0, 8, -8].map(d => () => sh.dimV(X(pm.x2), Z(pm.z0), X(pm.x2), Z(pm.z0 + pm.t), X(F.fx1) + (26 + d)*dir, nf(pm.t), { side: 'below' }))); }
      const pr = F.padsR[0];
      sh.dimV(X(pr.x1), Z(0), X(pr.x1), Z(pr.t), F.padC ? X(pr.x1)+14 : X(F.fx0)-10,
        nf(pr.t,F.padC ? 1 : 0),F.padC ? {fixed:true,noExt1:true,side:'above'} : undefined);
      out.front = { sh, items: [{ kind: 'long', pt: [X((F.fx0 + F.fx1) / 2), Z(-F.hc / 2)] }, { kind: 'padR', pt: [X((pr.x1 + pr.x2) / 2), Z(pr.t / 2)] }].concat(pm ? [{ kind: 'padM', pt: [X((pm.x1 + pm.x2) / 2), Z(pm.z0 + pm.t / 2)] }] : []).concat(F.raise ? [{ kind: 'mot', pt: [X(F.cross.find(c => c.top).x), Z(F.hc / 2)] }] : []) };
    }
    // ---- вид сверху
    {
      const sh = new Sheet('A1', true); sh.frame = { x1: -1e5, y1: -1e5, x2: 1e5, y2: 1e5 };
      // вид сверху: вверх на листе — от наблюдателя главного вида (y листа = sT·fy)
      const sT = F.padC ? -1 : -(F.sig || 1), b2 = F.bc / 2, yLo = sT > 0 ? F.yL - b2 : F.yR + b2;
      const Y = y => sT * (y - yLo) * k;
      const mark = partMarker(sh);
      [F.yL, F.yR].forEach(y => { sh.rect(X(F.fx0), Y(y - b2), X(F.fx1), Y(y + b2), 1); sh.line(X(F.fx0), Y(y + (y === F.yL ? 1 : -1) * (b2 - F.sc)), X(F.fx1), Y(y + (y === F.yL ? 1 : -1) * (b2 - F.sc)), 4); });
      mark('long');
      F.cross.forEach(c => {
        const half = c.top ? -b2 : b2;
        sh.rect(X(c.x - b2), Y(F.yL + half), X(c.x + b2), Y(F.yR - half), 1);
        mark(crossId(c));
      });
      F.padsR.forEach(p => sh.rect(X(p.x1), Y(p.y1), X(p.x2), Y(p.y2), 1));
      mark('padR');
      F.padsM.forEach(p => sh.rect(X(p.x1), Y(p.y1), X(p.x2), Y(p.y2), 1));
      mark('padM');
      const hole = (h, d) => { sh.circle(X(h.fx), Y(h.fy), d / 2 * k, 1); sh.line(X(h.fx) - d * k * 0.8, Y(h.fy), X(h.fx) + d * k * 0.8, Y(h.fy), 3).line(X(h.fx), Y(h.fy) - d * k * 0.8, X(h.fx), Y(h.fy) + d * k * 0.8, 3); };
      F.redHoles.forEach(h => hole(h, F.dRed)); mark('padR');
      F.motHoles.forEach(h => hole(h, F.dMot)); mark('padM');
      if (F.padC) {
        const {x1,x2,y1,y2} = F.padC;
        sh.rect(X(x1),Y(y1),X(x2),Y(y2));
        F.clampHoles.forEach(h => hole(h,F.dClamp)); mark('padC');
        for (const {fx,fy} of F.floor) {
          const x=X(fx),y=Y(fy),r=F.dF*k/2;
          sh.circle(x,y,r,4).line(x-r-2,y,x+r+2,y,3).line(x,y-r-2,x,y+r+2,3);
        }
        mark('long');
        sh.line(-8,Y(F.axY),X(F.fx0)+8,Y(F.axY),3);
        clampFrameDims(sh,F,X,Y);
        out.plan = {sh,items:[
          {kind:'end',pt:[X(F.cross[0].x),Y(F.axY+22)]},
          {kind:'padC',pt:[X((x1+x2)/2),Y(y1+12)]},
          {kind:'mot',pt:[X(F.cross.find(c=>c.kind==='motor').x),Y(F.axY+32)]}
        ]};
        return out;
      }
      sh.line(X(F.fx0) - 8, Y(F.axY), X(F.fx1) + 8, Y(F.axY), 3);
      // размеры: габарит, отверстия двигателя и редуктора
      const yb = Y(yLo);
      sh.dimV(X(F.fx1), Y(F.yL - b2), X(F.fx1), Y(F.yR + b2), X(F.fx1) + 12, nf(F.Wf));
      const ry = [...new Set(F.redHoles.map(h => Math.round(h.fy * 10) / 10))].sort((a, b) => a - b);
      const rxs = [...new Set(F.redHoles.map(h => Math.round(h.fx * 10) / 10))].sort((a, b) => a - b);
      const mxs = [...new Set(F.motHoles.map(h => Math.round(h.fx * 10) / 10))].sort((a, b) => a - b);
      const my = [...new Set(F.motHoles.map(h => Math.round(h.fy * 10) / 10))].sort((a, b) => a - b);
      if (ry.length > 1) sh.dimV(X(rxs[0]), Y(ry[0]), X(rxs[0]), Y(ry[ry.length - 1]), X(F.fx0) - 12, nf(ry[ry.length - 1] - ry[0]));
      if (my.length > 1) sh.dimV(X(mxs[mxs.length - 1]), Y(my[0]), X(mxs[mxs.length - 1]), Y(my[1]), X(F.fx1) + 22, nf(my[1] - my[0]));
      const chain = [F.fx0].concat(rxs, mxs);
      for (let i = 0; i + 1 < chain.length; i++) sh.attempt([0, 8].map(d => () => sh.dimH(X(chain[i]), Y(yLo), X(chain[i + 1]), Y(yLo), yb - 12 - d, nf(chain[i + 1] - chain[i]))));
      sh.attempt([0, 8].map(d => () => sh.dimH(X(F.fx0), Y(yLo), X(F.fx1), Y(yLo), yb - 30 - d, nf(F.Lf))));
      const call = (h, d, n) => sh.attempt([[12, 12], [-12, 12], [12, -12]].map(([dx, dy]) => () => sh.leader(X(h.fx) + Math.sign(dx) * d / 2 * k * 0.7, Y(h.fy) + Math.sign(dy) * d / 2 * k * 0.7, X(h.fx) + dx, Y(h.fy) + dy, `⌀${d}`, `${n} отв.`, { side: dx > 0 ? 'r' : 'l' })));
      call(F.redHoles[F.redHoles.length - 1], F.dRed, F.redHoles.length); call(F.motHoles[F.motHoles.length - 1], F.dMot, F.motHoles.length);
      // сварные швы: №1 — поперечины к продольным швеллерам, №2 — подкладки
      const weld = (x, y, tx, ty, t) => { const dx = tx - x, dy = ty - y; sh.attempt([[1, 1], [1, -1], [-1, 1], [-1, -1], [1.6, 1.6], [1.6, -1.6]].map(([a, b]) => () => sh.leader(x, y, x + dx * a, y + dy * b, t, '', { side: dx * a > 0 ? 'r' : 'l', free: true }))); };
      const c0 = F.cross[0];
      weld(X(c0.x + b2), Y(F.yL + b2), X(c0.x + b2) + 14, Y(F.yL + b2) + 16, '№1');
      const pR = F.padsR[F.padsR.length - 1];
      weld(X(pR.x2), Y(pR.y2), X(pR.x2) + 12, Y(pR.y2) + 12, '№2');
      out.plan = { sh, items: [{ kind: 'long', pt: [X(F.fx0 + 25), Y(F.yR)] }, { kind: 'end', pt: [X(F.cross[0].x), Y((F.yL + F.yR) / 2)] }].concat(F.cross.filter(c => c.kind === 'motor').slice(0, 1).map(c => ({ kind: 'mot', pt: [X(c.x), Y(F.axY + (F.yR - F.yL) * 0.3)] })), [{ kind: 'padR', pt: [X((F.padsR[0].x1 + F.padsR[0].x2) / 2 + 20), Y(F.padsR[0].y2 - 3)] }], F.padsM.slice(0, 1).map(p => ({ kind: 'padM', pt: [X((p.x1 + p.x2) / 2), Y(p.y2 - 8)] }))) };
    }
    // ---- вид снизу: отверстия для крепления к полу
    {
      const sh = new Sheet('A1', true); sh.frame = { x1: -1e5, y1: -1e5, x2: 1e5, y2: 1e5 };
      // вид снизу: вверх на листе — к наблюдателю главного вида (y листа = sig·fy)
      const sB = F.sig || 1, b2 = F.bc / 2, yLo = sB > 0 ? F.yL - b2 : F.yR + b2;
      const X = x => (x - F.fx0) * k, Y = y => sB * (y - yLo) * k;
      const mark = partMarker(sh);
      [F.yL, F.yR].forEach(y => sh.rect(X(F.fx0), Y(y - b2), X(F.fx1), Y(y + b2), 1));
      mark('long');
      F.cross.forEach(c => {
        sh.rect(X(c.x - b2), Y(F.yL + b2), X(c.x + b2), Y(F.yR - b2), 1);
        mark(crossId(c));
      });
      F.floor.forEach(h => { sh.circle(X(h.fx), Y(h.fy), F.dF / 2 * k, 1); sh.line(X(h.fx), Y(h.fy) - F.dF * k, X(h.fx), Y(h.fy) + F.dF * k, 3); });
      mark('long');
      sh.line(X(F.fx0) - 6, Y(F.yL), X(F.fx1) + 6, Y(F.yL), 3).line(X(F.fx0) - 6, Y(F.yR), X(F.fx1) + 6, Y(F.yR), 3);
      const xs = F.floor.filter(h => h.fy === (sB > 0 ? F.yL : F.yR)).map(h => h.fx);
      const chain = [F.fx0].concat(xs);
      for (let i = 0; i + 1 < chain.length; i++) sh.dimH(X(chain[i]), Y(yLo), X(chain[i + 1]), Y(yLo), Y(yLo) - 12, nf(chain[i + 1] - chain[i]));
      sh.dimV(X(F.fx1), Y(F.yL), X(F.fx1), Y(F.yR), X(F.fx1) + 12, nf(F.yR - F.yL));
      const h = F.floor[0];
      sh.attempt([[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([a, b]) => () => sh.leader(X(h.fx) + a * F.dF / 2 * k * 0.7, Y(h.fy) + b * F.dF / 2 * k * 0.7, X(h.fx) + a * 12, Y(h.fy) + b * 14, `⌀${F.dF}`, `${F.floor.length} отв.`, { side: a > 0 ? 'r' : 'l' })));
      out.bottom = { sh, items: [] };
    }
    void posOf;
    return out;
  }

  function clampFrameDims(sh,F,X,Y) {
    const right = X(F.fx0), top = Y(F.yL-F.bc/2);
    const span = (holes, x) => {
      const [a,b] = holes;
      sh.dimV(X(a.fx),Y(a.fy),X(b.fx),Y(b.fy),x,nf(b.fy-a.fy,2));
    };
    const steps = (holes, y) => {
      let prev = F.fx1;
      for (const h of holes.slice().sort((a,b)=>b.fx-a.fx)) {
        if (h.fx===prev) continue;
        sh.dimH(X(prev),Y(h.fy),X(h.fx),Y(h.fy),y,nf(prev-h.fx,2));
        prev=h.fx;
      }
    };
    steps([...F.motHoles,...F.redHoles,...F.clampHoles].filter(h=>h.fy>0),-12);
    steps(F.floor.filter(h=>h.fy<0),top+12);
    span(F.clampHoles,right+10);
    const h=F.clampHoles[0];
    sh.dimV(X(h.fx),Y(h.fy),right,top,right+10,nf(h.fy-F.yL+F.bc/2,2));
    span(F.motHoles.slice(2),-10);
    span(F.redHoles,-21);
    sh.dimV(0,0,0,top,-32,nf(F.Wf,1));
    if (Math.abs(F.m.b10-(F.yR-F.yL))>0.01)
      sh.dimV(0,Y(F.yL),0,Y(F.yR),-43,nf(F.yR-F.yL,1));
    for (const [q,d,n] of [[F.clampHoles[2],F.dClamp,4],[F.redHoles[0],F.dRed,4],
      [F.motHoles[0],F.dMot,4],[F.floor[1],F.dF,F.floor.length]]) {
      const x=X(q.fx), y=Y(q.fy), r=(X(F.fx0)-X(F.fx0+d))/2;
      sh.attempt([[13,-11],[-13,-11],[13,11],[-13,11],[18,24],[-18,24]].map(([u,v])=>()=>
        sh.leader(x+Math.sign(u)*r*0.707,y+Math.sign(v)*r*0.707,x+u,y+v,
          `⌀${d}`,`${n} отв.`,{side:u>0?'r':'l'})));
    }
  }

  function frameSheet(R, P, T, code, spec) {
    const F = spec.F;
    const find = kind => { const it = partsOf(F); const idx = it.findIndex(q => q.key === kind); return idx >= 0 ? String(idx + 1) : ''; };
    const notes = F.plate ? [
      '1. Подкладки приварить к плите по контуру.',
      '2. Опорные поверхности подкладок обработать после сварки.',
      '3. Отверстия в подкладках и плите под крепление редуктора и двигателя сверлить совместно.',
      '4. Парные ряды отверстий расположить симметрично относительно продольной оси плиты.',
      '5. Острые кромки притупить. Окалину и брызги металла удалить.'
    ] : ['1. Сварка ручная дуговая электродами Э42 ГОСТ 9467-75.', '2. Швы сварных соединений по ГОСТ 5264-80:', '   №1 — ГОСТ 5264-80-Т3-△5; №2 — ГОСТ 5264-80-Н1-△4.', '3. Опорные поверхности подкладок обработать после сварки; неплоскостность — не более 0,2 мм на длине 1000 мм.', '4. Острые кромки притупить. Окалину и брызги металла удалить.', '5. Покрытие: грунт ГФ-021 ГОСТ 25129-82, эмаль ПФ-115 ГОСТ 6465-76.'];
    if (F.padC) {
      notes[1]='2. Поперечины приварить швом ГОСТ 5264-80-Т3-△5, подкладки — ГОСТ 5264-80-Н1-△4.';
      notes[2]='   Плиту стойки зажима приварить между швеллерами заподлицо с верхними полками, катет шва 5 мм.';
      notes.push(`6. ${F.floor.length} отверстий ⌀${F.dF} под фундаментные болты сверлить в нижних полках швеллеров.`);
      notes.push('7. Отверстия в нижних полках расположить по осям швеллеров. Ряды отверстий под двигатель и редуктор симметричны продольной оси рамы.');
    }
    for (const fmt of C.fmts()) {
      for (const [k, kt] of C.scales(1)) {
        if (F.padC && kt.includes(',')) continue;
        const V = frameViews(F, k);
        Object.values(V).forEach(g => { if (g.items.length) { const used = new Set(); DRWASMpositions(g.sh, g.items.map(it => Object.assign({ pos: find(it.kind) }, it)).filter(it => it.pos && !used.has(it.pos) && used.add(it.pos))); } });
        const sh = new Sheet(fmt, true), f = sh.frame;
        sh.occupy(sh.stamp, 2); sh.occupy(sh.reserved(), 2);
        let hN = 0; notes.forEach(t => { hN += C.wrap(String(t), 176, 3.5).length; }); hN = hN * 3.5 * 1.65;
        sh.notes(sh.stamp.x1 + 2, sh.stamp.y2 + 6, 180, notes); sh.occupy({ x1: sh.stamp.x1, y1: sh.stamp.y2 + 4, x2: f.x2 - 2, y2: sh.stamp.y2 + 8 + hN }, 2);
        // главный вид и вид сверху (под ним) — единым блоком в проекционной связи
        const PV = DR.placeViews(sh, [{ p: V.front.sh.p }, { p: V.plan.sh.p, rel: 'below', of: 0 }], F.padC ?
          {gapGeo:35,near:()=>[(f.x1+f.x2)/2,(f.y1+f.y2+sh.stamp.y2+hN)/2]} :
          {near: (w, h) => [f.x1 + 12 + w / 2, f.y2 - 12 - h / 2] });   // слева сверху: справа — место для вида А
        if (!PV) continue;
        // обозначение вида «А» и подпись — над видом, вместе с ним (чтобы при раскладке не легли на соседние надписи)
        if (V.bottom) {
          const p2_ = PV[1];
          if (!V.bottom.titled) { const b0 = V.bottom.sh.bbox(0), cx = (b0.x1 + b0.x2) / 2; V.bottom.sh.text(cx, b0.y2 + 3, 'Отверстия для крепления к полу', { h: 3.5, anchor: 'cb' }); V.bottom.sh.text(cx, b0.y2 + 10, 'А', { h: 7, anchor: 'cb' }); V.bottom.titled = true; }
          const bb = V.bottom.sh.bbox(0);
          const p3 = DR.placeGroup(sh, V.bottom.sh.p, { near: [p2_.box.x2 + 20 + (bb.x2 - bb.x1) / 2, p2_.box.y1 + (bb.y2 - bb.y1) / 2] });
          if (!p3) continue;
        }
        const mass = partsOf(F).reduce((a, it) => a + it.mass, 0);
        return { id: 'rama_sb', file: 'rama_SB.cdw', code: `${code} 02.00.00 СБ`, name: 'Рама сварная\nСборочный чертёж', material: '', mass: nf(mass, 0), scale: kt, fmt, landscape: sh.landscape, sh };
      }
    }
    return null;
  }
  const DRWASMpositions = (sh, list) => root.DRWASM.positions(sh, list);

  root.DRWFRAME = { frameLayout, frameSpec, frameSheet, partsOf, CH };
})(typeof window !== 'undefined' ? window : globalThis);
