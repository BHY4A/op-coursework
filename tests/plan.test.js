'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { all, params, plan } = require('./cases');
const { load } = require('./load');

test('Одинаковые 14 пт для двух записок, отдельные формулы и нумерация после группировки', async () => {
  const { DOCX, REPORT, REPORT_SHORT, TASKS_CALC, DATA, F } = load();
  // Перехватываем данные перед преобразованием в MathML и упаковкой ZIP.
  // Настоящие таблицы, стили, переносы, номера и оглавление формирует DOCX.
  DOCX.Doc.prototype.htmlSegs = t => [{ t: String(t).replace(/<[^>]+>/g, '') }];
  DOCX.Doc.prototype.build = function (meta, sect) {
    assert.equal(this.hf.length, 1);
    assert.equal(this.hf[0].type, 'footer');
    assert.match(this.hf[0].inner, /w:jc w:val="center".*?w:sz w:val="24".*? PAGE /s);
    assert.match(this.sectPr(sect), /w:pgMar w:top="1134" w:right="850" w:bottom="1134" w:left="1701".*?<w:titlePg\/>/s);
    return this.styles() + this.body.join('');
  };
  for (const no of [4, 11, 24]) {
    const P = params(TASKS_CALC, no), R = TASKS_CALC['task' + P.task](P);
    const items = R.sections.flatMap(s => s.items).filter(it => !it.web);
    const png = Object.fromEntries(items.filter(it => it.k === 'fig').map(it => [it.id, { w: 600, h: 400, data: it.id }]));
    const make = async options => {
      const math = [];
      const xml = await REPORT.build({
        S: { P, R }, F, D: DATA, png, codeDefault: () => 'ОП', measure: t => t.length * 6,
        eqTex: it => [it.lhs, it.f, it.s, it.raw ?? it.v, it.u].filter(v => v != null && v !== '').join('='),
        omml: (t, inline, size) => { assert.equal(size, 28); math.push(t); return '<m:oMath/>'; }
      }, 'all', { explain: true, ...options });
      // Знак равенства при переносе повторяется в начале продолжения.
      const joined = math.map((s, i) => i && math[i - 1].endsWith('=') && s.startsWith('=') ? s.slice(1) : s).join('');
      return { math: joined, xml };
    };
    const compact = await make({}), full = await make({ compact: false });
    const brief = REPORT_SHORT.sections({ S: { P, R }, F, D: DATA }, R.sections).flatMap(s => s.items);
    assert.ok(compact.math.length < full.math.length);
    assert.match(compact.xml, /Грузоподъёмность и ресурс подшипников/);
    assert.equal((full.xml.match(/Проверка: /g) || []).length, items.filter(it => it.k === 'check').length);
    assert.match(compact.xml, /w:pStyle w:val="Calculation"/);
    assert.doesNotMatch(full.xml, /w:pStyle w:val="Calculation"/);
    for (const [result, list] of [[compact, brief], [full, items]]) {
      const { xml } = result;
      assert.match(xml, /<w:docDefaults>.*?<w:sz w:val="28"/);
      assert.match(xml, /w:styleId="Normal".*?w:line="360"/);
      assert.match(xml, /w:styleId="Normal".*?w:firstLine="709"/);
      assert.match(xml, /АННОТАЦИЯ.*? NUMPAGES .*?Содержание/s);
      assert.match(xml, /w:styleId="Calculation".*?<w:basedOn w:val="Normal"/);
      assert.doesNotMatch(xml, /undefined|NaN|Infinity|\{fig:/);
      assert.match(xml, /TOC \\o "1-2"/);
      assert.match(xml, /Приложение А<.*?\(обязательное\)<.*?>Спецификации</s);
      assert.equal((xml.match(/<w:drawing>/g) || []).length, Object.keys(png).length);
      const numbers = Array.from(xml.matchAll(/<w:t xml:space="preserve">\((\d+)\)<\/w:t>/g), m => +m[1]);
      const count = list.filter(it => it.k === 'eq' && (it.f || it.s)).length;
      assert.deepEqual(numbers, Array.from({ length: count }, (_, i) => i + 1));
      const tables = xml.match(/<w:tbl>[\s\S]*?<\/w:tbl>/g).filter(t => t.includes('<m:oMathPara>') && t.includes('<w:t '));
      assert.equal(tables.length, count);
      for (const table of tables) {
        assert.match(table, /w:top w:w="320"/);
        assert.match(table, /w:bottom w:w="320"/);
        assert.doesNotMatch(table, /w:before="320"/);
        assert.equal(table.match(/<w:tc>/g).length, 2);
        assert.match(table, /<w:cantSplit\/>/);
        assert.match(table, /<w:jc w:val="right"\/>/);
        assert.equal(table.match(/<w:t /g).length, 1, 'рядом с формулой только номер');
      }
      const paragraphs = xml.match(/<w:p>[\s\S]*?<\/w:p>/g);
      const display = paragraphs.filter(p => p.includes('<m:oMathPara>'));
      assert.ok(display.length >= count);
      for (const p of display) {
        assert.match(p, /<m:jc m:val="center"\/>/);
        assert.doesNotMatch(p, /<w:t /);
      }
      const where = paragraphs.filter(p => p.includes('>где<'));
      assert.ok(where.length > 0);
      for (const p of paragraphs.filter(p => p.includes('<m:oMath/>') && !p.includes('<m:oMathPara>'))) {
        assert.equal(p.match(/<m:oMath\/>/g).length, 1, 'каждое новое обозначение на своей строке');
      }
    }
    const plain = await make({ eqNum: false, explain: false, where: false, line1: true, frame: true });
    assert.match(plain.xml, />где</);
    assert.match(plain.xml, />\(1\)<\/w:t>/);
    assert.match(plain.xml, /<m:oMathPara>/);
  }
});

test('Краткая записка сохраняет валы, опасные сечения, расчётные схемы и результаты 30 вариантов', () => {
  const { REPORT_SHORT, TASKS_CALC, DATA, F } = load();
  for (const no of all) {
    const P = params(TASKS_CALC, no), R = TASKS_CALC['task' + P.task](P);
    const initial = JSON.stringify(R.sections);
    const detail = R.sections.flatMap(s => s.items).filter(it => !it.web);
    const brief = REPORT_SHORT.sections({ S: { P, R }, F, D: DATA }, R.sections).flatMap(s => s.items);
    assert.ok(initial === JSON.stringify(R.sections), 'экспорт не меняет расчёт');
    const figures = list => Array.from(list.filter(it => it.k === 'fig'), it => it.id);
    assert.deepEqual(figures(brief), figures(detail));
    const tables = brief.filter(it => it.k === 'table');
    for (const t of tables) {
      assert.ok(t.rows.every(row => row.length === t.head.length && row.every(v => v != null)), t.cap);
      if (t.cols) assert.ok(t.cols.length === t.head.length && Math.abs(t.cols.reduce((a,b) => a+b, 0) - 1) < 0.001, t.cap);
    }
    const secs = tables.find(t => t.cap.startsWith('Проверка сечений'));
    assert.equal(secs.head.length - 1, [R.ch1,R.ch2,R.ch3].filter(Boolean).reduce((n,c) => n+c.secs.length, 0));
    const supports = tables.find(t => t.cap.startsWith('Грузоподъёмность и ресурс'));
    assert.equal(supports.rows.length, P.task === 1 ? 3 : P.task === 3 ? 2 : 4);
    for (const [i, br] of [R.BR1, R.BR2, R.BR3, R.drum?.BR].entries()) {
      if (br) assert.ok(supports.rows[i].map(String).includes(String(br.b.id)), br.b.id);
    }
    for (const lhs of ['t_{\\Sigma}', '\\eta_{общ}', '\\sigma_{экв}', 'T_{расч}', '\\sigma_{изг}',
      ...(P.task === 3 ? ['\\tau_{III}', 't_{м}', 'f'] : []), ...(P.task !== 1 ? ['L_{p}', 'a^{*}'] : [])]) {
      assert.ok(brief.some(it => it.lhs === lhs), no + ' ' + lhs);
    }
    for (const it of detail.filter(it => it.k === 'check' && !it.ok)) {
      assert.ok(brief.some(t => t.tex === it.tex), no + ' ' + it.tex);
    }
  }
});

test('Уравнения переносятся по внешнему равенству, обозначения идут в порядке появления', () => {
  const { REPORT } = load();
  const parts = REPORT.fitMath('x=\\frac{a=b}{c}=1234=6', { measure: s => s.length }, 28, 17);
  assert.deepEqual(Array.from(parts, p => p.t), ['x=\\frac{a=b}{c}=', '=1234=6']);
  const t = 'L\\cdot 365\\cdot K_{г}\\cdot 24\\cdot K_{сут}';
  assert.deepEqual(Array.from(REPORT.symsIn(t, 't_{\\Sigma}')), ['L', '365', 'K_{г}', '24', 'K_{сут}']);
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
    const etaNotes = R.sections.flatMap(s => s.items).filter(it =>
      it.k === 'p' && /^(Уточнённый КПД отличается|Так как уточнённый КПД)/.test(it.t));
    assert.equal(etaNotes.length, 1);
    assert.equal(etaNotes[0].t.includes('силы пересчитаны'), R.ck.dEta > 5 && etaRefine);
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
