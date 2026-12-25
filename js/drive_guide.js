/* Справка к приводу в окне просмотра. Цвет, выноски и кнопки живут
 * только в DOM диалога. Исходный SVG и данные для скачивания не меняются. */
(function (root) {
  'use strict';
  const tag = root.DRWCORE.drivePart;
  const isDrive = d => /^(obshiy_vid|eskiz_vo|eskiz_vo_do)$/.test(d.id);
  const sheets={
    reduktor_sb:['spec_reduktor.cdw','Узлы редуктора'],
    rama_sb:['spec_rama.cdw','Узлы рамы'],
    zazhim_sb:['spec_zazhim.cdw','Узлы зажима'],
    mufta:['spec_privod.cdw','Узлы муфты'],
    val_baraban_sb:['spec_val_baraban.cdw','Узлы барабана']
  };
  const specFile=d=>isDrive(d)?'spec_privod.cdw':sheets[d.id]?.[0];
  const number = n => Number(n.toFixed(2)).toLocaleString('ru-RU');
  const SVG = 'http://www.w3.org/2000/svg';

  function parts(d, spec, R) {
    if (d.id==='mufta') return root.DRWCOUPLING.parts(d,R);
    if (d.id==='reduktor_sb') return root.REDUCER_GUIDE?.parts(d,spec,R) || [];
    if (d.id==='rama_sb' || d.id==='val_baraban_sb') return root.FRAME_GUIDE?.parts(d,spec,R) || [];
    if ((!isDrive(d) && d.id!=='zazhim_sb') || !spec) return [];
    const marks = d.sh.p.filter(q => q.t === 'D' && q.k === 'P');
    const rows = spec.sections.flatMap(s => s.items);
    const groups = new Map();
    for (const q of d.sh.p) {
      if (!q[tag] || !['L','C','A'].includes(q.t) || q.s === 3) continue;
      if (!groups.has(q[tag])) groups.set(q[tag], []);
      groups.get(q[tag]).push(q);
    }
    const result = [];
    function part(id, re, title, detail, note, color) {
      const row = rows.find(q => q.pos && re.test(q.name));
      const lines = groups.get(id);
      if (!row || !lines) return;
      const pos = String(row.pos);
      const mark = marks.find(q => q.ns?.some(n => String(n) === pos));
      let [x,y] = (mark || lines[0]).a;
      // Когда на торцевом виде цепь перекрывает корпус, начинаем
      // указатель на ближайшем видимом ребре редуктора.
      if (id === 'red' && R.task === 6) {
        const [u,v] = [x,y];
        let best = Infinity;
        for (const q of lines) {
          if (q.t !== 'L' || q.s !== 1) continue;
          const [a,b,c,d] = q.a, dx = c-a, dy = d-b;
          const t = Math.min(1,Math.max(0,((u-a)*dx+(v-b)*dy)/(dx*dx+dy*dy || 1)));
          const dist = Math.hypot(u-a-t*dx, v-b-t*dy);
          if (dist < best) { best = dist; x = a+t*dx; y = b+t*dy; }
        }
      }
      result.push({id, pos, title, detail, note, color, lines, x, y:d.sh.H - y});
    }
    if (d.id==='zazhim_sb') {
      const g=R.clamp, k=g.key;
      part('shaft', /^Вал приводной/, 'Приводной вал III', 'Длина '+(g.bar+g.hubL)+' мм',
        'Передаёт вращение от ведомой звёздочки к траверсе. Средняя шейка вращается во втулках.', '#2467d0');
      part('star', /^Звёздочка/, 'Ведомая звёздочка', R.chn.z2+' зуб. · шаг '+number(R.chn.t)+' мм',
        'Ролики цепи входят во впадины звёздочки. Через шпонку звёздочка вращает вал III.', '#96600b');
      part('stand', /^Стойка/, 'Стойка зажима', '4 отверстия ⌀18 мм',
        'Опирается на раму. В расточке стойки соосно установлены две втулки.', '#087b62');
      part('bushing', /^Втулка/, 'Втулки опоры', '2 шт. · ⌀'+g.D+' мм',
        'Служат опорами скольжения для вала. На разрезе видны с обеих сторон стойки.', '#7151ac');
      part('arm', /^Траверса/, 'Траверса', 'Длина '+(2*g.j)+' мм',
        'Вращается вместе с валом и несёт две губки зажима.', '#a53673');
      part('jaw', /^Губка/, 'Губки зажима', '2 шт.',
        'На виде А губки расположены симметрично относительно оси вращения.', '#007a8b');
      part('screw', /^Винт/, 'Винты крепления губок', 'М10×35 · 4 шт.',
        'Каждая губка закреплена на траверсе двумя винтами.', '#ad4234');
      part('key', /^Шпонка/, 'Призматические шпонки', [k.b,k.h,k.l].join('×')+' мм · 2 шт.',
        'Одна шпонка соединяет вал со звёздочкой, другая — с траверсой.', '#c54814');
      return result;
    }
    const reduction = root.DRWA1.actual(R, false);
    part('motor', /^Электродвигатель/, 'Электродвигатель', R.motor.type + ' · ' + number(R.motor.P) + ' кВт',
      'Вращает входную половину муфты со скоростью ' + number(R.motor.n) + ' об/мин.', '#2467d0');
    part('coupling', /^Муфта/, 'Муфта', 'Упругая втулочно-пальцевая',
      'Соединяет вал двигателя с входным валом редуктора и смягчает толчки.', '#c54814');
    part('red', /^Редуктор/, 'Редуктор', 'Передаточное число ' + number(reduction.u),
      'Увеличивает крутящий момент и снижает частоту вращения до ' + number(reduction.n) + ' об/мин.', '#087b62');
    if (R.chn) {
      part('chain', /^Цепь/, 'Цепная передача', 'Цепь и две звёздочки',
        'Цепь передаёт вращение от ведущей звёздочки (' + R.chn.z1 + ' зуб.) к ведомой (' + R.chn.z2 + ' зуб.).', '#96600b');
    }
    part('sprocket', /^Звёздочка/, 'Ведущая звёздочка', 'На выходном валу',
      'Зацепляется с цепью и приводит её в движение.', '#96600b');
    part('drum', /барабан/, 'Вал с барабаном', 'Привод ленты',
      'Ведомая звёздочка вращает вал с барабаном. Барабан тянет ленту конвейера.', '#a53673');
    part('clamp', /^Ведущий зажим/, 'Ведущий зажим', 'Рабочий узел кантователя',
      'Получает вращение через цепную передачу и поворачивает заготовку.', '#a53673');
    part('frame', /^Рама/, 'Рама', 'Общая опора',
      'На раме закреплены двигатель и редуктор. Она удерживает их валы на одной оси.', '#7151ac');
    return result;
  }

  function element(tagName, cls, label) {
    const el = document.createElement(tagName);
    el.className = cls;
    if (label) el.textContent = label;
    if (tagName === 'button') el.type = 'button';
    return el;
  }

  function mount(dialog, d, spec, R) {
    const partsList = parts(d, spec, R);
    if (!partsList.length) return;
    const big = dialog.querySelector('.dw-big'), original = big.querySelector('svg');
    const zoom = dialog.querySelector('#dwzoom');
    const title=sheets[d.id]?.[1] || 'Узлы привода';
    const toggle = element('button', 'btn sm guide-toggle', title);
    toggle.setAttribute('aria-controls', 'drive-info');
    zoom.before(toggle);
    const workspace = element('div', 'guide-workspace');
    big.before(workspace);
    const stage = element('div','guide-stage');
    const panel = element('aside','guide-panel');
    panel.id = 'drive-info';
    panel.setAttribute('aria-label',title);
    workspace.append(big,panel);
    big.append(stage);
    stage.append(original);
    const head = element('div','guide-head');
    const reset = element('button','guide-reset','Показать все');
    head.append(element('strong','',title), reset);
    const list = element('div','guide-list'), info = element('div','guide-info');
    info.setAttribute('aria-live','polite');
    panel.append(head, list, info);
    const {W, H} = d.sh;
    // У редуктора до трёх десятков позиций. Постоянно показываем номера
    // основных деталей, остальные появляются при выборе или наведении.
    const main=p=>partsList.length<=8 || /^(val_|koleso_|housing|lid|drum|shaft|sprocket|bearing$)/.test(p.id);
    const layer = document.createElementNS(SVG, 'svg');
    layer.classList.add('guide-layer');
    layer.setAttribute('aria-hidden','true');
    layer.setAttribute('viewBox','0 0 ' + W + ' ' + H);
    stage.append(layer);
    let selected = null, preview = null;
    const hint = 'Выберите узел в списке или на листе. Цветом отмечены его контуры на всех видах.';
    function paint() {
      const active = preview || selected;
      reset.disabled = !selected;
      for (const p of partsList) {
        const marked=main(p) || active===p;
        p.pin.hidden=!marked;
        p.line.style.display=marked?'':'none';
        p.group.classList.toggle('is-secondary',!marked);
        p.row.setAttribute('aria-pressed',String(selected === p));
        p.row.classList.toggle('is-lit',active === p);
        for (const el of [p.group,p.pin]) {
          el.classList.toggle('is-muted',!!active && active !== p);
          el.classList.toggle('is-lit',active === p);
        }
      }
      const text = active ? active.title + '. ' + active.note : hint;
      if (info.textContent !== text) info.textContent = text;
    }
    function select(p) {
      preview = null;
      selected = selected === p ? null : p;
      paint();
      if (selected) selected.row.scrollIntoView({block:'nearest'});
      if (selected && big.classList.contains('zoom')) reveal(selected);
    }
    function reveal(p) {
      const pin = p.pin.getBoundingClientRect(), box = big.getBoundingClientRect();
      if (pin.left < box.left+14 || pin.right > box.right-14 || pin.top < box.top+14 || pin.bottom > box.bottom-14) {
        big.scrollBy(pin.left+pin.width/2-box.left-box.width/2, pin.top+pin.height/2-box.top-box.height/2);
      }
    }
    reset.onclick = () => select(null);
    for (const p of partsList) {
      const row = p.row = element('button','guide-row');
      row.style.setProperty('--part',p.color);
      const copy = element('span','guide-copy');
      copy.append(element('b','',p.title),element('small','',p.detail));
      row.append(element('span','guide-num',p.pos),copy);
      row.setAttribute('aria-label','Позиция ' + p.pos + '. ' + p.title);
      row.dataset.part = p.id;
      list.append(row);
      // Используем то же преобразование дуг и координат, что и у листа.
      // Слой рисуется отдельно, не добавляя примитивы на чертёж.
      const svg = root.DRWCORE.toSVG({W,H,p:p.lines}, {px:W});
      const tmp = document.createElement('template');
      tmp.innerHTML = svg;
      const group = p.group = document.createElementNS(SVG,'g');
      group.style.setProperty('--part',p.color);
      group.dataset.part = p.id;
      const paths = tmp.content.querySelectorAll('path');
      for (const path of paths) {
        path.classList.add('guide-ink');
        group.append(path);
      }
      const hit = document.createElementNS(SVG,'path');
      hit.setAttribute('d',Array.from(paths,path => path.getAttribute('d')).join(''));
      hit.classList.add('guide-hit');
      group.append(hit);
      const line = p.line = document.createElementNS(SVG,'line');
      line.setAttribute('x1',p.x);
      line.setAttribute('y1',p.y);
      group.append(line);
      layer.append(group);
      const pin = p.pin = element('button','guide-pin',p.pos);
      pin.title = p.title;
      pin.setAttribute('aria-label',p.title);
      pin.tabIndex = -1; // с клавиатуры доступны те же кнопки списка
      pin.style.setProperty('--part',p.color);
      pin.dataset.part = p.id;
      stage.append(pin);
      for (const el of [row,pin,group]) {
        el.addEventListener('pointermove',e => {
          if (e.pointerType === 'mouse' && preview !== p) { preview = p; paint(); }
        });
        el.addEventListener('pointerleave',() => {
          if (preview === p) { preview = null; paint(); }
        });
        el.addEventListener('click',() => select(p));
      }
    }
    // Начало выноски задано в миллиметрах, кнопки имеют постоянный
    // экранный размер. Разводим близкие номера при повороте и зуме.
    function fit() {
      if (!big.clientWidth || !big.clientHeight) return;
      const pad = 2*parseFloat(getComputedStyle(big).paddingLeft);
      const scale = big.classList.contains('zoom') ? Math.max(1800,big.clientWidth-pad)/W
        : Math.min((big.clientWidth-pad)/W,(big.clientHeight-pad)/H);
      const width = W*scale, height = H*scale;
      stage.style.width = width + 'px';
      stage.style.height = height + 'px';
      if (panel.hidden || scale <= 0) return;
      const occupied = [], space = (partsList.find(main)?.pin.offsetWidth || 28) + 6;
      for (const p of [...partsList].sort((a,b)=>Number(main(b))-Number(main(a)))) {
        const ax = p.x*scale, ay = p.y*scale;
        let best;
        for (const r of [1.1,1.7,2.4,3.2]) for (let i=0; i<12; i++) {
          const angle = (i+6)*Math.PI/6;
          const x = ax + space*r*Math.cos(angle), y = ay + space*r*Math.sin(angle);
          if (x<space/2 || x>width-space/2 || y<space/2 || y>height-space/2) continue;
          let cost = r + i/50;
          for (const q of occupied) if (Math.hypot(x-q.x,y-q.y)<space) cost+=100;
          for (const q of partsList) if (Math.hypot(x-q.x*scale,y-q.y*scale)<space*0.8) cost+=20;
          if (!best || cost<best.cost) best={x,y,cost};
        }
        const {x,y} = best || {x:ax,y:ay};
        if (main(p)) occupied.push({x,y});
        p.pin.style.left = x + 'px';
        p.pin.style.top = y + 'px';
        p.line.setAttribute('x2',x/scale);
        p.line.setAttribute('y2',y/scale);
      }
    }
    function visible(show) {
      panel.hidden = !show;
      workspace.classList.toggle('guide-on',show);
      toggle.setAttribute('aria-pressed',String(show));
      toggle.title = show ? 'Скрыть подсветку и список узлов' : 'Показать узлы на листе';
      preview = null;
      paint();
      fit();
    }
    toggle.onclick = () => visible(panel.hidden);
    zoom.addEventListener('click',() => {
      fit();
      if (big.classList.contains('zoom') && selected && !panel.hidden) reveal(selected);
    });
    const observer = new ResizeObserver(fit);
    observer.observe(big);
    visible(true);
    return () => observer.disconnect();
  }
  root.DRIVE_GUIDE = {isDrive, specFile, parts, mount};
})(window);
