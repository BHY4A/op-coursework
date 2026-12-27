/* Шпонки и подшипники компактной записки. Пример берём из расчёта,
   в таблицы переносим подобранные детали и результаты по всем валам. */
(function (root) {
  'use strict';
  const para = t => ({ k: 'p', t });
  const table = (cap, head, rows, cols) => ({ k: 'table', cap, head, rows, cols });
  const shafts = ['I', 'II', 'III', 'IV'];
  const jointNames = {
    coupling1: 'I, полумуфта', wheelC: 'II, коническое колесо', wheelT: 'III, цилиндрическое колесо',
    wheel: 'II, червячное колесо', wheel2: 'II, колесо z<sub>2</sub>', wheel4: 'III, колесо z<sub>4</sub>',
    drum: 'IV, барабан', sprocket2: 'IV, звёздочка'
  };

  function create(ctx) {
    const { P, R } = ctx.S, { task, O } = P;
    const { fnum, fexact } = ctx.F;
    const keySection = task === 3 ? '1.12' : '1.11';
    const bearingSection = task === 3 ? '1.13' : '1.12';
    const life = O.LhMode === 'tsum' ? R.tS : O.Lh;
    const drum = task === 6 && R.drum;
    const bearings = [R.BR1, R.BR2];
    if (task !== 3) bearings.push(R.BR3);
    if (drum) bearings.push(drum.BR);
    const hasBearings = bearings.every(Boolean);

    function keyResults(items) {
      const keys = R.keys.concat(drum ? drum.keys : []);
      const length = items.find(it => it.lhs === 'l_{р}');
      const stress = items.find(it => it.lhs === '\\sigma_{см}');
      if (!length || !stress || !keys.length) return null;
      const two = keys.some(k => k.two);
      const material = task === 3 ? ' из стали с пределом прочности не менее 590 МПа' : '';
      const out = [
        para('Выбираем призматические шпонки' + material + ' по ГОСТ 23360-78 [[ch|табл. 8.9]]. Для полумуфты вала I определяем рабочую длину шпонки со скруглёнными торцами.'),
        { ...length, d: '' }, { ...stress, d: 'Напряжение смятия на боковой грани шпонки.' }
      ];
      const rows = keys.map(k => {
        const label = k.joint === 'sprocket' ? (task === 3 ? 'II' : 'III') + ', звёздочка' : jointNames[k.joint] || k.title;
        const limit = k.joint === 'coupling1' || k.joint === 'wheel' ? O.sCmCI : task === 3 ? O.sCmRev : O.sCmSteel;
        return [label + (k.two ? '*' : ''), fexact(k.d), [k.b, k.h, k.l].map(fexact).join('×'),
          fexact(k.t1), fexact(k.lp), fnum(k.s), fexact(limit)];
      });
      out.push(table('Шпоночные соединения валов' + (drum ? ' редуктора и барабана' : ' редуктора'),
        ['Вал и деталь', 'd, мм', 'b × h × l, мм', 't<sub>1</sub>, мм', 'l<sub>р</sub>, мм', 'σ<sub>см</sub>, МПа', '[σ]<sub>см</sub>, МПа'],
        rows, [0.26, 0.09, 0.18, 0.09, 0.10, 0.13, 0.15]));
      if (two) out.push(para('* Для двух шпонок под углом 180° несущая способность в 1,5 раза выше, чем для одной [[met|п. ' + keySection + ']].'));
      const failed = keys.filter(k => !k.ok);
      out.push(para(failed.length ? 'Напряжение смятия превышает допустимое в соединениях «' +
        failed.map(k => k.title).join('», «') + '». Требуется увеличить рабочую длину шпонок.' :
        'Во всех соединениях напряжение смятия не превышает допускаемого.'));
      return out;
    }

    function clampResults(items) {
      const c = R.clamp, key = c && c.key;
      if (!key) return null;
      const actual = items.find(it => it.lhs === 'T_{III.ф}');
      if (!actual || !Number.isFinite(actual.v)) return null;
      const result = [para('При фактической частоте вращения зажима момент равен ' +
        fnum(actual.v) + ' Н·м. Выбираем большую из двух нагрузок.')];
      for (const it of items) {
        if (it.lhs === 'T_{III.max}') result.push({ ...it, d: '' });
        if (it.lhs === 'd_{в3}') result.push({ ...it, d: 'Минимальный диаметр вала по кручению.' });
        if (it.lhs === '\\tau_{III}') {
          result.push(para('Диаметр концов вала ' + c.d + ' мм, под двумя втулками ' + c.D + ' мм. Изгиб от веса изделия не учитываем, так как масса и вылет не заданы.'));
          result.push({ ...it, d: 'Напряжение кручения с учётом шпоночного паза.' });
        }
        if (it.k === 'check' && !it.tex.includes('\\sigma_{см}')) result.push({ ...it, t: it.ok ? 'Прочность вала при кручении обеспечена.' : 'Требуется увеличить диаметр вала.' });
      }
      result.push(para('Ведомая звёздочка и траверса закреплены на противоположных концах вала одинаковыми шпонками ' +
        [key.b, key.h, key.l].map(fexact).join('×') + ' мм. Рабочая длина каждой шпонки ' + fexact(key.lp) + ' мм.'));
      const check = items.find(it => it.k === 'check' && it.tex.includes('\\sigma_{см}'));
      if (check) result.push(check);
      return result;
    }

    function bearingResults(items) {
      const tapered = bearings.some(br => br.b.kind === 'taper');
      const out = [];
      function example(lhs, d) {
        const it = items.find(q => q.lhs === lhs);
        if (it) out.push({ ...it, d });
      }
      if (task === 1) out.push(para('Требуемый ресурс подшипников ' + fnum(life) + ' ч. Коэффициент безопасности ' + fexact(O.Kb) + ', температурный коэффициент и коэффициент вращения равны 1.'));
      if (tapered) {
        out.push(para('Для конических роликоподшипников определяем осевые составляющие реакций опор [[ch|табл. 9.21]].'));
        example('F_{rA1}', '');
        example('S_{A1}', '');
        example('F_{aA1}', '');
        example('F_{aB1}', '');
        out.push(para('Коэффициенты X и Y выбираем по отношению осевой нагрузки к радиальной [[ch|прил. П7]].'));
      }
      // При наличии осевой нагрузки показываем полную формулу с X и Y.
      const br = bearings[0];
      const support = br.B.Y ? 'B' : br.A.Y ? 'A' : br.worst;
      example('P_{' + support + '1}', 'Эквивалентная динамическая нагрузка опоры ' + support + ' вала I.');
      const forces = [];
      bearings.forEach((b, i) => {
        const reactions = i === 3 ? drum.B : R['B' + (i + 1)];
        if (tapered) {
          for (const s of ['A', 'B']) forces.push([shafts[i] + ', ' + s, fnum(reactions['R' + s]),
            fnum(b['S' + s]), fnum(b['Fa' + s]), fexact(b.b.e), fexact(b[s].X), fnum(b[s].Y, 3), fnum(b[s].P)]);
        } else {
          forces.push([shafts[i], fnum(reactions.RA), fnum(reactions.RB), fnum(b.A.P), fnum(b.B.P), fnum(b.Pm)]);
        }
      });
      out.push(tapered ? table('Нагрузки на опоры и коэффициенты подшипников',
        ['Вал, опора', 'F<sub>r</sub>, Н', 'S, Н', 'F<sub>a</sub>, Н', 'e', 'X', 'Y', 'P, Н'],
        forces, [0.145, 0.15, 0.125, 0.15, 0.095, 0.085, 0.095, 0.155]) :
        table('Радиальные и динамические нагрузки на опоры',
          ['Вал', 'F<sub>rA</sub>, Н', 'F<sub>rB</sub>, Н', 'P<sub>A</sub>, Н', 'P<sub>B</sub>, Н', 'P<sub>max</sub>, Н'],
          forces, [0.10, 0.18, 0.18, 0.18, 0.18, 0.18]));
      if (task === 1) out.push(para('Показатель степени в формуле ресурса для конических роликоподшипников валов I и II равен 10/3, для шарикоподшипников вала III равен 3.'));
      example('C_{тр1}', 'Требуемая грузоподъёмность по наиболее нагруженной опоре вала I.');
      example('L_{10h1}', 'Расчётный ресурс подшипника ' + br.b.id + '.');
      example('P_{01}', 'Эквивалентная статическая нагрузка [[ch|табл. 9.23]].');
      const rows = bearings.map((r, i) => {
        const b = r.b, width = b.kind === 'taper' ? b.T : b.B;
        return [shafts[i], b.id, [b.d, b.D, width].map(fexact).join('×'),
          fnum(r.Creq) + (r.ok ? ' ≤ ' : ' > ') + fnum(b.C * 1000),
          fnum(r.P0) + (r.P0 <= b.C0 * 1000 ? ' ≤ ' : ' > ') + fnum(b.C0 * 1000), fnum(r.L10h)];
      });
      out.push(table('Грузоподъёмность и ресурс подшипников',
        ['Вал', 'Номер', 'Размеры, мм', 'C<sub>тр</sub> и C, Н', 'P<sub>0</sub> и C<sub>0</sub>, Н', 'L<sub>10h</sub>, ч'],
        rows, [0.08, 0.11, 0.205, 0.215, 0.215, 0.175]));
      const failures = [];
      bearings.forEach((r, i) => {
        const labels = [];
        if (!r.ok) labels.push('динамической грузоподъёмности');
        if (r.P0 > r.b.C0 * 1000) labels.push('статической грузоподъёмности');
        if (r.L10h < life) labels.push('ресурса');
        if (labels.length) failures.push('Для вала ' + shafts[i] + ' у подшипника ' + r.b.id + ' недостаточно ' + labels.join(' и ') + '.');
      });
      out.push(para(failures.length ? failures.join(' ') :
        'Грузоподъёмность всех подшипников достаточна. Расчётный ресурс каждой опоры не менее ' + fnum(life) + ' ч.'));
      return out;
    }

    return (heading, items) => {
      const no = heading.no;
      if (no === keySection + '.1') return [];
      if (no === (task === 1 ? keySection : keySection + '.2')) return keyResults(items);
      if (task === 3 && no === keySection + '.3') return clampResults(items);
      if (hasBearings) {
        if (no === (task === 1 ? bearingSection : bearingSection + '.1')) return bearingResults(items);
        if (no.startsWith(bearingSection + '.')) return [];
      }
      if (drum && (no === '1.15.7' || (hasBearings && no === '1.15.6'))) return [];
      return null;
    };
  }
  root.REPORT_BEARINGS = { create };
})(typeof window !== 'undefined' ? window : globalThis);
