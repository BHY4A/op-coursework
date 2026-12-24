/* Листы задания 1. Поворот наблюдателя вокруг вертикали на 180°.
   Проецируем контуры до нанесения обозначений, поэтому текст читается
   в обычном направлении, а размеры остаются объектами КОМПАС. */
(function (root) {
  'use strict';
  const C = root.DRWCORE, DR = root.DRAWINGS;
  const nf = (x, d = 0) => C.fmtNum(x, d);
  const flip = ([x, y]) => [-x, y];
  function faceLeft(sh, items) {
    for (const q of sh.p) {
      const a = q.a;
      if (q.t === 'L') q.a = [-a[0], a[1], -a[2], a[3]];
      if (q.t === 'C') q.a = [-a[0], a[1], a[2]];
      if (q.t === 'A') q.a = [-a[0], a[1], a[2], 180 - a[4], 180 - a[3]];
      if (q.t === 'H') {
        q.l = q.l.map((v, i) => i % 2 ? v : -v);
        q.rings = q.rings.map(r => r.map(flip));
        q.ang = 180 - (q.ang ?? 45);
      }
    }
    items.forEach(item => { item.pt = flip(item.pt); });
  }
  function section(S) {
    faceLeft(S.sh, S.items);
    S.inPlane = S.inPlane.map(s => Object.assign({}, s, {
      o: flip(s.o), d: flip(s.d), n2: flip(s.n2), P: (x, r) => flip(s.P(x, r))
    }));
  }
  // После подбора числа зубьев меняются частота и момент при той же
  // мощности. В характеристику редуктора не входит цепная передача.
  function actual(R, drive = true) {
    if (R.task === 1) return { u: R.gC.uf * R.gT.uf, n: R.nOut, T: drive ? R.K.Tv : R.K.T2T };
    const reducer = R.task === 3 ? R.g.uf : R.gB.uf * R.gT.uf;
    const shaft = R.task === 3 ? (drive ? 'III' : 'II') : (drive ? 'IV' : 'III');
    const u = drive && R.chn ? reducer * R.chn.uf : reducer, n = R.motor.n / u;
    return { u, n, T: R.K['T' + shaft] * R.K['n' + shaft] / n };
  }
  const width = b => b.x2 - b.x1, height = b => b.y2 - b.y1;
  function paste(sh, src, dx, dy) {
    for (const q of src.p) sh.p.push(DR.shiftPrim(q, dx, dy));
  }
  function center(sh, src, x, y) {
    const b = src.bbox();
    paste(sh, src, x - (b.x1 + b.x2) / 2, y - (b.y1 + b.y2) / 2);
  }
  function notesBlock(notes, w, h = 3.5) {
    const s = new C.Sheet('A1', true);
    const y = s.notes(0, 0, w, notes.req, {title:'Технические требования', h});
    s.notes(0, y + 6, w, notes.tech, {title:'Техническая характеристика', h});
    return s;
  }
  // В одной системе координат оси разреза и плана обязаны совпадать.
  // Надписи и выноски включены в габарит каждого вида.
  function reducer(R, P, T, build, notes, geo) {
    const input = geo.S.inPlane.find(s => s.horiz);
    const length = input.o[0] + input.segs.at(-1).x1 - geo.xW1 + geo.footX;
    const plans = [];
    if (!C.opts.scaleUniform && length < 755) plans.push([1, 0.5]);
    plans.push([0.5, 0.5], [0.5, 0.25], [0.25, 0.25]);
    for (const [k, k2] of plans) {
      if (C.opts.scaleUniform && k2 !== k) continue;
      const { S,G2 } = build(k,k2);
      let main = S.sh;
      const top = G2 && G2.sh;
      const repair = s => {
        s.repair(3, false);
        if (root.DRWLINT && root.DRWLINT.lint(s).length) s.repair(1);
        return root.DRWLINT ? root.DRWLINT.lint(s).length : 0;
      };
      const errors = repair(main);
      if (top) repair(top);
      // При тесных посадках выноски компактнее над разрезом и под ним.
      if (errors && k<1) {
        const compact = build(k,k2,true).S.sh;
        if (repair(compact) < errors) main = compact;
      }
      const a = main.bbox(), b = top && top.bbox();
      const sh = new C.Sheet('A1', true);
      const mixed = k !== k2;
      // На листе только главный разрез и вид сверху. Сохраняем общую ось
      // проекций при одинаковых масштабах. Правую колонку отводим под текст.
      const total = height(a) + (b ? height(b) + (mixed ? 4 : 6) : 0);
      if (width(a)>800 || total > (mixed ? 578 : 562)) continue;
      const margin = Math.min(42, Math.max(8, (588-total)/3));
      const mainY = 594-margin-a.y2, yBottom = mainY+a.y1;
      const x0 = mixed ? 425-(a.x1+a.x2)/2
        : Math.min(825-a.x2, b ? 614-b.x2 : 825-a.x2, 397-(a.x1+a.x2)/2);
      const topX = mixed && b ? 280-(b.x1+b.x2)/2 : x0;
      const topY = b ? (10+yBottom-b.y2-b.y1)/2 : 0;
      const textW = mixed ? 275 : 194;
      const block = notesBlock(notes,textW,mixed?3.5:5);
      if (x0+a.x1<24 || (b && (topX+b.x1<24 || topX+b.x2>825-textW)) ||
          (mixed && height(block.bbox())+68>yBottom)) continue;
      paste(sh,main,x0,mainY);
      if (top) paste(sh,top,topX,topY);
      main.bindAssemblyView?.(sh, x0, mainY);
      top?.bindAssemblyView?.(sh, topX, topY);
      paste(sh,block,828-textW,mixed?65:82);
      return { sh, scale: C.scaleText(k), k, fmt:'A1' };
    }
    return null;
  }
  function front(S,R,g,list,k,compact) {
    const sh = S.sh, b = sh.geoBox(), fix = {fixed:true};
    const wide = k<1 && (!compact || !!C.opts.cutFmt);
    const small=C.opts.cutFmt==='A3';
    const [input,mid,out] = S.inPlane;
    const x0 = b.x1, x1 = b.x2, x2 = mid.o[0], x3 = out.o[0];
    const y0 = b.y1, yf = g.yFeet * k, ys = g.ys * k;
    const yT = Math.max(sh.bbox().y2 + 5, b.y2 + 14) - (k === 1 ? 3 : 0);
    const yB = C.opts.cutFmt ? y0-14 : Math.max(y0 - 4, yf - 26);
    // Валы и колёса разводим по обе стороны разреза; для деталей
    // правой стенки оставляем отдельный ряд у торца.
    const groups = { t: [], b: [], r: [] };
    for (const it of list) {
      const [x,y] = it.pt;
      const right = ['boltSet','plug'].includes(it.kind) ||
        (wide && x > x3 && ['seal','housing','wheel','bearing','key'].includes(it.kind));
      const bottom = ['coverT','coverB','seal','housing'].includes(it.kind)
        || (it.kind === 'shaft' && !it.s.horiz)
        || (it.kind === 'bearing' && y < ys)
        || (it.kind === 'wheel' && x > (x2+x3)/2)
        || (it.kind === 'key' && x > (x2+x3)/2);
      groups[right ? 'r' : bottom ? 'b' : 't'].push(it);
    }
    const rows = {};
    for (const [sd,arr] of Object.entries(groups)) {
      const at = sd==='r' ? 1 : 0;
      arr.sort((u,v)=>u.pt[at]-v.pt[at]);
      const gap=sd==='r'?14:small?11:C.opts.cutFmt?15.5:17;
      const row = arr.map(it=>it.pt[at]);
      for(let i=1;i<row.length;i++) row[i] = Math.max(row[i],row[i-1]+gap);
      const shift = row.reduce((sum,x,i)=>sum+x-arr[i].pt[at],0) / (row.length||1);
      rows[sd] = row.map(v=>v-shift);
    }
    // Нижние полки у короткого вала ставим в свободное поле рядом с концом,
    // не на продолжении его кромок.
    // У позиции КОМПАС отступ от перегиба выноски до цифр равен 2 мм.
    // В тесном ряду соседние полки могут смотреть навстречу друг другу.
    function shelf(sx,side,ns) {
      const w=Math.max(...ns.map(n=>C.tw(n,5)))+1;
      return side==='r' ? [sx+2,sx+2+w] : [sx-2-w,sx-2];
    }
    for(const sd of ['r','t','b']) groups[sd].forEach((it,i)=>{
      const [x,y] = it.pt, base = rows[sd][i], pos = String(it.pos).split('/');
      const choices = [], fallback=[], isTip = it.kind==='shaft' && y < yf;
      const existing=small ? sh.p.filter(q=>q.t==='D' && q.k==='P') : [];
      const labels = isTip ? sh.p.filter(q => q.t === 'T' && q.pos) : [];
      function at(sx,sy,dir) {
        // У выходного конца выноска может попасть на одну строку с
        // позициями нижней опоры. У полки КОМПАС есть запас по ширине.
        if (isTip && dir === 'l') {
          const w = Math.max(...pos.map(n => C.tw(n, 7))) + 2;
          const edge = Math.max(...labels.filter(q =>
            Math.abs(q.a[1] - sy - 2) < 1 && q.a[0] < sx - w).map(q => q.a[0] + q.w));
          if (sx - w - edge < 5 && sx - w >= edge - 1) sx = edge + 5 + w;
        }
        const draw=()=>sh.posMark(x,y,sx,sy,pos,dir,1,'r1_'+it.pos);
        if (small) {
          const [lo,hi]=shelf(sx,dir,pos);
          for (const q of existing) {
            if (Math.abs(q.a[3]-sy)>=8) continue;
            const [l,h]=shelf(q.a[2],q.side,q.ns);
            if (Math.min(h,hi)-Math.max(lo,l)>-0.2) { fallback.push(draw); return; }
          }
        }
        choices.push(draw);
      }
      if (C.opts.cutFmt && sd!=='r') {
        const row=sd==='t' ? yT:yB;
        for(const d of [0,-5,5,-11,11,-18,18,-24,24]) {
          const sx=base+d;
          const half=C.tw(pos[0],5)/2+1;
          if (sx>=x0-12 && sx<=x1+8) at(sx+(sx<x?half:-half),row,sx<x?'l':'r');
        }
      }
      if (wide && sd==='r') {
        const n = groups.r.length, slot = yB+10 + i*(yT-yB-45)/Math.max(1,n-1);
        for (const d of [0,6,-6,12,-12,18,-18,28,-28]) at(x1+(C.opts.cutFmt?26:143),slot+d,'r');
      }
      if (wide && x<x0+(C.opts.cutFmt?40:70)) {
        for (const d of [15,-15,28,-28,40,-40,52,-52]) at(x0-(C.opts.cutFmt?37:66),y+d,'l');
      }
      if (it.kind === 'seal' && x < 0) for (const d of [-27,-18,-10,12,24]) at(x+d,yB,'l');
      // Не ставим полку манжеты в строку с длиной выходного конца.
      if (compact && it.kind === 'seal' && x > x3) for (const d of [22,30,40]) at(x+d,y0-7,'r');
      if (it.kind === 'seal' && x > 0) for (const d of [24,36,49,60,-32,-48]) at(x+d,yB,d>0?'r':'l');
      if (it.kind === 'key' && x > x3) for (const d of [23,37,48,58,68]) at(x+d,yT,'r');
      if(isTip) for(const d of [14,22,32,-32,-46]) at(x+d, y0-9,'r');
      if(sd==='r') for(const h of [18,33,48]) for(const d of [0,5,-5,10,-10,18,-18]) at(x1+h,base+d,'r');
      for(const row of [sd==='b'?yB:yT,sd==='b'?yT:yB]) {
        for(const d of [0,-9,9,-18,18,-27,27,-36,36,-50,50,-65,65,-80,80]) {
          const ax = base+d;
          if(ax < x0-2 || ax>x1+10) continue;
          at(ax,row,ax<x?'l':'r');
        }
      }
      if (x > x3-30) for(const dy of [7,-7,14,-14,23,-23,34,-34]) at(x1+15,y+dy,'r');
      sh.attempt(choices.length?choices:fallback);
    });
    const xr = sh.bbox().x2 + 12, yTop = sh.bbox().y2 + (k === 1 ? 9 : 11);
    const capY = x => Math.max(...sh.p.filter(q=>q.t==='L' && q.s===1 && q.g===undefined &&
      Math.abs(q.a[1]-q.a[3])<0.01 && (q.a[0]-x)*(q.a[2]-x)<0).map(q=>q.a[1]));
    sh.dimH(x0,input.segs.at(-1).r*k,x2,capY(x2),yTop,nf((x2-x0)/k,1),fix);
    sh.dimH(x2,capY(x2),x3,capY(x3),yTop,root.DRWASM.awText(R,R.gT.aw),fix);
    const overallY = k === 1 ? Math.min(y0-10,sh.bbox().y1-8) : Math.min(y0-13,sh.bbox().y1-10);
    sh.dimH(x0,0,x1,yf,overallY,nf((x1-x0)/k)+'*',fix);
    sh.dimV(x0,0,-g.xW2*k,yf,x0-12,nf(-g.yFeet,1),fix);
    sh.dimV(x0,0,x3,y0,x0-23,nf(-y0/k,1),fix);
    sh.dimV(x1,yf,x1,ys,xr,nf(g.ys-g.yFeet,1),fix);
    sh.dimV(x3,y0,(x2+x3)/2,b.y2,xr+11,nf(height(b)/k)+'*',fix);
  }
  function plan(sh,list) {
    const b = sh.geoBox();
    list.forEach(it=>{
      const [x,y]=it.pt, right=it.kind==='pin', pos=String(it.pos).split('/');
      const opts=[];
      if (!right && list.some(q=>q.kind==='pin' && Math.abs(q.pt[0]-x)<32)) {
        const sy=b.y1+(C.opts.cutFmt==='A3' && pos.length===1 ? 30:18);
        for(const d of [48,65,84,37]) opts.push(()=>sh.posMark(x,y,x-d,sy,pos,'l',1,'top1_'+it.pos));
      }
      for(const d of [0,10,-10,20,-20,32,-32]) {
        const sx=right?x-24:x+21+d, sy=right?y-(C.opts.cutFmt==='A3'?10:14)+d:b.y1+18;
        opts.push(()=>sh.posMark(x,y,sx,sy,pos,right?'l':'r',1,'top1_'+it.pos));
      }
      sh.attempt(opts);
    });
  }
  function drive(R,P,T,spec,L,views,onPlace) {
    const {F} = L;
    const pos = re => spec.sections.flatMap(s=>s.items).find(q=>re.test(q.name))?.pos;
    const key = R.keys.find(k=>k.joint==='sprocket');
    const keyPos = pos(new RegExp('^Шпонка ' + [key.b,key.h,key.l].join('×') + ' '));
    const motor = R.motor, perf = actual(R);
    const req = [
      '1. * Размеры для справок.',
      '2. Смещение осей валов двигателя и редуктора до ' + nf(R.cp.c.dr,1) + ' мм, перекос до ' + R.cp.c.da + '.',
      '3. Звёздочку поз. ' + pos(/^Звёздочка/) + ' установить на выходной вал со шпонкой поз. ' + keyPos + '.',
      '4. Закрепить звёздочку шайбой поз. ' + pos(/^Шайба концевая/) + ' и винтом поз. ' + pos(/^Винт/) + '.',
      '5. Обеспечить свободный ход цепи под плитой.',
      '6. Ограждение муфты условно не показано.'
    ];
    const tech = [
      '1. Мощность на звёздочке ' + nf(P.Pout,1) + ' кВт.',
      '2. Двигатель ' + motor.type + ', ' + nf(motor.P,1) + ' кВт, ' + motor.n + ' мин⁻¹.',
      '3. Передаточное число ' + nf(perf.u,2) + '.',
      '4. Частота вращения на выходе ' + nf(perf.n,1) + ' мин⁻¹.',
      '5. Момент на выходе ' + nf(perf.T,1) + ' Н·м.'
    ];
    const fmt=C.opts.cutFmt || 'A1';
    const scales=C.opts.cutFmt ? C.scales(0.5).map(([k])=>k) : [0.5, 0.25, 0.2];
    for (const k of scales) {
      const sh = new C.Sheet(fmt,true), V = views(k);
      const fr = V.res.front.sh, tp = V.res.top.sh;
      faceLeft(fr,V.items.front); faceLeft(tp,V.items.top);
      const a = fr.geoBox(), b = tp.geoBox(), fix={fixed:true};
      const h = height(a)+height(b);
      if (h > 521 || width(a)>735) continue;
      const x = Math.min(55, Math.max(35.8, 705-width(a))) - a.x1;
      const ml = -F.fx1*k, mr = -F.fx0*k, axis = V.axZ*k, y0 = -F.hc*k;
      const col = x + mr + (width(a)>680 ? 3 : 15), w = (width(a)>680 ? 835 : 832)-col;
      const xOut = -L.out.pos[0]*k, xMid = -L.A.shafts[1].pos[0]*k;
      const yPlan = Math.max(62.5, Math.min(85, 564-h)) - b.y1;
      const yFront = Math.min(586, Math.max(565, yPlan+b.y2+height(a)+21)) - a.y2;
      const gap = yFront+a.y1-yPlan-b.y2;
      const assign = (s,it,sx,sy,rx,side) => {
        const n = pos(rx);
        if(n) s.posMark(...it.pt,sx,sy,[String(n)],side||'r',1,'drive1_'+n);
      };
      const part = name => V.items.front.find(t=>t.kind===name);
      const f = -F.mEnd*k;
      const topPoint = -(F.mSh + (motor.l30-motor.l1)*0.45)*k;
      const tight = width(a)>680;
      const motorY = axis + motor.d30*k/2;
      assign(fr,part('motor'),a.x1+35,motorY+14,/^Электродвигатель/,'l');
      assign(fr,part('coupling'),f+26,C.opts.cutFmt && k<0.2?a.y2+6:a.y2-13,/^Муфта/);
      assign(fr,part('red'),mr-14,a.y2-13,/^Редуктор/);
      // Оставляем место под полку и цифру справа от гайки ближайшей лапы.
      const nutEdge = -(F.motHoles[0].fx - F.motorBolt.washerD / 2) * k;
      assign(fr,part('frame'),Math.max(f-50,nutEdge+12),y0-16,/^Рама/,'l');
      const star = part('sprocket');
      if (star) assign(fr,star,star.pt[0]+22,C.opts.cutFmt ? a.y1-13:star.pt[1]-7,/^Звёздочка/);
      const dx = a.x1-11;
      fr.dimV(ml,0,ml,y0,ml-11,nf(F.hc),fix);
      fr.dimV(ml,y0,a.x1,axis,tight?ml-22:dx,nf(V.axZ+F.hc,1),fix);
      if (gap>=14) fr.dimV(topPoint,a.y2,xOut,a.y1,tight?dx:mr+10,nf(height(a)/k)+'*',fix);
      else tech.push('6. Габаритная высота привода ' + nf(height(a)/k,1) + ' мм.');
      fr.dimH(xMid,axis,xOut,axis,a.y2-7,nf((xOut-xMid)/k,1),fix);
      const xs = [...new Set(F.floor.map(q=>-q.fx*k))].sort((a,b)=>a-b);
      const xL=xs[0],xR=xs.at(-1), yL=F.yL*k,yR=F.yR*k;
      tp.dimV(ml,b.y1,ml,b.y2,a.x1-11,nf(height(b)/k)+'*',fix);
      const xRow=tight?xL:xR;
      tp.dimV(xRow,yL,xRow,yR,tight?ml-12:mr+10,nf(F.yR-F.yL,1),fix);
      if (gap>=20) tp.dimH(xL,yR,xR,yR,b.y2+6,nf((xR-xL)/k,1),fix);
      tp.dimH(a.x1,0,mr,b.y2,b.y2+Math.min(14,gap>=14?gap-7:gap-2),nf(width(b)/k,1)+'*',fix);
      for(let i=1;i<xs.length-1;i++) tp.dimH(xs[i-1],yL,xs[i],yL,44-yPlan,nf((xs[i]-xs[i-1])/k,1),fix);
      tp.dimH(ml,b.y1,xOut,0,25-yPlan,nf((xOut-ml)/k,1),fix);
      const r = F.dF*k/Math.sqrt(8);
      const leader=dx=>tp.leader(xs[1]+Math.sign(dx)*r,yL+r,xs[1]+dx,yL+26,
        '⌀'+F.dF,F.floor.length+' отв.',{side:dx>0?'r':'l'});
      if (C.opts.cutFmt) tp.attempt([25,16,6,-6,-16,-25].map(dx=>()=>leader(dx)));
      else leader(25);
      assign(tp,{pt:[xL,yL]},xL+24,b.y1+7,/^Болт фундаментный/);
      if (C.opts.cutFmt) {
        const placed=drivePair(fr,tp,{tech,req},(page,offsets)=>onPlace?.(page,V,k,offsets),false);
        if (!placed) continue;
        return {sh:placed,scale:C.scaleText(k),fmt,landscape:placed.landscape};
      }
      paste(sh,fr,x,yFront);
      paste(sh,tp,x,yPlan);
      onPlace?.(sh,V,k,[{dx:x,dy:yFront},{dx:x,dy:yPlan}]);
      const block = notesBlock({tech,req},w-6,w<130?4:5);
      center(sh,block,col+w/2,80+height(block.bbox())/2);
      return {id:'obshiy_vid', file:'privod_VO.cdw', name:root.DATA.TASKS[1].title,
        nameSub:'Чертёж общего вида', scale:C.scaleText(k),fmt:'A1',landscape:true,sh};
    }
    return null;
  }
  // Общий вид и эскиз приводов с цепной передачей. Привязка по x общая.
  // Штамп иногда помещается под рамой рядом с барабаном даже тогда,
  // когда прямоугольник, охватывающий весь вид, пересекает штамп.
  function drivePair(fr, tp, notes, onPlace, compactBand=true) {
    const a=fr.bbox(), b=tp.bbox();
    const x1=Math.min(a.x1,b.x1), x2=Math.max(a.x2,b.x2);
    if (x2-x1>808 || height(a)+height(b)>819) return null;
    for (const src of [fr,tp]) {
      src.repair(3,false);
      if (root.DRWLINT && root.DRWLINT.lint(src).length) src.repair(1);
    }
    // Верхняя и нижняя границы видов вместе с выносными линиями,
    // осями и текстом по полосам шириной 1 мм. Зазор между ними
    // учитывает выступающие детали и не требует сдвигать оси валов.
    function profile(src) {
      const box=src.bbox(), low=[], high=[];
      for (const q of src.p) {
        const p=q.a;
        let r;
        if (q.t==='L') r={x1:Math.min(p[0],p[2]),x2:Math.max(p[0],p[2]),y1:Math.min(p[1],p[3]),y2:Math.max(p[1],p[3])};
        else if (q.t==='C' || q.t==='A') r={x1:p[0]-p[2],x2:p[0]+p[2],y1:p[1]-p[2],y2:p[1]+p[2]};
        else if (q.t==='T') r=src.textRect(q,0.5);
        else continue;
        for(let i=Math.floor(r.x1)-2;i<=Math.ceil(r.x2)+2;i++){
          low[i]=Math.min(low[i]??Infinity,r.y1);
          high[i]=Math.max(high[i]??-Infinity,r.y2);
        }
      }
      return {box,low,high};
    }
    const A=profile(fr),B=profile(tp);
    const l=Math.floor(Math.min(A.box.x1,B.box.x1)), r=Math.ceil(Math.max(A.box.x2,B.box.x2));
    let sep=tp.geoBox().y2-fr.geoBox().y1+14;
    for(let i=l;i<=r;i++) if(A.low[i]!=null && B.high[i]!=null) sep=Math.max(sep,B.high[i]-A.low[i]+6);
    for(const land of [true,false]){
      const sh=new C.Sheet(C.opts.cutFmt || 'A1',land),f=sh.frame, rev=sh.reserved();
      const minX=f.x1+4-l, maxX=f.x2-4-r;
      if(minX>maxX || A.box.y2-B.box.y1+sep > f.y2-f.y1-8) continue;
      // Текст либо в двух колонках рядом со штампом, либо над ним.
      for(const band of (C.opts.cutFmt?[false]:[true,false])){
        const info=new C.Sheet(sh.fmt,land);
        const h=band && land ? 5 : 3.5;
        const note=(x,y,w,items,title)=>info.notes(x,y,w,items,{title,h});
        if(sh.fmt==='A3' && compactBand) info.compactNotes(notes);
        else if(band){
          const x=land?240:162;
          note(31,15,x-43,notes.tech,'Техническая характеристика');
          note(x,15,sh.stamp.x1-x-10,notes.req,'Технические требования');
        } else {
          const x=sh.stamp.x1+2;
          const ht=note(x,71,180,notes.req,'Технические требования');
          note(x,ht+78,180,notes.tech,'Техническая характеристика');
        }
        const area=info.bbox();
        let best;
        for(let dx=minX;dx<=maxX;dx+=2){
          let hi=f.y2-5-A.box.y2, lo=f.y1+6-B.box.y1;
          for(let i=l;i<=r;i++){
            const x=i+dx;
            if(A.high[i]!=null && x>=rev.x1-3 && x<=rev.x2+3) hi=Math.min(hi,rev.y1-4-A.high[i]);
            if(B.low[i]==null) continue;
            if(x>=sh.stamp.x1-4) lo=Math.max(lo,sh.stamp.y2+6-B.low[i]);
            if(x>=area.x1-4 && x<=area.x2+4) lo=Math.max(lo,area.y2+7-B.low[i]);
          }
          const spare=hi-lo-sep, score=Math.min(spare,32)-Math.abs(dx-(minX+maxX)/2)*0.45;
          if(spare>=0 && (!best || score>best.score)) best={dx,lo,hi,spare,score};
        }
        if(!best) continue;
        const {dx,hi,lo,spare}=best;
        const pad=spare*0.28;
        paste(sh,fr,dx,hi-pad);
        paste(sh,tp,dx,lo+pad);
        onPlace?.(sh,[{dx,dy:hi-pad},{dx,dy:lo+pad}]);
        paste(sh,info,0,0);
        return sh;
      }
    }
    return null;
  }
  root.DRWA1 = { faceLeft, section, actual, reducer, front, plan, drive, drivePair };
})(typeof window !== 'undefined' ? window : globalThis);
