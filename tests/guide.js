'use strict';

// Проверяем данные слоя подсветки на уже построенных листах, без DOM и повторного расчёта.
const rows = {
  motor: /^Электродвигатель/, coupling: /^Муфта/, red: /^Редуктор/, frame: /^Рама/,
  sprocket: /^Звёздочка ведущая/, chain: /^Цепь /, clamp: /^Ведущий зажим/, drum: /^Вал приводной с барабаном/
};
const output = { 1: ['sprocket'], 3: ['chain', 'clamp'], 6: ['chain', 'drum'] };
const specFiles = { rama_sb:'spec_rama.cdw', val_baraban_sb:'spec_val_baraban.cdw' };
const drumRows = {
  drum: /^Барабан$/, shaft: /^Вал приводной$/, housing: /^Корпус подшипника/,
  coverB: /глухая/, coverT: /сквозная/, sprocket: /^Звёздочка ведомая/,
  bearing: /^Подшипник /, seal: /^Манжета /, screw: /^Винт М8/
};

function targets(d, spec, R) {
  const entries = spec.sections.flatMap(s => s.items).filter(q => q.pos);
  if (d.id === 'rama_sb') {
    // У швеллеров одинаковые названия, важна привязка к длине и назначению.
    const ids = R.task === 1 ? ['plate','padR','padM'] : ['long','end','mot','padR','padM'];
    if (R.task === 3) ids.push('padC');
    return ids.map((id,i) => [id,entries[i]]);
  }
  if (d.id === 'val_baraban_sb') {
    const pairs = Object.entries(drumRows).map(([id,re])=>[id,entries.find(q => re.test(q.name))]);
    for (const k of R.drum.keys) {
      const drum = k.joint === 'drum';
      pairs.push([drum ? 'keyDrum' : 'keyStar', entries.find(q => q.qty === (drum ? 2 : 1)
        && q.name.startsWith('Шпонка ' + [k.b,k.h,k.l].join('×') + ' '))]);
    }
    return pairs;
  }
  return ['motor','coupling','red','frame',...output[R.task]].map(id=>[id,entries.find(q => rows[id].test(q.name))]);
}

function validContour(q, inside) {
  const len = { L: 4, C: 3, A: 5 }[q.t];
  if (!len || q.s === 3 || q.a.length !== len || !q.a.every(Number.isFinite)) return false;
  const [x, y, r, a, b] = q.a;
  if (q.t === 'L') return inside(x, y) && inside(r, a);
  if (r <= 0) return false;
  if (q.t === 'C') return inside(x - r, y - r) && inside(x + r, y + r);
  // Для дуги проверяем только её собственные крайние точки.
  const point = deg => inside(x + r * Math.cos(deg * Math.PI / 180), y + r * Math.sin(deg * Math.PI / 180));
  const end = b < a ? b + 360 : b;
  if (end <= a || end > a + 360 || !point(a) || !point(end)) return false;
  for (let t = Math.ceil(a / 90) * 90; t < end; t += 90) if (!point(t)) return false;
  return true;
}

function checkGuide(ctx, list, specs, R, fail) {
  const guide = ctx.DRIVE_GUIDE, tag = ctx.DRWCORE.drivePart;
  if (!guide || typeof tag !== 'symbol') return fail('Не загружена подсветка узлов привода');
  for (const d of list) {
    const drive = /^(obshiy_vid|eskiz_vo|eskiz_vo_do)$/.test(d.id);
    if (guide.isDrive(d) !== drive) fail(d.id + ': неверный тип листа для подсветки');
    const file = drive ? 'spec_privod.cdw' : specFiles[d.id];
    if (!file) continue;
    const spec = specs.find(s => s.file === file);
    if (!spec || guide.specFile(d) !== file) { fail(d.id + ': не найдена спецификация для подсветки'); continue; }
    const expected = targets(d, spec, R);
    const { p, H, frame } = d.sh;
    const inside = (x, y) => x >= frame.x1 - 0.01 && x <= frame.x2 + 0.01 && y >= frame.y1 - 0.01 && y <= frame.y2 + 0.01;
    const parts = guide.parts(d, spec, d.id === 'eskiz_vo_do' ? R.pre : R);
    const positions = p.filter(q => q.t === 'D' && q.k === 'P').flatMap(q => q.ns.map(String));
    const visible = new Set(p.filter(q => q[tag] && q.s !== 3 && ['L', 'C', 'A'].includes(q.t)));
    if (parts.length !== expected.length) fail(d.id + ': лишние или недостающие узлы подсветки');
    for (const [id,row] of expected) {
      const error = msg => fail(d.id + ' / ' + id + ': ' + msg);
      const part = parts.find(q => q.id === id);
      if (!part) { error('нет узла для подсветки'); continue; }
      if (d.id === 'val_baraban_sb' && id === 'bearing') {
        const k = ctx.DRWCORE.SCALE_STD.find(s => s[1] === d.scale)[0];
        const ys = part.lines.filter(q => q.t === 'L').flatMap(q => [q.a[1], q.a[3]]);
        const diameter = (Math.max(...ys) - Math.min(...ys)) / k;
        if (Math.abs(diameter - ctx.DRWDRUM.geom(R).D) > 0.01) error('наружное кольцо не совпадает с посадкой корпуса');
      }
      // На раме выноска может повторяться в разных видах. Мелкие детали
      // барабана нумеруются в спецификации без отдельных выносок на листе.
      const count = positions.filter(n => n === part.pos).length;
      const small = d.id === 'val_baraban_sb' && ['keyDrum','keyStar','seal','screw'].includes(id);
      if (!row || part.pos !== String(row.pos) || (d.id === 'rama_sb' ? count < 1 : count !== (small ? 0 : 1))) {
        error('номер не совпадает с позицией на листе и в спецификации');
      }
      if (![part.title, part.detail, part.note].every(t => typeof t === 'string' && t.trim() && !/NaN|Infinity|undefined/.test(t))) {
        error('некорректная подпись');
      }
      if (!Number.isFinite(part.x) || !Number.isFinite(part.y) || !inside(part.x, H - part.y)) error('выноска за рамкой');
      if (!part.lines.length || !part.lines.every(q => q[tag] === id && visible.delete(q) && validContour(q, inside))) {
        error('нет контура или геометрия подсветки некорректна');
      }
    }
    if (visible.size) fail(d.id + ': не подсвечено контуров ' + visible.size);
  }
}

module.exports = { checkGuide };
