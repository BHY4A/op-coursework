/* Сокращение содержания полной записки до передачи в Word. Расчётные
   объекты сайта остаются неизменными, в таблицы попадают данные варианта. */
(function (root) {
  'use strict';
  const p = t => ({ k: 'p', t });
  const tab = (cap, head, rows, cols) => ({ k: 'table', cap, head, rows, cols });
  const group = (items, level) => {
    const groups = [{ heading: null, items: [] }];
    for (const it of items) {
      if (it.k === 'h' && it.lvl === level) groups.push({ heading: it, items: [] });
      else groups[groups.length - 1].items.push(it);
    }
    return groups;
  };
  const names = {
    '1.2': 'Двигатель и кинематический расчёт', '1.3': 'Материалы и допускаемые напряжения',
    '1.4': 'Геометрия передач редуктора', '1.5': 'Силы и прочность передач',
    '1.6': 'Цепная передача', '1.7': 'Предварительные размеры валов и колёс',
    '1.8': 'Корпус и компоновка редуктора', '1.9': 'Ступени валов и подшипниковые узлы',
    '1.10': 'Прочность валов', '1.11': 'Шпоночные соединения', '1.12': 'Подшипники',
    '1.13': 'Посадки', '1.14': 'Смазка', '1.15': 'Вал барабана конвейера',
    '2.1': 'Расчётный момент', '2.2': 'Выбор типоразмера', '2.3': 'Прочность втулок и пальцев',
    '2.4': 'Допускаемые смещения'
  };
  const special = {
    1: { '1.5': 'Скорости и силы в зацеплении', '1.6': 'Прочность зубчатых передач',
      '1.8': 'Корпус и крепёж', '1.9': 'Компоновка редуктора' },
    3: { '1.4': 'Геометрия червячной передачи', '1.5': 'КПД и прочность червячной передачи',
      '1.7': 'Тепловой расчёт', '1.8': 'Предварительные размеры валов и колеса',
      '1.9': 'Корпус и компоновка редуктора', '1.10': 'Ступени валов и подшипниковые узлы',
      '1.11': 'Прочность и жёсткость валов', '1.12': 'Шпонки и приводной вал зажима',
      '1.13': 'Подшипники', '1.14': 'Посадки', '1.15': 'Смазка' }
  };
  function kinematics(ctx, items) {
    const R = ctx.S.R, m = R.motor, f = ctx.F.fnum;
    const table = items.find(it => it.k === 'table');
    if (!table || table.rows.length < 3) return items;
    // Одинаковую зависимость показываем на одном валу. Таблица из
    // расчёта содержит n, ω, P и T для всех валов, в том числе выходного.
    const omit = new Set(R.task === 1 ? ['n_{1Б}', 'n_{2Т}', 'T_{2Т}', 'T_{1Б}'] :
      ['n_{I}', 'n_{III}', 'n_{IV}', 'P_{III}', 'P_{IV}', 'T_{II}', 'T_{III}', 'T_{IV}']);
    const labels = {
      '\\eta_{общ}': 'Общий КПД привода [[met|п. 1.2]], [[ch|табл. 1.1]].',
      "n_{эд}'": 'Ориентировочная частота вращения двигателя.',
      'u_{общ}': 'Передаточное отношение привода.', 'u_{ред}': 'Передаточное число редуктора.',
      'u_{т}': 'Передаточные числа тихоходной и быстроходной ступеней.',
      'u_{б}': '', 'n_{II}': 'Частота вращения второго вала.', 'n_{1Т}=n_{2Б}': 'Частота вращения промежуточного вала.',
      'T_{1Т}=T_{2Б}': 'Момент на промежуточном валу.', 'T_{I}': 'Крутящий момент на первом валу.',
      'P_{I}': 'Мощность на первом и втором валах с учётом потерь.'
    };
    return items.flatMap(it => {
      if (it.k === 'h') return [];
      if (it.k === 'eq') return omit.has(it.lhs) ? [] : [{ ...it, d: labels[it.lhs] ?? it.d }];
      if (it.k !== 'p') return [it];
      if (/^(Обозначения валов|Привод .*разбивается|Принимаем КПД)/.test(it.t)) return [];
      if (/^По каталогу .*электродвигатель/.test(it.t)) return [p('Выбран двигатель ' + m.type + ' мощностью ' +
        f(m.P, 0) + ' кВт с частотой вращения ' + f(m.n, 0) + ' мин<sup>−1</sup> и КПД ' + f(m.eta, 0) +
        ' % [[air|с. 6–8]]. Размеры конца вала ' + m.d1 + '×' + m.l1 + ' мм, высота оси ' + m.h + ' мм.')];
      return [it];
    });
  }
  function materials(ctx, items) {
    const { R } = ctx.S, f = ctx.F.fnum;
    const values = [1, 2, 3, 4].map(i => R[(R.task === 1 ? 'q' : 'a') + i]);
    const sample = items.filter(it => it.k === 'eq').slice(0, 3);
    if (sample.length !== 3 || !values.every(v => v && v.mat)) return items;
    const majors = ['I. Шестерня', 'I. Колесо', 'II. Шестерня', 'II. Колесо'];
    const rows = values.map(({ mat, NHE, KHL, KFL, sH, sF }, i) => [
      majors[i], mat.name + ', ' + mat.ht + ', ' + mat.hard, f(NHE / 1e6, 4),
      f(KHL, 3) + ' / ' + f(KFL, 3), f(sH), f(sF)
    ]);
    const allOne = values.every(v => v.KHL === 1 && v.KFL === 1);
    return [
      p('Шестерня за срок службы совершает больше оборотов, чем колесо. Поэтому для неё назначена более высокая твёрдость [[met|п. 1.3]]. Расчёт показан для шестерни первой ступени.'),
      { ...sample[0], d: 'Число циклов при контакте и изгибе одинаково.' },
      p(allOne ? 'Число циклов у всех колёс не меньше базового. Оба коэффициента долговечности равны единице.' :
        'Коэффициенты долговечности зависят от отношения базового числа циклов к расчётному.'),
      { ...sample[1], d: 'Допускаемые напряжения при контакте и изгибе.' }, { ...sample[2], d: '' },
      tab('Материалы и прочность зубьев двух ступеней',
        ['Деталь', 'Материал и обработка', 'Циклы, млн', 'K<sub>HL</sub> / K<sub>FL</sub>', 'σ<sub>HP</sub>, МПа', 'σ<sub>FP</sub>, МПа'],
        rows, [0.18, 0.32, 0.13, 0.13, 0.12, 0.12])
    ];
  }
  function housing(ctx, items) {
    const { H, task } = ctx.S.R;
    if (!H) return items;
    const rows = [
      ['Стенки основания и крышки', H.del + ' / ' + H.del1],
      ['Толщина рёбер жёсткости', H.c],
      ['Фланцы корпуса и крышки, лапы', (task === 1 ? [H.s, H.s1, H.t] : [H.b, H.b1, H.p]).join(' / ')],
      ['Болты фундамента, опор и крышки', [H.d1, H.d2, H.d3].map(d => 'М' + d).join(' / ')],
      ['Ширина фланцев', [H.K2, H.K, H.K1].filter(Boolean).join(' / ')],
      ['Пробка и винты смотровой крышки', 'М' + H.dpr + ' / М' + H.dks],
      ['Зазоры до стенки и дна', H.gap + ' / ' + H.gapBot]
    ];
    const eq = items.filter(it => it.k === 'eq');
    const sample = eq.filter(it => ['\\delta', '\\delta_{1}', 'd_{ф}'].includes(it.lhs));
    if (sample.length < 2) return items;
    const rest = items.filter(it => it.k !== 'h' && (it.k !== 'eq' || it.lhs === 'a_{p}') &&
      (it.k !== 'p' || !/^(Корпус|Материал корпуса)/.test(it.t)));
    const body = task === 3 ? rest.map(it => {
      if (it.k !== 'p') return it;
      const { R } = ctx.S;
      if (/^Предварительно принимаем подшипники/.test(it.t)) return p(
        'Валу червяка соответствуют подшипники ' + R.b1.id + ', валу колеса — ' + R.b2.id + ' [[ch|прил. П7]]. Их ресурс проверен в п. 1.13.');
      if (/^Для подшипника .*точками приложения реакций/.test(it.t))
        return p('Для подшипника ' + R.b2.id + ' смещение равно ' + ctx.F.fnum(R.L.ap2) + ' мм. Оба смещения учтены в пролётах валов.');
      return it;
    }) : rest;
    return [p('Основание и крышку отливают из чугуна СЧ15. Толщина стенок должна быть не менее 8 мм [[met|п. ' + (task === 3 ? '1.9' : '1.8') + ']].'),
      ...sample.map((it, i) => ({ ...it, d: i === 0 ? 'Толщина стенок основания и крышки.' : i === 1 ? '' : 'Диаметр фундаментных болтов.' })),
      tab('Принятые размеры корпуса и крепежа', ['Элемент', 'Размер, мм, или резьба'], rows, [0.63, 0.37]), ...body];
  }
  function wormShafts(ctx, no, items) {
    const { dims: d, L } = ctx.S.R;
    if (no === '1.8') return items.flatMap(it => {
      if (it.k === 'h') return [];
      if (/^(Полученный диаметр округляем|Принимаем с учётом проверки вала)/.test(it.t)) return [];
      if (/^Диаметры последующих ступеней/.test(it.t)) return [p(
        'Концы валов согласованы с отверстиями полумуфты и ведущей звёздочки. Ступени под манжеты выбраны по ГОСТ 8752-79 [[ch|табл. 9.16]].')];
      if (it.lhs === 'd_{в1}' || it.lhs === 'd_{в2}')
        return [{ ...it, d: it.lhs === 'd_{в1}' ? 'Расчётные диаметры обоих валов.' : '' }];
      return [it];
    });
    const seal = s => [s.seal.d, s.seal.D, s.seal.h].join('×');
    const sizes = tab('Длины концов валов и размеры манжет, мм',
      ['Вал', 'Длина конца', 'Манжета', 'Смещение опоры'],
      [['I', d.lv1, seal(d.s1), ctx.F.fnum(L.ap1)], ['II', d.lv2, seal(d.s2), ctx.F.fnum(L.ap2)]],
      [0.12, 0.25, 0.29, 0.34]);
    return [sizes, ...items.filter(it => it.k === 'table' || it.k === 'check' ||
      it.k === 'p' && !/^(<b>Быстроходный вал|<b>Тихоходный вал|По окончательно принятым)/.test(it.t))];
  }
  // В задании 6 обе ступени прямозубые. После подробного примера на
  // первой ступени сохраняем выбор размеров, проверки и корректировки второй.
  function secondStage(ctx, no, items) {
    const { R } = ctx.S, g = R.gT, c = R.cT, f = ctx.F.fnum;
    if (no === '1.4.2') {
      const e = lhs => items.find(it => it.lhs === lhs);
      if (!e('a_{w.т}') || !e('m_{т}') || !e('\\psi_{bd}') || !e('K_{H\\beta}')) return items;
      const coeff = it => it.v != null ? f(it.v) : it.raw.replace(/\{,\}/g, ',');
      const pars = ['\\psi_{ba}', '\\psi_{bd}', 'K_{H\\beta}'].map(x => coeff(e(x)));
      const note = p('Для тихоходной ступени по той же методике приняты коэффициенты ширины венца ψ<sub>ba</sub> и ψ<sub>bd</sub> ' +
        pars[0] + ' и ' + pars[1] + '. Коэффициент распределения нагрузки ' + pars[2] + ' [[ch|табл. 3.5]].');
      const keep = ['a_{w.т}', 'm_{т}', 'u_{т}^{ф}', 'a_{w.т}^{ф}'];
      return [note, ...items.flatMap(it => {
        if (it.k === 'eq') {
          const j = keep.indexOf(it.lhs);
          if (j < 0) return [];
          return [{ ...it, d: ['Расчётное межосевое расстояние.', 'Модуль зацепления.',
            'Передаточное число после округления чисел зубьев.', 'Фактическое межосевое расстояние.'][j] }];
        }
        return [it];
      })];
    }
    if (no === '1.5.2' && c && g) {
      // При изменении ширины венца оставляем ОБЕ проверки напряжения,
      // но не дублируем подстановки вспомогательных коэффициентов.
      const values = new Set(['v_{.т}', '\\varepsilon_{\\alpha}', 'Z_{\\varepsilon}', 'K_{H}', 'K_{F}',
        '\\dfrac{\\sigma_{FP3}}{Y_{F3}}', '\\dfrac{\\sigma_{FP4}}{Y_{F4}}']);
      const rows = [
        ['Скорость, м/с', f(c.v), 'Степень точности', String(c.deg)],
        ['Перекрытие ε<sub>α</sub>', f(c.ea), 'Коэффициент Z<sub>ε</sub>', f(c.Ze)],
        ['Нагрузка K<sub>H</sub>', f(c.KH), 'Нагрузка K<sub>F</sub>', f(c.KF)],
        ['Форма зуба Y<sub>F3</sub>', f(c.YF1), 'Форма зуба Y<sub>F4</sub>', f(c.YF2)],
        ['σ<sub>FP3</sub> / Y<sub>F3</sub>, МПа', f(R.a3.sF / c.YF1), 'σ<sub>FP4</sub> / Y<sub>F4</sub>, МПа', f(R.a4.sF / c.YF2)]
      ];
      return [tab('Параметры тихоходной ступени после подбора ширины венца',
        ['Параметр', 'Значение', 'Параметр', 'Значение'], rows, [0.33, 0.17, 0.33, 0.17]),
        ...items.filter(it => !values.has(it.lhs) && !(it.k === 'p' && /^(При <i>v|Коэффициенты формы зуба)/.test(it.t)))];
    }
    return items;
  }
  function shaftSizes(ctx, items) {
    const { R } = ctx.S, d = R.dims, f = ctx.F.fnum;
    const dia = ['d_{в1}', 'd_{подш2}', 'd_{в3}'].map(lhs => items.find(it => it.lhs === lhs));
    if (!dia.every(Boolean) || !R.w2 || !R.w4) return items;
    const rows = [
      ['I', 'Под полумуфту', f(dia[0].v), d.dv1],
      ['II', 'Под подшипник', f(dia[1].v), d.dp2],
      ['III', 'Под звёздочку', f(dia[2].v), d.dv3]
    ];
    const hub = [R.w2, R.w4].map((w, j) => [j ? 'z<sub>4</sub>' : 'z<sub>2</sub>', j ? d.dpos3 : d.dpos2, w.dst, w.lst, w.e, w.d0]);
    return [items.find(it => it.k === 'p'), { ...dia[0], d: 'Минимальный диаметр вала I по кручению.' },
      tab('Диаметры валов по расчёту и после подбора сопряжённых деталей',
        ['Вал', 'Участок', 'Расчёт, мм', 'Принято, мм'], rows, [0.12, 0.4, 0.24, 0.24]),
      p('Диаметры ступиц и толщины дисков найдены по размерам посадочных мест и ширине венцов. Расчёт приведён для колеса первой ступени.'),
      ...items.filter(it => ['d_{посад2}', 'd_{ст2}', 'l_{ст2}', 'e_{2}', '\\delta_{02}'].includes(it.lhs)),
      tab('Размеры колёс, мм', ['Колесо', 'Посадка', 'Диаметр ступицы', 'Длина ступицы', 'Диск', 'Обод'],
        hub, [0.14, 0.16, 0.22, 0.2, 0.14, 0.14]),
      ...items.filter(it => it.k === 'check')];
  }
  function coupling(ctx, no, items) {
    const { R } = ctx.S, cp = R.cp, f = ctx.F.fnum;
    if (!cp || !cp.c || !cp.dims) return items;
    const c = cp.c, d = cp.dims;
    if (no === '2') return items.filter(it => it.k !== 'p');
    if (no === '2.1') return items.map(it => it.k === 'p' ?
      p('Муфта соединяет двигатель и входной вал редуктора. Расчётный момент определяем с учётом режима работы [[met|п. 2.2]], [[ch|с. 232]].') :
      it.k === 'eq' ? { ...it, d: '' } : it);
    if (no === '2.2') return [p(cp.code + ' [[gost21424|табл. 1]]. Допускаемый момент ' + f(c.T, 0) +
      ' Н·м, расчётный ' + f(cp.Tc) + ' Н·м. Наружный диаметр ' + c.D +
      ' мм. Допускаются радиальное смещение до ' + f(c.dr) + ' мм и угловое до ' + c.da + '.'),
      ...items.filter(it => it.k !== 'p')];
    if (no === '2.3') return items.map(it => it.k === 'p' ? p('На окружности диаметром ' + d.D0 + ' мм расположено ' +
      d.z + ' пальцев диаметром ' + d.dp + ' мм. Длина втулки ' + d.lvt + ' мм, зазор между полумуфтами ' +
      f(d.C) + ' мм' + (d.manual ? ' (размеры заданы при проектировании).' : ' [[muvp|табл. 4]].')) :
      it.k === 'eq' ? { ...it, d: it.lhs === '\\sigma_{см}' ? 'Смятие втулок.' : 'Изгиб пальцев.' } : it);
    return items;
  }
  function sections(ctx, secs) {
    const task = ctx.S.P.task, worm = task === 3;
    const shafts = root.REPORT_SHAFTS.create(ctx), bearings = root.REPORT_BEARINGS.create(ctx);
    const all = secs.flatMap(s => s.items.filter(it => !it.web && it.k !== 'note'));
    const out = [];
    // Границы разделов определяет их номер, а не позиция в массиве.
    for (const chapter of group(all, 1)) {
      if (chapter.heading) out.push(chapter.heading);
      for (const part of group(chapter.items, 2)) {
        const no = part.heading?.no || chapter.heading?.no;
        let items = part.items;
        if (!items.length && !part.heading) continue;
        if (no === '2.4' && ctx.S.R.cp?.c) continue; // Допускаемые смещения уже приведены при выборе муфты.
        if (part.heading && no !== '2.2') out.push({ ...part.heading,
          no: no === '2.3' ? '2.2' : no,
          t: no === '2.1' ? 'Выбор муфты по моменту и частоте вращения' : special[task]?.[no] || names[no] || part.heading.t });
        if (no === '1.1') items = items.map(it => it.lhs === 't_{\\Sigma}' ? { ...it, d: 'Наработка привода за срок службы.' } : it);
        else if (no === '1.2') items = kinematics(ctx, items);
        else if (no === '1.3' && !worm) items = materials(ctx, items);
        else if (no === '1.7' && task === 6) items = shaftSizes(ctx, items);
        else if (worm && ['1.8', '1.10'].includes(no)) items = wormShafts(ctx, no, items);
        else if (no === '1.9' && task === 6) items = items.filter(it => it.k !== 'h' && !/^Окончательные опорные/.test(it.t || ''));
        else if (no === (worm ? '1.9' : '1.8')) items = housing(ctx, items);
        else if (no?.startsWith('2')) items = coupling(ctx, no, items);
        else if (task === 1 && ['1.11', '1.12'].includes(no)) items = bearings(part.heading, items) ?? items;
        else items = group(items, 3).flatMap(({ heading, items: list }) => {
          if (!heading) return list;
          const shaft = shafts(heading, list);
          if (shaft) return shaft.length ? [heading, ...shaft] : [];
          const br = bearings(heading, list);
          if (br) return br.length && heading.no === '1.12.3' && worm ?
            [p('<b>Приводной вал ведущего зажима кантователя</b>'), ...br] : br;
          if (list.length === 0) return [];
          if (no === '1.6' && task === 6) return list;
          if (task === 6 && ['1.4.2', '1.5.2'].includes(heading.no))
            return [{ ...heading, t: 'Тихоходная ступень' }, ...secondStage(ctx, heading.no, list)];
          if (['1.4.1', '1.5.1'].includes(heading.no) && task === 6)
            return [{ ...heading, t: 'Быстроходная ступень' }, ...list];
          return [heading, ...list];
        });
        out.push(...items);
      }
    }
    // Ссылка на объединённый подраздел ведёт на сохранившийся родительский раздел.
    const headings = new Set(out.filter(it => it.k === 'h').map(it => it.no));
    return [{ items: out.map(it => {
      const field = it.k === 'eq' ? 'd' : it.k === 'p' || it.k === 'check' ? 't' : '';
      if (!field || !it[field]) return it;
      const text = it[field].replace(/(^|[^\w|])((?:п|разд)\.\s*)(1\.\d+)\.(\d+)/g,
        (s, pre, tag, parent, i) => headings.has(parent + '.' + i) ? s : pre + tag + parent);
      return { ...it, [field]: text };
    }) }];
  }
  root.REPORT_SHORT = { sections };
})(typeof window !== 'undefined' ? window : globalThis);
