'use strict';

// Консервативная проверка прохода торцевой головки по габаритам каждого
// выступа над лапой. Локальные (x,y,z) на приводе №1 соответствуют (-X,Z,Y).
function checkTool(frame, drive, byFile, top, fail) {
  for (const it of drive.items) {
    if (!it.file.startsWith('drive_air_') || it.file.includes('_mount_')) continue;
    const [x0, z0, y0] = it.pos;
    for (const op of byFile.get(it.file).geom.ops) {
      if (op.cut) continue;
      for (const loop of op.loops) {
        const [u,v,r] = loop.c || [];
        const points = loop.p || [[u-r,v-r], [u+r,v+r]];
        const spans = [0,1].map(i => [Math.min(...points.map(p => p[i])), Math.max(...points.map(p => p[i]))]);
        spans.splice({XOY:2, XOZ:1, YOZ:0}[op.base], 0, [op.a, op.b]);
        const [[x1,x2], [y1,y2], [,z2]] = spans;
        if (z0 + z2 <= top + 0.001) continue;
        for (const {fx,fy} of frame.motHoles) {
          const dx = Math.max(x1-x0-fx, fx+x0-x2, 0), dy = Math.max(y1+y0-fy, fy-y0-y2, 0);
          if (Math.hypot(dx,dy) < frame.motorBolt.toolR)
            return fail('Двигатель: проходу ключа в точке ' + [fx,fy] + ' мешает ' + op.n);
        }
      }
    }
  }
}

module.exports = function checkMotor(ctx, R, P, T, frame, sheets, drive, byFile, fail) {
  const b = frame.motorBolt, near = (x,y) => Math.abs(x-y) < 0.005;
  const part = name => byFile.get('drive_' + name + '.m3d');
  const items = name => drive.items.filter(it => it.file === 'drive_' + name + '.m3d');
  const [body] = items('air_body'), feet = part('air_body').geom.ops.find(o => o.n === 'Лапы');
  const top = body.pos[1] + feet.b, bottom = -frame.hc;
  if (!near(body.pos[1] + feet.a, frame.tm) || !near(top - bottom, b.grip) || frame.motHoles.length !== 4)
    return fail('Двигатель: высота лап и плиты расходится с длиной стягиваемого пакета');
  const spec = ctx.KOMPAS.specs(R,P,T)[1].sections.flatMap(s => s.items).filter(it => it.note === 'Двигатель');
  for (const [id,qty] of [['air_mount_bolt',4], ['air_mount_washer',8], ['air_mount_nut',4]]) {
    if (items(id).length !== qty || !spec.some(it => it.name === part(id).name && it.qty === qty))
      return fail('Двигатель: крепёж в сборке и спецификации не совпадает, ' + id);
  }
  const stem = part('air_mount_bolt').geom.ops[0];
  if (!near(stem.loops[0].c[2], b.d/2) || !near(-stem.a, b.L) || b.d >= R.motor.d10)
    fail('Двигатель: размер болта не соответствует лапе или спецификации');
  checkTool(frame, drive, byFile, top, fail);
  const [front,plan] = sheets.find(d => d.id === 'obshiy_vid').sh.cutViews;
  const views = sheets.filter(d => ['obshiy_vid','eskiz_vo'].includes(d.id));
  for (const {fx:x,fy:y} of frame.motHoles) {
    const at = z => it => near(it.pos[0], -x) && near(it.pos[1], z) && near(it.pos[2], y);
    const bolt = items('air_mount_bolt').find(at(top+b.tw)), nut = items('air_mount_nut').find(at(bottom-b.tw-b.m));
    const washers = items('air_mount_washer');
    if (!bolt || !nut || !washers.some(at(top)) || !washers.some(at(bottom-b.tw)) ||
        nut.pos[1] - (bolt.pos[1]+stem.a) < 3.99)
      return fail('Двигатель: нарушена посадка болта, шайб или гайки в точке ' + [x,y]);
    const pad = part('frame_motor_' + frame.padsM.findIndex(p => x > p.x1 && x < p.x2));
    const layers = [[part('air_body'), x+body.pos[0], y-body.pos[2], (feet.a+feet.b)/2],
      [pad, x, y, frame.tm/2], [part('frame_plate'), x, y, bottom/2]];
    for (const [p,u,v,z] of layers) for (let i=0; i<16; i++) {
      const solid = r => ctx.M3D.inOps(p.geom.ops, [u+r*Math.cos(i*Math.PI/8), v+r*Math.sin(i*Math.PI/8), z]);
      if (solid(b.d/2+0.25) || !solid(b.washerD/2))
        return fail('Двигатель: нет прохода болта или опоры шайбы в точке ' + [x,y] + ', ' + p.name);
    }
    for (const {id,sh} of views) {
      const edge = (r,z) => sh.p.some(({t,s,a}) => t === 'L' && s === 1 && near(a[1],a[3]) &&
        near(a[1],front.y+z*front.kv) && near(Math.min(a[0],a[2]),front.x-(x+r)*front.ku) &&
        near(Math.max(a[0],a[2]),front.x-(x-r)*front.ku));
      const r = b.washerD/2;
      if (!edge(r,top+b.tw) || !edge(r,bottom-b.tw) || !edge(b.d/2,bolt.pos[1]+stem.a) ||
          !sh.p.some(({t,a}) => t === 'C' && near(a[0],plan.x-x*plan.ku) && near(a[1],plan.y-y*plan.kv) &&
            near(a[2],r*plan.ku))) fail(id + ': крепление двигателя расходится с 3D в точке ' + [x,y]);
    }
  }
};
