/* Муфта привода сварочного кантователя. Ось x направлена от двигателя
 * к червяку, начало координат — посередине зазора полумуфт. */
(function (root) {
  'use strict';
  const C = root.DRWCORE, nf = C.fmtNum;

  // Те же позиции используются в таблице состава и в интерактивной подсветке.
  const ids = ['muvp_motor', 'muvp_input', 'muvp_pin', 'muvp_sleeve', 'muvp_washer', 'muvp_nut'];
  function inventory(R) {
    const { z, dp, lvt } = R.cp.dims || R.cp.c.pins;
    return [
      ['Полумуфта с пальцами', 1, 'Со стороны двигателя', '#2467d0',
        'Вращается вместе с валом двигателя. Через закреплённые во фланце пальцы передаёт момент второй полумуфте.'],
      ['Полумуфта с втулками', 1, 'Со стороны червяка', '#087b62',
        'В её отверстия входят пальцы с упругими втулками. Через шпонку эта полумуфта вращает вал червяка.'],
      ['Палец', z, '⌀' + nf(dp), '#96600b',
        'Передаёт окружную силу от ведущей полумуфты к упругой втулке.'],
      ['Втулка упругая', z, '⌀' + nf(2 * dp) + '×⌀' + nf(dp) + '×' + nf(lvt), '#a53673',
        'Охватывает палец. При деформации смягчает толчки и компенсирует небольшие смещения валов.'],
      ['Шайба', z, '', '#7151ac',
        'Распределяет усилие затяжки гайки по торцу фланца.'],
      ['Гайка', z, '', '#c54814',
        'Удерживает палец во фланце ведущей полумуфты.']
    ];
  }

  function parts(d, R) {
    const marks = d.sh.p.filter(q => q.t === 'D' && q.k === 'P');
    return inventory(R).flatMap(([title, qty, detail, color, note], i) => {
      const id = ids[i], pos = String(i + 1);
      const lines = d.sh.p.filter(q => q[C.drivePart] === id && q.s !== 3);
      if (!lines.length) return [];
      const [x, y] = (marks.find(q => q.ns.includes(pos)) || lines[0]).a;
      if (i < 2) detail += ' · ⌀' + nf(i ? R.dims.dv1 : R.motor.d1) + ' мм';
      else detail = (detail ? detail + ' мм · ' : '') + qty + ' шт.';
      return { id, pos, title, detail, note, color, lines, x, y: d.sh.H - y };
    });
  }

  function geometry(R, P, T) {
    const F = root.DRWFRAME.frameLayout(R, P, T), A = root.DRWASM.asmData(R, P, T);
    const g = root.DRWDRIVE.inputCoupling({ F, A });
    const { z, lvt } = R.cp.dims || R.cp.c.pins;
    const motor = { d: F.m.d1, l: Math.min(g.l, F.m.l1), key: { ...root.MECH.key(F.m.d1), b: F.m.b1 } };
    const input = { d: g.d, l: g.l, key: A.shafts[0].segs.at(-1).key };
    return { ...g, motor, input, z, lvt, L: motor.l + g.C + input.l };
  }

  function view() {
    const sh = new C.Sheet('A1', true);
    sh.frame = { x1: -2000, y1: -2000, x2: 2000, y2: 2000 };
    return sh;
  }

  // Продольный разрез через оси противоположных пальцев. Пальцы,
  // гайки и шайбы показаны нерассечёнными, как на сборочном чертеже.
  function section(g, k) {
    const sh = view(), pt = (x, y) => [k * x, k * y];
    const { dp, motor, input } = g, pitch = g.D0 / 2, r = g.D / 2, hub = g.Dst / 2;
    const gap = g.C / 2, back = gap + g.b, left = -gap - motor.l, right = gap + input.l;
    const hatched = (points, ang, step) => {
      const path = points.map(p => pt(...p));
      sh.poly(path).hatch([path], { ang, step });
    };
    for (const sign of [-1, 1]) {
      const m = sign < 0, half = m ? motor : input;
      const start = sh.p.length;
      const x = sign * gap, end = x + sign * half.l, b = sign * back;
      const hole = m ? dp / 2 + 0.1 : dp, ang = m ? 45 : 135;
      for (const s of [-1, 1]) {
        const inner = s * half.d / 2, outer = s * hub;
        const near = s * (pitch - hole), far = s * (pitch + hole);
        hatched([[x, inner], [end, inner], [end, outer], [b, outer], [b, near], [x, near]], ang, 3);
        hatched([[x, far], [b, far], [b, s * r], [x, s * r]], ang, 3);
      }
      C.markDrivePart(sh, start, ids[m ? 0 : 1]);
    }
    // Геометрия выступающей части пальца, упругой втулки и крепежа
    // в локальных координатах узла повторяет DRIVE_INPUT3D.coupling.
    const nut = -back - 2, tip = nut - 0.7 * dp - 3, head = back - 2;
    for (const s of [-1, 1]) {
      const y = s * pitch;
      const band = (a, b, radius) => sh.rect(...pt(a, y - radius), ...pt(b, y + radius));
      let start = sh.p.length;
      band(tip, tip + 3, dp / 2);
      band(-back, head, dp / 2);
      band(head, back, 0.84 * dp);
      for (const side of [-1, 1])
        sh.line(...pt(tip + 3, y + side * dp / 2), ...pt(-back, y + side * dp / 2), 4);
      start = C.markDrivePart(sh, start, ids[2]);
      band(tip + 3, nut, 0.75 * dp);
      start = C.markDrivePart(sh, start, ids[5]);
      band(nut, -back, 0.9 * dp);
      start = C.markDrivePart(sh, start, ids[4]);
      for (const side of [-1, 1]) {
        const near = y + side * dp / 2, far = y + side * dp;
        hatched([[head - g.lvt, near], [head, near], [head, far], [head - g.lvt, far]], 90, 1.4);
      }
      C.markDrivePart(sh, start, ids[3]);
      sh.line(k * tip - 4, k * y, k * back + 4, k * y, 3);
    }
    sh.line(k * left - 4, 0, k * right + 4, 0, 3);
    const label = (n, x, y, sx, sy, side) =>
      sh.posMark(...pt(x, y), k * sx, sy, [String(n)], side, 1, 'mufta' + n);
    label(1, left + 6, (hub + motor.d / 2) / 2, left + 12, k * r - 3, 'r');
    label(2, right - 12, (hub + input.d / 2) / 2, right - 6, k * r - 3, 'l');
    label(3, -gap - g.b / 2, -pitch - dp / 4, -back - 4, -k * r - 12, 'l');
    label(4, gap + g.b / 2, -pitch - 0.75 * dp, back + 4, -k * r - 12, 'r');
    const top = k * r + 14;
    sh.dimH(...pt(left, hub), ...pt(-gap, r), top, nf(motor.l));
    sh.dimH(...pt(gap, r), ...pt(right, hub), top, nf(input.l));
    sh.dimH(...pt(-gap, r), ...pt(gap, r), top + 10, nf(g.C));
    sh.dimH(...pt(left, -hub), ...pt(right, -hub), -k * r - 23, nf(g.L) + '*');
    sh.dimV(...pt(left, -motor.d / 2), ...pt(left, motor.d / 2), k * left - 12, '⌀' + nf(motor.d) + 'H7');
    sh.dimV(...pt(right, -input.d / 2), ...pt(right, input.d / 2), k * right + 12, '⌀' + nf(input.d) + 'H7');
    return sh;
  }

  // Вид слева, со стороны двигателя. Если отверстие второй полумуфты
  // меньше, через первое видно его кромку и шпоночный паз.
  function face(g, k) {
    const sh = view(), r = k * g.D / 2, pitch = k * g.D0 / 2, dp = k * g.dp;
    sh.circle(0, 0, r).circle(0, 0, k * g.Dst / 2).circle(0, 0, pitch, 3);
    const bore = half => {
      const b = k * half.key.b / 2, d = k * half.d / 2, a = Math.asin(b / d);
      const x = Math.sqrt(d * d - b * b), slot = d + k * half.key.t2;
      sh.arc(0, 0, d, a / C.D2R, 360 - a / C.D2R);
      sh.poly([[x, b], [slot, b], [slot, -b], [x, -b]], 1, false);
    };
    bore(g.motor);
    const start = C.markDrivePart(sh, 0, ids[0]);
    if (g.input.d < g.motor.d) bore(g.input);
    C.markDrivePart(sh, start, ids[1]);
    for (let i = 0; i < g.z; i++) {
      const a = i * 2 * Math.PI / g.z, x = pitch * Math.sin(a), y = pitch * Math.cos(a);
      const R = 1.5 * dp / Math.sqrt(3);
      const first = sh.p.length;
      sh.circle(x, y, 0.9 * dp);
      const pin = C.markDrivePart(sh, first, ids[4]);
      sh.circle(x, y, dp / 2);
      const nut = C.markDrivePart(sh, pin, ids[2]);
      sh.poly(Array.from({ length: 6 }, (_, j) => [x + R * Math.cos(j * Math.PI / 3), y + R * Math.sin(j * Math.PI / 3)]));
      C.markDrivePart(sh, nut, ids[5]);
    }
    sh.line(-r - 4, 0, r + 4, 0, 3).line(0, -r - 4, 0, r + 4, 3);
    sh.posMark(-dp * 0.15, pitch + dp * 0.82, -0.65 * r, r + 8, ['5'], 'l', 1, 'mufta5');
    sh.posMark(-dp * 0.3, -pitch - dp * 0.55, -0.65 * r, -r - 14, ['6'], 'l', 1, 'mufta6');
    sh.dimV(0, -pitch, 0, pitch, r + 11, '⌀' + nf(g.D0));
    sh.dimV(0, -r, 0, r, r + 21, '⌀' + nf(g.D) + '*');
    return sh;
  }

  function sheet(R, P, T, code) {
    if (R.task !== 3) return null;
    const g = geometry(R, P, T);
    const rows = [
      ['Поз.', 'Наименование', 'Кол.', 'Примечание'],
      ...inventory(R).map(([name, qty, note], i) => [String(i + 1), name, String(qty), note])
    ];
    const req = [
      '1. * Размеры для справок.',
      '2. При монтаже обеспечить соосность валов двигателя и червяка.',
      '3. Допускаемое радиальное смещение валов ' + nf(R.cp.c.dr) + ' мм, угловое ' + R.cp.c.da + '.'
    ];
    const formats = T?.sheetFmt ? C.fmts() : C.FMT_ORDER.slice(C.FMT_ORDER.indexOf('A3'));
    for (const fmt of formats) for (const [k, scale] of C.scales(2)) {
      if (scale.includes(',') || k < 0.5) continue;
      const sh = new C.Sheet(fmt, true), f = sh.frame;
      sh.occupy(sh.stamp, 2).occupy(sh.reserved(), 2);
      const x = f.x1 + 6, top = (sh.landscape ? f.y1 : sh.stamp.y2) + 62;
      sh.table(x, top, [14, 73, 16, 68], rows, { align: ['c', 'l', 'c', 'l'], thin: true });
      sh.text(x, top + 4, R.cp.code.replace('Муфта упругая втулочно-пальцевая', 'МУВП'), { h: 5 });
      sh.occupy(sh.bbox(), 3);
      const start = sh.p.length;
      sh.notes(sh.stamp.x1 + 3, sh.landscape ? sh.stamp.y2 + 7 : top + 14, 177, req, { title: 'Технические требования' });
      sh.occupy(sh.bbox(start), 3);
      const placed = root.DRAWINGS.placeViews(sh, [{ p: section(g, k).p }, { p: face(g, k).p, rel: 'right' }],
        { gapGeo: 24, near: () => [(f.x1 + f.x2) / 2, (f.y2 + sh.bbox().y2) / 2] });
      if (!placed) continue;
      return { id: 'mufta', file: 'mufta.cdw', code: code + ' 04.00.00 СБ',
        name: 'Муфта упругая втулочно-пальцевая\nСборочный чертёж', material: '', mass: '', scale, fmt, landscape: sh.landscape, sh };
    }
    return null;
  }

  root.DRWCOUPLING = { sheet, parts };
})(typeof window !== 'undefined' ? window : globalThis);
