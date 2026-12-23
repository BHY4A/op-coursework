/* Привязка простого разреза к проекции детали. Все координаты — мм,
   начало в левом нижнем углу листа. Наблюдатель со стороны +axis. */
(function (root) {
  'use strict';
  const C = root.DRWCORE;
  const { operations, box } = root.MODEL_GEOMETRY;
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

  function basis(v, axis) {
    const n = unit(axis);
    if (axis === v.u) {
      const V = unit(v.v, Math.sign(v.kv));
      return [cross(V,n),V];
    }
    const U = unit(v.u, Math.sign(v.ku));
    return [U,cross(n,U)];
  }

  function render(sh, data, k, dx, dy) {
    const point = ([s,t]) => [dx+s*k,dy+t*k];
    data.lines.forEach(line => sh.poly(line.map(point),1,false));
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
  function reference(part, axis) {
    const b = box(part), v = (axis+2)%3, u = (axis+1)%3;
    const length = i => b[i+3]-b[i];
    const limit = Math.min(148/length(axis),150/length(v),150/length(u));
    const [k,scale] = scales.find(([s]) => s<=limit) || scales.at(-1);
    const sh = new C.Sheet('A3',true);
    const x = 312-k*mid(b,axis), y = 172-k*mid(b,v);
    const bounds = [x+k*b[axis],y+k*b[v],x+k*b[axis+3],y+k*b[v+3]];
    const data = root.M3D.rayView(operations(part),unit(axis),unit(v),0.25/k);
    render(sh,data,k,x,y);
    sh.cutViews = [{part:part.id,x,y,u:axis,v,ku:k,kv:k,bounds}];
    const id = 'section_' + part.id;
    return { sh, id, file:id+'.cdw', name:part.name+'\nРазрез А–А', code:part.code || part.id,
      fmt:'A3', landscape:true, scale, material:part.material || '' };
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

  // На валу вылет штриха определяется наружным диаметром именно там,
  // где проведено сечение, с учётом уступов, фасок и образующей конуса.
  function shaftEdges(sh, view, x) {
    const [l,b,r,t] = view.bounds;
    let low = Infinity, high = -Infinity;
    for (const q of sh.p) {
      if (q.t !== 'L' || q.s !== 1 || q.g !== undefined) continue;
      const [x1,y1,x2,y2] = q.a;
      if (x1===x2 || x<Math.min(x1,x2) || x>Math.max(x1,x2)) continue;
      if (Math.min(x1,x2)<l-0.01 || Math.max(x1,x2)>r+0.01) continue;
      const y = y1+(x-x1)*(y2-y1)/(x2-x1);
      if (y<b-0.01 || y>t+0.01) continue;
      low = Math.min(low,y); high = Math.max(high,y);
    }
    return low<view.y && high>view.y ? [low,high] : [b,t];
  }

  // Разомкнутая линия. Стрелки в 2,5 мм от наружного конца штриха,
  // буквы с внешней стороны. Подбираем отступ для каждого конца отдельно.
  function arrows(d, sh, view, choice, letter, blocks) {
    const horizontal = choice.axis === view.u;
    const cut = horizontal ? view.x+choice.at*view.ku : view.y+choice.at*view.kv;
    const dir = -Math.sign(horizontal ? view.ku : view.kv);
    const pt = (a,b) => horizontal ? [a,b] : [b,a];
    const index = horizontal ? 1 : 0;
    const edges = horizontal && /^val_/.test(d.id) && view.v===2
      ? shaftEdges(sh,view,cut) : [view.bounds[index],view.bounds[index+2]];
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
    for (const side of [-1,1]) {
      const edge = edges[side>0?1:0];
      let found = false;
      for (let gap=2.5;gap<=95 && !found;gap+=0.5) {
        const start = edge+side*gap, end = start+side*8, tip = end-side*2.5;
        if (others.some(b=>near(b,rect(cut,edge,cut,end),0.8))) break;
        if (!clear(rect(cut,start,cut,end,0.9))) continue;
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
            blocks.push(mark.bbox());
            found = true;
            break;
          }
          if (found) break;
        }
      }
      if (!found) return false;
    }
    return true;
  }

  // Карта свободного места с префиксными суммами. Округление наружу
  // оставляет запас и около наклонных линий, рамки и основной надписи.
  function space(sh, blocks, view, axis) {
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
    const horizontal = axis === view.u, direction = -Math.sign(horizontal ? view.ku : view.kv);
    return function find(width,height) {
      const w=Math.ceil(width/step), h=Math.ceil(height/step);
      let best, cost=Infinity;
      for (let y=5; (y+h)*step<=sh.H-10; y++) for (let x=13; (x+w)*step<=sh.W-10; x++) {
        const i=y*nx+x;
        if (grid[i+h*nx+w]-grid[i+h*nx]-grid[i+w]+grid[i]) continue;
        const dx=(x+w/2)*step-(l+r)/2, dy=(y+h/2)*step-7-(t+b)/2;
        const along=horizontal?dx:dy, across=horizontal?dy:dx;
        const score=Math.abs(across)*3+Math.abs(along)+(along*direction<=0?sh.W:0);
        if (score<cost) { best=[x*step,y*step]; cost=score; }
      }
      return best;
    };
  }

  // При открытии редактора ищем направление со свободным местом для
  // стрелок у центра проекции. Выбранную пользователем координату не двигаем.
  function initialAxis(d,view) {
    const [l,b,r,t]=view.bounds;
    for (const [axis,at] of [[view.u,((l+r)/2-view.x)/view.ku],[view.v,((b+t)/2-view.y)/view.kv]]) {
      const test=blank(d);
      test.cutViews=d.sh.cutViews;
      test.p.push(...d.sh.p);
      if (arrows(d,test,view,{axis,at},'А',occupied(test))) return axis;
    }
    return view.u;
  }
  function build(part, choice, target, ref) {
    const b = box(part), {axis,at} = choice;
    if (!b || !operations(part) || ![0,1,2].includes(axis) || !Number.isFinite(at) ||
        at<=b[axis] || at>=b[axis+3]) return {error:'Выберите точку внутри детали.'};
    const inline = !!choice.target;
    if (inline && (!target || target.id!==choice.target)) return {error:'Исходный лист недоступен.'};
    const d = inline ? source(target) : ref || reference(part,axis);
    const view = viewOf(part,inline ? choice : {axis},d);
    if (!view) return {error:'Укажите плоскость на доступном виде детали.'};
    const sh = blank(d);
    d.sh.finalize();
    sh.p.push(...d.sh.p);
    sh.hatchN = d.sh.hatchN;
    sh.cutViews = d.sh.cutViews;
    sh._fin = true;
    const letter = [...'АБВГДЕЖИКЛМНПРСТУФХЦЧШЩЭЮЯ'].find(s => !sh.p.some(q =>
      q.t==='T' && (q.s===s || q.s.startsWith(s+'–') || q.s.startsWith(s+'-') || q.s.startsWith(s+'—'))));
    const blocks = occupied(sh);
    if (!arrows(d,sh,view,choice,letter,blocks)) return {error:inline
      ? 'Нет места для стрелок. Сместите линию или выберите отдельный лист.'
      : 'Нет места для стрелок. Измените направление или положение линии.'};
    const [U,V] = basis(view,axis);
    const baseScale = Math.abs(view.ku);
    const data = root.M3D.rayView(operations(part),U,V,Math.max(0.06,0.26/baseScale),{cutAt:at});
    if (!data.rings.length) return {error:'Плоскость проходит мимо материала. Сместите линию.'};
    for (const {bounds:[x1,y1,x2,y2]} of sh.cutViews) blocks.push({x1,y1,x2,y2});
    const find = space(sh,blocks,view,axis);
    for (const [k,scale] of scales) {
      if (k>baseScale+1e-6) continue;
      const face=blank(d);
      render(face,data,k,0,0);
      const rect=face.bbox(), w=rect.x2-rect.x1, h=rect.y2-rect.y1;
      if (Math.max(w,h)<12 && k<baseScale) break;
      const caption = letter+'–'+letter+(scale===d.scale?'':' ('+scale+')');
      const width = Math.max(w,C.tw(caption,7));
      const place = find(width+8,h+22);
      if (!place) continue;
      const x=place[0]+4+width/2, y=place[1]+4;
      const extra=blank(d);
      extra.hatchN=sh.hatchN;
      render(extra,data,k,x-(rect.x1+rect.x2)/2,y-rect.y1);
      extra.text(x,y+h+6,caption,{h:7,anchor:'cb'});
      extra.finalize();
      // Макрос КОМПАС берёт полные осевые до разрывов под надписями.
      sh._pre=[...(d.sh._pre || d.sh.p),...sh.p.slice(d.sh.p.length),...extra._pre];
      sh.p.push(...extra.p);
      sh.hatchN=extra.hatchN;
      const sheet = {...d,sh};
      if (inline) sheet[original]=d;
      return {sheet,caption,scale,rect:[x-width/2,y,x+width/2,y+h+13]};
    }
    return {error:'Для разреза нет свободного места. Выберите отдельный лист или больший формат.'};
  }

  root.MODEL_CUTS = { source, reference, viewOf, initialAxis, build };
})(window);
