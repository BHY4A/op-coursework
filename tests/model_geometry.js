'use strict';

// Точки в локальных координатах детали, до установки в сборку. Проверяем
// итог выдавливаний и вырезов, а не только наличие операции в списке.
module.exports = function checkGeometry(ctx, source, fail) {
  const { operations, box } = ctx.MODEL_GEOMETRY;
  for (const part of source.parts) {
    const ops = operations(part), b = box(part), g = part.geom;
    const error = msg => fail(part.id + ': ' + msg);
    if (!ops?.length || b?.length !== 6 || !b.every(Number.isFinite) || b.slice(0, 3).some((x, i) => x >= b[i + 3])) {
      error('нет геометрии или неверные габариты');
      continue;
    }
    if (ops.some(o => !['XOY', 'XOZ', 'YOZ'].includes(o.base) || !Number.isFinite(o.a) ||
      !Number.isFinite(o.b) || o.a >= o.b || !o.loops.length || o.loops.some(l => l.c
        ? !l.c.every(Number.isFinite) || l.c[2] <= 0
        : l.p.length < 3 || l.p.some(q => !q.every(Number.isFinite))))) error('неверный профиль');

    const inside = (x, y, z = 0) => ctx.M3D.inOps(ops, [x, y, z]);
    const teeth = (x, r, z, phase) => {
      const at = a => inside(x, r * Math.cos(a), r * Math.sin(a));
      if (!at(phase) || at(phase + Math.PI / z)) error('зуб и впадина на делительной окружности');
    };
    if (part.kind === 'shaft') {
      let x = 0;
      for (const s of g.segs) {
        const mid = x + s.l / 2, k = s.key, gear = s.gear;
        if (k) for (const c of s.keyCenters || [mid]) {
          const r = s.d / 2 - k.t1;
          if (!inside(c, r - 0.1) || inside(c, r + 0.1) || inside(c, -r - 0.1) === !!k.two ||
              inside(c - k.l / 2 + 0.1, r + 0.1) || inside(c + k.l / 2 - 0.1, r + 0.1)) {
            error('шпоночный паз вала при X = ' + c);
          }
        }
        if (gear?.kind === 'spur') teeth(mid, gear.d / 2, gear.z, gear.phase);
        if (gear?.kind === 'worm') teeth(mid, gear.d / 2, gear.z, Math.PI / 2);
        if (gear?.kind === 'bevel') {
          const r = (gear.d - gear.b * Math.sin(gear.delta * Math.PI / 180)) / 2;
          teeth(mid, r, gear.z, -Math.PI / 2);
        }
        x += s.l;
      }
      if (b[0] !== 0 || Math.abs(b[3] - x) > 1e-6) error('торцы вала');
      const hole = g.segs[0].endHole;
      if (hole && (inside(1, hole.d / 2 - 0.1) || !inside(1, hole.d / 2 + 0.1) ||
          inside(hole.depth - 0.1, 0) || !inside(hole.depth + 0.1, 0))) error('глухое торцевое отверстие');
    } else if (['sprocket', 'wheel', 'bevel', 'wormwheel'].includes(part.kind)) {
      const x = g.hubx ? (g.hubx[0] + g.hubx[1]) / 2 : 0;
      const r = g.dbore / 2, k = g.key;
      if (inside(x, 0, r - 0.1) || !inside(x, 0, r + 0.1)) error('посадочное отверстие ступицы');
      if (k && (inside(x, r + k.t2 - 0.1) || !inside(x, r + k.t2 + 0.1) ||
          inside(x, -r - k.t2 + 0.1) === !!k.two)) error('шпоночный паз ступицы');
      if (part.kind === 'wheel' && g.teeth !== false) teeth(0, g.d / 2, g.z, g.phase);
      if (part.kind === 'bevel' && g.prof) {
        const sin = Math.sin(g.delta * Math.PI / 180);
        const mid = (g.prof[5][0] + g.prof[6][0]) / 2 - g.mte * sin;
        teeth(mid, (g.de - g.b * sin) / 2, g.z, -Math.PI / 2 + Math.PI / g.z);
      }
      if (part.kind === 'wormwheel') teeth(0, g.d / 2, g.z, -Math.PI / 2 + Math.PI / g.z);
      if (part.kind === 'sprocket') teeth(0, g.dd / 2, g.z, Math.PI / g.z);
    }
  }
};
