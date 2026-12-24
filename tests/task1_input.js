'use strict';

// Опоры и нагружение вала-шестерни. Снимаем плечи с разреза в миллиметрах,
// затем независимо проверяем равновесие по п. 1.10.1 методических указаний.
module.exports = function checkInput(ctx, R, P, T, fail, source) {
  if (R.task !== 1) return;
  const check = (v, msg) => { if (!v) fail('Вал I: ' + msg); };
  const eq = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol;
  const H = ctx.M3D.housing3d(R, P, T), geo = H.geo;
  const sh = geo.S.inPlane.find(s => s.pd.id === 'val_shesternya');
  const [A, B] = sh.places, pinion = sh.segs[0], end = sh.segs.at(-1), b = R.b1;
  const thread = sh.segs.find(s => s.role === 'thread'), seal = sh.segs.find(s => s.role === 'seal');
  const washer = R.inputRings.find(q => q.kind === 'inputWasher');
  const nut = R.inputRings.find(q => q.kind === 'inputNut');
  const left = sh.segs.indexOf(A.seg), shoulder = sh.segs[left - 1];
  check(A.left && !B.left && A.seg.d === b.d && B.seg.d === b.d && b.id === R.BR1.b.id,
    'не совпадают опоры разреза и расчёта');
  check(sh.segs.slice(left).every(s => s.d <= b.d) && shoulder.d > b.d,
    'внутреннее кольцо A не доходит до бурта со стороны муфты');
  // Кольцо надевают со стороны муфты. Со стороны шестерни проверяем
  // фактический вылет зуба сопряжённого колеса и радиус проточки.
  const delta2 = R.gC.d2deg * Math.PI / 180;
  const reach = R.gC.mte * Math.cos(delta2), clearR = R.gC.de1 / 2 - R.gC.mte * Math.sin(delta2);
  check(sh.segs[1].l > reach && sh.segs[1].r < clearR && shoulder.d < R.inputCup.dStop,
    'нет зазора за шестернёй до зубьев конического колеса или бурт упирается в стакан');
  check(thread.d - 1.08253 * thread.p > seal.d && seal.d > end.d,
    'гайка не проходит через шейку манжеты');
  check(eq(washer.x0, B.b) && eq(washer.x1, nut.x0) && washer.d < b.d && washer.D > b.d &&
    washer.d > thread.d && nut.d === thread.d && nut.x0 > thread.x0 && nut.x1 < thread.x1,
    'шайба и гайка не поджимают внутреннее кольцо B');
  const cap = geo.covers.find(q => q.out[0] > 0.9), face = cap.pos[0], g = cap.g;
  const stop = H.coverOps.find(o => o.n.includes('упоре стакана'));
  check(stop && eq(stop.b, A.a, 0.01) && stop.loops[0].c[2] * 2 > shoulder.d &&
    stop.loops[0].c[2] * 2 < b.D && eq(sh.tube.x1 - pinion.x1, R.L.y),
    'неверное положение упора наружного кольца A или зазор у венца');
  check(eq(face - g.ls, B.b) && face - 3 > thread.x1 &&
    g.D - 2 * Math.max(5, 0.08 * g.D) > Math.max(nut.D, washer.D),
    'полый поясок крышки задевает гайку, шайбу или резьбу либо не доходит до опоры B');
  check(g.dSeal === R.dims.s11.D && seal.d === R.dims.s11.d &&
    face + g.tf - R.dims.s11.h >= seal.x0 && face + g.tf <= seal.x1,
    'манжета вне посадки в крышке или на валу');

  const model = source || ctx.KOMPAS.model3d(R, P, T);
  const journal = model.parts.find(p => p.id === 'val_shesternya').geom.segs;
  check(journal.length === sh.segs.length &&
    journal.every((s, j) => eq(s.d, R.shafts.I[j].d) && eq(s.l, R.shafts.I[j].l)),
    'размеры ступеней в КОМПАС отличаются от расчёта');
  const wheel = model.parts.find(p => p.id === 'koleso_kon').geom;
  const profile = ctx.DRAWINGS.wheelProfile(wheel, 'bevel'), { Pe, Pi } = profile.bevel;
  check(eq(2 * profile.rmax, R.gC.dae2) && eq(profile.x1 - profile.x0, R.wC.lst) &&
    eq(Math.hypot(Pe[0] - Pi[0], Pe[1] - Pi[1]), R.gC.b) &&
    eq(2 * Math.max(...wheel.prof.map(q => q[1])), R.gC.dae2, 0.011) &&
    eq(pinion.gear.da, R.gC.dae1) && eq(pinion.l, R.gC.b * Math.cos(R.gC.d1deg * Math.PI / 180)),
    'наружный диаметр, ширина венца или длина ступицы конической пары отличаются от расчёта');
  for (const [id, x0, x1, d] of [
    ['vtulka_I', A.b, B.a, b.d], ['inputWasher', washer.x0, washer.x1, washer.d],
    ['inputNut', nut.x0, nut.x1, nut.d], ['inputSeal', face + g.tf - R.dims.s11.h, face + g.tf, seal.d]
  ]) {
    const part = model.parts.find(p => p.id === id);
    const items = model.asm.items.filter(it => it.file === part?.file), item = items[0];
    check(items.length === 1 && eq(item.pos[0], x0, 0.01) && eq(item.pos[1], 0) && eq(item.pos[2], 0) &&
      eq(item.axes[0], 1) && eq(part.geom.ops[0].b, x1 - x0, 0.01) && eq(part.geom.ops[1].loops[0].c[2] * 2, d),
      id + ' в 3D не совпадает с разрезом');
  }

  const offset = (b.d + b.D) * b.e / 6;
  const xA = (A.a + A.b) / 2 + offset, xB = (B.a + B.b) / 2 - offset;
  const arm = xA - pinion.l / 2, span = xB - xA, overhang = (end.x0 + end.x1) / 2 - xB;
  const beam = R.B1, joint = beam.loads.find(q => q.id === 'D');
  check(eq(arm, R.L.a1) && eq(span, beam.l) && eq(overhang, R.L.cC1) &&
    eq(R.beams.shaft1.Tx[1], span + overhang) && joint && eq(joint.x, span + overhang),
    'плечи реакций опор и полумуфты не совпадают с геометрией');
  const Ft = 2000 * R.K.T1B / R.gC.dm1, angle = R.gC.d1deg * Math.PI / 180;
  const Fr = Ft * Math.tan(Math.PI / 9) * Math.cos(angle), Fa = Fr * Math.tan(angle);
  const Fm = joint ? -joint.Fx : 0;
  check(eq(beam.RAx + beam.RBx, Ft + Fm) && eq(beam.RAy + beam.RBy, Fr) &&
    eq(beam.RBx * span, Fm * (span + overhang) - Ft * arm) &&
    eq(beam.RBy * span, Fa * R.gC.dm1 / 2 - Fr * arm),
    'нарушено равновесие сил и моментов на фактических плечах');
};
