/* Привязка простого разреза к проекции детали. Все координаты — мм,
   начало в левом нижнем углу листа. Координата плоскости всегда в системе модели. */
(function (root) {
  'use strict';
  const C = root.DRWCORE;
  const { operations } = root.MODEL_GEOMETRY;
  const box = p => p.assembly ? p.bounds : root.MODEL_GEOMETRY.box(p);
  // side задаёт сторону наблюдателя. У старых разрезов это всегда +axis.
  const sideOf = q => q?.side === -1 ? -1 : 1;
  const direction = (view,q) => -sideOf(q)*Math.sign(q.axis===view.u ? view.ku : view.kv);
  const models = new WeakMap(), projections = new WeakMap();
  function assemblies(model) {
    if (models.has(model)) return models.get(model);
    const result=[];
    function add(id,target,name,asm,parts) {
      if (!asm?.items?.length) return;
      const byFile=new Map(parts.map(p=>[p.file,p]));
      const bounds=root.KOMPAS.asmBox({parts,asm});
      if (!bounds) return;
      const code=id==='@motor' ? 'АИР' : target==='obshiy_vid' ? model.exported?.drive?.code : model.exported?.asm?.code;
      result.push({id,target,name,code,assembly:true,bounds,items:asm.items,byFile});
    }
    add('@assembly','reduktor_sb','Редуктор в сборе',model.asm,model.parts);
    add('@drive','obshiy_vid','Привод в сборе',model.exported?.drive,model.exported?.parts);
    // У всех деталей АИР одна система координат. Переносим начало на
    // заплечик вала и ориентируем мотор вдоль X для всех трёх заданий.
    const drive=model.exported?.drive;
    const shaft=drive?.items?.find(i=>i.file==='drive_air_shaft.m3d');
    if (shaft) {
      const along=shaft.axes.slice(0,3);
      const items=drive.items.filter(i=>/^drive_air_(?!mount_)/.test(i.file)).map(i=>{
        const [x,y,z]=i.pos.map((v,j)=>v-shaft.pos[j]);
        return {...i,pos:[x*along[0]+z*along[2],y,z*along[0]-x*along[2]],axes:[1,0,0,0,0,-1]};
      });
      add('@motor','air_motor','Электродвигатель АИР', {items},model.exported.parts);
    }
    models.set(model,result);
    return result;
  }

  function assemblyProjection(part,U,V,step,choice) {
    const items=[];
    for (const {file,pos,axes} of part.items) {
      const p=part.byFile.get(file), ops=p && operations(p), bounds=p && box(p);
      if (!ops?.length || !bounds) throw new Error('Нет геометрии '+file);
      // ГОСТ 2.305, п. 9.6. Продольный разрез сплошного вала или
      // крепежа показывает деталь целиком. Шарики не рассекаются.
      const longitudinal=choice && Math.abs(axes[choice.axis])<1e-6;
      const whole=['nut','washer'].includes(p.kind) || (longitudinal &&
        (p.id==='drive_air_shaft' || ['shaft','bolt','pin'].includes(p.kind) || /^key_|^drive_.*_key/.test(p.id)));
      const item={pos,axes,ops,box:bounds,whole,rgb:[0,0,0]};
      if (choice && p.kind==='bearing' && !p.geom.roller) {
        items.push({...item,ops:ops.slice(0,4)});
        const balls=ops.slice(4);
        for (let j=0;j<balls[0].loops.length;j++) {
          const [y,z]=balls[0].loops[j].c, r=balls.at(-1).b;
          items.push({...item,whole:true,box:[-r,y-r,z-r,r,y+r,z+r],
            ops:balls.map(o=>({...o,loops:[o.loops[j]]}))});
        }
      } else items.push(item);
    }
    return root.M3D.assemblyView(root.MODEL_RENDER.project(items,U,V,step,choice));
  }

  function project(part,U,V,step,choice) {
    // При изменении только масштаба или соседнего разреза уже построенный
    // контур используется повторно. Размер кэша ограничен на каждую модель.
    const key=[...U,...V,step,choice?.axis,choice?.at,sideOf(choice)].join('/');
    if (!projections.has(part)) projections.set(part,new Map());
    const cache=projections.get(part);
    if (!cache.has(key)) {
      const data=part.assembly ? assemblyProjection(part,U,V,step,choice)
        : (choice && root.BEVEL_SECTION?.project(part,U,V,choice)) ||
          // rayView измеряет глубину вдоль U × V, не вдоль положительной оси детали.
          root.M3D.rayView(operations(part),U,V,step,{cutAt:choice && sideOf(choice)*choice.at});
      if (cache.size>=16) cache.delete(cache.keys().next().value);
      cache.set(key,data);
    }
    return cache.get(key);
  }
  const unit = (i,s=1) => [0,1,2].map(j => j === i ? s : 0);
  const cross = ([a,b,c],[x,y,z]) => [b*z-c*y, c*x-a*z, a*y-b*x];
  const mid = (b,n) => (b[n] + b[n+3]) / 2;
  const scales = C.SCALE_STD.filter(([,label]) => !label.includes(','));
  const original = Symbol('original');
  const source = d => d?.[original] || d;
  const axes = v => [v.u, v.v];
  const inside = (a,b) => a.x1 >= b.x1 && a.y1 >= b.y1 && a.x2 <= b.x2 && a.y2 <= b.y2;
  const near = (a,b,pad) => a.x2+pad>b.x1 && a.x1-pad<b.x2 && a.y2+pad>b.y1 && a.y1-pad<b.y2;
  const blank = d => new C.Sheet(d.fmt, d.landscape);

  function viewOf(part, choice, d) {
    if (!d) return null;
    const view = source(d).sh.cutViews?.[choice.view || 0];
    return view?.part === part.id && axes(view).includes(choice.axis) ? view : null;
  }

  function basis(v, q) {
    const n = unit(q.axis,sideOf(q));
    if (q.axis === v.u) {
      const V = unit(v.v, Math.sign(v.kv));
      return [cross(V,n),V];
    }
    const U = unit(v.u, Math.sign(v.ku));
    return [U,cross(n,U)];
  }

  function render(sh, data, k, dx, dy) {
    const point = ([s,t]) => [dx+s*k,dy+t*k];
    data.lines.forEach(line => sh.poly(line.map(point),1,false));
    data.axes?.forEach(line => sh.poly(line.map(point),3,false));
    data.thin?.forEach(line => sh.poly(line.map(point),2,false));
    data.hatches?.forEach(h=>sh.hatch(h.rings.map(r=>r.map(point)),{ang:h.ang,step:h.step}));
    data.arcs.forEach(([s,t,r,l,h]) => {
      if (h-l >= 359.99) sh.circle(dx+k*s,dy+k*t,k*r);
      else sh.arc(dx+k*s,dy+k*t,k*r,l,h);
    });
    if (data.rings) {
      const rings = data.rings.map(r => r.map(point));
      sh.hatch(rings);
    }
  }

  // У самостоятельного листа проекцию строим по тем же операциям, что и срез.
  function reference(part, axis, format) {
    const b = box(part), v = (axis+2)%3, u = (axis+1)%3;
    const length = i => b[i+3]-b[i];
    const sh = new C.Sheet(format || (part.id==='@motor'?'A3':part.assembly?'A1':'A3'),true);
    // Рядом или друг над другом. Рамка, штамп, буквы и стрелки занимают
    // постоянное место в миллиметрах, независимо от масштаба модели.
    const rev=sh.reserved(), left=sh.frame.x1+8, bottom=sh.stamp.y2+8;
    const right=(sh.landscape?sh.frame.x2:rev.x1)-8, top=(sh.landscape?rev.y1:sh.frame.y2)-8;
    const w=right-left, h=top-bottom;
    const row=Math.min((w-38)/(length(axis)+length(u)),(h-44)/length(v));
    const stack=Math.min((w-30)/length(axis),(w-12)/length(u),(h-74)/(2*length(v)));
    const [k,scale] = scales.find(([s]) => s<=Math.max(row,stack)) || scales.at(-1);
    const across=k<=row;
    const cx=across ? right-14-k*length(axis)/2 : (left+right)/2;
    const cy=across ? (bottom+top)/2 : top-20-k*length(v)/2;
    const x = cx-k*mid(b,axis), y = cy-k*mid(b,v);
    const bounds = [x+k*b[axis],y+k*b[v],x+k*b[axis+3],y+k*b[v+3]];
    // Сборка строится по сетке: шаг 0,06 мм на листе вместо 0,12.
    const data = project(part,unit(axis),unit(v),(part.assembly ? 0.06 : 0.12)/k);
    render(sh,data,k,x,y);
    sh.cutViews = [{part:part.id,x,y,u:axis,v,ku:k,kv:k,bounds}];
    const id = 'section_' + (part.target || part.id);
    return { sh, id, file:id+'.cdw', name:part.name+'\nРазрез А–А', code:part.code || part.id,
      fmt:sh.fmt, landscape:sh.landscape, scale, material:part.material || '' };
  }

  function occupied(sh) {
    const blocks = [sh.stamp,sh.reserved()];
    sh.p.forEach((q,i) => {
      if (q.t === 'B') blocks.push({x1:q.a[0],y1:q.a[1],x2:q.a[2],y2:q.a[3]});
      else if (q.t !== 'D' && q.t !== 'K') {
        const b = sh.bbox(i,i+1);
        if (b.x1 <= b.x2) blocks.push({...b,q});
      }
    });
    return blocks;
  }

  // Габарит наклонной линии или штриховки может захватывать значительное
  // пустое поле. Вблизи стрелки проверяем сами отрезки и круги.
  function hitsMark(b, r) {
    if (!near(b,r,0)) return false;
    const q = b.q;
    if (q?.t === 'L') return C.segHitsRect(...q.a,r);
    if (q?.t === 'H') {
      for (let i=0;i+3<q.l.length;i+=4)
        if (C.segHitsRect(q.l[i],q.l[i+1],q.l[i+2],q.l[i+3],r)) return true;
      return false;
    }
    if (q?.t === 'A') {
      // Строим хорды со стрелой до 0,1 мм, меньше запаса по краям.
      const [x,y,R,a,z] = q.a, arc = ((z-a)%360+360)%360 || 360;
      const n = Math.ceil(arc*C.D2R / (2*Math.acos(1-Math.min(1,0.1/R))));
      let ax = x+R*Math.cos(a*C.D2R), ay = y+R*Math.sin(a*C.D2R);
      for (let i=1;i<=n;i++) {
        const t=(a+arc*i/n)*C.D2R, bx=x+R*Math.cos(t), by=y+R*Math.sin(t);
        if (C.segHitsRect(ax,ay,bx,by,r)) return true;
        ax=bx; ay=by;
      }
      return false;
    }
    if (q?.t === 'C') {
      const [x,y,R] = q.a;
      return Math.hypot(Math.max(r.x1-x,0,x-r.x2),Math.max(r.y1-y,0,y-r.y2)) <= R;
    }
    return true;
  }

  // Габарит сборки меняется от одного узла к другому. Штрихи вынесены
  // за край контура в месте разреза, а не за самый высокий узел.
  function localEdges(sh, view, x, horizontal) {
    const [l,b,r,t] = horizontal ? view.bounds : [1,0,3,2].map(i=>view.bounds[i]);
    let low = Infinity, high = -Infinity;
    const include=y=>{
      if (y<b-0.01 || y>t+0.01) return;
      low = Math.min(low,y); high = Math.max(high,y);
    };
    for (const q of sh.p) {
      if (q.s !== 1 || q.g !== undefined || !q.a) continue;
      const [x1,y1,x2,y2]=horizontal ? q.a : [q.a[1],q.a[0],q.a[3],q.a[2]];
      if (q.t==='C' || q.t==='A') {
        const radius=q.a[2], dy=Math.sqrt(radius*radius-(x-x1)**2);
        if (Number.isFinite(dy)) { include(y1-dy); include(y1+dy); }
        continue;
      }
      if (q.t!=='L') continue;
      if (x1===x2 || x<Math.min(x1,x2) || x>Math.max(x1,x2)) continue;
      if (Math.min(x1,x2)<l-0.01 || Math.max(x1,x2)>r+0.01) continue;
      include(y1+(x-x1)*(y2-y1)/(x2-x1));
    }
    return high-low>1 ? [low,high] : [b,t];
  }

  // Разомкнутая линия. Стрелки в 2,5 мм от наружного конца штриха,
  // буквы с внешней стороны. Подбираем отступ для каждого конца отдельно.
  function arrows(d, sh, view, choice, letter, blocks, native=true) {
    const horizontal = choice.axis === view.u;
    const cut = horizontal ? view.x+choice.at*view.ku : view.y+choice.at*view.kv;
    const dir = direction(view,choice);
    const pt = (a,b) => horizontal ? [a,b] : [b,a];
    const index = horizontal ? 1 : 0;
    const edges = (horizontal && /^val_/.test(d.id) && view.v===2) || view.part.startsWith('@')
      ? localEdges(sh,view,cut,horizontal) : [view.bounds[index],view.bounds[index+2]];
    const rect = (a,b,c,e,p=0) => {
      const [x1,y1] = pt(Math.min(a,c)-p,Math.min(b,e)-p);
      const [x2,y2] = pt(Math.max(a,c)+p,Math.max(b,e)+p);
      return {x1,y1,x2,y2};
    };
    const others = (sh.cutViews||[]).filter(v=>v!==view).map(({bounds:[x1,y1,x2,y2]})=>({x1,y1,x2,y2}));
    const corridor = rect(cut-19,edges[0]-120,cut+19,edges[1]+120);
    const obstacles = blocks.concat(others).filter(b=>near(b,corridor,0));
    const clear = r => inside(r,sh.frame) && !obstacles.some(b=>hitsMark(b,r));
    const w = C.tw(letter,5)/2, wa = horizontal ? w : 2.5, wb = horizontal ? 2.5 : w;
    const startIndex=sh.p.length, firstBlock=blocks.length, ends=[];
    for (const side of [-1,1]) {
      const edge = edges[side>0?1:0];
      let found = false;
      for (let gap=2.5;gap<=95 && !found;gap+=0.5) {
        const start = edge+side*gap, end = start+side*8, tip = end-side*2.5;
        if (others.some(b=>near(b,rect(cut,edge,cut,end),0.8))) break;
        if (!clear(rect(cut,start,cut,end,0.9))) continue;
        // В КОМПАС 25 габариты ICutLine вместе с буквами выходят за
        // начальные точки штрихов. Учитываем их и в поиске места под вид.
        const ext=horizontal && side>0 ? 18 : 15;
        const tailLength=!horizontal && dir<0 ? 16.6 : 15;
        const limits=native ? [rect(cut,start,cut,start+side*ext,0.9),
          rect(cut,start,cut-dir*tailLength,start,0.9)] : [];
        if (!limits.every(clear)) continue;
        for (const tail of [11,8,6.5]) {
          if (!clear(rect(cut-dir*tail,tip,cut,tip,0.9)) ||
              !clear(rect(cut-dir*4,tip-0.7,cut,tip+0.7,0.9))) continue;
          for (const [a,b] of [[7,3.8],[4.4,1.8],[tail,1.8],[tail+3.6,-1.7]]) {
            const u = cut-dir*a, v = end+side*b;
            if (!clear(rect(u-wa,v-wb,u+wa,v+wb,1))) continue;
            const mark = blank(d);
            mark.line(...pt(cut,start),...pt(cut,end));
            mark.line(...pt(cut-dir*tail,tip),...pt(cut,tip),2);
            mark.arrow(...pt(cut,tip),(horizontal?0:90)+(dir<0?180:0),4,1.4);
            mark.text(...pt(u,v),letter,{h:5,anchor:'cm'});
            sh.p.push(...mark.p);
            ends.push(pt(cut,start));
            blocks.push(mark.bbox(),...limits);
            found = true;
            break;
          }
          if (found) break;
        }
      }
      if (!found) {
        sh.p.length=startIndex;
        blocks.length=firstBlock;
        // На тесном листе оставляем точные штрихи, стрелки и буквы,
        // если стандартный объект КОМПАС задел бы другие обозначения.
        return native && arrows(d,sh,view,choice,letter,blocks,false);
      }
    }
    if (!native) return true;
    // КОМПАС получает объект «Линия разреза» с его направлением взгляда.
    // Сохраняем графику той же группы для режима «отрезками» и PDF.
    const g='section_'+letter;
    for (let i=startIndex;i<sh.p.length;i++) sh.p[i].g=g;
    if (horizontal) ends.reverse();
    sh.p.push({t:'D',k:'C',g,a:ends.flat(),s:letter,h:5,look:dir>0?'r':'l'});
    return true;
  }

  // Карта свободного места с префиксными суммами. Округление наружу
  // оставляет запас и около наклонных линий, рамки и основной надписи.
  function space(sh, blocks, view, choice) {
    const step = 2, nx = Math.ceil(sh.W/step)+1, ny = Math.ceil(sh.H/step)+1;
    const grid = new Int32Array(nx*ny);
    for (const b of blocks) {
      const x1 = Math.max(0,Math.floor((b.x1-3)/step)), x2 = Math.min(nx-1,Math.ceil((b.x2+3)/step));
      const y1 = Math.max(0,Math.floor((b.y1-3)/step)), y2 = Math.min(ny-1,Math.ceil((b.y2+3)/step));
      if (x1>=x2 || y1>=y2) continue;
      for (let y=y1+1;y<=y2;y++) grid.fill(1,y*nx+x1+1,y*nx+x2+1);
    }
    for (let y=1;y<ny;y++) for (let x=1;x<nx;x++) {
      const i=y*nx+x;
      grid[i]+=grid[i-1]+grid[i-nx]-grid[i-nx-1];
    }
    const [l,b,r,t] = view.bounds;
    const horizontal = choice.axis === view.u, dir = direction(view,choice);
    return function find(width,height) {
      const w=Math.ceil(width/step), h=Math.ceil(height/step);
      let best, cost=Infinity;
      for (let y=5; (y+h)*step<=sh.H-10; y++) for (let x=13; (x+w)*step<=sh.W-10; x++) {
        const i=y*nx+x;
        if (grid[i+h*nx+w]-grid[i+h*nx]-grid[i+w]+grid[i]) continue;
        const dx=(x+w/2)*step-(l+r)/2, dy=(y+h/2)*step-7-(t+b)/2;
        const along=horizontal?dx:dy, across=horizontal?dy:dx;
        const score=Math.abs(across)*3+Math.abs(along)+(along*dir<=0?sh.W:0);
        if (score<cost) { best=[x*step,y*step]; cost=score; }
      }
      return best;
    };
  }

  // Предпочитаем начальную линию, у которой стрелки поместятся с обеих
  // сторон. При ручном переключении стороны координату не меняем.
  function initialAt(view,axis) {
    const [l,b,r,t]=view.bounds, [x,y]=view.focus || [(l+r)/2,(b+t)/2];
    return Number((axis===view.u ? (x-view.x)/view.ku : (y-view.y)/view.kv).toFixed(3));
  }
  function initialPosition(d,view,existing=[],preferred,side=1) {
    const directions=axes(view);
    if (view.v===preferred) directions.reverse();
    const blocks=occupied(d.sh);
    const test=blank(d);
    test.cutViews=d.sh.cutViews;
    test.p.push(...d.sh.p);
    let fallback;
    const fits=(axis,at,side)=>{
      test.p.length=d.sh.p.length;
      return arrows(d,test,view,{axis,at,side},'А',blocks.slice());
    };
    for (const shift of [0,-.04,.04,-.09,.09,-.15,.15,-.22,.22,-.32,.32]) {
      for (const axis of directions) {
        const i=axis===view.u?0:1, k=i?view.kv:view.ku;
        const span=view.bounds[i+2]-view.bounds[i];
        const at=Number((initialAt(view,axis)+shift*span/k).toFixed(3));
        const pos=(i?view.y:view.x)+at*k;
        if (pos<=view.bounds[i] || pos>=view.bounds[i+2] ||
            existing.some(q=>q.axis===axis && Math.abs(q.at-at)<0.01)) continue;
        if (!fits(axis,at,side)) continue;
        if (fits(axis,at,-side)) return {axis,at};
        fallback ||= {axis,at};
      }
    }
    return fallback || {axis:view.u,at:initialAt(view,view.u)};
  }

  // Старые настройки содержали один объект вместо списка. Номер записи
  // не зависит от её положения в массиве или буквы на текущем чертеже.
  function entries(value) {
    const list=Array.isArray(value)?value:value?[value]:[];
    return list.map((q,i)=>({...q,uid:Number.isSafeInteger(q.uid) && q.uid>0 ? q.uid:i+1}));
  }
  function albumId(part,choice) {
    return 'section_'+(part.target || part.id)+(choice.uid>1?'_'+choice.uid:'');
  }
  const formats=d=>C.FMT_ORDER.filter(f=>f!==d?.fmt);
  const rebuilders=new WeakMap();
  function bindSource(d,draw) {
    const cache=new Map();
    rebuilders.set(d,(fmt,kMax)=>{
      const key=fmt+'/'+kMax;
      if (!cache.has(key)) cache.set(key,draw(fmt,kMax));
      return cache.get(key);
    });
  }
  const alphabet=[...'АБВГДЕЖИКЛМНПРСТУФЦЧШЩЭЮЯ'];
  const message=(q,error)=>({uid:q.uid,error});
  function prepare(part,choices,d) {
    const b=box(part), sheet=blank(d);
    if (!b || (!part.assembly && !operations(part))) return {error:'Геометрия недоступна.'};
    d.sh.finalize();
    sheet.p.push(...d.sh.p);
    sheet._fin=true;
    sheet.cutViews=d.sh.cutViews;
    sheet.hatchN=d.sh.hatchN;
    const blocks=occupied(sheet);
    const used=new Set();
    for (const q of sheet.p) {
      if (q.t==='T' && /^[А-Я](?:$|[–—-]|\s+\()/.test(q.s)) used.add(q.s[0]);
    }
    const letters=new Map();
    for (const q of choices) {
      if (q.target && alphabet.includes(q.letter) && !used.has(q.letter)) {
        letters.set(q.uid,q.letter);
        used.add(q.letter);
      }
    }
    const jobs=[];
    for (const q of choices) {
      const {axis,at}=q;
      const view=viewOf(part,q.target?q:{axis},d);
      if (!view || (q.target && q.target!==d.id)) return message(q,'Укажите плоскость на доступном виде.');
      if (!Number.isFinite(at) || at<=b[axis] || at>=b[axis+3]) return message(q,'Выберите точку внутри модели.');
      if (jobs.some(j=>j.q.axis===axis && sideOf(j.q)===sideOf(q) && Math.abs(j.q.at-at)<0.001)) {
        return message(q,'Такой разрез уже есть на листе. Сместите линию.');
      }
      const letter=letters.get(q.uid) || alphabet.find(s=>!used.has(s));
      if (!letter) return message(q,'На листе закончились свободные обозначения.');
      used.add(letter);
      if (!arrows(d,sheet,view,q,letter,blocks)) return message(q,
        'Нет места для стрелок. Сместите линию или выберите другую проекцию.');
      jobs.push({q,letter,view});
    }
    for (const {bounds:[x1,y1,x2,y2]} of sheet.cutViews) blocks.push({x1,y1,x2,y2});
    sheet._pre=[...(d.sh._pre || d.sh.p),...sheet.p.slice(d.sh.p.length)];
    for (const job of jobs) {
      const {view,q}=job;
      const [U,V]=basis(view,q), base=Math.abs(view.ku);
      const fixed=scales.find(s=>s[1]===q.scale);
      job.scales=fixed ? [fixed] : scales.filter(([k])=>q.scale==='max' || k<=base+1e-6);
      if (!job.scales.length) job.scales=[scales.at(-1)];
      const detail=fixed?.[0] || (q.scale==='max'?Math.max(1,base):base);
      // Сборка строится по сетке, поэтому ей нужен более мелкий шаг.
      const data=project(part,U,V,part.assembly ? 0.06/detail : Math.max(0.04,0.12/detail),q);
      if (!data.rings?.length && !data.hatches?.length) return message(q,'Плоскость проходит мимо материала. Сместите линию.');
      const face=blank(d);
      render(face,data,1,0,0);
      const area=face.bbox();
      job.data=data;
      job.area=area;
      job.size=Math.max(area.x2-area.x1,area.y2-area.y1)*job.scales[0][0];
    }
    // В первую очередь резервируем место под разрезы с указанным вручную масштабом.
    jobs.sort((a,b)=>Number(b.scales.length===1)-Number(a.scales.length===1) || b.size-a.size);
    return {sheet,blocks,jobs};
  }

  // На увеличенном формате смещаем весь комплект как единое целое,
  // включая размеры КОМПАС и координаты, по которым ставят следующий разрез.
  function centerGroup(sh,results) {
    const b=sh.bbox(), f=sh.frame;
    const dx=(f.x1+f.x2-b.x1-b.x2)/2, dy=(f.y1+f.y2-b.y1-b.y2)/2;
    const keep=[sh.stamp,sh.reserved()];
    const safe=(x,y)=>occupied(sh).slice(2).every(r=>{
      const moved={x1:r.x1+x,y1:r.y1+y,x2:r.x2+x,y2:r.y2+y};
      return inside(moved,f) && !keep.some(z=>near(z,moved,3));
    });
    const offset=[[dx,dy],[dx,0],[0,dy]].find(([x,y])=>safe(x,y));
    if (!offset) return;
    const [x,y]=offset, shift=q=>root.DRAWINGS.shiftPrim(q,x,y);
    const translate=r=>r.map((v,i)=>v+offset[i%2]);
    sh.p=sh.p.map(shift);
    sh._pre=sh._pre.map(shift);
    sh.cutViews=sh.cutViews.map(v=>({...v,x:v.x+x,y:v.y+y,bounds:translate(v.bounds),
      ...(v.focus?{focus:translate(v.focus)}:{})}));
    for (const q of results) q.rect=translate(q.rect);
  }

  function pack(prepared,d,fmt,reduce) {
    const {jobs,sheet}=prepared, blocks=prepared.blocks.slice();
    const sh=new C.Sheet(fmt,fmt===d.fmt ? d.landscape:true);
    sh.p.push(...sheet.p);
    sh._fin=true;
    sh._pre=sheet._pre.slice();
    sh.hatchN=sheet.hatchN;
    sh.cutViews=sheet.cutViews;
    blocks.push(sh.stamp,sh.reserved());
    const results=[];
    for (const job of jobs) {
      const {q,letter,view,data,area}=job;
      const find=space(sh,blocks,view,q);
      let placed=false;
      for (const [k,scale] of job.scales.slice(Math.min(reduce,job.scales.length-1))) {
        const w=(area.x2-area.x1)*k, h=(area.y2-area.y1)*k;
        if (Math.max(w,h)<12 && k<job.scales[0][0]) break;
        const caption=letter+'–'+letter+(scale===d.scale?'':' ('+scale+')');
        const width=Math.max(w,C.tw(caption,7));
        const place=find(width+8,h+22);
        if (!place) continue;
        const x=place[0]+4+width/2, y=place[1]+4;
        const extra=blank(d);
        extra.hatchN=sh.hatchN;
        render(extra,data,k,x-k*(area.x1+area.x2)/2,y-k*area.y1);
        extra.text(x,y+h+6,caption,{h:7,anchor:'cb'});
        extra.finalize();
        const rect=[x-width/2,y,x+width/2,y+h+13];
        const reserved={x1:place[0],y1:place[1],x2:place[0]+width+8,y2:place[1]+h+22};
        if (!inside(extra.bbox(),reserved)) continue;
        blocks.push(reserved);
        sh._pre.push(...extra._pre);
        sh.p.push(...extra.p);
        sh.hatchN=extra.hatchN;
        results.push({uid:q.uid,letter,caption,scale,rect});
        placed=true;
        break;
      }
      if (!placed) return message(q,'Не хватает места для разреза '+letter+'–'+letter+
        '. Выберите меньший масштаб, больший формат или отдельный лист.');
    }
    if (fmt!==d.fmt) centerGroup(sh,results);
    const output={...d,sh,fmt,landscape:sh.landscape,sections:results};
    output[original]=d;
    return {sheet:output,results};
  }

  function layout(part,group,d,sizes) {
    const prepared=prepare(part,group,d);
    if (prepared.error) return prepared;
    let last;
    for (const fmt of sizes) {
      const retries=group.length>1 ? Math.max(...prepared.jobs.map(j=>j.scales.length)) : 1;
      for (let reduce=0;reduce<retries;reduce++) {
        last=pack(prepared,d,fmt,reduce);
        if (last.sheet) return last;
      }
    }
    return last;
  }

  function compose(part,choices,target) {
    if (!target) return {error:'Исходный лист недоступен.'};
    const d=source(target), group=entries(choices);
    if (!group.length) return {sheet:d,results:[]};
    const requested=new Set(group.map(q=>q.format).filter(Boolean));
    if (requested.size>1) return {error:'Для всех разрезов на одном чертеже нужен общий формат.'};
    const [fmt]=requested;
    if (fmt && fmt!==d.fmt && !formats().includes(fmt)) return {error:'Недоступный формат листа.'};
    const bigger=formats(d).filter(f=>C.FMT[f][0]>=d.sh.W && C.FMT[f][1]>=d.sh.H);
    if (!fmt) return layout(part,group,d,part.assembly || !group.some(q=>q.target) ? [d.fmt] : [d.fmt,...bigger]);
    if (fmt===d.fmt || bigger.includes(fmt)) return layout(part,group,d,[fmt]);

    // У меньшего листа другая компоновка и масштаб, но плоскость остаётся
    // в координатах модели. Не обрезаем исходные виды и не растягиваем штамп.
    const rebuild=rebuilders.get(d), sourceViews=d.sh.cutViews || [];
    const sameView=(a,b)=>a.part===b.part && a.u===b.u && a.v===b.v && a.label===b.label;
    let last, kMax=part.assembly ? ({A2:0.5,A3:0.25,A4:0.1})[fmt] : undefined;
    for (let i=0;rebuild && i<3;i++) {
      const page=rebuild(fmt,kMax);
      if (!page) break;
      const views=page.sh.cutViews;
      if (views.length===sourceViews.length && views.every((v,i)=>sameView(v,sourceViews[i]))) {
        last=layout(part,group,page,[fmt]);
        if (last.sheet) {
          last.sheet[original]=d;
          const issues=root.DRWLINT?.lint(last.sheet.sh);
          if (issues?.length) last.sheet.sectionWarning='Проверьте обозначения на '+
            C.fmtName(fmt)+' — '+issues[0].msg+'.';
          return last;
        }
      }
      const k=scales.find(s=>s[1]===page.scale)?.[0];
      if (!k || k<=0.05 || k>kMax) break;
      kMax=k-1e-6;
    }
    return last || {error:'Исходный чертёж не помещается на '+C.fmtName(fmt)+
      '. Выберите отдельный лист для разреза или больший формат.'};
  }
  function build(part,choice,target,ref) {
    if (!choice.target) {
      const b=box(part);
      if (!b || ![0,1,2].includes(choice.axis) || !Number.isFinite(choice.at) ||
          choice.at<=b[choice.axis] || choice.at>=b[choice.axis+3]) return {error:'Выберите точку внутри модели.'};
      if (choice.format && !formats().includes(choice.format)) return {error:'Недоступный формат листа.'};
      target=ref && ref.sh.cutViews?.[0]?.u===choice.axis && (!choice.format || ref.fmt===choice.format)
        ? ref : reference(part,choice.axis,choice.format);
    }
    const group=compose(part,[choice],target);
    if (group.error) return group;
    if (!choice.target) {
      const id=albumId(part,choice);
      Object.assign(group.sheet,{id,file:id+'.cdw',sectionUid:choice.uid || 1});
    }
    return {sheet:group.sheet,...group.results[0]};
  }

  root.MODEL_CUTS={source,reference,viewOf,sideOf,direction,initialAt,initialPosition,build,compose,entries,box,assemblies,albumId,scales,formats,bindSource};
})(window);
