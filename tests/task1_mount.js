'use strict';

// Сопоставляем координаты сборки КОМПАС с готовыми линиями двух листов.
module.exports = function checkMount(ctx, R, P, T, frame, sheets, drive, byFile, fail) {
  const H = ctx.M3D.housing3d(R, P, T), g = H.geo, b = frame.footBolt;
  const sketch = ctx.DRWSKETCH.layout(R, P, T), lift = frame.tr - H.feet.bottom;
  const vo = sheets.find(d => d.id === 'obshiy_vid'), es = sheets.find(d => d.id === 'eskiz_vo');
  const [front, plan] = vo.sh.cutViews;
  const near = (a, b) => Math.abs(a - b) < 0.005;
  if (sketch.zp !== g.ys || es.scale !== vo.scale || es.fmt !== 'A1' || vo.fmt !== 'A1')
    fail('Привод: эскиз и общий вид расходятся по разъёму, масштабу или формату');
  const rows = [vo, es].map(d => {
    const horizontal = d.sh.p.filter(q => q.t === 'L' && q.s === 1 && q.a[1] === q.a[3]);
    const edge = (x1, x2, y) => horizontal.some(({a}) => near(a[1], front.y + y * front.kv) &&
      near(Math.min(a[0], a[2]), front.x - x2 * front.ku) && near(Math.max(a[0], a[2]), front.x - x1 * front.ku));
    if (!edge(g.flR.x1, g.flR.x2, lift + g.ys) ||
        !edge(frame.redFoot.x1, frame.redFoot.x2, lift + H.lvl.zFoot) ||
        !edge(frame.fx0, frame.fx1, -frame.hc)) fail(d.id + ': контур привода расходится с 3D');
    return {id:d.id, circles:d.sh.p.filter(q => q.t === 'C'), edge};
  });
  const items = name => drive.items.filter(it => it.file === 'drive_frame_' + name + '.m3d');
  const bolts = items('screw'), washers = items('washer'), nuts = items('nut');
  if (bolts.length !== 4 || washers.length !== 8 || nuts.length !== 4 || H.feet.holes.length !== 4)
    return fail('Привод: нужны 4 сквозных крепления с двумя шайбами и гайкой');
  const ops = name => byFile.get('drive_frame_' + name + '.m3d').geom.ops;
  const stem = ops('screw')[0], top = lift + H.lvl.zFoot;
  const stock = ctx.M3D.inOps;
  for (const [x, , z] of H.feet.holes) {
    const at = y => it => near(it.pos[0], -x) && near(it.pos[1], y) && near(it.pos[2], z);
    const bolt = bolts.find(at(top + b.tw)), nut = nuts.find(at(-frame.hc - b.tw - b.m));
    if (!bolt || !nut || !washers.some(at(top)) || !washers.some(at(-frame.hc - b.tw)) ||
        !near(stem.loops[0].c[2], b.d / 2) || nut.pos[1] - (bolt.pos[1] + stem.a) < 3.99)
      fail('Привод: нарушена посадка или длина болта в точке ' + [x,z]);
    // Проверяем сквозное сверление и опору по всему ободу шайбы, в том числе у торца лапы.
    const pad = ops(z < 0 ? 'red_0' : 'red_1');
    const layers = [(u,v) => stock(H.baseOps, [u, H.lvl.zFoot - 1, v]),
      (u,v) => stock(pad, [u, v, frame.tr / 2]), (u,v) => stock(ops('plate'), [u, v, -frame.hc / 2])];
    for (let i = 0; i < 16; i++) {
      const point = r => [x + r * Math.cos(i*Math.PI/8), z + r * Math.sin(i*Math.PI/8)];
      const [u,v] = point(b.toolR);
      if (layers.some(has => has(...point(b.d/2 + 0.9)) || !has(...point(b.washerD/2))) ||
          stock(H.baseOps, [u, g.ys - 1, v]) || stock(H.coverOps, [u, g.ys + 1, v])) {
        fail('Привод: лапа не опирается на плиту или нет прохода для болта и ключа в точке ' + [x,z]);
        break;
      }
    }
    for (const {id, circles, edge} of rows) {
      const r = b.washerD / 2;
      if (!edge(x-r, x+r, top + b.tw) || !edge(x-r, x+r, -frame.hc - b.tw) ||
          !circles.some(({a}) => near(a[0], plan.x - x * plan.ku) && near(a[1], plan.y - z * plan.kv) &&
            near(a[2], r * plan.ku))) fail(id + ': шайбы смещены относительно отверстия ' + [x,z]);
    }
  }
  const plug = g.plugAt;
  if (plug?.d[0] && g.holes.some(([x,z]) => Math.abs(x - plug.face[0]) < plug.k + g.d3 &&
      Math.abs(z - plug.face[2]) < plug.s / Math.sqrt(3) + g.d3))
    fail('Привод: торцевая стяжка мешает установить сливную пробку');
};
