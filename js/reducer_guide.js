/* Указатель позиций на сборочном чертеже. Метки едут с контуром при
   переносе, отражении и раскладке. В параметры КОМПАС они не попадают. */
(function (root) {
  'use strict';
  const tag = Symbol('reducerPart');
  const housing = {kind:'housing'}, lid = {kind:'lid'};

  // Сохраняем ровно те признаки, по которым подбирают номер позиции.
  // На листе не остаются ссылки на промежуточную геометрию всей сборки.
  function token(item) {
    if (typeof item === 'string') return {kind:item};
    const {kind, s, w, kd} = item;
    switch (kind) {
      case 'shaft': return {kind, s:{pd:{id:s.pd.id, name:s.pd.name}}};
      case 'wheel': return {kind, w:{pd:{id:w.pd.id, name:w.pd.name}, z:w.g.z}};
      case 'bearing': return {kind, s:{b:s.b && {id:s.b.id}}};
      case 'key': return {kind, kd};
      case 'seal': return {kind, s:{segs:s.segs.filter(g => g.role === 'seal')}};
      default: return item;
    }
  }
  function mark(sh, start, item) {
    if (!item || start >= sh.p.length) return;
    const part = token(item);
    for (let i = start; i < sh.p.length; i++) {
      const q = sh.p[i];
      if (q.g !== undefined || q.s === 3 || !['L','A','C'].includes(q.t)) continue;
      if (part.kind === 'plan') {
        // На виде сверху из-под крышки выступают лапы основания.
        const [x,y,a,b=0,c=360] = q.a, t = (b+c)*Math.PI/360;
        const u=(q.t === 'L' ? (x+a)/2 : x+a*Math.cos(t))/part.k;
        const v=(q.t === 'L' ? (y+b)/2 : y+a*Math.sin(t))/part.k;
        const owner=Math.max(part.owner(u+0.2,v),part.owner(u-0.2,v),part.owner(u,v+0.2),part.owner(u,v-0.2));
        if (owner) q[tag]=owner === 2 ? lid : housing;
        continue;
      }
      if (part.kind !== 'split') { q[tag] = part; continue; }
      // Внешнее ребро корпуса бывает одной линией сразу для двух отливок.
      // Разделим её в слое подсветки по доле длины, сохраняя исходник.
      if (q.t !== 'L') {
        const h = (part.y-q.a[1])/q.a[2];
        q[tag] = h >= 1 ? housing : h <= -1 ? lid : {kind:'roundSplit', h};
        continue;
      }
      const a = q.a[1] - part.y, b = q.a[3] - part.y;
      q[tag] = Math.min(a,b) >= -0.001 ? lid : Math.max(a,b) <= 0.001 ? housing :
        {kind:'split', t:a/(a-b), first:a > 0 ? lid : housing, last:b > 0 ? lid : housing};
    }
  }

  // Приливы подшипников пересечены плоскостью разъёма. У дуги
  // по обе стороны от этой плоскости один и тот же центр.
  function splitArc(q, h, add) {
    const [x,y,r,a=0,b=360] = q.a, end = b < a ? b+360 : b;
    const angle = Math.asin(h)*180/Math.PI, breaks = [a,end];
    for (const root of [angle,180-angle]) {
      const t = root+360*Math.ceil((a-root)/360);
      if (t>a+0.001 && t<end-0.001) breaks.push(t);
    }
    breaks.sort((s,t)=>s-t);
    for (let i=1; i<breaks.length; i++) {
      const s=breaks[i-1], t=breaks[i];
      add(Math.sin((s+t)*Math.PI/360)>h ? lid : housing, {...q,t:'A',a:[x,y,r,s,t]});
    }
  }

  const labels = {
    housing:['Основание редуктора','Удерживает опоры валов и образует масляную ванну.', '#176f84'],
    lid:['Верхняя часть редуктора','Закрывает передачи и защищает их от загрязнения.', '#6a57ae'],
    coverB:['Глухая крышка','Закрывает подшипник со стороны свободного торца вала.', '#7063ad'],
    coverT:['Сквозная крышка','Здесь вал выходит из корпуса. В крышке установлена манжета.', '#995126'],
    sleeve:['Осевое положение деталей','Задаёт расстояние между деталями на валу.', '#39794a'],
    shim:['Регулировка подшипников','Толщиной прокладок под крышкой задают осевой зазор в опоре.', '#835482'],
    dipstick:['Контроль масла','Позволяет проверить уровень масла в корпусе.', '#047782'],
    vent:['Вентиляция корпуса','Выравнивает давление воздуха в корпусе при нагреве масла.', '#7e54ad'],
    hatchLid:['Доступ к передаче','Люк открывают для осмотра зацепления и заливки масла.', '#986211'],
    plug:['Слив масла','Закрывает отверстие для слива отработанного масла.', '#a94823'],
    pin:['Установочный штифт','Сохраняет взаимное положение корпуса и крышки при повторной сборке.', '#5362ad'],
    screw:['Крепление крышек','Прижимает крышку подшипника к торцу прилива корпуса.', '#546481'],
    screwSet:['Крепление люка','Прижимает крышку смотрового люка к корпусу.', '#88509d'],
    boltSet:['Крепление корпуса','Стягивает фланцы корпуса и крышки.', '#8e5425'],
    nut:['Стяжное соединение','Гайкой затягивают болт на фланце разъёма корпуса.', '#546481'],
    washer:['Стяжное соединение','Пружинная шайба установлена под гайкой стяжного болта.', '#39846a'],
    key:['Соединение с валом','Передаёт крутящий момент от вала к ступице или от ступицы к валу.', '#a83979'],
    seal:['Уплотнение вала','Удерживает масло там, где вращающийся вал выходит из корпуса.', '#a13b50']
  };
  function description(item, row, R) {
    const id = item.s?.pd?.id || item.w?.pd?.id;
    const key = item.kind, short = row.name.split(' ГОСТ')[0];
    if (key === 'shaft') {
      if (id === 'val_cherv') return ['Входной вал', 'Витки червяка вращают колесо на перпендикулярном валу.', '#2467d0'];
      if (id === 'val_kolesa' || id === 'val_III') return ['Выходной вал',
        R.keys?.some(k=>k.joint === 'sprocket') ? 'Передаёт вращение от колеса к ведущей звёздочке привода.' :
          'Передаёт крутящий момент от колеса редуктора к рабочему механизму.', '#087b62'];
      if (id === 'val_II') return ['Промежуточный вал', 'Вращается вместе с колесом первой ступени. На самом валу нарезана шестерня второй ступени.', '#a53673'];
      return ['Входной вал', 'Получает вращение через муфту и передаёт его колесу первой ступени.', '#2467d0'];
    }
    if (key === 'wheel') {
      const first = id === 'koleso_kon' || id === 'koleso_z2';
      return ['Число зубьев ' + item.w.z, first
        ? 'Получает вращение от входной шестерни и передаёт его промежуточному валу.'
        : 'Вращает выходной вал редуктора.', first ? '#c54814' : '#96600b'];
    }
    if (key === 'sprocket') return ['Число зубьев ' + R.chn.z1, 'Передаёт движение от выходного вала к цепи.', '#7552a6'];
    if (key === 'bearing') {
      const i = [R.b1,R.b2,R.b3].findIndex(b => b && b.id === item.s.b.id);
      return [/27365/.test(row.name) ? 'Конический роликовый' : 'Шариковый',
        'Поддерживает вращающийся вал и передаёт нагрузку на корпус.', ['#90522c','#20688a','#90377b'][i] || '#983e3b'];
    }
    return labels[key] || [short, row.name, '#176f84'];
  }

  // Конец интерактивной выноски — ближайшая к выноске чертежа точка
  // видимого контура. Один и тот же подшипник может встречаться дважды.
  function anchor(lines, mark) {
    const [x,y] = (mark || lines[0]).a;
    let best = Infinity, point = [x,y];
    const accept = (u,v) => {
      const dist = Math.hypot(u-x,v-y);
      if (dist < best) { best = dist; point = [u,v]; }
    };
    for (const q of lines) {
      const [a,b,c,d,e] = q.a;
      if (q.t === 'L') {
        const dx=c-a, dy=d-b, t=Math.max(0,Math.min(1,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy || 1)));
        accept(a+t*dx,b+t*dy);
      } else {
        const angle = Math.atan2(y-b,x-a), radial = t => accept(a+c*Math.cos(t),b+c*Math.sin(t));
        if (q.t === 'C' || (angle*180/Math.PI-d+720)%360 <= (e-d+720)%360) radial(angle);
        else { radial(d*Math.PI/180); radial(e*Math.PI/180); }
      }
    }
    return point;
  }
  function parts(d, spec, R) {
    if (d.id !== 'reduktor_sb' || !spec) return [];
    const find = root.DRWASM.posFinder(spec), positions = new Map(), groups = new Map();
    const add = (item, q) => {
      if (!positions.has(item)) positions.set(item, String(find(item)).split('/')[0]);
      const pos = positions.get(item);
      if (!pos) return;
      if (!groups.has(pos)) groups.set(pos, {item, lines:[]});
      groups.get(pos).lines.push(q);
    };
    const marks = new Map();
    for (const q of d.sh.p) {
      if (q.t === 'D' && q.k === 'P') for (const n of q.ns) marks.set(String(n),q);
      const item = q[tag];
      if (!item) continue;
      if (item.kind === 'roundSplit') { splitArc(q,item.h,add); continue; }
      if (item.kind !== 'split') { add(item,q); continue; }
      const [x,y,u,v] = q.a, a=x+item.t*(u-x), b=y+item.t*(v-y);
      add(item.first,{...q,a:[x,y,a,b]});
      add(item.last,{...q,a:[a,b,u,v]});
    }
    const result = [];
    for (const row of spec.sections.flatMap(s=>s.items)) {
      const pos = String(row.pos), group = groups.get(pos);
      if (!group) continue;
      const {item, lines} = group, [detail,note,color] = description(item,row,R);
      const [x,y] = anchor(lines, marks.get(pos));
      const title = row.name.split(' ГОСТ')[0];
      const id = item.s?.pd?.id || item.w?.pd?.id || item.kind + '-' + pos;
      result.push({id,pos,title,detail,note,color,lines,x,y:d.sh.H-y});
    }
    return result;
  }
  root.REDUCER_GUIDE = {mark,parts};
})(window);
