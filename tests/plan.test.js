'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { all, params, plan } = require('./cases');
const { load } = require('./load');

test('Обе вёрстки записки сохраняют расчёты, проверки, иллюстрации и спецификации', async () => {
  const { DOCX, REPORT, TASKS_CALC, DATA, F } = load();
  // Перехватываем данные перед преобразованием в MathML и упаковкой ZIP.
  // Настоящие таблицы, стили, переносы, номера и оглавление формирует DOCX.
  DOCX.Doc.prototype.htmlSegs = t => [{ t: String(t).replace(/<[^>]+>/g, '') }];
  DOCX.Doc.prototype.build = function () { return this.body.join(''); };
  for (const no of [4, 11, 24]) {
    const P = params(TASKS_CALC, no), R = TASKS_CALC['task' + P.task](P);
    const items = R.sections.flatMap(s => s.items).filter(it => !it.web);
    const png = Object.fromEntries(items.filter(it => it.k === 'fig').map(it => [it.id, { w: 600, h: 400, data: it.id }]));
    const make = async options => {
      const math = [];
      const xml = await REPORT.build({
        S: { P, R }, F, D: DATA, png, codeDefault: () => 'ОП', measure: t => t.length * 6,
        eqTex: it => [it.lhs, it.f, it.s, it.raw ?? it.v, it.u].join('='),
        omml: t => { math.push(t); return '<m:oMath/>'; }
      }, 'all', { explain: true, ...options });
      return { math: math.join(''), xml };
    };
    const compact = await make({}), full = await make({ compact: false });
    assert.equal(compact.math, full.math);
    assert.match(compact.xml, /w:pStyle w:val="Calculation"/);
    assert.doesNotMatch(full.xml, /w:pStyle w:val="Calculation"/);
    for (const { xml } of [compact, full]) {
      assert.match(xml, /TOC \\o "1-2"/);
      assert.match(xml, /Приложение А Спецификации/);
      assert.equal((xml.match(/Проверка: /g) || []).length, items.filter(it => it.k === 'check').length);
      assert.equal((xml.match(/<w:drawing>/g) || []).length, Object.keys(png).length);
      const numbers = Array.from(xml.matchAll(/<w:t xml:space="preserve">\((\d+)\)<\/w:t>/g), m => +m[1]);
      const count = items.filter(it => it.k === 'eq' && (it.f || it.s)).length;
      assert.deepEqual(numbers, Array.from({ length: count }, (_, i) => i + 1));
    }
  }
});

test('Каждый вариант попадает ровно в одну группу', () => {
  const full = plan([]).list;
  assert.equal(full.length, 30);
  assert.deepEqual(full.slice(0, 3), [21, 11, 1]);
  for (let n = 1; n <= all.length; n++) {
    const groups = Array.from({ length: n }, (_, i) => plan(['--shard=' + (i + 1) + '/' + n]).list);
    assert.ok(groups.every(g => g.length >= Math.floor(30 / n) && g.length <= Math.ceil(30 / n)));
    assert.deepEqual(groups.flat().sort((a,b) => a-b), all);
  }
  assert.deepEqual(plan(['4','14']).list, [4,14]);
  assert.deepEqual(plan(['--update']).list, full);
});

test('Некорректный выбор и частичное обновление эталона запрещены', () => {
  for (const args of [['--shard=0/6'], ['--shard=3/2'], ['--shard=1/31'], ['--shard=abc'],
    ['--shard=1/6', '1'], ['--shard=1/6', '--update'], ['4','--update'], ['0'], ['31'], ['--typo']]) {
    assert.throws(() => plan(args));
  }
});

test('Три задания по десять разных вариантов, включая 06-07…06-10', () => {
  const { TASKS_CALC } = load();
  for (const no of all) {
    const p = params(TASKS_CALC, no);
    assert.equal(p.task, [1,3,6][Math.floor((no - 1) / 10)]);
    assert.equal(p.v, (no - 1) % 10 + 1);
  }
});

test('Задание 3. Целые числа зубьев определяют скорости, моменты и нагрузки при обоих режимах уточнения КПД', () => {
  const { TASKS_CALC: TC } = load();
  for (let no = 11; no <= 20; no++) for (const etaRefine of [false, true]) {
    const P = params(TC, no);
    P.O.etaRefine = etaRefine;
    const R = TC.task3(P), { K, g, chn } = R;
    const near = (x, y) => assert.ok(Math.abs(x - y) < 1e-8, '№' + no + ', etaRefine=' + etaRefine + ', ' + x + ' ≠ ' + y);
    const nII = R.motor.n * g.z1 / g.z2, nIII = nII * chn.z1 / chn.z2;
    const TII = 9550 * P.Pout / (P.O.etaCh * P.O.etaB * nII);
    near(R.uc, nII / P.nout);
    near(R.kin0.nII, nII);
    near(K.nII, nII);
    near(K.TII, TII);
    near(R.Ft2, 2000 * TII / g.d2);
    near(chn.Ft, 2000 * TII / chn.dd1);
    near(K.nIII, nIII);
    near(K.wIII, Math.PI * nIII / 30);
    near(K.TIII, 9550 * P.Pout / nIII);
    near(R.nOut, nIII);
    near(R.clamp.T, 9550 * P.Pout / Math.min(P.nout, nIII));
    const equations = R.sections.flatMap(s => s.items).filter(x => x.k === 'eq');
    const value = lhs => equations.find(x => x.lhs === lhs).v;
    near(value('n_{II}'), nII);
    near(value('T_{II}'), TII);
    near(value('n_{вых.факт}'), nIII);
    near(value('T_{III.ф}'), K.TIII);
    if (no === 11) {
      assert.equal(R.uw, 31.5);
      assert.deepEqual([g.z1, g.z2, chn.z1, chn.z2], [1, 32, 25, 56]);
      assert.ok(R.keys.find(k => k.joint === 'wheel').s <= P.O.sCmCI);
      assert.ok(chn.p <= chn.pAllow);
    }
  }
});
