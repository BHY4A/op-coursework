'use strict';

// Размеры и точки вхождений проверяем в файле КОМПАС после разворота сборки.
module.exports = function checkOutput(ctx, R, P, T, sheets, exported, fail) {
  if (P.task !== 1 || T.koff?.drive || T.koff?.asm) return;
  const near = (a,b,eps=2e-6) => Math.abs(a-b) <= eps;
  const part = id => exported.parts.find(p => p.id === id);
  const rows = file => exported.specs.find(s => s.file === file)?.sections.flatMap(s => s.items) || [];
  const locate = (id, asm=exported.drive) => {
    const entries = asm.items.filter(q => q.file === id + '.m3d');
    if (entries.length !== 1) fail(asm.file + ': число вхождений ' + id + ' = ' + entries.length);
    return entries[0];
  };
  const { dB3, l3 } = R.dims, z = R.sprocket;
  const shaft = part('val_III')?.geom.segs[0], hole = shaft?.endHole;
  if (!hole || shaft.d !== dB3 || shaft.l !== l3 || hole.d !== z.bolt || hole.fit !== '6H' ||
      !(hole.pitch > 0) || hole.depth >= l3) return fail('Вал III: отверстие под винт звёздочки');
  const end = locate('val_III'), wheel = locate('drive_out_star');
  const bolt = locate('drive_out_screw'), washer = locate('drive_out_washer');
  if (!end || !wheel || !bolt || !washer) return;
  for (const it of [wheel, bolt, washer]) {
    if (!near(it.pos[0],end.pos[0]) || !near(it.pos[2],end.pos[2])) fail('Несоосность с валом III: ' + it.file);
  }
  const ops = part('drive_out_star').geom.ops, hub = ops.find(q => q.n === 'Ступица');
  const shank = part('drive_out_screw').geom.ops.find(q => q.n === 'Стержень');
  const [disk, bore] = part('drive_out_washer').geom.ops;
  if (!hub || !shank || !disk || !bore) return fail('Отсутствует ступица, винт или отверстие в концевой шайбе');
  const engagement = bolt.pos[1] + shank.b - end.pos[1];
  if (!near(2*shank.loops[0].c[2],hole.d) || !near(shank.b,z.Lbolt) || !(engagement > 0) ||
      !near(engagement,z.engagement) || !near(hole.depth-engagement,2) ||
      !near(washer.pos[1]+disk.a,bolt.pos[1]) || !(bore.cut && 2*bore.loops[0].c[2] > hole.d) ||
      !near(washer.pos[1]+disk.b,wheel.pos[1]+hub.a) || !near(end.pos[1]-washer.pos[1],z.projection) ||
      !near(wheel.pos[1]+hub.b,end.pos[1]+l3) || !near(ops[0].b-ops[0].a,z.b) ||
      !near(2*Math.max(...ops[0].loops[0].p.map(([x,y])=>Math.hypot(x,y))),z.D)) {
    fail('Звёздочка: зажим ступицы, посадка винта или размеры венца');
  }
  if (!rows('spec_privod.cdw').some(q => q.name === part('drive_out_screw').name && q.qty === 1)) {
    fail('Спецификация привода: винт концевой шайбы');
  }
  const detail = sheets.find(d=>d.id === 'val_III').sh, v = detail.cutViews[0];
  if (!detail.p.some(q => q.t === 'D' && q.k === 'L' && q.s === 'М'+hole.d+'-'+hole.fit &&
      q.s2 === 'глуб. '+ctx.DRWCORE.fmtNum(hole.depth,1)) ||
      !detail.p.some(q => q.t === 'L' && q.s === 4 && near(q.a[0],v.x + hole.depth*v.ku,0.01) &&
        near(q.a[2],q.a[0]) && near(Math.abs(q.a[3]-q.a[1]),hole.d*Math.abs(v.kv),0.01))) {
    fail('Вал III: на рабочем чертеже нет границы или обозначения резьбы');
  }

  const sheet = sheets.find(d=>d.id === 'reduktor_sb').sh, front = sheet.cutViews[0];
  const spec = rows('spec_reduktor.cdw'), positions = new Set();
  // На валу I втулка стоит между опорами, на II и III — между ступицей и опорой B.
  for (const [n, id, bearing] of [['I','val_shesternya',R.b1],['II','val_II',R.b2],['III','val_III',R.b3]]) {
    const sleeve = part('vtulka_'+n), it = locate('vtulka_'+n,exported.asm), axis = locate(id,exported.asm);
    if (!sleeve || !it || !axis) continue;
    const segs = n === 'III' ? R.shafts[n].slice().reverse() : R.shafts[n];
    if (segs.some((s,i)=>!near(s.l,part(id).geom.segs[i].l))) fail('Длина ступени вала '+n+' отличается от расчёта');
    const j = segs.findIndex(q => /втулк/.test(q.name));
    if (j < 0) return fail('Вал '+n+': не задан участок для втулки');
    const width = bearing.T || bearing.B;
    const from = segs.slice(0,j).reduce((a,q)=>a+q.l,0) + (n==='III' ? width : 0);
    const length = segs[j].l - (n==='I' ? 0 : width);
    const [body, cut] = sleeve.geom.ops;
    if (!near(body.b-body.a,length) || !near(2*cut.loops[0].c[2],bearing.d) || !cut.cut ||
        body.base !== (n==='I' ? 'YOZ' : 'XOZ') ||
        axis.pos.some((x,i)=>!near(it.pos[i],x+from*axis.axes[i]))) fail('Неверные размеры или место втулки '+n);
    const row = spec.find(q => q.code === sleeve.code);
    if (!row || row.qty !== 1 || row.name !== sleeve.name || positions.has(row.pos)) {
      fail('Спецификация редуктора: втулка '+n);
      continue;
    }
    positions.add(row.pos);
    const marks = sheet.p.filter(q=>q.t === 'D' && q.k === 'P' && q.ns.includes(String(row.pos)));
    if (marks.length !== 1) { fail('Нет отдельной позиции втулки '+n); continue; }
    const dx = (front.x-marks[0].a[0])/front.ku - it.pos[0];
    const dy = (marks[0].a[1]-front.y)/front.kv - it.pos[1];
    const r = Math.abs(n==='I' ? dy : dx);
    if (!near(n==='I' ? -dx : dy,length/2,0.02) || r < bearing.d/2 || r > body.loops[0].c[2]) {
      fail('Позиция указывает мимо втулки '+n);
    }
  }
};
