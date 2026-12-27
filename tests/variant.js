/* tests/variant.js — проверка одного варианта (запускается из run.js в отдельном процессе).
   Выводит JSON: листы, размеры на листах (для сравнения со снимком), замечания линтера, нарушения инвариантов. */
'use strict';
const { load } = require('./load');
const { params } = require('./cases');
const { checkGuide } = require('./guide');

const no = +process.argv[2];
// необязательный третий аргумент — сочетание настроек: {"O": {расчётные настройки}, "T": {настройки чертежей}}
const OPT = process.argv[3] ? JSON.parse(process.argv[3]) : {};
const ctx = load();
const out = { no, sheets: {}, specs: 0, fails: [], ms: 0 };
const fail = m => out.fails.push(m);
const t0 = Date.now();
try {
  const TC = ctx.TASKS_CALC, P = params(TC, no);
  Object.assign(P.O, OPT.O || {});
  const R = TC['task' + P.task](P);
  out.task = P.task;
  const K = ctx.KOMPAS, T = Object.assign({ student: 'Тест', group: '741-15' }, OPT.T || {});
  const model = ctx.DRWASM.asmData(R, P, T);
  const layout = ctx.DRWASM.reportLayout(R, P, T);
  if (!layout.includes('<path') || /NaN|Infinity/.test(layout)) fail('не построена компоновка для записки');
  const frame = ctx.DRWFRAME.frameLayout(R, P, T);
  if (Math.abs(frame.raise + frame.tm + frame.Hm - frame.tr - frame.Hin) > 0.01) fail('оси двигателя и редуктора не совпадают по высоте');
  // Check for a gap under each flange bolt head and washer on a horizontal split.
  if (P.task === 3 || P.task === 6) {
    const housing = ctx.M3D.housing3d(R, P, T);
    for (const item of housing.extra.filter(it => /^(bolt_M|washer_)/.test(it.file))) {
      const part = housing.parts.find(p => p.file === item.file);
      const head = part.kind === 'bolt';
      const radius = (head ? part.geom.s : part.geom.D) / 2 - 0.2;
      const ops = head ? housing.coverOps : housing.baseOps;
      const [x, y, z] = item.pos;
      for (let j = 0; j < 24; j++) {
        const angle = j * Math.PI / 12;
        const point = [x + radius * Math.cos(angle), y + radius * Math.sin(angle), z + (head ? -0.1 : 0.1)];
        if (!ctx.M3D.inOps(ops, point)) {
          fail('Нет опоры под ' + item.file + ' у ' + item.pos.join(', '));
          break;
        }
      }
    }
  }
  if (P.task === 3) {
    const [worm, wheel] = model.shafts;
    const dot = worm.ax.reduce((sum, x, i) => sum + x * wheel.ax[i], 0);
    if (Math.abs(dot) > 1e-6 || Math.abs(wheel.pos[2] - worm.pos[2] - R.g.aw) > 0.01) fail('оси червяка и колеса должны скрещиваться под 90° на расстоянии aw');
  }
  if (P.task === 6) {
    for (const result of [R, R.pre].filter(Boolean)) {
      const a = ctx.DRWASM.asmData(result, P, T);
      const [input, intermediate, output] = a.shafts;
      const inputEnd = input.pos[0] + input.segs.at(-1).x1;
      const sprocket = a.sprockets[0];
      const wheel = a.wheels.find(w => /z4/.test(w.pd.id));
      const pinion = intermediate.segs.find(s => s.gear);
      const pinionX = intermediate.pos[0] + (pinion.x0 + pinion.x1) / 2;
      if (!(inputEnd > result.L.W && sprocket.pos[0] < 0 && output.pos[0] < sprocket.pos[0])) fail('валы I и III должны выходить с противоположных сторон');
      if (!wheel || Math.abs(wheel.pos[0] - pinionX) > 0.2) fail('венцы z3 и z4 смещены по оси');
      const sketch = ctx.DRWSKETCH.layout(result);
      if (!sketch.ends.some(e => e.out && e.shaft === 2 && e.dir < 0)) fail('выход вала III на эскизе направлен к двигателю');
    }
  }
  if (P.task === 1) {
    const output = model.shafts[2];
    if (output.ax[1] !== 1 || !/звёздочк/.test(output.segs[0].name)) fail('выход тихоходного вала должен быть направлен вниз');
  }
  const S = K.sheets(R, P, T);
  // Check exported placements (modelCheck runs before conversion to KOMPAS coordinates).
  const files = K.files(R, P, T);
  const exported = JSON.parse(files.find(f => f.path === 'params.json').gen());
  if (!T.koff?.drive) {
    const drive = exported.drive;
    if (drive.file !== 'privod.a3d' || !drive.items.length || !drive.bbox.every(Number.isFinite)) fail('Привод не собран');
    const byFile = new Map(exported.parts.map(p=>[p.file,p]));
    if (byFile.size !== exported.parts.length) fail('Повторяются имена моделей');
    for (const it of drive.items) {
      const part = byFile.get(it.file);
      if (!part || !it.pos.every(Number.isFinite) || !it.axes.every(Number.isFinite)) fail('Элемент привода: ' + it.file);
      const [x,y,z,u,v,w] = it.axes;
      if (Math.max(Math.abs(x*u+y*v+z*w),Math.abs(Math.hypot(x,y,z)-1),Math.abs(Math.hypot(u,v,w)-1)) > 2e-6) fail('Оси ' + it.file);
    }
    const count = id => drive.items.filter(it=>it.file === id + '.m3d').length;
    if (P.task === 1) {
      require('./task1_mount')(ctx, R, P, T, frame, S.list, drive, byFile, fail);
      require('./task1_motor')(ctx, R, P, T, frame, S.list, drive, byFile, fail);
      // Проецируем точки под головками винтов из privod.a3d прямо на лист ВО.
      // Под головкой должна быть кромка крышки, шире самой головки.
      const sheet = S.list.find(d => d.id === 'obshiy_vid').sh;
      const front = sheet.cutViews.find(v => v.u === 0 && v.v === 1);
      const edges = sheet.p.filter(q => q.t === 'L' && q.s === 1 && q.a[1] === q.a[3]);
      const screws = drive.items.filter(it => it.file.startsWith('screw_M') &&
        it.axes[1] < -0.9 && byFile.get(it.file).geom.d === R.H.dks);
      if (!screws.length && !T.koff?.['g:fasteners']) fail('Отсутствуют винты верхних подшипниковых крышек');
      for (const it of screws) {
        const x = front.x + it.pos[0] * front.ku, y = front.y + it.pos[1] * front.kv;
        const half = byFile.get(it.file).geom.s * Math.abs(front.ku) / 2;
        if (!edges.some(({a}) => Math.abs(a[1] - y) < 0.01 &&
            Math.min(a[0], a[2]) < x - half - 0.01 && Math.max(a[0], a[2]) > x + half + 0.01)) {
          fail('Общий вид привода: под головкой ' + it.file + ' нет крышки, X=' + it.pos[0]);
        }
      }
    }
    for (const id of ['drive_air_body','drive_muvp_input','drive_muvp_motor']) if (count(id)!==1) fail('Привод: ' + id);
    if (R.chn && (count('drive_out_pin')!==R.chn.Lp || count('drive_out_roller')!==R.chn.Lp)) fail('Комплектность цепи');
    if (P.task===3) require('./task3')(ctx,R,P,T,frame,S.list,exported,fail);
    if (P.task===6 && !T.koff?.['p:val_barabana'] && (count('val_barabana')!==1 || count('drive_out_shaft') || count('drive_out_key_drum')!==2)) fail('Вал барабана');
    if (!files.find(f=>f.path==='10_parts.py').gen().includes('def _worm_threads(') ||
        !files.find(f=>f.path==='20_assembly.py').gen().includes("DATA.get('drive')")) fail('Макросы привода не включены');
  }
  const source = K.model3d(R, P, T);
  if (P.task === 1) {
    require('./task1_input')(ctx, R, P, T, fail, source);
    require('./task1_output')(ctx, R, P, T, S.list, exported, fail);
  }
  require('./model_geometry')(ctx, source, fail);
  const rotate = v => P.task === 1 ? [-v[0], v[1], -v[2]] : [v[0], v[2], -v[1]];
  const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
  const world = (it, v) => {
    const x = it.axes.slice(0, 3), y = it.axes.slice(3), z = cross(x, y);
    return it.pos.map((p, k) => p + v[0]*x[k] + v[1]*y[k] + v[2]*z[k]);
  };
  source.asm.items.forEach((it, i) => {
    const part = source.parts.find(p => p.file === it.file), dest = exported.asm.items[i];
    if (!dest || dest.file !== it.file) return fail('export: ' + it.file);
    for (const point of [[0,0,0], [1,0,0], [0,1,0], [0,0,1]]) {
      const expected = rotate(world(it, point));
      const actual = world(dest, P.task !== 1 && part.kind === 'ops' ? rotate(point) : point);
      if (expected.some((v, k) => Math.abs(v - actual[k]) > 1e-6)) return fail('export placement: ' + it.file);
    }
  });
  for (const f of files.filter(f => f.path.endsWith('.dxf'))) {
    const dxf = f.gen();
    if (/NaN|Infinity|undefined/.test(dxf)) fail('invalid DXF: ' + f.path);
    const part = exported.parts.find(p => f.path === 'DXF/' + p.id + '.dxf');
    if (part.id === 'val_barabana') {
      const seg = part.geom.segs[2], expected = ctx.DRWDRUM.keyCenters(ctx.DRWDRUM.geom(R), R.drum.keys[0]);
      if (expected.length !== 2 || JSON.stringify(seg.keyCenters) !== JSON.stringify(expected)) fail('Пазы ступиц барабана');
      for (const xc of expected) {
        const x1 = +(xc - seg.key.l/2).toFixed(4), x2 = +(xc + seg.key.l/2).toFixed(4);
        const y = +(seg.d/2 - seg.key.t1).toFixed(4);
        if (!dxf.includes(['LINE',8,'CONTOUR',10,x1,20,y,30,0,11,x2,21,y].join('\n'))) fail('DXF: паз барабана ' + xc);
      }
    }
    if (part.kind === 'wormwheel') {
      const radii = Array.from(dxf.matchAll(/0\nCIRCLE\n8\nCONTOUR\n10\n[^\n]+\n20\n[^\n]+\n30\n0\n40\n([^\n]+)/g), m => Number(m[1]));
      if (Math.abs(2 * Math.max(...radii) - part.geom.daM) > 0.001) fail('DXF daM: ' + f.path);
    }
  }
  if (exported.check.error || exported.check.clashes || exported.check.drawingMismatch) {
    fail('3D: ' + (exported.check.error || exported.check.lines.filter(s => s.startsWith('!!')).join(', ')));
  }
  const ids = S.list.map(d => d.id);
  const isAssembly = d => /^(reduktor_sb|obshiy_vid|eskiz_vo|eskiz_vo_do)$/.test(d.id);
  for (const d of S.list.filter(isAssembly)) {
    if (d.fmt !== 'A1' || !/^1:[1-9]\d*$/.test(d.scale)) fail(d.id + ': нужен А1 с целочисленным масштабом');
    if (d.sh.p.some(q => q.t === 'T' && /\b1\s*:\s*\d+[,.]\d+/.test(q.s))) fail(d.id + ': дробный масштаб вида');
    if (d.id !== 'reduktor_sb' && d.sh.p.some(q => q.t === 'T' && /^[АБ]\s*[-–—]\s*[АБ]/.test(String(q.s)))) fail(d.id + ': лишний разрез');
  }
  const views = ctx.DRWCORE.opts.VIEWS_DEF;
  if (!views.vo.top || ['left','right','bottom','back'].some(key => views.vo[key]) || !views.sb.second || views.sb.extra) {
    fail('по умолчанию требуются две проекции');
  }
  if (R.chn) {
    const drive = ctx.DRWA1.actual(R), reducer = ctx.DRWA1.actual(R, false);
    if (!(Math.abs(drive.n - R.nOut) < 1e-6 && Math.abs(reducer.n / R.chn.uf - drive.n) < 1e-6)) {
      fail('частота вращения на листах не соответствует фактическим передаточным числам');
    }
  }
  const guideSpecs = K.specs(R, P, T);
  // Проверяем также отверстия и приливы в операциях корпуса.
  const gauges = /maslouk|маслоуказател|жезловый щуп/i;
  if ([exported.parts, guideSpecs, R.sections].some(data => gauges.test(JSON.stringify(data)))) {
    fail('Лишний указатель уровня масла в сборке, спецификации или записке');
  }
  const driveSpec = guideSpecs.find(s => s.file === 'spec_privod.cdw');
  if (!driveSpec) throw new Error('Нет спецификации привода spec_privod.cdw');
  if (P.task === 1) {
    const geo = ctx.M3D.housing3d(R, P, T).geo;
    require('./task1_calc')(ctx, R, P, geo, S.list, fail);
    if (geo.S.cavs.length !== 1) fail('корпус задания 1 должен иметь общую коробчатую полость');
    const [input, intermediate, output] = geo.S.inPlane;
    const cone = geo.S.wheelsIn.find(w => w.kind === 'bevel');
    const wheel = geo.S.wheelsIn.find(w => w.kind === 'wheel');
    const level = input.o[1], sketch = ctx.DRWSKETCH.layout(R).stages;
    if (!(cone.bb.y1 > level && cone.ax[1] === -1 && wheel.bb.y2 < level &&
          sketch[0].bodies[1].c[2] > 0 && sketch[1].bodies.every(b => b.c[2] < 0))) {
      fail('задание 1: коническое колесо должно быть над осью входа, цилиндрическая пара — под ней');
    }
    // Посадки валов II и III проверяем до округления размеров на листе.
    const near = (a, b) => Math.abs(a - b) <= 1e-6;
    const center = b => (b.lo + b.hi) / 2;
    for (const shaft of [intermediate, output]) {
      if (!near(shaft.inner[0].hi, geo.S.cav.y1) || !near(shaft.inner[1].lo, geo.S.cav.y2)) {
        fail('задание 1: опоры валов II и III должны стоять в основании и крышке корпуса');
      }
    }
    const span = s => center(s.inner[1]) - center(s.inner[0]);
    if (!near(span(intermediate) - 2 * R.L.ap2, R.B2.l) || !near(span(output), R.B3.l) ||
        !near(center(output.inner[1]) - wheel.pos[1], R.L.a3) ||
        !near(wheel.pos[1] - center(output.inner[0]), R.L.b3)) {
      fail('задание 1: расстояния до опор на сборке не совпадают с расчётом валов');
    }
    if (!geo.plugAt) fail('задание 1: нет места под сливную пробку');
    const h = geo.hatch, bosses = geo.S.bosses.filter(b => b.c === 1 && b.face > b.wallIn);
    if (h) {
      for (const b of bosses) {
        const dist = Math.hypot(Math.max(h.x1 - 12 - b.ax, b.ax - h.x2 - 12, 0), Math.max(h.z1 - 12, -h.z2 - 12, 0));
        if (dist < b.bossR + 3 - 1e-6) fail('ободок люка слишком близко к опоре');
      }
    }
    if (no === 9 && !process.argv[3] && !(h && bosses.some(b => b.ax < h.x1) && bosses.some(b => b.ax > h.x2))) {
      fail('01-09: люк должен помещаться между опорами');
    }
    const spec = driveSpec.sections.flatMap(s => s.items);
    for (const d of S.list.filter(isAssembly)) {
      if (d.sh.p.some(q => q.t === 'T' && /^[АБ]\s*[-–—]\s*[АБ]/.test(String(q.s)))) fail(d.id + ': лишний разрез');
      if (d.id === 'reduktor_sb') continue;
      const location = re => {
        const n = spec.find(it => re.test(it.name))?.pos;
        return d.sh.p.find(q => q.t === 'D' && q.k === 'P' && q.ns.includes(String(n)))?.a[0];
      };
      const motor = location(/^Электродвигатель/), joint = location(/^Муфта/), reducer = location(/^Редуктор/);
      if (!(motor < joint && joint < reducer)) fail(d.id + ': неверный порядок двигателя, муфты и редуктора');
    }
  }
  const wheels = S.list.filter(d => /^(koleso_|zvezdochka)/.test(d.id));
  for (const d of wheels) {
    if (!d.scale.startsWith('1:')) fail(d.id + ': масштаб колеса больше 1:1');
    if (!T.sheetFmt && !['A3', 'A2', 'A1', 'A0'].includes(d.fmt)) fail(d.id + ': формат меньше А3');
  }
  if (no === 6 && !process.argv[3]) {
    const assembly = S.list.find(d => d.id === 'reduktor_sb');
    if (assembly?.fmt !== 'A1' || assembly.scale !== '1:1') fail('задание 1, вариант 6: главный разрез должен помещаться на А1 в 1:1');
    if (wheels.length !== 2 || wheels.some(d => d.fmt !== 'A3' || d.scale !== '1:1')) fail('задание 1, вариант 6: колёса должны помещаться на А3 в 1:1');
  }
  // обязательные листы
  const REQ = { 1: ['reduktor_sb', 'obshiy_vid', 'rama_sb', 'korpus', 'eskiz_vo'], 3: ['reduktor_sb', 'obshiy_vid', 'rama_sb', 'korpus', 'eskiz_vo', 'kryshka_korpusa', 'val_cherv', 'val_kolesa', 'koleso_cherv', 'zvezdochka', 'zazhim_sb', 'val_zazhima', 'zvezdochka_vedomaya', 'mufta'], 6: ['reduktor_sb', 'obshiy_vid', 'val_baraban_sb', 'korpus', 'eskiz_vo'] }[P.task];
  REQ.forEach(id => { if (!ids.includes(id)) fail(`нет листа ${id}`); });
  if (R.pre && !ids.includes('eskiz_vo_do')) fail('проверки изменили размеры, но нет эскиза «до проверок»');
  // межосевые расстояния из расчёта — с точностью расчёта и с допуском (без округления до целого)
  const nf3 = v => String(Math.round(v * 1000) / 1000).replace('.', ',');
  const aws = [R.g, R.gB, R.gT].filter(g => g && g.aw > 0 && !(g === R.g && R.task === 1)).map(g => g.aw);
  for (const d of S.list) {
    const texts = d.sh.p.filter(q => q.t === 'T' && !q.pos).map(q => String(q.s));
    // размеры: короткие надписи (числа, ⌀, допуски, количество отверстий)
    const dims = texts.filter(s => s.length <= 24 && /\d/.test(s) && !/^\d+\.\s/.test(s)).sort();
    if (texts.some(s => /[⁻¹]/.test(s))) fail(`${d.id}: в надписи остался символ верхнего индекса (его нет в шрифте ГОСТ)`);
    if (['reduktor_sb', 'korpus'].includes(d.id)) aws.forEach(aw => { if (!texts.some(s => s.startsWith(nf3(aw) + '±'))) fail(`${d.id}: нет межосевого ${nf3(aw)} с допуском`); });
    // обозначения для КОМПАС (размеры, выноски, позиции): описание есть, запасные отрезки есть, точки привязки — на концах линий
    const sdat = K.sheetData(d);
    if (P.task === 6 && !process.argv[3]) {
      if (d.id === 'val_barabana') {
        // У обоих заплечиков стрелка допуска должна заканчиваться на
        // выносной линии размера паза, в том числе в данных для КОМПАС.
        const faces = sdat.dims.filter(m => m.k === 'F' && m.sym === 'perp');
        const joined = ({ a: [, , x, y] }) => sdat.dims.some(m => m.k === 'H' &&
          m.p.some(([type, x1, y1, x2, y2]) => type === 'L' && Math.abs(x1 - x) < 0.02 &&
            Math.abs(x2 - x) < 0.02 && y > Math.min(y1, y2) && y < Math.max(y1, y2)));
        if (faces.length !== 2 || !faces.every(joined)) fail('Вал барабана: привязка допусков торцов');
      }
      if (d.id === 'koleso_z4' && P.v === 9) {
        const arrow = sdat.dims.find(m => m.k === 'W' && m.t === 'А');
        if (!arrow || arrow.a[0] <= d.sh.frame.x1 || d.fmt !== 'A3' || d.scale !== '1:1')
          fail('Колесо z4: стрелка вида А должна помещаться на А3 в масштабе 1:1');
      }
    }
    (sdat.dims || []).filter(m => 'HVLP'.includes(m.k)).forEach(m => { const L = m.p.filter(q => q[0] === 'L'); const near = (x, y) => L.some(q => Math.hypot(q[1] - x, q[2] - y) < 0.6 || Math.hypot(q[3] - x, q[4] - y) < 0.6); if (!m.p.length || !near(m.a[0], m.a[1]) || !near(m.a[2], m.a[3])) fail(`${d.id}: размер «${m.t}» для КОМПАС не совпадает с нарисованным`); });
    // замечания линтера — на итоговом листе (после разрывов осевых и штриховки под надписями)
    d.sh.finalize();
    const lint = ctx.DRWLINT.lint(d.sh).map(q => q.msg);
    out.sheets[d.id] = { dims, lint: lint.length, lintMsgs: lint.slice(0, 40) };
  }
  if (!process.argv[3]) {
    checkGuide(ctx, S.list, guideSpecs, R, fail);
    require('./reducer_guide')(ctx, S.list, guideSpecs, R, fail);
    require('./model_cuts')(ctx, no, source, S.list, fail, R, P, T);
  }
  if (P.task === 3 || P.task === 6) {
    const items = driveSpec.sections.flatMap(s => s.items);
    const positions = [/^Цепь/, P.task === 3 ? /^Ведущий зажим/ : /барабан/, /^Редуктор/, /^Рама/, /^Электродвигатель/, /^Муфта/]
      .map(re => items.find(i => re.test(i.name))?.pos);
    for (const d of S.list.filter(d => /^(obshiy_vid|eskiz_vo)/.test(d.id))) {
      for (const pos of positions) if (!pos || d.sh.p.filter(p => p.t === 'T' && p.pos && String(p.s) === String(pos)).length !== 1) fail(d.id + ': отсутствует или повторяется позиция ' + pos);
    }
  }
  // спецификации
  const sp = K.specSheets(R, P, T);
  out.specs = sp.length;
  if (!sp.length) fail('нет спецификаций');
  sp.forEach(d => { if (!d.sh.p.length) fail(`пустая спецификация ${d.id}`); });
  // режим «без размеров»: ни одного размера на СБ редуктора (проверяется на первом варианте каждого задания — это вторая полная сборка листов)
  if (no % 10 === 1 && !process.argv[3]) {
  const Snd = K.sheets(R, P, Object.assign({}, T, { noDims: true }));
  const sb = Snd.list.find(d => d.id === 'reduktor_sb');
  if (sb && sb.sh.p.some(q => q.t === 'T' && /^⌀|±/.test(String(q.s)))) fail('режим «без размеров»: на СБ остались размеры');
  if (ctx.DRWCORE.opts.noDims) fail('флаг «без размеров» не сброшен после построения');
  }
} catch (e) { fail('исключение: ' + (e && e.stack || e)); }
out.ms = Date.now() - t0;
process.stdout.write(JSON.stringify(out));
