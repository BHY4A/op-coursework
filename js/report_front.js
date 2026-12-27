/* Первые листы пояснительной записки. Титульный лист и бланки кафедры ОКПМ. */
(function (root) {
  'use strict';
  const center = { align: 'center', indent: 0 };
  const left = { align: 'left', indent: 0 };
  const field = (value, n = 18) => ({ t: value || '_'.repeat(n), u: !!value });
  const date = '«___» ____________ 20__ г.';
  const institution = 'МИНОБРНАУКИ РОССИИ\nФедеральное государственное бюджетное образовательное учреждение\nвысшего образования\n«Казанский национальный исследовательский технологический университет»\n(ФГБОУ ВО «КНИТУ»)';

  // Поля бланка остаются редактируемыми. Длинные фамилии переносятся в своей графе.
  function form(doc, widths, rows) {
    const w = doc.textW(), cols = widths.map(f => Math.floor(w * f));
    cols[cols.length - 1] += w - cols.reduce((a, b) => a + b, 0);
    const borders = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(k => '<w:' + k + ' w:val="nil"/>').join('');
    const cell = (lines, k) => {
      const ps = lines.map(({ text, align = 'left', before = 0, size = 28, after = 0 }) =>
        '<w:p>' + doc.pPr({ indent: 0, align, spacing: { line: 240, before, after } }) + doc.runs(text, { size }) + '</w:p>').join('');
      return '<w:tc><w:tcPr><w:tcW w:w="' + cols[k] + '" w:type="dxa"/></w:tcPr>' + ps + '</w:tc>';
    };
    doc.raw('<w:tbl><w:tblPr><w:tblW w:w="' + w + '" w:type="dxa"/><w:tblBorders>' + borders +
      '</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="0" w:type="dxa"/><w:right w:w="0" w:type="dxa"/></w:tblCellMar></w:tblPr>' +
      '<w:tblGrid>' + cols.map(c => '<w:gridCol w:w="' + c + '"/>').join('') + '</w:tblGrid>' +
      rows.map(row => '<w:tr><w:trPr><w:cantSplit/></w:trPr>' + row.map(cell).join('') + '</w:tr>').join('') + '</w:tbl>');
  }

  function cover(doc, ctx, T, st, logo) {
    const withLogo = T.logo && logo;
    if (withLogo) doc.image(logo, 'jpeg', 1.4, 1.3, { spacing: { line: 240 } });
    const org = (T.org || institution).trim().split(/\r?\n/);
    org.forEach((line, i) => doc.p(line, {
      ...center, border: withLogo && i === org.length - 1, spacing: { line: 240 }
    }, { size: 24, b: i === 0 || i === org.length - 1 }));
    const info = [['Кафедра', T.dept || 'ОКПМ'], ['Дисциплина', T.discipline || 'Основы проектирования'],
      ['Тема курсового проекта', T.topic || ctx.D.TASKS[ctx.S.P.task].title]];
    info.forEach(([label, value], i) => doc.p([{ t: label + ' ' }, field(value)],
      { ...left, spacing: { before: i ? 220 : 420, line: 240 } }));
    if (withLogo) doc.p('', { ...left, border: true, spacing: { line: 240 } });
    doc.p('КУРСОВОЙ ПРОЕКТ', { ...center, spacing: { before: withLogo ? 1000 : 1600, after: 420, line: 240 } }, { b: true, size: 40 });
    doc.p([field((T.code || ctx.codeDefault()) + ' 00.00.00 ПЗ')], { ...center, spacing: { line: 240 } }, { size: 32 });
    doc.p(withLogo ? '(обозначение проекта, работы)' : '(обозначение проекта)', { ...center, spacing: { line: 240 } }, { size: 20 });
    const sign = (label, person, before) => [
      [{ text: label, before }],
      [{ text: '__________________', align: 'center', before }, { text: '(подпись)                 (дата)', align: 'center', size: 18 }],
      [{ text: [{ t: withLogo ? '/ ' : '(' }, field(person, 16), { t: withLogo ? ' /' : ')' }], align: 'center', before }]
    ];
    form(doc, [0.38, 0.30, 0.32], [
      sign('Руководитель проекта', T.teacher, 1020),
      sign([{ t: 'Студент группы № ' }, field(T.group, 8)], T.student, 560),
      sign('Нормоконтролер', T.normo, 560)
    ]);
    doc.p((T.city || 'Казань') + ' ' + (T.year || new Date().getFullYear()) + ' г.',
      { ...center, spacing: { before: withLogo ? 2650 : 3200, line: 240 } });
  }

  function assignment(doc, ctx, T) {
    const P = ctx.S.P, task = ctx.D.TASKS[P.task], f = x => ctx.F.fnum(x, 0);
    const line = (before = 0, indent = 0) => ({ align: 'left', indent, spacing: { line: 240, before } });
    doc.p('ЗАДАНИЕ', { ...center, spacing: { line: 240, after: 260 } }, { b: true, size: 32 });
    doc.p([{ t: 'на курсовой проект (работу) по кафедре  ' }, field(T.dept || 'ОКПМ')], line());
    doc.p([{ t: 'студента ' }, field(T.student, 26), { t: '   группы № ' }, field(T.group, 13)], line(120));
    doc.p([{ t: 'Тема работы: ' }, field(T.topic || task.title)], line(220, 560));
    const load = P.load.map(([k, t]) => (k === 1 ? '' : f(k)) + '<i>T</i> за ' + f(t) + '<i>t</i><sub>Σ</sub>').join(', ');
    doc.html('Исходные данные к проекту (работе): <u>мощность на выходном валу ' + f(P.Pout) +
      ' кВт, частота вращения ' + f(P.nout) + ' мин<sup>−1</sup>, срок службы ' + P.L +
      ' лет, <i>K</i><sub>г</sub> = ' + f(P.Kg) + ', <i>K</i><sub>сут</sub> = ' + f(P.Kc) +
      '. Режим нагрузки: ' + load + '.</u>', line(180, 560));
    doc.p([{ t: 'Согласно выданному заданию № ' }, field(P.task + ' (вариант ' + P.v + ') требуется ' +
      task.full.replace(/^Спроектировать/, 'спроектировать'))], line(80));
    doc.p([{ t: 'Содержание расчётно-пояснительной записки (перечень подлежащих разработке вопросов, включая вопросы стандартизации и контроля качества): ' },
      field('введение, расчёт привода, подбор муфты, заключение, список использованных источников' + (T.listings ? ', приложение А' : '') + (T.specs === false ? '' : ', спецификации') + '.')], line(180, 560));
    doc.p([{ t: 'Перечень графического материала (схемной документации): ' }, field(task.drawings.join('. ') + '.')], line(180, 560));
    doc.p('Консультанты по проекту (с указанием относящихся к ним разделов):', line(180, 560));
    for (const width of [65, 65, 65, 42]) doc.p('_'.repeat(width), line());
    doc.p('Дата выдачи задания   ' + date, line(300, 560));
    const signature = (label, name) => form(doc, [0.40, 0.26, 0.34], [[
      [{ text: label, before: 240 }],
      [{ text: '_______________', align: 'center', before: 240 }, { text: '(подпись)', align: 'center', size: 18 }],
      [{ text: [{ t: '(' }, field(name, 18), { t: ')' }], align: 'center', before: 240 }, { text: '(Ф.И.О.)', align: 'center', size: 18 }]
    ]]);
    signature('Руководитель проекта', T.teacher);
    doc.p('Задание принято к исполнению   ' + date, line(140, 560));
    signature('Студент', T.student);
    doc.p('Примечание 1. Оформление документации к проекту согласно требованиям ЕСКД, ЕСТД, ЕСТПП.', line(320), { size: 24 });
  }

  function normcontrol(doc, ctx, T) {
    const single = { spacing: { line: 240 } };
    doc.p('ЛИСТ НОРМОКОНТРОЛЕРА', { ...center, spacing: { line: 240, after: 120 } }, { b: true });
    const item = (n, text) => doc.p([{ t: n + '.' }, { tab: true }, { t: text }],
      { align: 'both', tabs: [{ pos: 400 }], left: 400, indent: -400, ...single });
    item(1, 'Лист является обязательным приложением к пояснительной записке курсового проекта.');
    item(2, 'Нормоконтролер имеет право возвращать документацию без рассмотрения в случаях:');
    ['нарушения установленной комплектности;', 'отсутствия обязательных подписей;', 'нечёткого выполнения текстового и графического материала.'].forEach(s =>
      doc.p('•   ' + s, { ...left, left: 800, ...single }));
    item(3, 'Устранение ошибок, указанных нормоконтролером, обязательно.');
    doc.p('ПЕРЕЧЕНЬ', { ...center, spacing: { line: 240, before: 300 } }, { b: true });
    doc.p('замечаний и предложений нормоконтролера по курсовому проекту студента', { ...center, ...single });
    doc.p([field(T.group, 10), { t: '   ' }, field(T.student, 40)], { ...center, ...single });
    doc.p('(группа, инициалы, фамилия)', { ...center, spacing: { line: 240, after: 140 } }, { size: 20 });
    doc.table(['Лист<br>(страница)', 'Условное<br>обозначение<br>(код ошибок)', 'Содержание замечаний и предложений со ссылкой<br>на нормативный документ, стандарт или<br>типовую документацию'],
      [['', '', '']], { cols: [1470, 2140, doc.textW() - 3610], rowH: 118, size: 24, noGap: true });
    doc.p([{ t: 'Дата ___________   Нормоконтролер  ____________   ' }, field(T.normo, 18)], { ...left, spacing: { before: 540, line: 240 } });
    doc.p('(подпись)                          (фамилия, инициалы)', { ...left, left: 4540, ...single }, { size: 18 });
  }

  root.REPORT_FRONT = { cover, assignment, normcontrol };
})(typeof window !== 'undefined' ? window : globalThis);
