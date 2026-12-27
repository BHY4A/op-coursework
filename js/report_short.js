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
      ['n_{I}', 'n_{III}', 'n_{IV}', 'P_{II}', 'P_{III}', 'P_{IV}', 'T_{II}', 'T_{III}', 'T_{IV}']);
    const labels = {
      '\\eta_{общ}': 'Общий КПД привода [[met|п. 1.2]], [[ch|табл. 1.1]].',
      "n_{эд}'": 'Ориентировочная частота вращения двигателя.',
      'u_{общ}': 'Передаточное отношение привода.', 'u_{ред}': 'Передаточное число редуктора.',
      'u_{т}': 'Передаточные числа тихоходной и быстроходной ступеней.',
      'u_{б}': '', 'n_{II}': 'Частота вращения второго вала.', 'n_{1Т}=n_{2Б}': 'Частота вращения промежуточного вала.',
      'T_{1Т}=T_{2Б}': 'Момент на промежуточном валу.', 'T_{I}': 'Крутящий момент на первом валу.',
      'P_{I}': 'Мощность с учётом потерь на примере первого вала.'
    };
    return items.flatMap(it => {
      if (it.k === 'h') return [];
      if (it.k === 'eq') return omit.has(it.lhs) ? [] : [{ ...it, d: labels[it.lhs] ?? it.d }];
      if (it.k !== 'p') return [it];
      if (/^(Обозначения валов|Привод .*разбивается|Принимаем КПД)/.test(it.t)) return [];
      if (/^При числе заходов червяка/.test(it.t)) return [p('По числам зубьев и заходов из п. 1.4 передаточное число червячной пары равно ' + f(R.g.uf) + '.')];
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
      p('Шестерня нагружается чаще колеса, поэтому её твёрдость выше [[met|п. 1.3]]. Расчёт для первой шестерни.'),
      { ...sample[0], d: '' },
      p(allOne ? 'Число циклов превышает базовое, поэтому оба коэффициента долговечности равны единице.' :
        'Коэффициенты долговечности зависят от отношения базового числа циклов к расчётному.'),
      { ...sample[1], d: '' }, { ...sample[2], d: '' },
      tab('Материалы и прочность зубьев двух ступеней',
        ['Деталь', 'Материал и обработка', 'Циклы, млн', 'K<sub>HL</sub> / K<sub>FL</sub>', 'σ<sub>HP</sub>, МПа', 'σ<sub>FP</sub>, МПа'],
        rows, [0.18, 0.32, 0.13, 0.13, 0.12, 0.12]),
      ...items.filter(it => it.k === 'p' && it.t.startsWith('За допускаемое контактное напряжение ступени'))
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
      ['Сливная пробка и винты смотровой крышки', 'М' + H.dpr + '×1,5 / М' + (H.d4 ?? H.dks)],
      ['Зазоры до стенки и дна', H.gap + ' / ' + H.gapBot]
    ];
    const eq = items.filter(it => it.k === 'eq');
    const sample = eq.find(it => it.lhs === '\\delta');
    if (!sample) return items;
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
      { ...sample, d: 'Толщина стенки основания.' },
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
    const sizes = tab('Размеры концов валов, манжет и опорных участков, мм',
      ['Вал', 'Длина конца', 'Манжета', 'Смещение опоры', 'Пролёт l', 'От опоры A до зацепления', 'Вылет от опоры B'],
      [['I', d.lv1, seal(d.s1), L.ap1, L.l1, L.a1, L.c1], ['II', d.lv2, seal(d.s2), L.ap2, L.l2, L.a2, L.ak2]]
        .map(row => row.map((v, k) => k < 3 ? v : ctx.F.fnum(v))),
      [0.08, 0.12, 0.16, 0.17, 0.12, 0.17, 0.18]);
    return [sizes, ...items.filter(it => it.k === 'table' && !it.cap.startsWith('Опорные расстояния') || it.k === 'check' ||
      it.k === 'p' && !/^(<b>Быстроходный вал|<b>Тихоходный вал|По окончательно принятым)/.test(it.t))];
  }
  // Исходную ширину венца берём из расчётной таблицы до корректировки.
  // После подбора ширины в R.gT уже записан окончательный размер.
  function gearGeometry(ctx, items) {
    const { R } = ctx.S, f = ctx.F.fnum;
    const eq = lhs => items.find(it => it.lhs === lhs);
    const [b, t] = items.filter(it => it.k === 'table');
    if (!b || !t || !eq('a_{w.б}') || !eq('a_{w.т}') || !eq("n_{II}'")) return items;
    const geometry = tab('Геометрия колёс до проверки прочности',
      ['Параметр', 'Шестерня 1', 'Колесо 2', 'Шестерня 3', 'Колесо 4'],
      [['Модуль, мм', R.gB.m, R.gB.m, R.gT.m, R.gT.m],
        ...b.rows.map((row, i) => [...row, ...t.rows[i].slice(1)])],
      [0.36, 0.16, 0.16, 0.16, 0.16]);
    const choices = group(items, 3).filter(a => a.heading && ['1.4.1','1.4.2'].includes(a.heading.no));
    if (choices.length !== 2) return items;
    const rows = choices.map(({ items: list }, i) => {
      const g = i ? R.gT : R.gB, pick = lhs => list.find(it => it.lhs === lhs);
      const value = lhs => {
        const it = pick(lhs);
        return it.v != null ? f(it.v) : it.raw.replace(/\{,\}/g, ',');
      };
      return [i ? 'II' : 'I', value('\\psi_{ba}'), value('\\psi_{bd}'), value('K_{H\\beta}'),
        f(pick(i ? 'a_{w.т}' : 'a_{w.б}').v), g.awStd, f(g.aw), f(g.uf)];
    });
    const data = tab('Коэффициенты, межосевые расстояния и передаточные числа',
      ['Ступень', 'ψ<sub>ba</sub>', 'ψ<sub>bd</sub>', 'K<sub>Hβ</sub>', 'Расчёт, мм', 'ГОСТ, мм', 'Факт, мм', 'u<sub>ф</sub>'], rows,
      [0.13, 0.11, 0.12, 0.11, 0.15, 0.13, 0.13, 0.12]);
    const forces = tab('Частоты вращения шестерён и силы в зацеплении',
      ['Ступень', 'n, мин⁻¹', 'Окружная, Н', 'Радиальная, Н'],
      [[ 'I', f(R.motor.n), f(R.fB.Ft), f(R.fB.Fr)], ['II', f(eq("n_{II}'").v), f(R.fT.Ft), f(R.fT.Fr)]],
      [0.18, 0.2, 0.3, 0.32]);
    return [p('Обе ступени прямозубые. Межосевое расстояние выбираем по ГОСТ 2185-66, модуль — по ГОСТ 9563-60 [[ch|с. 31]]. Расчёт показан для первой ступени.'),
      { ...eq('a_{w.б}'), d: 'Межосевое расстояние по контактной выносливости.' },
      { ...eq('m_{б}'), d: 'Модуль и числа зубьев.' },
      { ...eq('z_{1}'), d: '' }, { ...eq('z_{2}'), d: '' }, { ...eq('a_{w.б}^{ф}'), d: 'Расстояние после округления чисел зубьев.' },
      data, geometry,
      ...items.flatMap(it => {
        if (it.k === 'check') return [it];
        if (it.lhs === "n_{III}'") return [{ ...it, d: 'Уточнённая частота выходного вала редуктора.' }];
        if (it.lhs === 'F_{t1}=F_{t2}') return [{ ...it, d: 'Окружная и радиальная силы.' }];
        if (it.lhs === 'F_{r1}=F_{r2}') return [{ ...it, d: '' }];
        return [];
      }), forces];
  }
  function gearStrength(ctx, items) {
    const { R } = ctx.S, f = ctx.F.fnum, cyl = R.task === 6;
    const stages = [cyl ? R.cB : R.cC, R.cT];
    const rows = stages.map((c, i) => [i ? 'II' : 'I', f(c.ea), f(c.Ze), f(c.KH), f(c.KF), f(c.YF1), f(c.YF2), c.lim.name]);
    const coefs = tab('Коэффициенты нагрузки и формы зубьев после подбора ширины венца',
      ['Ступень', 'ε<sub>α</sub>', 'Z<sub>ε</sub>', 'K<sub>H</sub>', 'K<sub>F</sub>', 'Y<sub>F1</sub>', 'Y<sub>F2</sub>', 'Проверка зубьев'],
      rows, [0.13, 0.11, 0.11, 0.11, 0.11, 0.11, 0.11, 0.21]);
    const out = [p('На изгиб проверяем зубья с меньшим отношением допускаемого напряжения к коэффициенту формы [[ch|с. 37]].'), coefs];
    for (const { heading, items: list } of group(items, 3)) {
      if (!heading) { out.push(...list); continue; }
      const second = heading.no.endsWith('.2');
      const c = stages[+second];
      const velocity = c.v != null ? '. Окружная скорость ' + f(c.v) + ' м/с, степень точности ' + c.deg : '';
      out.push(p((second ? 'Тихоходная ступень' : 'Быстроходная ступень') + velocity + '.'));
      for (const it of list) {
        if (it.k === 'check') out.push(it);
        if (it.k === 'p' && /^(Передача недогружена|Увеличиваем|Для устранения)/.test(it.t)) out.push(it);
        if (it.k !== 'eq') continue;
        if (!second && ['\\varepsilon_{\\alpha}', 'Z_{\\varepsilon}'].includes(it.lhs))
          out.push({ ...it, d: '' });
        if (['\\sigma_{H}', '\\sigma_{F}'].includes(it.lhs) && (!second || !cyl))
          out.push({ ...it, d: it.lhs === '\\sigma_{H}' ? 'Контактное напряжение.' : 'Напряжение изгиба.' });
      }
    }
    return out;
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
      p('Диаметр ступицы принимаем в пределах 1,5–1,7 диаметра посадки, толщину диска — 0,2–0,3 ширины венца.'),
      tab('Размеры колёс, мм', ['Колесо', 'Посадка', 'Диаметр ступицы', 'Длина ступицы', 'Диск', 'Обод'],
        hub, [0.14, 0.16, 0.22, 0.2, 0.14, 0.14]),
      ...items.filter(it => it.k === 'check')];
  }
  // В обеих задачах диаметр второй звёздочки находят по тем же зависимостям.
  // Вспомогательные усилия и установочные размеры приводим рядом с их расчётом.
  function chain(ctx, items) {
    const { chn: c } = ctx.S.R, f = ctx.F.fnum;
    const eq = lhs => items.find(it => it.lhs === lhs);
    if (!c || !eq('F_{v}') || !eq('F_{f}') || !eq('B_{ц}') || !eq('K_{э}')) return items;
    const labels = {
      'u_{цеп.факт}': 'Передаточное число после округления числа зубьев.',
      't': 'Минимальный шаг однорядной цепи по износу шарниров [[ch|формула 7.38]].',
      'd_{д1}': 'Делительный диаметр ведущей звёздочки.',
      'L_{p}': 'Число звеньев при начальном расстоянии между осями ' + f(c.a) + ' мм (40 шагов).',
      'a^{*}': 'Принимаем ' + c.Lp + ' звеньев. Вычитая полусумму чисел зубьев, получаем B<sub>ц</sub> = ' + f(eq('B_{ц}').v) + '.',
      'F_{t.цеп}': 'Окружная сила.', 'p': 'Давление в шарнирах.',
      's': 'При скорости ' + f(c.v) + ' м/с центробежная сила составляет ' + f(eq('F_{v}').v) +
        ' Н, сила от провисания — ' + f(eq('F_{f}').v) + ' Н. Запас прочности [[ch|формула 7.40]].',
      'F_{цеп}': 'Нагрузка на каждый вал вдоль линии центров звёздочек.'
    };
    const omit = ['z_{зв2}', '[p]', 'd_{д2}', 'D_{e1}', 'D_{e2}', 'a', 'B_{ц}', 'F_{v}', 'F_{f}'];
    return items.flatMap(it => {
      if (it.k === 'h' || omit.includes(it.lhs)) return [];
      if (it.k === 'p' && it.t.includes('Коэффициенты эксплуатации')) {
        const factors = it.t.split('Коэффициенты эксплуатации')[1].replace(/\s*\((?:[^()]|\([^()]*\))*\)/g, '');
        return [p('Для однорядной роликовой цепи коэффициенты эксплуатации' + factors)];
      }
      if (it.lhs === 'z_{зв1}') return [p('Числа зубьев ведущей и ведомой звёздочек равны ' + c.z1 + ' и ' + c.z2 + '.')];
      if (it.lhs === 'K_{э}') return [p('Коэффициент эксплуатации ' + f(c.Ke) + '. Допускаемое давление с поправкой на число зубьев ' +
        f(c.pAllow) + ' МПа [[ch|табл. 7.18]].')];
      if (/^Принимаем цепь/.test(it.t)) return [p('Выбрана цепь ' + c.code + ' по ГОСТ 13568-75 [[ch|табл. 7.15]]. Шаг ' +
        f(c.t) + ' мм, разрушающая нагрузка ' + f(c.chain.Q) + ' кН, масса метра ' + f(c.chain.q) +
        ' кг, площадь опоры шарнира ' + c.chain.A + ' мм², диаметр ролика ' + f(c.chain.d1) + ' мм, ширина ' + f(c.chain.b) + ' мм.')];
      if (it.lhs === 'd_{д1}') return [{ ...it, d: labels[it.lhs] },
        p('Делительный диаметр ведомой звёздочки ' + f(c.dd2) + ' мм. Наружные диаметры соответственно ' +
          f(c.De1) + ' и ' + f(c.De2) + ' мм по ГОСТ 592-81 [[ch|формула 7.35]].')];
      if (it.lhs === 'a_{монт}') return [p('Для провисания цепи межосевое расстояние уменьшаем на 0,3 % до ' + f(c.am, 5) + ' мм.')];
      return [it.k === 'eq' && labels[it.lhs] != null ? { ...it, d: labels[it.lhs] } : it];
    });
  }
  function wormDetails(ctx, no, items) {
    const { R } = ctx.S, { g, mt, st, wheel: w } = R, f = ctx.F.fnum;
    const eq = lhs => items.find(it => it.lhs === lhs);
    const omit = [], labels = {};
    if (no === '1.3') {
      omit.push('K_{HL}', 'K_{FL}');
      labels['v_{s}'] = 'Оценка скорости скольжения для выбора материала.';
      labels['N_{HE}'] = 'Число циклов нагружения колеса.';
      labels['[\\sigma]_{H}'] = 'При расчёте на контактную выносливость коэффициент долговечности равен ' + f(mt.KHL) + '.';
      labels['[\\sigma]_{F}'] = 'При изгибе коэффициент долговечности равен ' + f(mt.KFL) + '.';
    }
    if (no === '1.4') {
      omit.push('u_{ч.факт}', 'b_{1}');
      labels['a_{w}'] = 'Межосевое расстояние.';
      labels.m = 'Стандартный модуль по ГОСТ 2144-76.';
      labels['\\gamma'] = 'Угол подъёма витка.';
      if (R.ck.dEta > 5 && ctx.S.P.O.etaRefine) omit.push('F_{t2}=F_{a1}', 'F_{t1}=F_{a2}', 'F_{r}');
    }
    if (no === '1.5') {
      omit.push('K_{H\\beta}', 'Z_{E}', 'z_{v}', 'Y_{\\beta}');
      labels['v_{s}'] = 'Фактическая скорость скольжения.';
      labels["\\eta_{общ}'"] = 'Уточнённые КПД и требуемая мощность.';
      labels["P_{расч}'"] = '';
      labels['x'] = 'Коэффициент режима нагрузки [[ch|формула 4.27]].';
      labels['K'] = 'Коэффициент нагрузки при K<sub>Hβ</sub> = ' + f(st.Kb) + '.';
      labels['\\sigma_{H}'] = eq('Z_{E}') ? 'Контактное напряжение при Z<sub>E</sub> = ' + f(ctx.S.P.O.ZE) + ' МПа<sup>1/2</sup>.' : 'Контактное напряжение.';
      labels['\\sigma_{F}'] = 'Напряжение изгиба.';
    }
    return items.flatMap(it => {
      if (it.k === 'h' || omit.includes(it.lhs)) return [];
      if (no === '1.4' && it.lhs === 'q') return [p('Коэффициент диаметра червяка ' + f(g.q) + ' выбран по ГОСТ 2144-76 [[ch|табл. 4.2]].')];
      if (/^С учётом проверочного расчёта на контактную/.test(it.t)) return [p('С учётом контактной прочности принимаем ' + f(g.awStd) + ' мм по ГОСТ 2144-76 [[met|п. 1.4.2]].')];
      if (/^Для пар «сталь/.test(it.t) && no === '1.5') return [];
      if (no === '1.5' && /^Коэффициент формы зуба/.test(it.t) && eq('Y_{\\beta}')) return [p(
        'При эквивалентном числе зубьев ' + f(st.zv) + ' коэффициент формы ' + f(st.YF) +
        ' [[ch|табл. 4.5]], коэффициент наклона ' + f(eq('Y_{\\beta}').v) + '.')];
      if (no === '1.8') {
        if (/^Червяк выполняется/.test(it.t)) return [p('Червяк выполнен заодно с валом. Радиус вершины витка ' + f(eq('R_{a1}').v) + ' мм.')];
        if (it.lhs === 'd_{ст}') return [tab('Конструктивные размеры червячного колеса, мм',
          ['Ступица ⌀ × длина', 'Венец', 'Диск', 'Обод', 'Радиусы выточки и зуба'],
          [[w.dst + ' × ' + w.lst, f(w.del2), w.e, w.del0, f(g.Ra) + ' / ' + f(g.Rf)]], [0.26, 0.15, 0.13, 0.13, 0.33])];
        if (['R_{a1}', 'l_{ст}', '\\delta_{2}', 'e', '\\delta_{0}', 'R_{a}', 'R_{f}'].includes(it.lhs)) return [];
      }
      return [it.k === 'eq' && labels[it.lhs] != null ? { ...it, d: labels[it.lhs] } : it];
    });
  }
  function bevelDrive(ctx, no, items) {
    const { R } = ctx.S, d = R.dims, f = ctx.F.fnum;
    if (no === '1.7') {
      const diams = ['d_{В1}', 'd_{2}', 'd_{В3}'].map(lhs => items.find(it => it.lhs === lhs));
      const first = items.find(it => it.k === 'p');
      if (!diams.every(Boolean) || !first || !R.wC || !R.wT) return items;
      const seal = s => [s.d, s.D, s.h].join('×');
      return [first, { ...diams[0], d: 'Минимальный диаметр по кручению на примере первого вала.' },
        tab('Расчётные диаметры и ступени валов, мм',
          ['Вал', 'Расчёт', 'Принято', 'Манжета', 'Прочие ступени'],
          [['I', f(diams[0].v), d.dB1, seal(d.s11), ['М' + d.d12 + '×1,5', d.d13, d.d14, d.d15].join(' / ')],
            ['II', f(diams[1].v), d.d2, '—', d.d2p + ' / ' + d.d2pp],
            ['III', f(diams[2].v), d.dB3, seal(d.s3), [d.d3pp, d.d3ppp, d.dbur3].join(' / ')]],
          [0.1, 0.15, 0.17, 0.23, 0.35]),
        tab('Конструктивные размеры колёс, мм',
          ['Колесо', 'Посадка', 'Ступица ⌀ × длина', 'Диск', 'Обод'],
          [['Коническое', d.d2p, R.wC.dst + ' × ' + R.wC.lst, R.wC.e, R.wC.d0],
            ['Цилиндрическое', d.d3ppp, R.wT.dst + ' × ' + R.wT.lst, R.wT.e, R.wT.d0]],
          [0.29, 0.16, 0.29, 0.13, 0.13]),
        p('Толщина торца конического колеса ' + f(R.wC.S) + ' мм.'),
        ...items.filter(it => it.k === 'check')];
    }
    const c = R.gC, t = R.gT;
    const omit = ['\\psi_{bd}', 'K_{H\\beta}', '\\delta_{1}', '\\delta_{2}', 'K_{be}^{ф}', 'b_{1}', 'b_{2}'];
    const bd = items.filter(it => it.lhs === '\\psi_{bd}');
    const kh = items.filter(it => it.lhs === 'K_{H\\beta}');
    if (bd.length < 2 || kh.length < 2) return items;
    const coef = (i, start) => p(start + ', ψ<sub>bd</sub> = ' + f(bd[i].v) + ', K<sub>Hβ</sub> = ' +
      kh[i].raw.replace(/\{,\}/g, ',') + ' [[ch|табл. 3.5]].');
    return items.flatMap(it => {
      if (omit.includes(it.lhs)) return [];
      if (it.lhs === 'K_{be}') return [coef(0, 'Коэффициент ширины конического венца ' + f(c.Kbe))];
      if (it.lhs === '\\psi_{ba}') return [coef(1, 'Коэффициент ширины цилиндрического венца ' + it.raw.replace(/\{,\}/g, ','))];
      if (it.lhs === 'a_{w}') return [{ ...it, d: 'Межосевое расстояние по контактной прочности.' }];
      if (it.lhs === 'm') return [{ ...it, d: 'Стандартный модуль по ГОСТ 9563-60.' }];
      if (it.lhs === 'a_{w}^{ф}') return [{ ...it, d: 'Расстояние по числам зубьев.' }];
      if (it.lhs === 'n_{1Т.ф}') return [p('После округления числа зубьев на промежуточном валу получены ' +
        f(it.v) + ' мин<sup>−1</sup> и ' + f(items.find(a => a.lhs === 'T_{1Т.ф}').v) + ' Н·м.')];
      if (it.lhs === 'T_{1Т.ф}') return [];
      return [it];
    });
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
      ' мм, длина полумуфты ' + c.l1 + ' мм, общая длина ' + c.L1 + ' мм. Диаметры валов двигателя и редуктора ' +
      R.motor.d1 + ' и ' + (R.dims.dv1 ?? R.dims.dB1) + ' мм соответственно. Допускаются радиальное смещение до ' + f(c.dr) + ' мм и угловое до ' + c.da + '.'),
      ...items.filter(it => it.k !== 'p')];
    if (no === '2.3') return items.map(it => it.k === 'p' ? p('На окружности диаметром ' + d.D0 + ' мм расположено ' +
      d.z + ' пальцев диаметром ' + d.dp + ' мм. Длина втулки ' + d.lvt + ' мм, зазор между полумуфтами ' +
      f(d.C) + ' мм' + (d.manual ? ' (размеры заданы при проектировании).' : ' [[muvp|табл. 4]].')) :
      it.k === 'eq' ? { ...it, d: it.lhs === '\\sigma_{см}' ? 'Смятие втулок.' : 'Изгиб пальцев.' } : it);
    return items;
  }
  // Если проверяем именно что вычисленную величину, присоединяем предел
  // к её числовому результату. Все невыполненные проверки остаются отдельно.
  function combineChecks(items) {
    const result = [];
    for (const it of items) {
      const prev = result[result.length - 1];
      if (it.k === 'check' && it.ok && !it.keepText && prev?.k === 'eq' && !prev.bound &&
          it.tex.startsWith(prev.lhs + '=') && (prev.f || prev.s)) {
        const bound = it.tex.match(/\\(?:le|ge)\b.+$/);
        if (bound) {
          result[result.length - 1] = { ...prev, bound: '\\ ' + bound[0] };
          continue;
        }
      }
      result.push(it);
    }
    return result;
  }
  // Состав привода раскрыт в подписи к схеме, а параметры нагрузки — на графике.
  function initialData(items) {
    return items.flatMap(it => {
      if (it.k === 'p' && it.t.includes('{fig:scheme}')) return [p('Кинематическая схема привода приведена на рисунке {fig:scheme}.')];
      if (it.k === 'p' && it.t.includes('{fig:load}')) return [p('Цикл нагружения показан на рисунке {fig:load}.')];
      if (it.k === 'p' && it.t.startsWith('Исходные данные для проектирования')) return [];
      if (it.k === 'list' && it.lines.length === 5 && it.lines[0].startsWith('мощность')) {
        const values = it.lines.map(line => line.slice(line.indexOf('=') + 1).trim());
        return [p('Мощность на выходе ' + values[0] + ', частота вращения ' + values[1] +
          '. Срок службы ' + values[2] + ', коэффициенты годового и суточного использования ' +
          values[3] + ' и ' + values[4] + '.')];
      }
      return [it.lhs === 't_{\\Sigma}' ? { ...it, d: 'Наработка за срок службы.' } : it];
    });
  }
  function fits(ctx, items) {
    const list = items.find(it => it.k === 'list');
    if (!list || ctx.S.R.task === 1) return items;
    const Ra = list.lines.find(line => line.startsWith('шероховатость'));
    if (!Ra) return items;
    const worm = ctx.S.R.task === 3;
    const joints = [
      ['Кольца подшипников на валах и в корпусе', 'k6 и H7'],
      ...(worm ? [['Венец на центре колеса с фиксацией винтами', 'H7/p6']] : []),
      ['Колёса на валах со шпонкой', 'H7/k6'],
      ['Полумуфта, ведущая звёздочка, штифты', 'H7/m6'],
      ['Крышки подшипников в корпусе', 'H7/h8'],
      ['Шпоночные пазы на валу и в ступице', 'N9 и Js9']
    ];
    // При изменении посадок в расчёте всегда сохраняем исходный перечень.
    const codes = list.lines.join(' ').match(/H7\/\w+|\bk6\b|\bN9\b|\bJs9\b/g) || [];
    if (codes.sort().join() !== joints.map(r => r[1]).join(' ').match(/H7\/\w+|\bk6\b|\bN9\b|\bJs9\b/g)
      .concat(['H7/m6', 'H7/m6']).sort().join()) return items;
    return [p('Посадки выбраны по характеру нагружения сопряжений [[met|п. ' + (worm ? '1.14' : '1.13') + ']].'),
      tab('Посадки и поля допусков', ['Сопряжение', 'Посадка или поле допуска'], joints, [0.64, 0.36]),
      p('Шероховатость' + Ra.slice('шероховатость'.length).replace(/[;.]$/, '') + '.')];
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
        if (part.heading && !no.startsWith('2.')) out.push({ ...part.heading,
          t: special[task]?.[no] || names[no] || part.heading.t });
        if (no === '1.1') items = initialData(items);
        else if (no === (worm ? '1.14' : '1.13')) items = fits(ctx, items);
        else if (no === '1.2') items = kinematics(ctx, items);
        else if (no === '1.3' && !worm) items = materials(ctx, items);
        else if (task === 1 && ['1.4', '1.7'].includes(no)) items = bevelDrive(ctx, no, items);
        else if (task === 6 && no === '1.4') items = gearGeometry(ctx, items);
        else if ((task === 6 && no === '1.5') || (task === 1 && no === '1.6')) items = gearStrength(ctx, items);
        else if (no === '1.7' && task === 6) items = shaftSizes(ctx, items);
        else if (worm && ['1.8', '1.10'].includes(no)) items = wormShafts(ctx, no, items);
        else if (no === '1.9' && task === 6) items = items.filter(it => it.k !== 'h' && !/^Окончательные опорные/.test(it.t || ''));
        else if (no === (worm ? '1.9' : '1.8')) items = housing(ctx, items);
        else if (no?.startsWith('2')) items = coupling(ctx, no, items);
        else if (task === 1 && ['1.11', '1.12'].includes(no)) items = bearings(part.heading, items) ?? items;
        else items = group(items, 3).flatMap(({ heading, items: list }) => {
          if (!heading) return list;
          const shaft = shafts(heading, list);
          if (shaft) return task === 6 && no === '1.15' ? shaft : shaft.length ? [heading, ...shaft] : [];
          const br = bearings(heading, list);
          if (br) return br.length && heading.no === '1.12.3' && worm ?
            [p('<b>Приводной вал ведущего зажима кантователя</b>'), ...br] : br;
          if (list.length === 0) return [];
          if (task === 6 && (no === '1.6' || no === '1.15')) return list;
          return [heading, ...list];
        });
        if (no === '1.6' && task !== 1) items = chain(ctx, items);
        if (worm && ['1.3', '1.4', '1.5', '1.8'].includes(no)) items = wormDetails(ctx, no, items);
        out.push(...items);
      }
    }
    // Ссылка на объединённый подраздел ведёт на сохранившийся родительский раздел.
    const headings = new Set(out.filter(it => it.k === 'h').map(it => it.no));
    return [{ items: combineChecks(out).map(it => {
      const field = it.k === 'eq' ? 'd' : it.k === 'p' || it.k === 'check' ? 't' : '';
      if (!field || !it[field]) return it;
      if (worm && /^Смазывание зацепления — окунанием \(картерный способ\)/.test(it.t))
        return p('При скорости скольжения ' + ctx.F.fnum(ctx.S.R.ck.vs) + ' м/с выбрано масло ' +
          ctx.S.R.oil + ' по ГОСТ 17479.4-87. Червяк погружается на высоту витка [[met|п. 1.15]].');
      if (worm && /^Подшипники качения смазываются пластичной/.test(it.t))
        return p('В подшипники закладывают солидол УС-1. Для слива масла служит пробка в дне картера [[ch|рис. 10.20]].');
      if (worm && /^Требуемый ресурс подшипников/.test(it.t)) {
        const { O } = ctx.S.P;
        const hours = O.LhMode === 'tsum' ? ctx.S.R.tS : O.Lh;
        return p('Требуемый ресурс ' + ctx.F.fnum(hours) + ' ч. Коэффициент безопасности ' + ctx.F.fexact(O.Kb) +
          ', температурный коэффициент и коэффициент вращения равны 1.');
      }
      if (it.k === 'p' && /^Подшипники обоих валов установлены враспор/.test(it.t)) {
        const speed = it.t.match(/([\d,]+ м\/с [≤>]\s*5 м\/с[^)]+)/);
        if (speed) return p('На выходах валов ставят манжеты ГОСТ 8752-79 (' + speed[1] +
          '), с другой стороны — глухие крышки. Толщина фланца ' + ctx.S.R.H.del + ' мм [[met|п. 1.10.2]].');
      }
      if (it.k === 'p' && /^Проверка вала-червяка на жёсткость/.test(it.t))
        return p('Прогиб червяка ограничиваем, чтобы избежать перекоса витков.');
      if (it.k === 'p' && /^Вал воспринимает силы в зацеплении/.test(it.t))
        return p(it.t.replace(/силы в зацеплении \([^)]*\)/, 'силы зацепления из п. 1.5'));
      if (it.k === 'p' && /^Валы изготавливаются из стали 45/.test(it.t))
        return p(it.t.replace(/\s*\(\d+…\d+ МПа\)/g, '').replace('Расчёт ведётся на чистое кручение по пониженным допускаемым напряжениям', 'Допускаемые напряжения кручения'));
      if (it.k === 'p' && /^Из-за значительных осевых сил в червячном/.test(it.t))
        return p('Осевые силы воспринимают конические роликоподшипники ГОСТ 27365-87. Их ставят враспор, зазор регулируют прокладками [[met|п. 1.9.3]].');
      if (it.k === 'p' && /^Из-за низкого КПД червячной передачи/.test(it.t))
        return p(it.t.replace(/^.*Принимаем /, 'Условия теплоотдачи ').replace(/\s*\(хорошая циркуляция воздуха\)/, ''));
      if (it.k === 'p' && it.t.includes('{fig:layout}')) {
        const gap = ctx.S.R.H.gap, bottom = ctx.S.R.H.gapBot;
        return p('На рисунке {fig:layout} показана компоновка редуктора. Зазоры до стенок и дна корпуса составляют ' +
          gap + ' и ' + bottom + ' мм. По положению колёс и подшипников определены расстояния между опорами.');
      }
      if (task === 6 && /^В задании рабочий орган/.test(it.t)) {
        const { drum, nOut } = ctx.S.R;
        return p('При диаметре барабана ' + drum.Db + ' мм [[ch|§ 12.1, с. 252]] скорость ленты составляет ' +
          ctx.F.fnum(Math.PI * drum.Db * nOut / 60000) + ' м/с.');
      }
      const text = it[field].replace(/(^|[^\w|])((?:п|разд)\.\s*)(1\.\d+)\.(\d+)/g,
        (s, pre, tag, parent, i) => headings.has(parent + '.' + i) ? s : pre + tag + parent);
      return { ...it, [field]: text };
    }) }];
  }
  root.REPORT_SHORT = { sections };
})(typeof window !== 'undefined' ? window : globalThis);
