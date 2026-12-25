/* Подсветка рамы и вала с барабаном. Контуры берём с готового листа,
 * номера позиций и размерные исполнения — из его спецификации. */
(function (root) {
  'use strict';
  const tag = root.DRWCORE.drivePart;
  const mm = n => root.DRWCORE.fmtNum(n, 1);

  function frame(rows, spec, groups, add) {
    const info = {
      plate: ['Опорная плита', 'На ней стоят двигатель и редуктор. Через большое отверстие проходит выходной вал.', '#7151ac'],
      long: ['Продольные швеллеры', 'Несут нагрузку от привода. Через отверстия в нижних полках раму крепят к основанию.', '#7151ac'],
      end: ['Торцевые поперечины', 'Соединяют продольные швеллеры и удерживают их на заданном расстоянии.', '#96600b'],
      mot: ['Поперечины двигателя', 'Поддерживают подкладки под лапами двигателя и передают нагрузку на продольные швеллеры.', '#c54814'],
      padR: ['Подкладки редуктора', 'На них устанавливают лапы редуктора. Через отверстия в подкладках проходят болты крепления.', '#087b62'],
      padM: ['Подкладки двигателя', 'Задают высоту двигателя, чтобы его вал совпал по высоте с входным валом редуктора.', '#2467d0'],
      padC: ['Плита стойки зажима', 'Вварена между продольными швеллерами. Четыре отверстия служат для крепления стойки вала III.', '#a53673']
    };
    // У трёх видов швеллеров одинаковое наименование. Порядок позиций
    // тот же, что в frameSpec, включая рамы без торцевой поперечины.
    const ids = spec.F ? root.DRWFRAME.partsOf(spec.F).map(p => p.key) : Object.keys(info).filter(id => groups.has(id));
    ids.forEach((id, i) => {
      const row = rows[i];
      if (!row) return;
      const [title, note, color] = info[id];
      const size = row.note?.startsWith('L=') ? row.note : row.name.split(' ')[1];
      add(id, row, title, size + ' мм · ' + row.qty + ' шт.', note, color);
    });
  }

  function drum(rows, R, add) {
    const g = root.DRWDRUM.geom(R);
    if (!g) return;
    const row = re => rows.find(q => re.test(q.name));
    add('drum', row(/^Барабан/), 'Барабан', '⌀' + mm(g.Db) + ' мм · ширина ' + mm(g.Bb) + ' мм',
      'Ступицы и диски передают вращение от вала к обечайке. Обечайка тянет ленту конвейера.', '#a53673');
    add('shaft', row(/^Вал приводной/), 'Приводной вал', 'Длина ' + mm(g.L) + ' мм',
      'Передаёт вращение от ведомой звёздочки к барабану и опирается на два подшипника.', '#2467d0');
    add('housing', row(/^Корпус подшипника/), 'Корпуса подшипников', 'Высота оси ' + mm(g.H0) + ' мм',
      'Удерживают наружные кольца подшипников. Лапы корпусов крепят к основанию.', '#087b62');
    add('coverB', row(/глухая/), 'Глухая крышка', 'На торце вала',
      'Закрывает опору со стороны свободного конца вала. На виде А видна её наружная поверхность.', '#7151ac');
    add('coverT', row(/сквозная/), 'Сквозные крышки', 'В местах прохода вала',
      'Закрывают опоры в трёх местах, где вал выходит из корпуса подшипника.', '#ad4234');
    add('sprocket', row(/^Звёздочка/), 'Ведомая звёздочка', g.sp.z + ' зуб. · ⌀' + mm(g.sp.De) + ' мм',
      'Принимает усилие цепи и через шпонку вращает приводной вал.', '#96600b');
    add('bearing', row(/^Подшипник/), 'Подшипники', g.b.id + ' · ' + [g.d, g.D, g.B].map(mm).join('×') + ' мм',
      'Позволяют валу вращаться в неподвижных корпусах и передают нагрузку на опоры.', '#c54814');
    add('seal', row(/^Манжета/), 'Манжеты', [g.seal.d, g.seal.D].map(mm).join('×') + ' мм',
      'Удерживают смазку в подшипниковых узлах и препятствуют попаданию пыли вдоль вала.', '#007a8b');
    add('screw', row(/^Винт М8/), 'Винты крышки', 'М8×20 · вид А',
      'Крепят крышки к корпусам подшипников. На виде А показаны четыре места крепления глухой крышки.', '#823d80');
    for (const key of g.dr.keys || []) {
      const hub = key.joint === 'drum', size = [key.b,key.h,key.l].join('×');
      const item = rows.find(q => q.name.startsWith('Шпонка ' + size + ' ') && q.qty === (hub ? 2 : 1));
      add(hub ? 'keyDrum' : 'keyStar', item, hub ? 'Шпонки барабана' : 'Шпонка звёздочки', size + ' мм',
        hub ? 'Соединяют обе ступицы барабана с валом и передают крутящий момент.'
          : 'Соединяет ведомую звёздочку с валом и не даёт ей проворачиваться.', hub ? '#375e98' : '#886129');
    }
  }

  function parts(d, spec, R) {
    if (!spec || !['rama_sb','val_baraban_sb'].includes(d.id)) return [];
    const rows = spec.sections.flatMap(s => s.items).filter(q => q.pos);
    const marks = d.sh.p.filter(q => q.t === 'D' && q.k === 'P');
    const groups = new Map(), result = [];
    for (const q of d.sh.p) {
      const id = q[tag];
      if (!id || q.s === 3 || !['L','C','A'].includes(q.t)) continue;
      if (!groups.has(id)) groups.set(id, []);
      groups.get(id).push(q);
    }
    function add(id, row, title, detail, note, color) {
      const lines = groups.get(id);
      if (!row || !lines) return;
      const pos = String(row.pos);
      const mark = marks.find(q => q.ns.some(n => String(n) === pos));
      // Точка штатной выноски на тесном разрезе опоры иногда попадает
      // на соседнюю деталь. Привязываем подсказку к ребру своего контура.
      let x, y, best = Infinity;
      for (const q of lines) {
        const [a,b,c,e] = q.a;
        const [u,v] = q.t === 'L' ? [(a+c)/2,(b+e)/2] : [a+c,b];
        const distance = mark ? Math.hypot(u-mark.a[0],v-mark.a[1]) : 0;
        if (distance < best) { best = distance; x = u; y = v; }
        if (!mark) break;
      }
      result.push({id, pos, title, detail, note, color, lines, x, y:d.sh.H - y});
    }
    if (d.id === 'rama_sb') frame(rows, spec, groups, add);
    else drum(rows, R, add);
    return result.sort((a,b) => Number(a.pos) - Number(b.pos));
  }

  root.FRAME_GUIDE = { parts };
})(window);
