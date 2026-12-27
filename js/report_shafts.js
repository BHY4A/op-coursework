/* Сокращённая записка. Первый пример расчёта вала и результаты по всем сечениям. */
(function (root) {
  'use strict';
  const para = t => ({ k: 'p', t });
  const roman = ['', 'I', 'II', 'III', 'IV'];
  const factor = 'K_{\\sigma D}';
  const captions = {
    'F_{м}': 'Консольная сила от муфты.',
    'M_{a2}': 'Момент осевой силы.',
    'M_{xB}': 'Моменты в опоре B от натяжения цепи.',
    'M_{yB}': '',
    'R_{Bx}': 'Реакции из уравнений равновесия в двух плоскостях.',
    'R_{A}': 'Радиальные реакции опор.',
    'R_{B}': '',
    '\\sigma_{-1}': 'Предел выносливости стали при изгибе.',
    '[\\sigma_{и-1}]': 'Допускаемое напряжение изгиба.',
    'd_{расч}': 'Расчётный диаметр сечения с пазом.',
    'W_{p}': '',
    '\\sigma_{и}': 'Напряжения изгиба и кручения.',
    '\\tau_{к}': '',
    '\\sigma_{экв}': 'Эквивалентное напряжение.'
  };

  function create(ctx) {
    const { R } = ctx.S, N = R.task === 3 ? 2 : 3;
    const fmt = (v, sig) => ctx.F.fnum(Math.abs(v) < 1e-9 ? 0 : v, sig);
    const seen = new Set(), sections = [];
    function short(eq) {
      return { ...eq, d: captions[eq.lhs] ?? eq.d };
    }
    function reactions(B, items) {
      const bad = items.filter(q => q.k === 'check' && !q.ok && q.tex.startsWith('\\Sigma'));
      return [{ k: 'table', cap: 'Реакции опор, Н',
        head: ['R<sub>Ax</sub>', 'R<sub>Ay</sub>', 'R<sub>A</sub>', 'R<sub>Bx</sub>', 'R<sub>By</sub>', 'R<sub>B</sub>'],
        cols: Array(6).fill(1 / 6),
        rows: [['RAx', 'RAy', 'RA', 'RBx', 'RBy', 'RB'].map(k => fmt(B[k]))] }, ...bad];
    }
    function summary(list) {
      const share = 0.72 / list.length;
      const data = [
        ['Диаметр d, мм', q => q.sec.d],
        ['Момент M<sub>x</sub>, Н·м', q => q.m.Mx / 1000],
        ['Момент M<sub>y</sub>, Н·м', q => q.m.My / 1000],
        ['Момент M, Н·м', q => q.m.M / 1000],
        ['Момент T, Н·м', q => q.T],
        ['W<sub>x</sub>, мм³', q => q.wx],
        ['W<sub>p</sub>, мм³', q => q.wp],
        ['σ<sub>−1</sub>, МПа', q => q.s1],
        ['K<sub>σD</sub>', q => q.sec.KsD, 3],
        ['σ<sub>и</sub>, МПа', q => q.sec.si],
        ['τ<sub>к</sub>, МПа', q => q.sec.tk],
        ['σ<sub>экв</sub>, МПа', q => q.sec.se],
        ['[σ<sub>и−1</sub>], МПа', q => q.sec.allow]
      ];
      return { k: 'table', cap: 'Проверка сечений валов редуктора на прочность',
        head: ['Вал и сечение', ...list.map(q => q.name)],
        cols: [0.28, ...list.map(() => share)],
        rows: [...data.map(([label, fn, sig]) => [label, ...list.map(q => fmt(fn(q), sig))]),
          ['Прочность', ...list.map(q => q.sec.ok ? 'Да' : 'Нет')]] };
    }

    return (heading, items) => {
      const no = heading.no, drum = R.task === 6 && no.startsWith('1.15.');
      if (drum && no === '1.15.3') return reactions(R.drum.B, items);
      if (drum && no === '1.15.4') return items;
      if (!items.some(q => q.lhs === factor)) return null;
      const fig = items.find(q => q.k === 'fig' && q.kind === 'beam');
      const i = drum ? 4 : Number(fig?.id.replace('shaft', ''));
      const beam = R.beams['shaft' + i], ch = drum ? R.drum.ch : R['ch' + i];
      const start = items.findIndex(q => q.lhs === '\\sigma_{-1}');
      const end = items.findLastIndex(q => q.lhs === '\\sigma_{экв}');
      const blocks = items.map((q, idx) => q.lhs === factor ? idx : -1).filter(j => j >= 0);
      if (!beam || !ch || blocks.length !== ch.secs.length || start < 0 || end < start) return null;
      const out = [], first = i === 1;
      if (!drum) {
        const before = items.slice(0, items.indexOf(fig));
        for (const q of before) {
          if (q.k === 'p' && /^Реакции опор в /.test(q.t)) continue;
          // Вторую плоскость рассчитываем тем же способом, обе приводим в таблице.
          if (q.lhs?.startsWith('R_{') && (!first || !['R_{Bx}', 'R_{Ax}'].includes(q.lhs))) continue;
          if (q.k === 'check' && q.tex.startsWith('\\Sigma')) {
            // Пример проверки равновесия для рассчитанной плоскости.
            // Невыполненные проверки выводит reactions() после таблицы.
            if (first && q.ok && q.tex.startsWith('\\Sigma F_{x}')) {
              out.push({ ...q, tex: q.tex.replace(/=0$/, '\\approx 0') });
            }
            continue;
          }
          if (q.k === 'check' && q.ok) continue;
          out.push(q.k === 'eq' ? short(q) : q);
        }
        if (first) out.push(para('В плоскости y реакции найдены из тех же условий равновесия.'));
        out.push(...reactions(beam.B, before));
        out.push(fig);
        for (const q of items.slice(items.indexOf(fig) + 1, start)) {
          if (q.k === 'eq') out.push(short(q));
        }
      }
      if (first) out.push(short(items[start]));
      const local = [];
      for (const [j, index] of blocks.entries()) {
        const sec = ch.secs[j];
        const group = items.slice(index, blocks[j + 1] ?? end + 1).filter(q => q.k === 'eq');
        const find = name => group.find(q => q.lhs === name);
        const point = beam.B.loads.find(l => l.id === sec.id);
        const m = beam.B.at(point ? point.x : sec.id === 'B' ? beam.B.l : 0);
        local.push({ name: roman[i] + '–' + sec.id, sec, m, T: beam.T, s1: ch.s1,
          wx: find('W_{x}').v, wp: find('W_{p}').v });
        const example = first && j === 0;
        const show = [];
        for (const q of group) {
          // Для разных способов задания паза оставляем по одному примеру.
          const special = [factor, 'd_{расч}', 'W_{x}', 'W_{p}'].includes(q.lhs);
          const key = q.lhs + ':' + q.f;
          const keep = example || special && !seen.has(key);
          seen.add(key);
          if (!keep) continue;
          const eq = short(q);
          if (eq.lhs === factor) eq.d = 'Коэффициент концентрации напряжений [[ch|табл. 8.5, 8.7, 8.8]].';
          if (eq.lhs === 'W_{x}') eq.d = 'Моменты сопротивления изгибу и кручению.';
          if (eq.lhs === 'M_{' + sec.id + '}') eq.d = 'Суммарный изгибающий момент.';
          show.push(eq);
        }
        if (show.length) out.push(items[index - 1], ...show);
      }
      if (drum) {
        out.push({ k: 'table', cap: 'Прочность вала барабана. Напряжения в МПа',
          cols: [0.10, 0.11, 0.16, 0.11, 0.13, 0.13, 0.13, 0.13],
          head: ['Сеч.', 'd, мм', 'M, Н·м', 'K<sub>σD</sub>', 'σ<sub>и</sub>', 'τ<sub>к</sub>', 'σ<sub>экв</sub>', '[σ<sub>и−1</sub>]'],
          rows: local.map(({ sec: s, m }) => [s.id, fmt(s.d), fmt(m.M / 1000), fmt(s.KsD, 3), fmt(s.si), fmt(s.tk), fmt(s.se), fmt(s.allow)]) });
      } else {
        sections.push(...local);
        if (i === N) out.push(summary(sections));
      }
      const last = items[end + 1]?.k === 'check' ? end + 2 : end + 1;
      for (const q of items.slice(start, last)) if (q.k === 'check' && !q.ok) out.push(q);
      // В задании 3 вслед за проверкой напряжений идёт расчёт жёсткости червяка.
      out.push(...items.slice(last));
      return out;
    };
  }
  root.REPORT_SHAFTS = { create };
})(typeof window !== 'undefined' ? window : globalThis);
