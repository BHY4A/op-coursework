'use strict';

// Привязка плоскости к исходному виду нужна для всех вариантов.
// Дорогую трассировку разреза проверяем на одном валу каждого задания.
module.exports = function checkCuts(ctx, no, model, sheets, fail) {
  const cuts = ctx.MODEL_CUTS, geometry = ctx.MODEL_GEOMETRY;
  const parts = new Map(model.parts.map(p => [p.id, p]));
  for (const d of sheets) {
    const part = parts.get(d.id), views = d.sh.cutViews || [];
    if (part && !views.length) fail(d.id + ': нет привязки для разреза');
    for (const [view, projection] of views.entries()) {
      const { u, v, ku, kv, x, y, bounds } = projection;
      if (!part || projection.part !== d.id || !geometry.operations(part) || !geometry.box(part)) {
        fail(d.id + ': неверная деталь на виде ' + view);
        continue;
      }
      if (u === v || ![u, v].every(axis => [0, 1, 2].includes(axis) &&
          cuts.viewOf(part, { view, axis }, d) === projection) || !ku || !kv || Math.abs(ku) !== Math.abs(kv) ||
          bounds?.length !== 4 || ![x, y, ku, kv, ...bounds].every(Number.isFinite) ||
          bounds[0] >= bounds[2] || bounds[1] >= bounds[3]) {
        fail(d.id + ': неверные координаты или оси на виде ' + view);
      }
    }
  }

  const id = { 4: 'val_II', 19: 'val_kolesa', 24: 'val_I' }[no];
  if (!id) return;
  const target = sheets.find(d => d.id === id), shaft = parts.get(id);
  if (!target || !shaft) return fail(id + ': нет вала или его рабочего чертежа');
  const snapshot = () => JSON.stringify([target.sh.p, target.sh._pre, target.sh.cutViews]);
  const before = snapshot();
  const hatches = data => data.p.filter(q => q[0] === 'H' && q[1].length && q[2].length).length;
  const lint = d => ctx.DRWLINT.lint(d.sh).map(q => q.msg);
  function check(part, choice, d) {
    const { sheet, caption, error } = cuts.build(part, choice, d);
    if (!sheet || error) return fail(part.id + ': не построен разрез ' + error);
    if (d ? sheet.id !== d.id || sheet.sh === d.sh || cuts.source(sheet) !== d :
      sheet.id !== 'section_' + part.id || sheet.file !== sheet.id + '.cdw') fail(part.id + ': неверный лист разреза');
    const data = ctx.KOMPAS.sheetData(sheet);
    if (!caption || !data.p.some(q => q[0] === 'T' && q[5] === caption) ||
        hatches(data) <= (d ? hatches(ctx.KOMPAS.sheetData(d)) : 0)) {
      fail(part.id + ': в экспорте разреза нет названия или штриховки');
    }
    const existing = d ? lint(d) : [];
    for (const msg of lint(sheet)) {
      const i = existing.indexOf(msg);
      if (i < 0) fail(part.id + ': разрез добавил замечание ' + msg);
      else existing.splice(i, 1);
    }
  }
  const b = geometry.box(shaft);
  check(shaft, { axis: 0, at: (b[0] + b[3]) / 2, target: id, view: 0 }, target);
  if (snapshot() !== before) fail(id + ': изменился исходный лист');
  if (no === 4) {
    const washer = model.parts.find(p => p.kind === 'washer');
    if (washer) check(washer, { axis: 1, at: 0 });
    else fail('Нет шайбы для проверки отдельного листа разреза');
  }
};
