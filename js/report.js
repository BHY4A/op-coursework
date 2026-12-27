/* report.js — пояснительная записка курсового проекта (.docx) по требованиям КНИТУ 2023 / ГОСТ 2.105, 2.106, 7.32, 2.304 */
(function (root) {
  'use strict';
  const LOGO = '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';
  const D = () => root.DATA, M = () => root.MECH;
  const PARTS = { kin: 'Исходные данные и кинематический расчёт', mat: 'Материалы и допускаемые напряжения', gear: 'Расчёт передач', shaft: 'Валы, колёса, корпус, компоновка', check: 'Проверочные расчёты', other: 'Посадки, смазка, муфта' };

  /* ---------- обозначения в тексте (ГОСТ 2.304: латинские переменные — курсивом, индексы и кириллица — прямо) ---------- */
  function symHtml(t) {
    return String(t).replace(/(^|[^A-Za-zА-Яа-яЁё0-9<>\/])([A-Za-z])(?=<sub>|<sup>)/g, '$1<i>$2</i>');
  }
  const lc = t => { t = String(t); return /^[А-ЯЁ][а-яё]/.test(t) ? t.charAt(0).toLowerCase() + t.slice(1) : t; };
  const plain = s => String(s).replace(/<[^>]+>/g, '');

  /* ---------- перенос длинных формул (по знаку «=» с повторением) ---------- */
  function splitTop(t, ch) {
    const out = []; let depth = 0, cur = '';
    for (let i = 0; i < t.length; i++) {
      const c = t[i];
      if (c === '{') depth++; else if (c === '}') depth--;
      if (c === ch && depth === 0 && t[i - 1] !== '\\') { out.push(cur); cur = ''; } else cur += c;
    }
    out.push(cur); return out;
  }
  function fitMath(tex, ctx, size = 28, limit = 490) {
    const W = x => ctx.measure(x) * size / 28;
    if (W(tex) <= limit) return [{ t: tex, size }];
    const parts = splitTop(tex, '=');
    // Не оставляем слева один символ «x =». Ищем разрез цепочки
    // равенств с наименьшей шириной самой длинной строки.
    let lines = [tex], width = W(tex);
    for (let k = 2; k < parts.length; k++) {
      const pair = [parts.slice(0, k).join('=') + '=', '=' + parts.slice(k).join('=')];
      const w = Math.max(...pair.map(W));
      if (w < width) { lines = pair; width = w; }
    }
    // Если две строки не вместили всю подстановку, переносим результат
    // ещё раз. Не уменьшаем шрифт формулы. После ≥ и ≤ первый знак
    // равенства уже отделяет подстановку от буквенного выражения.
    if (width > limit && parts.length > 1) {
      const start = /\\(?:ge|le|approx)\b|[≥≤<>]/.test(parts[0]) ? 1 : 2;
      if (parts.length > start) {
        lines = [parts.slice(0, start).join('=') + '='];
        for (let i = start; i < parts.length; i++) {
          const row = '=' + parts[i] + (i + 1 < parts.length ? '=' : '');
          const both = lines[lines.length - 1] + row.slice(1);
          if (W(both) <= limit) lines[lines.length - 1] = both;
          else lines.push(row);
        }
      }
    }
    return lines.map(t => ({ t, size }));
  }

  /* ---------- «где …»: пояснения новых обозначений под формулой ---------- */
  const ONE = ['L', 'q', 'm', 'K', 't', 'h', 'b', 'V', 'X', 'Y', 'e', 'E', 'x'];
  function symsIn(f, lhs = '') {
    const SYM = M().SYM, out = [];
    for (const k of Object.keys(SYM)) {
      if (k === lhs) continue;
      let idx = -1;
      if (/^\d+$/.test(k)) {
        // Коэффициенты срока службы и перевода единиц, но не части индексов и чисел.
        if (k === '9550' ? !lhs.startsWith('T_') : lhs !== 't_{\\Sigma}') continue;
        const m = new RegExp('(^|\\s)' + k + '(?=\\\\cdot)').exec(f);
        if (m) out.push({ k, idx: m.index + m[1].length });
        continue;
      }
      if (ONE.includes(k)) { const re = new RegExp('(^|[^A-Za-z\\\\{_])' + k + '(?![A-Za-z_{])'); const m = re.exec(f); if (m) idx = m.index + m[1].length; }
      else { idx = f.indexOf(k); if (idx >= 0 && /^[A-Za-z]$/.test(k.charAt(0)) && idx > 0 && /[A-Za-z\\]/.test(f.charAt(idx - 1))) idx = -1; if (idx >= 0) { const nx = f.charAt(idx + k.length); if (/[A-Za-z]/.test(nx) && !/\}$/.test(k)) idx = -1; } }
      if (idx >= 0) out.push({ k, idx });
    }
    // убрать символы, являющиеся частью более длинных найденных (например, t в t_{1})
    const res = out.filter(a => !out.some(b => b !== a && b.k.length > a.k.length && b.idx <= a.idx && a.idx < b.idx + b.k.length));
    return res.sort((a, b) => a.idx - b.idx).map(x => x.k);
  }

  /* ---------- титульный лист, задание, лист нормоконтролёра ---------- */
  /* ---------- основное содержание ---------- */
  /* ссылки на источники [[key|место]], идущие подряд через запятую, — одной группой.
     T.refs: 'full' — [1, с. 5]; 'num' — [1, 2]; 'none' — без ссылок (список источников всё равно собирается) */
  const REF_GRP = /(\s*)(\[\[\w+\|[^\]]*\]\](?:,\s*\[\[\w+\|[^\]]*\]\])*)/g, REF_ONE = /\[\[(\w+)\|([^\]]*)\]\]/g;
  // краткие пометки расчётных модулей: «табл. 8.7 [Ч]» → «табл. 8.7 [2]», «[Ч], с. 141» → «[2, с. 141]»
  const SHORT = { 'Ч': 'ch', 'М': 'met' };
  function refsText(s, mode, refNo) {
    s = s.replace(/\[([ЧМ])\],?\s+(с\.\s*[\d–-]+)/g, (m, k, w) => `[[${SHORT[k]}|${w}]]`)
      .replace(/\[([ЧМ])(?:,\s*([^\]]+))?\]/g, (m, k, w = '') => `[[${SHORT[k]}|${w}]]`);
    const out = s.replace(REF_GRP, (m, sp, grp, at, all) => {
      const list = [...grp.matchAll(REF_ONE)].map(x => ({ n: refNo(x[1]), w: x[2] }));
      if (mode === 'num') return sp + '[' + [...new Set(list.map(x => x.n))].join(', ') + ']';
      if (mode !== 'none') return sp + list.map(x => x.w ? `[${x.n}, ${x.w}]` : `[${x.n}]`).join(', ');
      if (list.every(x => !x.w)) return '';
      // без ссылок: «по [[ch|табл. 9.21]]» → «по табл. 9.21», иначе ссылка просто убирается
      return /(^|[\s(])(по|в|из|согласно|см\.)$/i.test(all.slice(0, at)) ? sp + list.map(x => x.w).join(', ') : '';
    });
    return mode === 'none' && out !== s ? out.replace(/\s*[—–]\s*(?=\))/g, '').replace(/\(\s*\)/g, '').replace(/ +([,.;:)])/g, '$1') : out;
  }
  /* номер формулы, таблицы, рисунка: сквозной (5) или в пределах раздела (1.5) */
  const numFmt = (T, sec, n) => T.numSec && sec ? sec + '.' + n : String(n);
  function Ctx(ctx, T) {
    const st = { eq: 0, tab: 0, fig: 0, sec: '', refs: [], explained: new Set(), figNums: {}, figRef: new Set() };
    st.refNo = k => { let i = st.refs.indexOf(k); if (i < 0) { st.refs.push(k); i = st.refs.length - 1; } return i + 1; };
    st.num = n => numFmt(T, st.sec, n);
    st.text = (t, sec) => {
      let s = refsText(String(t), T.refs || 'num', st.refNo);
      s = s.replace(/\{fig:(\w+)\}/g, (m, id) => { st.figRef.add(id); return st.figNums[id] || '?'; });
      return symHtml(s);
    };
    return st;
  }
  function addItems(doc, items, ctx, T, st) {
    const f = ctx.F, readable = T.readable !== false;
    for (let ii = 0; ii < items.length; ii++) {
      const it = items[ii];
      if (it.web) continue;
      const next = items[ii + 1];
      switch (it.k) {
        case 'h': {
          const style = it.lvl === 1 ? 'Heading1' : it.lvl === 3 ? 'Heading3' : 'Heading2';
          const top = String(it.no).split('.')[0];
          if (top !== st.sec) { st.sec = top; if (T.numSec) st.eq = st.tab = 0; }
          doc.p(it.no + ' ' + it.t, { style, toc: st.firstHeading, spacing: ii && items[ii - 1].k === 'h' ? { before: 0 } : undefined });
          st.firstHeading = null;
          break;
        }
        case 'p': {
          const t = st.text(it.t);
          const kn = readable && next && (next.k === 'eq' || next.k === 'list' || next.k === 'table' || next.k === 'fig') && /:\s*$/.test(plain(t));
          const toTable = next && next.k === 'table';
          const ref = toTable ? ' (см. таблицу ' + st.num(st.tab + 1) + ').' : '';
          doc.html(toTable ? t.replace(/[.:]\s*$/, '') + ref : t, { keepNext: kn || toTable });
          if (toTable) st.tableRef = next;
          break;
        }
        case 'list':
          it.lines.forEach((l, k) => doc.html('– ' + st.text(String(l).replace(/[;.]\s*$/, '')) + (k === it.lines.length - 1 ? '.' : ';'), { keepNext: readable && k < it.lines.length - 1 && it.lines.length <= 8 }));
          break;
        case 'note': break;
        case 'tex':
          if (T.explain && it.d) lead(doc, st.text(it.d));
          display(doc, ctx, it.t);
          break;
        case 'eq': emitEq(doc, it, ctx, T, st, next); break;
        case 'check': {
          const t = it.t ? lc(st.text(it.t)).replace(/\.?\s*$/, '.') : (it.ok ? 'условие выполняется.' : 'условие не выполняется.');
          // Для успешной проверки уже достаточно неравенства с фактическим и предельным значениями.
          const brief = doc.opt.compact && it.ok && !it.keepText;
          display(doc, ctx, it.tex, '', !brief);
          if (brief) break;
          doc.html('Проверка: ' + t, { style: doc.opt.compact ? 'Calculation' : undefined, keepLines: true });
          break;
        }
        case 'table': {
          st.tab++;
          if (st.tableRef !== it) {
            const subject = plain(it.cap).split(/[.,]/)[0];
            const action = /^Проверка/.test(subject) ? 'Результаты проверки приведены' :
              /^Реакции/.test(subject) ? 'Реакции обеих опор приведены' :
              /^Нагрузки/.test(subject) ? 'Нагрузки на опоры сведены' : 'Результаты расчёта приведены';
            doc.p(action + ' в таблице ' + st.num(st.tab) + '.', { keepNext: true });
          }
          doc.p('Таблица ' + st.num(st.tab) + ' – ' + plain(it.cap).replace(/\.$/, ''), { style: 'TableCaption' });
          const n = it.head.length, W = doc.textW();
          const first = Math.round(W * (n === 3 ? 0.46 : n > 3 ? 0.34 : 0.5));
          const parts = it.cols || (n === 3 && it.head[1] === 'Описание' ? [0.21, 0.61, 0.18] : null);
          const cols = parts ? parts.map(c => Math.floor(W * c)) : n === 1 ? [W] : [first].concat(new Array(n - 1).fill(Math.floor((W - first) / (n - 1))));
          doc.table(it.head.map(h => symHtml(String(h))), it.rows.map(r => r.map(c => c && c.math ? { omml: ctx.omml(c.math, true, doc.opt.calcSize) } : st.text(c))), { cols, align: it.align, keepTogether: it.rows.length <= 15 });
          break;
        }
        case 'fig': {
          const img = ctx.png[it.id];
          if (!img) break;
          const n = st.figNums[it.id];
          if (!st.figRef.has(it.id)) doc.html(`${figLead(it)} представлена на рисунке ${n}.`.replace('представлена на рисунке', it.kind === 'beam' ? 'приведены на рисунке' : 'представлена на рисунке'), { keepNext: true });
          const wmax = doc.textW() / 566.929, hmax = it.kind === 'layout' ? 16 : 13;
          let w = wmax, h = w * img.h / img.w; if (h > hmax) { h = hmax; w = h * img.w / img.h; }
          if (it.kind === 'load') { w = Math.min(w, 12); h = w * img.h / img.w; }
          doc.image(img.data, 'png', w, h);
          doc.p('Рис. ' + n + ' ' + plain(it.title).replace(/\.$/, ''), { style: 'Caption' });
          break;
        }
      }
    }
  }
  function figLead(it) {
    switch (it.kind) {
      case 'beam': return 'Расчётная схема вала и эпюры изгибающих и крутящего моментов';
      case 'layout': return 'Эскизная компоновка редуктора';
      case 'scheme': return 'Кинематическая схема привода';
      case 'load': return 'График нагрузки';
    }
    return it.title;
  }
  function lead(doc, text) {
    doc.html(text, { style: doc.opt.compact ? 'Calculation' : undefined, indent: 0, align: 'left', keepNext: true, keepLines: true,
      spacing: { before: 0, after: 0 } });
  }
  function display(doc, ctx, tex, num = '', keepNext = false) {
    // KaTeX измеряет в CSS-пикселях, Word хранит 15 твипов на пиксель.
    const width = (doc.textW() - 2 * doc.numberWidth(num)) / 15;
    const lines = fitMath(tex, ctx, doc.opt.calcSize, width * 0.96);
    doc.equation(lines.map(l => ctx.omml(l.t, false, l.size)), num, keepNext);
  }
  function emitEq(doc, it, ctx, T, st, next) {
    const caption = T.explain !== false && it.d ? st.text(it.d) : '';
    if (caption) lead(doc, caption);
    if (!it.f && !it.s) {
      // Справочное значение не получает номер расчётной формулы.
      if (!caption) lead(doc, 'Принятое значение.');
      display(doc, ctx, ctx.eqTex(it));
      st.explained.add(it.lhs);
      return;
    }
    const syms = T.where !== false ? symsIn(it.f || '', it.lhs).filter(k => !st.explained.has(k)) : [];
    // Вначале записываем зависимость, поясняем новые обозначения,
    // затем показываем численную подстановку.
    const separate = it.f && it.s && syms.length > 0;
    const symbolic = separate ? it.lhs + (it.cmp || '=') + ' ' + it.f : ctx.eqTex(it) + (it.bound || '');
    const consecutive = next && !next.web && next.k === 'eq' && (!next.d || T.explain === false);
    const end = consecutive ? ',' : '.';
    st.eq++;
    display(doc, ctx, symbolic + (syms.length ? ',' : end), T.eqNum === false ? '' : st.num(st.eq), syms.length > 0);
    syms.forEach((k, i) => {
      st.explained.add(k);
      const [name, unit] = M().SYM[k], last = i === syms.length - 1;
      const term = ctx.omml(k, true, doc.opt.calcSize);
      const tail = ' – ' + name + (unit ? ', ' + unit : '') + (last ? '.' : ';');
      const tab = 600;
      const pre = i === 0 ? doc.runs([{ t: 'где' }, { tab: true }]) : '';
      doc.p({ xml: pre + term + doc.runs(tail) }, {
        style: 'Where', keepLines: true, keepNext: !last || separate,
        tabs: [{ pos: tab }], left: tab, indent: i === 0 ? -tab : 0
      });
    });
    if (separate) display(doc, ctx, ctx.eqTex({ ...it, f: '' }) + (it.bound || '') + end);
    for (const lhs of splitTop(it.lhs, '=')) st.explained.add(lhs.trim());
  }

  function intro(doc, ctx, st) {
    const P = ctx.S.P, task = ctx.D.TASKS[P.task];
    const t = s => doc.html(st.text(s));
    t('Механические приводы с редукторами являются наиболее распространённым видом приводов технологического и транспортного оборудования. От правильного выбора двигателя, передаточных отношений, материалов и размеров деталей зависят надёжность, долговечность, масса и стоимость машины.');
    t(`Цель курсового проекта — спроектировать ${lc(task.title)}: выбрать электродвигатель, рассчитать передачи, валы, подшипниковые узлы и соединения, разработать конструкцию редуктора и выполнить комплект конструкторской документации.`);
    t('Задачи проекта:');
    const tasks = ['выполнить кинематический и силовой расчёт привода, выбрать электродвигатель', P.task === 3 ? 'рассчитать червячную передачу и открытую цепную передачу, выполнить тепловой расчёт редуктора' : P.task === 6 ? 'рассчитать быстроходную и тихоходную цилиндрические передачи и открытую цепную передачу' : 'рассчитать коническую и цилиндрическую ступени редуктора',
      'определить размеры валов, колёс и корпуса, выполнить эскизную компоновку', 'проверить прочность валов, подобрать и проверить шпонки и подшипники качения', 'назначить посадки и способ смазки, подобрать муфту'];
    if (P.task === 6) tasks.splice(4, 0, 'рассчитать вал конвейера с барабаном');
    tasks.forEach((x, k) => doc.p('– ' + x + (k === tasks.length - 1 ? '.' : ';')));
    t('Расчёты выполнены по методическим указаниям кафедры [[met|с. 3]] и учебному пособию [[ch|с. 3]]; электродвигатель выбран по каталогу [[air|с. 5]], муфта — по стандарту [[gost21424|табл. 1]].');
  }
  function conclusion(doc, ctx, st) {
    const R = ctx.S.R, P = ctx.S.P, task = ctx.D.TASKS[P.task];
    const nOut = R.nOut;
    const uDrive = R.motor.n / nOut;
    const result = 'Спроектирован ' + lc(task.title) + '. На выходном валу при заданной мощности ' +
      ctx.F.fnum(P.Pout, 0) + ' кВт и требуемой частоте вращения ' + ctx.F.fnum(P.nout, 0) +
      ' мин<sup>−1</sup> получено ' + ctx.F.fnum(nOut) + ' мин<sup>−1</sup>. Фактическое передаточное число привода составляет ' +
      ctx.F.fnum(uDrive) + '.';
    doc.html(st.text(result + (doc.opt.compact ? '' : ' Основные результаты:')), { keepNext: true });
    if (doc.opt.compact) {
      const fmt = ctx.F.fnum;
      doc.p(`Для привода выбран электродвигатель ${R.motor.type} мощностью ${fmt(R.motor.P)} кВт с частотой вращения ${R.motor.n} мин⁻¹.`);
      if (P.task === 1) {
        doc.p(`Внешний окружной модуль конической передачи составляет ${fmt(R.gC.mte)} мм. Для цилиндрической ступени приняты модуль ${fmt(R.gT.m)} мм и межосевое расстояние ${fmt(R.gT.aw)} мм.`);
      } else {
        const reducer = P.task === 3
          ? `Для червячной пары приняты модуль ${fmt(R.g.m)} мм и межосевое расстояние ${fmt(R.g.aw)} мм.`
          : `Межосевые расстояния быстроходной и тихоходной ступеней составляют ${fmt(R.gB.aw)} и ${fmt(R.gT.aw)} мм соответственно.`;
        doc.p(reducer + ` От редуктора к рабочему органу вращение передаётся роликовой цепью ${R.chn.code}. Число зубьев ведущей звёздочки — ${R.chn.z1}, ведомой — ${R.chn.z2}.`);
      }
      if (R.cp?.code) doc.p('Валы двигателя и редуктора соединяет ' + lc(R.cp.code) + '.');
    } else (R.summary || []).forEach(([k, v], i, a) => doc.html('– ' + lc(k) + ' — ' + symHtml(v) + (i === a.length - 1 ? '.' : ';'), {}));
    let bad = 0; for (const s of R.sections) for (const it of s.items) if (it.k === 'check' && !it.ok) bad++;
    doc.html(bad ? `Часть проверочных условий (${bad}) не выполняется — требуется корректировка размеров по замечаниям в соответствующих разделах.` : 'Все проверочные расчёты (контактная и изгибная выносливость передач, прочность валов, смятие шпонок, долговечность подшипников) выполняются, следовательно, принятые размеры и материалы обеспечивают работоспособность привода в течение заданного срока службы.');
  }
  function refsList(doc, ctx, st) {
    const REFS = ctx.D.REFS;
    st.refs.forEach((k, i) => doc.p((i + 1) + '. ' + (REFS[k] || k), doc.opt.compact ? { keepLines: true } : {}));
  }
  function listingAppendix(doc, ctx, T, letter) {
    const files = ctx.kompasFiles().filter(f => /\.py$/.test(f.path));
    if (!files.length) return false;
    doc.p(`Приложение ${letter}`, { style: 'StructHead', toc: 'Приложение ' + letter, spacing: { after: 0 } });
    doc.p('(справочное)', { align: 'center', indent: 0 });
    doc.p('Макросы построения моделей и чертежей в КОМПАС-3D', { align: 'center', indent: 0, spacing: { after: 240 } }, { b: true });
    files.forEach((fl, i) => {
      doc.p(`Листинг ${letter}.${i + 1} – ${fl.path}`, { style: 'TableCaption' });
      fl.gen().split('\n').forEach(l => doc.p(l.replace(/\t/g, '    ') || ' ', { style: 'Code' }));
    });
    return true;
  }

  async function build(ctx, part, T) {
    const compact = part === 'all' && T.compact !== false;
    T = { frame: true, eqNum: false, ...T };
    const doc = new DOCX.Doc({ compact, line: T.line1 ? 240 : 360, codePlain: !!T.codePlain, headLine: T.headLine || 'single' });
    const R = ctx.S.R, P = ctx.S.P;
    const st = Ctx(ctx, T);
    const secs = compact ? root.REPORT_SHORT.sections(ctx, R.sections) : part === 'all' ? R.sections : R.sections.filter(s => s.tab === part);
    let n = 0, sec = '';
    for (const s of secs) for (const it of s.items) {
      if (it.k === 'h') { const top = String(it.no).split('.')[0]; if (top !== sec) { sec = top; if (T.numSec) n = 0; } }
      else if (it.k === 'fig' && ctx.png[it.id]) st.figNums[it.id] = numFmt(T, sec, ++n);
    }
    const code = (T.code || ctx.codeDefault()) + '.00.00.00 ПЗ';
    const all = part === 'all';
    const specs = all && T.specs !== false && root.KOMPAS ? root.KOMPAS.specs(R, P, T) : [];
    const si = root.KOMPAS && root.KOMPAS.stampInfo ? root.KOMPAS.stampInfo(T) : {};
    const stamp = { code, dev: T.student || '', chk: T.teacher || '', norm: T.normo || '',
      org: si.org || ('КНИТУ' + (T.group ? ' ' + T.group : '')), tc: si.tcontr, appr: si.utv,
      lit: si.lit, date: si.dateDev, total: specs.length ? 'PAGEREF PZEnd' : 'NUMPAGES' };
    const header = T.frame ? doc.addHF('header', doc.frameHeader()) : null;
    const end = '<w:p><w:pPr><w:spacing w:after="0" w:line="20" w:lineRule="exact"/></w:pPr></w:p>';
    const footer = inner => doc.addHF('footer', inner + end);
    const margins = T.frame ? { left: 25, right: 10, top: 14, bottom: 26 } : doc.opt.margins;
    let section, continuation;
    // У каждой части собственный первый лист (форма 2). Остальные
    // листы ПЗ используют общую форму 2а с тем же обозначением.
    function start(name, spec) {
      if (section) doc.sectionBreak(section);
      doc.opt.margins = spec ? { left: 20, right: 5, top: 5, bottom: 20 } : margins;
      if (!T.frame) {
        const plain = doc.footerNum(spec ? name + '   ' + spec.code + '   ' : '');
        section = { ftr: { def: doc.addHF('footer', plain) }, headerMm: 0, footerMm: spec ? 5 : 10, restart: !!spec };
        return;
      }
      const data = spec ? { ...stamp, name, code: spec.code, total: 'SECTIONPAGES' } : { ...stamp, name };
      if (!spec && !continuation) continuation = footer(doc.stamp2a(data));
      section = { hdr: { def: header, first: header }, titlePg: true, restart: !!spec,
        ftr: { def: spec ? footer(doc.stamp2a(data)) : continuation, first: footer(doc.stamp2(data)) },
        headerMm: 0, footerMm: 5 - 20 / 56.6929 };
    }
    if (all) {
      const front = root.REPORT_FRONT;
      front.cover(doc, ctx, T, st, LOGO);
      doc.nextPage = true;
      front.assignment(doc, ctx, T);
      doc.nextPage = true;
      front.normcontrol(doc, ctx, T);
      doc.sectionBreak({ margins: doc.opt.margins });
      start('Содержание');
      doc.p('Содержание', { style: 'TocHead' });
      const toc = ['Введение', 'Расчётная часть', 'Заключение', 'Список литературы'];
      if (T.listings) toc.push('Приложение А');
      doc.toc(toc.map(t => ({ t, lvl: 1 })));
      start('Введение');
      doc.p('Введение', { style: 'StructHead', toc: 'Введение' });
      intro(doc, ctx, st);
      start('Расчётная часть');
      st.firstHeading = 'Расчётная часть';
    } else {
      start(PARTS[part] || 'Расчётная часть');
      doc.p(PARTS[part] || '', { style: 'TocHead' });
    }
    for (const s of secs) addItems(doc, s.items, ctx, T, st);
    if (all) {
      start('Заключение');
      doc.p('Заключение', { style: 'StructHead', toc: 'Заключение' });
      conclusion(doc, ctx, st);
      if (T.listings) doc.p('Макросы построения моделей и чертежей приведены в приложении А.');
      start('Список литературы');
      doc.p('Список литературы', { style: 'StructHead', toc: 'Список литературы' });
      refsList(doc, ctx, st);
      if (T.listings) {
        start('Приложение А');
        listingAppendix(doc, ctx, T, 'А');
      }
      // Спецификации — самостоятельные документы с собственной
      // нумерацией листов. Счётчик листов ПЗ заканчивается перед ними.
      if (specs.length) doc.raw('<w:bookmarkStart w:id="0" w:name="PZEnd"/><w:bookmarkEnd w:id="0"/>');
      for (const spec of specs) {
        start(spec.file === 'spec_privod.cdw' ? 'Привод' : spec.name, spec);
        root.REPORT_SPEC.append(doc, spec);
      }
      // Иначе Word добавит после таблицы обычный абзац на новом листе.
      if (specs.length) doc.raw(end);
    } else if (st.refs.length) {
      doc.p('Источники, на которые есть ссылки в разделе', { style: 'Heading2' });
      refsList(doc, ctx, st);
    }
    return doc.build({ title: 'Пояснительная записка ' + code, author: T.student || '', updateFields: all }, section);
  }
  root.REPORT = { build, symsIn, fitMath };
})(typeof window !== 'undefined' ? window : globalThis);
