'use strict';

// Контроль по формулам задания 1 без повторного вызова расчётных функций.
// Из сборки снимаем положения валов, плоскостей опор и кромок колёс.
module.exports = function checkTask1(ctx, R, P, geo, sheets, fail) {
  function eq(label, x, expected, eps = 1e-6) {
    if (!(Math.abs(x - expected) <= eps)) fail(label + ': ' + x + ' вместо ' + expected);
  }
  const { O } = P, { K, K0, H, L, gC: c, gT: t } = R;
  if (R.cC.sF > R.cC.lim.sF || R.cC.over > 0) fail('Не обеспечена прочность конической пары');
  if (P.listNo === 2 && O.motor === 'auto') {
    // При dе1 = 50 мм контактная прочность обеспечена, но изгибное
    // напряжение 222,3 МПа превышает допустимые 210 МПа.
    const alt = ctx.TASKS_CALC.defaults(2);
    alt.O.motor = 'АИР112M4';
    const test = ctx.TASKS_CALC.task1(alt);
    if (test.gC.de1 <= 50 || test.cC.sF > test.cC.lim.sF) fail('Не увеличен модуль при перегрузке по изгибу');
  }
  const { cav, inPlane: [input, mid, out], wheelsIn } = geo.S;
  const bevel = wheelsIn.find(w => w.kind === 'bevel');
  const wheel = wheelsIn.find(w => w.kind === 'wheel');
  const pin = mid.segs.find(s => s.gear), cone = input.segs.find(s => s.gear);
  // 1.2–1.5. Первоначальная разбивка, затем режим по целым числам зубьев.
  const loss = O.t1Coup === 'met' ? O.etaM : 1;
  const power = P.Pout / (O.etaCon * O.etaCyl * O.etaM * loss);
  eq('Потребная мощность', R.Preq, power);
  eq('Наработка', R.tS, 365 * 24 * P.L * P.Kg * P.Kc);
  eq('Разбивка u', R.ut, 0.63 * (R.motor.n / P.nout) ** (2 / 3));
  eq('Исходная частота', K0.n2T, P.nout);
  eq('Исходный момент', K0.T2T, 9550 * P.Pout / (P.nout * loss));
  const n2 = R.motor.n * cone.gear.z / bevel.g.z, n3 = n2 * pin.gear.z / wheel.g.z;
  const T1 = 9550 * power * O.etaM / R.motor.n, T2 = 9550 * P.Pout / (O.etaCyl * loss * n2);
  const T3 = 9550 * P.Pout / (loss * n3);
  eq('n II', K.n1T, n2); eq('n III', K.n2T, n3);
  eq('T I', K.T1B, T1); eq('T II', K.T1T, T2); eq('T III', K.T2T, T3);
  const d1 = pin.gear.z * pin.gear.m, d2 = wheel.g.z * wheel.g.m;
  const aw = (d1 + d2) / 2;
  eq('Межосевое расстояние', t.aw, aw);
  eq('Расстояние между осями II и III на разрезе', Math.abs(out.o[0] - mid.o[0]), aw);
  eq('Диаметр вершин колеса', wheel.g.da, d2 + 2 * t.m);
  eq('Диаметр впадин шестерни', pin.gear.df, d1 - 2.5 * t.m);
  eq('Середины цилиндрических венцов', mid.o[1] + (pin.x0 + pin.x1) / 2, wheel.pos[1]);
  eq('Ширина шестерни', pin.l, t.b1); eq('Ширина колеса', wheel.g.b, t.b2);
  eq('Отверстие конического колеса', bevel.g.dbore, R.dims.d2p);
  eq('Отверстие цилиндрического колеса', wheel.g.dbore, R.dims.d3ppp);
  const delta = Math.atan(cone.gear.z / bevel.g.z);
  const dm1 = cone.gear.z * bevel.g.mte - bevel.g.b * Math.sin(delta);
  const dm2 = bevel.g.z * bevel.g.mte - bevel.g.b * Math.cos(delta);
  eq('Средний делительный диаметр I', c.dm1, dm1);
  eq('Средний делительный диаметр II', c.dm2, dm2);
  const Ft1 = 2000 * T1 / dm1, Ft2 = 2000 * T2 / d1;
  const tg = Math.tan(Math.PI / 9), Fa1 = Ft1 * tg * Math.sin(delta);
  const Fr1 = Ft1 * tg * Math.cos(delta), Fr2 = Ft2 * tg;
  eq('Ft1', R.fC.Ft, Ft1); eq('Fr1', R.fC.Fr1, Fr1); eq('Fa1', R.fC.Fa1, Fa1);
  eq('Ft2', R.fT.Ft, Ft2); eq('Fr2', R.fT.Fr, Fr2);
  eq('Контактное напряжение после подбора ширины', t.sigH,
    1.76 * 274 * t.Ze * Math.sqrt(t.KHb * t.KHv * Ft2 * (1 + d1 / d2) / (wheel.g.b * d1)));
  // 1.7–1.9. Проверка готовой компоновки, включая размер в глубину корпуса.
  for (const [d, torque, tau] of [[R.dims.dB1,T1,O.tauI], [R.dims.d2,T2,25], [R.dims.dB3,T3,20]]) {
    if (!(Math.PI * d ** 3 * tau >= 16000 * torque)) fail('Диаметр вала меньше расчётного при кручении');
  }
  eq('Толщина нижнего фланца', geo.foot.b - geo.foot.a, H.t);
  eq('Фланец разъёма', geo.tf, H.s); eq('Фланец крышки', geo.tf, H.s1);
  eq('Толщина дна', cav.y1 - geo.yBot, H.del); eq('Толщина крышки', geo.yTop - cav.y2, H.del1);
  eq('Торец колеса — крышка', cav.y2 - bevel.bb.y2, Math.ceil(1.2 * H.del));
  eq('Коническая ступень — стенка', cav.x2 - bevel.bb.x2, 2 * H.del);
  eq('Цилиндрическая ступень — стенка', wheel.bb.x1 - cav.x1, 2 * H.del);
  if (geo.Wz < Math.max(wheel.g.da, bevel.g.dae) / 2 + 2 * H.del) fail('Недостаточная глубина корпуса');
  const bottom = mid.o[1] + pin.x0 - cav.y1;
  eq('Венец шестерни — дно картера', bottom, Math.ceil(3.5 * H.del));
  eq('Венец колеса — дно картера', wheel.pos[1] - wheel.g.b / 2 - cav.y1, bottom + (t.b1 - t.b2) / 2);
  // 1.10.2–1.10.3. Моменты относительно обеих опор, включая пару сил от Fa12.
  const { a2: a, b2: b, c2: e, a3, b3 } = L, l = a + b + e, M = Fr1 * dm2 / 2;
  eq('II, X опоры сверху', R.B2.RBx, (Ft1 * (a + b) + Ft2 * a) / l);
  eq('II, X опоры снизу', R.B2.RAx, (Ft1 * e + Ft2 * (b + e)) / l);
  eq('II, Y опоры сверху', R.B2.RBy, (Fa1 * (a + b) - M - Fr2 * a) / l);
  eq('II, Y опоры снизу', R.B2.RAy, (Fa1 * e + M - Fr2 * (b + e)) / l);
  eq('III, верхняя опора', R.B3.RA, Math.hypot(Ft2, Fr2) * b3 / (a3 + b3));
  eq('III, нижняя опора', R.B3.RB, Math.hypot(Ft2, Fr2) * a3 / (a3 + b3));
  for (const [shaft, torque] of [[R.beams.shaft2,T2], [R.beams.shaft3,T3]]) eq('Момент на эпюре', shaft.T, torque);
  const report = R.sections.flatMap(s => s.items).filter(it => it.k === 'eq');
  for (const [name, value] of [['T_{1Т.ф}',T2], ['T_{2Т.ф}',T3], ['n_{2Т.ф}',n3], ['F_{t2}',Ft2]]) {
    eq('Записка ' + name, report.find(it => it.lhs === name)?.v, value);
  }
  for (const id of ['reduktor_sb', 'obshiy_vid']) {
    const sheet = sheets.find(d => d.id === id);
    const text = sheet.sh.p.filter(q => q.t === 'T').map(q => q.s).join(' ');
    const actual = ctx.DRWA1.actual(R, id === 'obshiy_vid');
    const moment = id === 'obshiy_vid' ? T3 * loss : T3;
    eq(id + ' обороты', actual.n, n3); eq(id + ' момент', actual.T, moment);
    for (const v of [n3, moment]) if (!text.includes(ctx.DRWCORE.fmtNum(v, 1))) fail(id + ': нет расчётного значения ' + v);
  }
};
