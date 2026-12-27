/* Первые листы пояснительной записки. Образцы КНИТУ, приложения А–В. */
(function (root) {
  'use strict';
  const center = { align: 'center', indent: 0 };
  const left = { align: 'left', indent: 0 };
  const field = (value, n = 18) => ({ t: value || '_'.repeat(n), u: !!value });
  const date = '«___» ____________ 20___ г.';
  const university = 'Федеральное государственное бюджетное образовательное учреждение\nвысшего образования\n«Казанский национальный исследовательский технологический университет»';
  const ministry = 'Министерство науки и высшего образования РФ';
  function institution(doc, T, title) {
    const org = (T.org || ministry + '\n' + university).trim().split(/\r?\n/);
    if (org[0] === 'МИНОБРНАУКИ РОССИИ') org[0] = ministry;
    if (!title && org[0] === ministry) org.shift();
    if (org.at(-1) === '(ФГБОУ ВО «КНИТУ»)') org.pop();
    for (const line of org) {
      const name = line === '«Казанский национальный исследовательский технологический университет»';
      const text = name ? [{ t: title ? 'КАЗАНСКИЙ НАЦИОНАЛЬНЫЙ ИССЛЕДОВАТЕЛЬСКИЙ' : '«Казанский национальный исследовательский' },
        { br: true }, { t: title ? 'ТЕХНОЛОГИЧЕСКИЙ УНИВЕРСИТЕТ' : 'технологический университет»' }] : line;
      doc.p(text, { ...center, spacing: { line: 240 } });
    }
  }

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
    if (T.logo && logo) doc.image(logo, 'jpeg', 1.4, 1.3, { spacing: { line: 240, after: 40 } });
    institution(doc, T, true);
    const topic = T.topic || ctx.D.TASKS[ctx.S.P.task].title;
    const gap = T.logo ? 380 : 720;
    const info = [['Кафедра', T.dept || 'ОКПМ'], ['Направление', T.direction], ['Профиль', T.profile]];
    info.forEach(([label, value], i) => doc.p([{ t: label }, { tab: true }, { t: value || '______________________________' }],
      { ...left, left: 1890, indent: -1890, tabs: [{ pos: 1890 }], spacing: { before: i ? 0 : 360, line: 360 } }));
    doc.p('КУРСОВОЙ ПРОЕКТ', { ...center, spacing: { before: gap + 180, after: 240, line: 240 } }, { size: 44 });
    doc.p('По дисциплине «' + (T.discipline || 'Основы проектирования') + '»', center);
    doc.p('На тему «' + topic + '»', center);
    doc.p((T.code || ctx.codeDefault()) + ' 00.00.00 ПЗ', { ...center, spacing: { after: gap } });
    const sign = (label, name, sub = 'подпись, дата') => [
      [{ text: label, before: 150 }],
      [{ text: '___________________', align: 'center', before: 150 }, { text: sub, align: 'center', size: 24 }],
      [{ text: name === null ? '' : '(' + (name || '________________') + ')', before: 150 }]
    ];
    form(doc, [0.34, 0.33, 0.33], [
      sign('Зав. кафедрой', T.head),
      sign('Руководитель', T.teacher, 'оценка, подпись, дата'),
      sign('Оригинальность работы', null, 'оригинальность, %'),
      sign('Нормоконтролёр', T.normo),
      sign('Студент гр. ' + (T.group || '________'), T.student)
    ]);
    doc.p((T.city || 'Казань') + ' ' + (T.year || new Date().getFullYear()), { ...center, spacing: { before: gap + 260 } });
  }

  function assignment(doc, ctx, T) {
    const P = ctx.S.P, task = ctx.D.TASKS[P.task], f = x => ctx.F.fnum(x, 0);
    institution(doc, T, false);
    const meta = [['Кафедра', T.dept || 'ОКПМ'], ['Направление', T.direction], ['Специальность', T.specialty], ['Группа', T.group]];
    form(doc, [0.57, 0.43], [[
      meta.map(([label, value], i) => ({ text: [{ t: label + ' ' }, field(value, 20)], before: i ? 0 : 220 })),
      [{ text: 'УТВЕРЖДАЮ', align: 'center', before: 220 },
        { text: [{ t: 'Зав. кафедрой ' }, field(T.head, 13)], align: 'right' },
        { text: date, align: 'right', before: 100 }]
    ]]);
    doc.p('ЗАДАНИЕ', { ...center, spacing: { before: 180, after: 100 } }, { b: true });
    doc.p([{ t: 'на курсовой проект студента ' }, field(T.student, 30)], left);
    doc.p([{ t: 'Тема проекта ' }, field('«' + (T.topic || task.title) + '»')], left);
    doc.p('Срок представления проекта к защите ' + date, left);
    const detail = (label, value) => doc.p([{ t: label + ' ' }, field(value)], { align: 'both', indent: 0 });
    const load = P.load.map(([k, t]) => (k === 1 ? '' : f(k)) + '<i>T</i> за ' + f(t) + '<i>t</i><sub>Σ</sub>').join(', ');
    doc.html('Цель и исходные данные. <u>Задание № ' + P.task + ', вариант ' + P.v + '. ' + task.full +
      ' На выходном валу ' + f(P.Pout) + ' кВт при ' + f(P.nout) + ' мин<sup>−1</sup>. Срок службы ' + P.L +
      ' лет, <i>K</i><sub>г</sub> = ' + f(P.Kg) + ', <i>K</i><sub>сут</sub> = ' + f(P.Kc) + '. Нагрузка ' + load + '.</u>', { indent: 0 });
    const extra = P.task === 3 ? ' Проверить нагрев редуктора и вал зажима.' : P.task === 6 ? ' Рассчитать вал барабана.' : '';
    detail('Задание по разделам.', 'Выбрать двигатель и муфту. Рассчитать передачи, валы, шпонки и подшипники. Назначить посадки и смазку.' + extra);
    detail('Графическая часть.', task.drawings.join('. ') + '.');
    doc.p('Консультанты __________________________________________', left);
    doc.p('Дата выдачи задания ' + date, left);
    const signature = (label, name) => doc.p([{ t: label }, { tab: true }, { t: '________________   (' + (name || '________________') + ')' }],
      { ...left, tabs: [{ pos: 4300 }], spacing: { line: 240, before: 80 } });
    signature('Руководитель', T.teacher);
    signature('Задание принял к исполнению', T.student);
  }

  function normcontrol(doc, ctx, T) {
    doc.p('ЛИСТ НОРМОКОНТРОЛЕРА', { ...center, spacing: { after: 220 } }, { b: true });
    doc.p('1. Лист является обязательным приложением к пояснительной записке курсового проекта.');
    doc.p('2. Нормоконтролёр имеет право возвращать документацию без рассмотрения в случаях:');
    ['нарушения установленной комплектности;', 'отсутствия обязательных подписей;', 'нечёткого выполнения текстового и графического материала.'].forEach(s => doc.p('– ' + s));
    doc.p('3. Устранение ошибок, указанных нормоконтролёром, обязательно.');
    doc.p('ПЕРЕЧЕНЬ', { ...center, spacing: { before: 300, after: 120 } }, { b: true });
    doc.p('замечаний и предложений нормоконтролёра по курсовому проекту студента', center);
    doc.p([field(T.group, 9), { t: '   ' }, field(T.student, 40)], center);
    doc.p('(группа, инициалы, фамилия)', { ...center, spacing: { line: 240, after: 180 } }, { size: 24 });
    doc.table(['Лист<br>(страница)', 'Условное<br>обозначение<br>(код ошибки)', 'Содержание замечаний и предложений со ссылкой на нормативный документ, стандарт или типовую документацию'],
      [['', '', '']], { cols: [1470, 2480, doc.textW() - 3950], rowH: 80, size: 24, noGap: true });
    doc.p([{ t: 'Дата «___» ________  Нормоконтролёр ___________  ' }, field(T.normo, 17)], { ...left, spacing: { before: 300, line: 240 } });
    doc.p('(подпись)        (фамилия, инициалы)', { ...left, left: 4710, spacing: { line: 240 } }, { size: 24 });
  }

  function abstract(doc, ctx, T, st) {
    const { P, R } = ctx.S, task = ctx.D.TASKS[P.task], f = ctx.F.fnum;
    doc.p('АННОТАЦИЯ', { style: 'TocHead', ...center });
    const block = { left: 4020, indent: 0, align: 'left' };
    doc.p([{ t: 'Студент ' }, { t: T.student || '________________', b: true }, { br: true }, { t: 'Группа ' + (T.group || '______') + ', кафедра ' + (T.dept || 'ОКПМ') }], block);
    doc.p('Руководитель ' + (T.teacher || '________________'), block);
    const pos = doc.body.length;
    doc.p('', block);
    doc.p(T.topic || task.title, { ...center, spacing: { before: 360, after: 300 } }, { b: true });
    const purpose = { 1: 'перемещения грузов на подвесном конвейере', 3: 'поворота изделия при сварке', 6: 'перемещения ленты конвейера' }[P.task];
    doc.p('Цель проекта — разработать привод для ' + purpose + '. На выходном валу необходимо обеспечить мощность ' +
      f(P.Pout, 0) + ' кВт при частоте вращения ' + f(P.nout, 0) + ' мин⁻¹.');
    const drive = { 1: 'коническую и цилиндрическую ступени редуктора', 3: 'червячный редуктор и цепную передачу', 6: 'две цилиндрические ступени редуктора и цепную передачу' }[P.task];
    doc.p('По заданному режиму нагрузки рассчитали ' + drive + '. По силам в зацеплении определили реакции опор и изгибающие моменты. Проверили прочность валов и шпонок, оценили ресурс подшипников.');
    doc.p('Для привода выбран электродвигатель ' + R.motor.type + ' мощностью ' + f(R.motor.P, 0) +
      ' кВт. При передаточном числе привода ' + f(R.motor.n / R.nOut) + ' частота вращения выходного вала составляет ' + f(R.nOut) + ' мин⁻¹.');
    // Учитываем только нумерованные иллюстрации и таблицы, без логотипа, бланков и сеток для формул.
    return () => {
      const count = pattern => doc.body.filter(xml => pattern.test(xml)).length;
      const figs = count(/<w:pStyle w:val="Caption"/);
      const tables = count(/<w:pStyle w:val="TableCaption".*?>Таблица /);
      const apps = count(/<w:pStyle w:val="StructHead".*?>Приложение [А-Я]/i);
      const stats = [{ t: 'Объём записки — ' }, { field: 'NUMPAGES', t: '…' }, { t: ' с.' }, { br: true },
        { t: 'Рисунков — ' + figs + ', таблиц — ' + tables + '.' }, { br: true },
        { t: 'Источников — ' + st.refs.length + ', приложений — ' + apps + '.' }];
      doc.body[pos] = '<w:p>' + doc.pPr(block) + doc.runs(stats) + '</w:p>';
    };
  }

  root.REPORT_FRONT = { cover, assignment, normcontrol, abstract };
})(typeof window !== 'undefined' ? window : globalThis);
