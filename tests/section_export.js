'use strict';

// Build исполняет 30_drawings.py из скачанного комплекта. Геометрия листов
// находится в самом макросе, а в params.json остаётся их перечень с разрезами.
module.exports = function checkSectionExport(ctx, R, P, T, fail) {
  const K = ctx.KOMPAS;
  const shaft = K.sectionModel(R,P,T).parts.find(p => p.id === 'val_II');
  if (!shaft) return fail('Выгрузка разрезов: нет вала II');
  const b = ctx.MODEL_GEOMETRY.box(shaft);
  const cut = { axis:0, at:(b[0]+b[3])/2, format:'A2' };
  const choices = {
    val_II: [{ ...cut, uid:1 }, { ...cut, uid:2, side:-1 }],
    koleso_kon: [
      { uid:1, target:'koleso_kon', view:1, axis:2, at:0, format:'A2', letter:'Ж' },
      { uid:2, axis:2, at:0, format:'A4' }
    ]
  };
  // Снимаем отметку у первого листа. Имя второго должно сохранить uid=2.
  const files = K.files(R,P,{ ...T, modelCuts:{ [P.task+'-'+P.v]:choices }, koff:{ 's:section_val_II':1 } });
  const read = path => files.find(f => f.path === path)?.gen();
  const macro = read('30_drawings.py'), params = read('params.json');
  const json = macro?.match(/DATA = json\.loads\(r"""([\s\S]*?)"""\)/);
  if (!json || !params) return fail('Выгрузка разрезов: нет данных 30_drawings.py или params.json');
  const data = JSON.parse(json[1]), meta = JSON.parse(params).sectionSheets;
  const expected = [
    ['section_val_II_2.cdw', 'A2', 'А'],
    ['koleso_kon.cdw', 'A2', 'Ж'],
    ['section_koleso_kon_2.cdw', 'A4', 'А']
  ];
  if (meta?.length !== expected.length || JSON.stringify(meta) !== JSON.stringify(data.sectionSheets)) {
    fail('Список разрезов KOMPAS Build отличается от params.json');
  }
  if (data.sheets.some(s => s.file === 'section_val_II.cdw') ||
      files.some(f => f.path.endsWith('/section_val_II.svg'))) fail('Отключённый лист разреза попал в выгрузку');
  for (const [file, fmt, letter] of expected) {
    const sheets = data.sheets.filter(s => s.file === file), s = sheets[0];
    if (sheets.length !== 1 || s.fmt !== fmt || s.land !== (fmt !== 'A4')) {
      fail(file + ': неверный формат или число листов в макросе');
      continue;
    }
    const info = meta?.find(m => m.file === file), caption = info?.captions?.[0];
    if (info?.fmt !== fmt || !caption?.startsWith(letter+'–'+letter) ||
        !s.p.some(q => q[0] === 'T' && q[5] === caption)) fail(file + ': нет обозначения разреза');
    const hatches = s.p.filter(q => q[0] === 'H' && q[1].length && q[2].length);
    // У исходного колеса уже есть одна штриховка осевого разреза.
    if (hatches.length < (file === 'koleso_kon.cdw' ? 2 : 1)) fail(file + ': нет штриховки разреза');
    const line = s.dims.find(q => q.k === 'C' && q.t === letter);
    // У исходного колеса рядом с разрезом уже стоит буква А. Если
    // ICutLine заденет её, проверяем обе буквы и два штриха на проекции.
    if (!line && file==='koleso_kon.cdw') {
      const d=K.sheets(R,P,T).list.find(d=>d.id==='koleso_kon'), v=d.sh.cutViews[1];
      const marks = s.p.filter(q=>q[0]==='T' && q[5]===letter);
      const strokes = s.p.filter(q=>q[0]==='L' && Math.abs(q[1]-q[3])<0.01 &&
        Math.abs(Math.abs(q[2]-q[4])-8)<0.02);
      if (marks.length!==2 || !strokes.some(a=>strokes.some(b=>a!==b && Math.abs(a[1]-b[1])<0.02 &&
          Math.abs(a[2]-b[2])>v.bounds[3]-v.bounds[1]))) fail(file+': нет штрихов и букв разреза');
    } else if (!line || line.a.length !== 4 || !line.a.every(Number.isFinite) || !line.look ||
               line.p.filter(q => q[0] === 'T' && q[5] === letter).length !== 2 ||
               !line.p.some(q => q[0] === 'L')) fail(file + ': неполное обозначение линии разреза КОМПАС');
  }
};
