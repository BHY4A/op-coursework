'use strict';

// Проверяем тот же набор контуров, который открывает окно просмотра.
module.exports = function checkReducerGuide(ctx, sheets, specs, R, fail) {
  const d = sheets.find(q => q.id === 'reduktor_sb');
  const spec = specs.find(q => q.file === 'spec_reduktor.cdw');
  if (!d || !spec || !ctx.REDUCER_GUIDE) return fail('Не загружены узлы редуктора');
  const list = ctx.DRIVE_GUIDE.parts(d, spec, R);
  const rows = spec.sections.flatMap(s => s.items).filter(q => q.pos);
  const positions = new Set(d.sh.p.filter(q => q.t === 'D' && q.k === 'P').flatMap(q => q.ns.map(String)));
  const shown = new Set(), ids = new Set(), f = d.sh.frame;
  const inside = (x,y) => x >= f.x1-0.01 && x <= f.x2+0.01 && y >= f.y1-0.01 && y <= f.y2+0.01;
  for (const p of list) {
    const row = rows.find(q => String(q.pos) === p.pos);
    const error = msg => fail('reduktor_sb / ' + p.id + ': ' + msg);
    if (!row || !positions.has(p.pos) || shown.has(p.pos) || ids.has(p.id)) error('ошибка номера позиции');
    shown.add(p.pos); ids.add(p.id);
    if (p.title !== row?.name.split(' ГОСТ')[0] || !p.note || !p.detail ||
        /undefined|NaN|Infinity/.test(p.note + p.detail)) error('некорректное описание узла');
    if (!inside(p.x,d.sh.H-p.y)) error('указатель за рамкой');
    if (!p.lines.length || p.lines.some(q => q.g !== undefined || q.s === 3 ||
        q.a.length !== ({L:4,C:3,A:5})[q.t] || !q.a.every(Number.isFinite) || !inside(q.a[0],q.a[1]) ||
        (q.t === 'L' ? !inside(q.a[2],q.a[3]) : !(q.a[2] > 0)))) error('ошибка геометрии подсветки');
  }
  for (const row of rows) {
    if (/^(Корпус|Крышка|Вал|Червяк|Колесо|Звёздочка|Подшипник|Манжета|Шпонка)/.test(row.name) &&
        !shown.has(String(row.pos))) fail('reduktor_sb: пропущена подсветка ' + row.name);
  }
};
