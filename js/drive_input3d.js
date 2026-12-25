/* Электродвигатель АИР и МУВП в координатах рамы. Ось вращения — X.
   Присоединительные размеры и габариты задают каталог и расчёт привода.
   Литейные элементы и вентиляция показаны конструктивно, как на общем виде. */
(function (root) {
  'use strict';
  const blue = '#43789a', darkBlue = '#325c78', lid = '#5487a4';
  const steel = '#9ca7b0', machined = '#bdc8ce', grey = '#596976', rubber = '#343b40';
  const full = 2 * Math.PI;
  const circle = (r, u = 0, v = 0) => ({ c: [u, v, r] });
  const poly = (...p) => ({ p });
  const op = (n, base, a, b, loops, cut = false) => ({
    n, base, a: Math.min(a, b), b: Math.max(a, b), loops, cut
  });
  const axial = (n, a, b, r, cut = false) => op(n, 'YOZ', a, b, [circle(r)], cut);
  const pattern = (count, f) => Array.from({ length: count }, (_, i) => f(i * full / count));
  const six = s => ({ p: pattern(6, a => [s * Math.cos(a) / Math.sqrt(3), s * Math.sin(a) / Math.sqrt(3)]) });
  const radial = (loop, a) => ({ p: loop.p.map(([u, v]) =>
    [u * Math.cos(a) - v * Math.sin(a), u * Math.sin(a) + v * Math.cos(a)]) });
  const rect = (u, v, x, y) => poly([u, v], [x, v], [x, y], [u, y]);
  function chamfer(x1, y1, x2, y2, c) {
    return poly([x1 + c, y1], [x2 - c, y1], [x2, y1 + c], [x2, y2 - c],
      [x2 - c, y2], [x1 + c, y2], [x1, y2 - c], [x1, y1 + c]);
  }
  // Такие же закругления торцов, как у фрезерованного паза в модели вала.
  function keyOutline(x, key) {
    const p = [], r = key.b / 2;
    for (const sign of [1, -1]) for (let i = 0; i <= 8; i++) {
      const t = i * Math.PI / 8 - sign * Math.PI / 2;
      p.push([x + sign * (key.l - key.b) / 2 + r * Math.cos(t), r * Math.sin(t)]);
    }
    return { p };
  }

  function build(R, L, add) {
    const { F } = L, m = F.m;
    const g = R.task === 1 ? root.DRWDETAILS1.couplingGeom(R) : root.DRWDRIVE.inputCoupling(L);
    const y = F.axY, z = F.tr + F.Hin;
    const place = (id, name, ops, pos, color) => add(id, name, ops, pos, undefined, color);
    const at = (dx = 0, dy = 0, dz = 0) => [F.mSh + dx, y + dy, z + dz];
    const shaft = L.A.shafts[0], end = shaft.segs[shaft.segs.length - 1];
    // У некоторых АИР выступающий конец длиннее ступицы. Паз и шпонка
    // остаются по центру фактической посадки, отсчитываемой от торца.
    const seat = Math.min(m.l1, g.l);
    const key = { ...root.MECH.key(m.d1), b: m.b1, h: m.h1, l: seat - 10 };
    const r = root.DRWDRIVE.motorRadius(m), l = m.l30 - m.l1;
    const dims = { r, l, a: l * 0.115, b: l * 0.74, f: l * 0.805, left: l * 0.273,
      right: l * 0.578, half: r * 0.66, floor: r + 10, deck: m.h31 - m.h };
    casing(F, dims, at, place);
    internals(m, dims, at, place);
    if (F.motorBolt) mountFeet(add, F.hc, F.motHoles, F.motorBolt, 'air_mount_', 'bolt');
    terminal(dims, at, place);
    cooling(m, dims, at, place);
    const rs = m.d1 / 2;
    place('air_shaft', 'Вал электродвигателя', [
      axial('Вал', -m.l1, l - 10, rs),
      op('Паз под шпонку', 'XOZ', rs - key.t1, rs + 1, [keyOutline(-m.l1 + seat / 2, key)], true)
    ], at(), machined);
    coupling(R, F, g, end.key, key, z, place);
  }

  // Сквозные крепления лап редуктора и АИР. Отметка 0 — верх плиты.
  function mountFeet(add, hc, holes, bolt, prefix, screwId) {
    const { d, s, k, m, washerD, tw, grip, L } = bolt, top = grip - hc;
    const screw = [
      op('Стержень', 'XOY', -L, 0, [circle(d / 2)]),
      op('Шестигранная головка', 'XOY', 0, k, [six(s)])
    ];
    const ring = (name, contour, h, hole) => [
      op(name, 'XOY', 0, h, [contour]),
      op('Отверстие', 'XOY', -1, h + 1, [circle(hole / 2)], true)
    ];
    const washer = ring('Шайба', circle(washerD / 2), tw, d + 1);
    const nut = ring('Гайка', six(s), m, d);
    for (const { fx, fy } of holes) {
      add(prefix + screwId, `Болт М${d}×${L}`, screw, [fx, fy, top + tw], undefined, '#aebac2');
      for (const z of [top, -hc - tw])
        add(prefix + 'washer', 'Шайба ' + d, washer, [fx, fy, z], undefined, '#bdc9d0');
      add(prefix + 'nut', 'Гайка М' + d, nut, [fx, fy, -hc - tw - m], undefined, '#aebac2');
    }
  }

  // Щиты, оребрённая станина с лапами и болты крепления.
  function casing(F, dims, at, place) {
    const { m } = F, { a, b, f, l, r, left, right, half, floor } = dims;
    const bore = m.d1 / 2 + 0.5, core = 0.84 * r;
    const rows = [...new Set(F.motHoles.map(q => q.fx - F.mSh))];
    const foot = -m.h, top = foot + (F.motorBolt?.footHeight ?? 0.12 * m.h), edge = m.b11 / 2;
    const supports = [], holes = [], feet = [], bosses = [], taps = [];
    for (const s of [-1, 1]) {
      // Каждая косынка входит в тело цилиндра и доходит до подошвы.
      supports.push(poly([s * 0.20 * r, top - 1], [s * (m.b10 / 2 - 1.15 * m.d10), top - 1],
        [s * 0.53 * r, -0.58 * r], [s * 0.20 * r, -0.72 * r]));
      for (const x of rows) {
        feet.push(chamfer(x - 23, s > 0 ? 0.16 * r : -edge, x + 23, s > 0 ? edge : -0.16 * r, 4));
        holes.push(circle(m.d10 / 2, x, s * m.b10 / 2));
      }
    }
    const bolts = pattern(8, t => [0.92 * r * Math.cos(t), 0.92 * r * Math.sin(t)]);
    for (const [u, v] of bolts) {
      bosses.push(circle(0.11 * r, u, v));
      taps.push(circle(2.6, u, v));
    }
    const n = Math.max(5, Math.round(r / 13)), dx = 0.032 * l;
    const ribs = pattern(4 * n + 6, t => radial(
      poly([core - 1, -1.6], [r - 0.05, -1.15], [r - 0.05, 1.15], [core - 1, 1.6]), t));
    const body = [
      axial('Станина статора', a, b, core),
      op('Продольные рёбра охлаждения', 'YOZ', a + dx, b - dx, ribs),
      op('Приливы под стяжные винты', 'YOZ', a, a + 8, bosses),
      op('Гнёзда винтов щита', 'YOZ', a - 1, a + 6, taps, true),
      op('Опора клеммной коробки', 'XOY', 0.7 * core, floor,
        [chamfer(left + 12, -half + 10, right - 12, half - 10, 4)]),
      ...rows.map(x => op('Косынки лап', 'YOZ', x - 14, x + 14, supports)),
      op('Лапы', 'XOY', foot, top, feet),
      op('Крепёжные отверстия', 'XOY', foot - 1, top + 1, holes, true),
      // Последним: расточка под сердечник статора делает станину полой.
      axial('Расточка под статор', a - 1, b + 1, STATOR * r, true)
    ];
    place('air_body', 'Станина ' + m.type, body, at(), blue);
    // Входной торец утоплен относительно ступицы, чтобы не тереться при вращении.
    const nose = 0.54 * r, shoulder = 11 + (a - 20) / 2;
    place('air_front', 'Щит подшипниковый передний', [
      axial('Фланец', a - 9, a, 1.04 * r),
      axial('Корпус щита', shoulder, a - 8, 0.81 * r),
      axial('Опора подшипника', 11, shoulder + 1, 0.70 * r),
      axial('Поясок под крышку', 7, 12, 0.61 * r),
      axial('Крышка', 0, 8, nose),
      axial('Проточка торца', -1, 2, nose - 2, true),
      axial('Проход вала', -1, a + 1, bore, true),
      op('Отверстия фланца', 'YOZ', a - 10, a + 1, taps, true),
      axial('Гнездо подшипника', a - 2 - bearingSize(m, dims).B, a + 1,
        bearingSize(m, dims).R, true)
    ], at(), darkBlue);
    place('air_back', 'Щит подшипниковый задний', [
      axial('Фланец', b, b + 8, 1.04 * r),
      axial('Опора вентилятора', b + 7, f, 0.89 * r),
      axial('Проход вала', b - 1, f + 1, bore, true),
      axial('Гнездо подшипника', b - 1, b + 2 + bearingSize(m, dims).B,
        bearingSize(m, dims).R, true)
    ], at(), darkBlue);
    const screw = [axial('Стержень', -0.5, 14, 2.5), op('Головка', 'YOZ', -4, 0, [six(9)])];
    for (const [u, v] of bolts) place('air_screw', 'Винт крепления щита', screw, at(a - 9, u, v), machined);
    if (F.motorBolt) return;
    const d = m.d10 - 2, embed = Math.min(F.tm * 0.8, 1.6 * d);
    const mountingBolt = [
      op('Стержень', 'XOY', foot - top - embed, 2.5, [circle(d / 2)]),
      op('Головка', 'XOY', 2, 2 + m.d10 * 0.65, [six(m.d10 * 1.6)])
    ];
    const washer = [
      op('Шайба', 'XOY', 0, 2, [circle(m.d10)]),
      op('Отверстие', 'XOY', -1, 3, [circle(d / 2 + 0.5)], true)
    ];
    for (const { fx, fy } of F.motHoles) {
      const pos = [fx, fy, F.tr + F.Hin + top];
      place('air_mount_bolt', 'Болт крепления двигателя', mountingBolt, pos, steel);
      place('air_mount_washer', 'Шайба под болт лапы', washer, pos, machined);
    }
  }


  // Внутренности показаны конструктивно: пропорции условные, не каталожные.
  const STATOR = 0.74; // наружный радиус пакета статора, доли радиуса станины
  function internals(m, dims, at, place) {
    const { a, b, f, r } = dims, rs = m.d1 / 2;
    const x1 = a + 0.14 * (b - a), x2 = b - 0.14 * (b - a);
    const bore = 0.47 * r, rotor = bore - 1, coil = 0.66 * r;
    const slot = (from, to, half) => pattern(36, t => radial(rect(from, -half, to, half), t));
    place('air_stator', 'Сердечник статора', [
      axial('Пакет', x1, x2, STATOR * r),
      axial('Расточка', x1 - 1, x2 + 1, bore, true),
      op('Пазы', 'YOZ', x1 - 1, x2 + 1, slot(bore - 1, 0.64 * r, 0.022 * r), true)
    ], at(), '#8d969e');
    const e = 0.1 * (b - a);
    // Пазовая изоляция между пакетом и проводниками.
    place('air_insulation', 'Изоляция пазов статора', [
      op('Вкладыши', 'YOZ', x1, x2, slot(bore + 0.5, 0.64 * r, 0.022 * r)),
      op('Каналы проводников', 'YOZ', x1 - 1, x2 + 1, slot(bore, 0.635 * r, 0.017 * r), true)
    ], at(), '#cbab64');
    place('air_winding', 'Обмотка статора', [
      axial('Лобовая часть передняя', x1 - e, x1, coil),
      axial('Лобовая часть задняя', x2, x2 + e, coil),
      axial('Расточка', x1 - e - 1, x2 + e + 1, bore + 0.5, true),
      op('Проводники в пазах', 'YOZ', x1, x2, slot(bore + 0.5, 0.635 * r, 0.017 * r))
    ], at(), '#c87533');

    const bars = pattern(28, t =>
      circle(0.06 * rotor, 0.82 * rotor * Math.cos(t), 0.82 * rotor * Math.sin(t)));
    place('air_rotor', 'Сердечник ротора', [
      axial('Пакет', x1, x2, rotor),
      axial('Посадка на вал', x1 - 1, x2 + 1, rs, true),
      op('Пазы под стержни', 'YOZ', x1 - 1, x2 + 1, bars, true)
    ], at(), '#6f7b85');
    const ring = 0.05 * (b - a);
    place('air_cage', 'Обмотка ротора (беличья клетка)', [
      axial('Кольцо переднее', x1 - ring, x1, rotor),
      axial('Кольцо заднее', x2, x2 + ring, rotor),
      axial('Отверстие колец', x1 - ring - 1, x2 + ring + 1, Math.max(rs + 2, 0.65 * rotor), true),
      op('Стержни', 'YOZ', x1, x2, bars)
    ], at(), '#d9dde0');

    // Подшипники (схематично): два кольца и ролики вместо шариков.
    // Подшипники одинаковые: сборка берёт геометрию детали по имени один раз.
    const size = bearingSize(m, dims);
    for (const x of [a - 2 - size.B, b + 2]) bearing(x, size, rs, at, place);
  }

  function bearingSize(m, dims) {
    const { a, b, f, r } = dims, rs = m.d1 / 2;
    return { R: Math.min(2 * rs, 0.6 * r), B: Math.min(0.9 * rs, a - 11, f - b - 5) };
  }

  function bearing(x, { R, B }, rs, at, place) {
    const h = R - rs, mid = rs + h / 2, ball = 0.22 * h;
    const count = Math.max(6, Math.floor(Math.PI * mid / (1.3 * ball)));
    const ring = (n, out, inner) => [
      axial(n, 0, B, out), axial('Отверстие', -1, B + 1, inner, true)];
    place('air_bearing_outer', 'Наружное кольцо подшипника', ring('Кольцо', R, mid + ball), at(x), machined);
    place('air_bearing_inner', 'Внутреннее кольцо подшипника', ring('Кольцо', mid - ball, rs), at(x), machined);
    place('air_bearing_balls', 'Тела качения', [op('Тела качения', 'YOZ', 0.2 * B, 0.8 * B,
      pattern(count, t => circle(ball, mid * Math.cos(t), mid * Math.sin(t))))], at(x), steel);
  }

  function terminal(dims, at, place) {
    const { l, left, right, half, floor, deck } = dims;
    const cap = deck - 8, cy = (floor + cap) / 2, inlet = Math.min(25, 0.085 * l);
    const panel = d => chamfer(left + d, -half + d, right - d, half - d, 4);
    const screws = [left + 10, right - 10].flatMap(x => [[x, 10 - half], [x, half - 10]]);
    const holes = screws.map(([x, y]) => circle(2.2, x, y));
    place('air_box', 'Коробка выводов', [
      op('Корпус', 'XOY', floor, cap, [panel(3)]),
      op('Полость', 'XOY', floor + 4, cap + 1, [panel(13)], true),
      op('Гнёзда винтов крышки', 'XOY', cap - 8, cap + 1, holes, true),
      op('Ввод кабеля', 'YOZ', left + 2, left + 15, [circle(6, 0, cy)], true)
    ], at(), blue);
    // Изолирующая колодка и шесть контактных выводов трёх фаз.
    const width=right-left-32, depth=2*half-32, height=cap-floor-5;
    if (Math.min(width,depth,height)>4) {
      const base=floor+4, top=base+height*.28;
      const pin=Math.min(width/12,depth/8,4);
      const posts=[-1,0,1].flatMap(i=>[-1,1].map(j=>[(left+right)/2+i*width*.31,j*depth*.24]));
      place('air_terminal', 'Клеммная колодка', [
        op('Изолятор', 'XOY', base, top, [rect(left+16,-depth/2,right-16,depth/2)])
      ], at(), '#514844');
      place('air_contacts', 'Контактные выводы', [
        op('Шпильки', 'XOY', top, base+height*.85, posts.map(([x,y])=>circle(pin,x,y))),
        op('Шайбы', 'XOY', top, top+height*.18, posts.map(([x,y])=>circle(pin*1.6,x,y)))
      ], at(), '#c99140');
    }
    place('air_box_lid', 'Крышка коробки выводов', [
      op('Крышка', 'XOY', cap, deck, [panel(0)]),
      op('Панель', 'XOY', deck - 0.8, deck + 1, [panel(4)], true),
      op('Отверстия', 'XOY', cap - 1, deck + 1, holes, true),
      op('Гнёзда головок', 'XOY', deck - 3, deck + 1, screws.map(([x, y]) => circle(4.1, x, y)), true)
    ], at(), lid);
    const screw = [
      op('Стержень', 'XOY', -14, -2.5, [circle(2)]),
      op('Головка', 'XOY', -3, -0.8, [circle(3.8)]),
      op('Шлиц', 'XOY', -1.8, 0, [radial(rect(-4.1, -0.5, 4.1, 0.5), Math.PI / 4)], true)
    ];
    for (const [x, y] of screws) place('air_box_screw', 'Винт крышки', screw, at(x, y, deck), machined);
    place('air_gland', 'Ввод кабельный', [
      axial('Втулка', -inlet, 3, 9),
      op('Шестигранник', 'YOZ', -4 - 0.48 * inlet, -4, [six(25)]),
      axial('Канал кабеля', -inlet - 1, 4, 6, true)
    ], at(left, 0, cy), grey);
  }

  function cooling(m, dims, at, place) {
    const { l, f } = dims, fan = m.d30 / 2, rs = m.d1 / 2;
    const vents = pattern(40, t => radial(rect(fan - 10, -2.1, fan + 1, 2.1), t));
    const grille = pattern(16, t => radial(poly(
      [0.30 * fan, -3], [0.73 * fan, -9], [0.73 * fan, 7], [0.30 * fan, 3]), t));
    grille.push(...pattern(8, t => circle(3, 0.19 * fan * Math.cos(t), 0.19 * fan * Math.sin(t))));
    place('air_shell', 'Кожух вентилятора', [
      axial('Отбортовка', f, f + 9, fan),
      axial('Обечайка', f + 8, l - 7, fan - 2),
      axial('Торец', l - 8, l, fan - 6),
      axial('Полость', f + 9, l - 4, fan - 7.5, true),
      axial('Проход вала', f - 1, f + 10, rs + 0.5, true),
      op('Прорези обечайки', 'YOZ', f + 18, l - 14, vents, true),
      op('Решётка воздухозаборника', 'YOZ', l - 5, l + 1, grille, true)
    ], at(), darkBlue);
    const hub = rs + 7;
    const blades = pattern(8, t => radial(poly(
      [hub - 3, 0], [0.50 * fan, 0.10 * fan], [0.83 * fan, 0.10 * fan],
      [0.84 * fan, 0.13 * fan], [0.48 * fan, 0.15 * fan], [hub - 3, 3]), t));
    place('air_fan', 'Крыльчатка вентилятора', [
      axial('Ступица', f + 12, l - 10, hub),
      op('Лопасти', 'YOZ', f + 16, l - 11, blades),
      axial('Отверстие ступицы', f + 11, l - 9, rs, true)
    ], at(), grey);
  }

  function coupling(R, F, g, reducerKey, motorKey, z, place) {
    const { D, D0, Dst, b, C, l, dp } = g;
    const count = (R.cp.dims || R.cp.c.pins).z || 6;
    const pins = pattern(count, t => [D0 / 2 * Math.sin(t), D0 / 2 * Math.cos(t)]);
    const x = F.mEnd, y = F.axY;
    // Отсчёт от обращённых друг к другу торцов. Пазы обоих валов выходят к +fy.
    for (const sign of [-1, 1]) {
      const motor = sign > 0;
      const pos = [motor ? x : x - C, y, z], side = motor ? 'motor' : 'input';
      const key = motor ? motorKey : reducerKey, r = (motor ? F.m.d1 : g.d) / 2;
      const length = motor ? Math.min(F.m.l1, l) : l;
      const a = Math.min(0, sign * length) - 1, e = Math.max(0, sign * length) + 1;
      const holes = pins.map(([u, v]) => circle(motor ? dp / 2 + 0.1 : dp, u, v));
      place('muvp_' + side, motor ? 'Полумуфта с пальцами' : 'Полумуфта с втулками', [
        axial('Фланец', 0, sign * b, D / 2),
        op(motor ? 'Гнёзда пальцев' : 'Гнёзда втулок', 'YOZ', -sign, sign * (b + 1), holes, true),
        axial('Ступица', sign * (b - 1), sign * length, Dst / 2),
        axial('Посадочное отверстие', a, e, r, true),
        op('Шпоночный паз', 'YOZ', a, e, [rect(r - key.t1, -key.b / 2, r + key.t2, key.b / 2)], true)
      ], pos, motor ? steel : grey);
      const mid = sign * length / 2;
      place('key_' + side, motor ? 'Шпонка двигателя' : 'Шпонка входного вала', [
        op('Шпонка', 'XOZ', r - key.t1, r - key.t1 + key.h, [keyOutline(mid, key)])
      ], pos, machined);
    }
    const start = -C - b, head = start + 2, tip = b + 5 + 0.7 * dp;
    const pin = [
      axial('Палец', head - 1, tip, dp / 2),
      axial('Буртик', start, head, 0.84 * dp)
    ];
    const sleeve = [
      axial('Втулка', head, head + (g.lvt || b - 4), dp),
      axial('Отверстие', start - 1, -C + 1, dp / 2, true)
    ];
    const washer = [
      axial('Шайба', b, b + 2, 0.9 * dp),
      axial('Отверстие', b - 1, b + 3, dp / 2 + 0.3, true)
    ];
    const nut = [
      op('Шестигранник', 'YOZ', b + 2, tip - 3, [six(1.5 * dp)]),
      axial('Отверстие', b + 1, tip - 2, dp / 2, true)
    ];
    for (const [u, v] of pins) {
      const pos = [x, y + u, z + v];
      place('muvp_pin', 'Палец МУВП', pin, pos, steel);
      place('muvp_sleeve', 'Втулка упругая', sleeve, pos, rubber);
      place('muvp_washer', 'Шайба пальца', washer, pos, machined);
      place('muvp_nut', 'Гайка пальца', nut, pos, grey);
    }
  }

  root.DRIVE_INPUT3D = { build, keyOutline, mountFeet };
})(typeof window !== 'undefined' ? window : globalThis);
