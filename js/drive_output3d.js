/* Выходные узлы привода в системе рамы. Все профили — в миллиметрах.
 * Повторяющиеся компоненты ссылаются на одну и ту же деталь сборки. */
(function (root) {
  'use strict';
  const tau = 2 * Math.PI, up = [0,0,1];
  const steel = '#9aaab5', iron = '#536b7d', bright = '#c9d3dc', dark = '#394756';
  const cast = '#417780', rim = '#778c9c';
  const circle = (r,x=0,y=0) => ({c:[x,y,r]});
  const rect = (x,y,u,v) => ({p:[[x,y],[u,y],[u,v],[x,v]]});
  const ngon = (r,count=6) => ({p:Array.from({length:count},(_,i) =>
    [r*Math.cos(tau*i/count),r*Math.sin(tau*i/count)])});
  const op = (n,a,b,loops,cut=false,base='XOY') =>
    ({n,base,a,b,loops:Array.isArray(loops)?loops:[loops],cut});
  const cyl = (n,a,b,r) => op(n,a,b,circle(r));
  const bore = (a,b,r) => op('Расточка',a-0.1,b+0.1,circle(r),true);
  const ring = (a,b,r,ri) => [cyl('Наружный диаметр',a,b,r),bore(a,b,ri)];
  const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];

  // Профиль звёздочки в плоскости местных XY. Положения впадин
  // соответствуют центрам роликов, кромки зубьев ограничены De.
  function wheel(g,phase=0) {
    const { z, pitch, roller, outer, hub, d, b, lo, hi, key }=g;
    const points=[], step=tau/z, rr=(0.5025*roller+0.05)/Math.cos(0.165);
    for(let i=0;i<z;i++) {
      const t=phase+i*step, c=Math.cos(t), s=Math.sin(t);
      for(let j=-4;j<=4;j++) {
        const u=pitch-rr*Math.cos(j*0.33), v=rr*Math.sin(j*0.33)*(1+0.003*j*j);
        points.push([u*c-v*s,u*s+v*c]);
      }
      for(const f of [0.405,0.5,0.595])
        points.push([outer*Math.cos(t+step*f),outer*Math.sin(t+step*f)]);
    }
    const web=pitch-rr-Math.min(0.45*roller,0.1*pitch);
    const ops=[op('Венец, зубьев '+z,-b/2,b/2,{p:points}),
      op('Выточка венца',-b/2-1,-b*0.33,circle(web),true),
      op('Выточка венца',b*0.33,b/2+1,circle(web),true),
      cyl('Ступица',lo,hi,hub),bore(lo,hi,d/2)];
    if(key) ops.push(op('Паз под шпонку',lo-1,hi+1,rect(-key.b/2,0,key.b/2,d/2+key.t2),true));
    return ops;
  }

  // Шпонка со скруглёнными торцами. Продольная ось — Z, глубина по Y.
  function keyProfile(k,center=0) {
    const p=[], r=k.b/2, l=(k.l-k.b)/2;
    for(const dir of [1,-1])for(let i=0;i<=8;i++) {
      // Та же огранка полуокружности, что и у паза вала в КОМПАС.
      const t=i*Math.PI/8;
      p.push([dir*r*Math.cos(t),center+dir*(l+r*Math.sin(t))]);
    }
    return {p};
  }

  function vertical(R,L,add) {
    const s=root.DRWDETAILS1.sprocketGeom(R), key=L.out.pd.geom.segs[0].key;
    const [x,y]=[L.out.pos[0],-L.out.pos[2]], bottom=dot(L.out.pos,L.up)+L.zOff-2;
    const pos=z=>[x,y,bottom+z], axes=[1,0,0,0,1,0];
    // В задании 1 не рассчитывают цепь. Для заданного наружного
    // диаметра 208,8 принимаем 25 зубьев и шаг 25,4 мм.
    const z=25, b=s.centerFromBottom;
    const g={z,pitch:25.4/(2*Math.sin(Math.PI/z)),roller:15.88,outer:s.D/2,
      hub:s.Dst/2,d:s.d,b:s.b,lo:-b,hi:s.l-b,key};
    add('out_star','Звёздочка ведущая',wheel(g),pos(b),axes,rim);
    if(key) add('out_key','Шпонка выходного вала',
      [op('Призматическая шпонка',s.d/2-key.t1,s.d/2-key.t1+key.h,keyProfile(key),false,'XOZ')],
      pos(2+(s.l-2)/2),axes,steel);
    add('out_washer','Шайба концевая',ring(-s.tw,0,s.Dwasher/2,(s.bolt+1)/2),pos(0),axes,bright);
    add('out_screw','Винт М'+s.bolt+'×'+s.Lbolt,[
      op('Шестигранная головка',-s.H,0,ngon(s.S/Math.sqrt(3))),
      cyl('Стержень',-0.3,s.Lbolt,s.bolt/2)
    ],pos(-s.tw),axes,dark);
  }

  // Центры шарниров по дугам обхвата и двум общим касательным.
  // Отсчёт углов — от первой впадины ведущей звёздочки в КОМПАС.
  function joints(ch) {
    const { z1,z2,Lp,a }=ch, r=ch.dd1/2, R=ch.dd2/2;
    const phi=Math.acos((r-R)/a), start=Math.round(phi*z1/tau);
    const n1=z1-2*start, parity=(Lp-n1)%2;
    const n2=2*Math.round((phi*z2/Math.PI-parity)/2)+parity;
    const n=(Lp-n1-n2)/2, alpha=tau*start/z1, beta=Math.PI*n2/z2;
    if(!Number.isInteger(n) || n<1)throw Error('Неверное число звеньев цепи');
    const arc=(x,r,t)=>[x+r*Math.cos(t),r*Math.sin(t)];
    const p=arc(0,r,alpha),q=arc(a,R,beta), path=[];
    // Lp округлено до чётного, а размер a соответствует чертежу.
    // Остаток длины распределяется поровну между свободными ветвями.
    const free=(i,sign)=>[p[0]+(q[0]-p[0])*i/n,sign*(p[1]+(q[1]-p[1])*i/n)];
    for(let i=0;i<n;i++)path.push(free(i,1));
    for(let i=0;i<n2;i++)path.push(arc(a,R,beta-tau*i/z2));
    for(let i=n;i>0;i--)path.push(free(i,-1));
    for(let i=0;i<n1;i++)path.push(arc(0,r,-alpha-tau*i/z1));
    return {path,beta};
  }

  function chain(ch,path,place) {
    const {d,d1,b,h,Bvn}=ch.chain, inner=Bvn/2, pin=d/2;
    const thick=(b-Bvn)*0.19, gap=(b-Bvn)*0.018;
    const mid=inner+thick+gap, outer=mid+thick;
    const shank=[cyl('Валик',-b/2,b/2,pin)];
    for(const sign of [-1,1]) {
      const lo=sign>0 ? outer+gap : -b/2, hi=sign>0 ? b/2 : -outer-gap;
      shank.push(cyl('Расклёпанный торец',lo,hi,pin*1.14));
    }
    const roller=[cyl('Ролик',-inner+gap,inner-gap,d1/2),
      cyl('Втулка',-inner-thick,inner+thick,d*0.72),bore(-inner-thick,inner+thick,pin+0.05)];
    const plates={};
    for(let i=0;i<path.length;i++){
      const [u,v]=path[i], [x,y]=path[(i+1)%path.length], l=Math.hypot(x-u,y-v);
      const angle=Math.atan2(y-v,x-u), out=!!(i%2);
      const id='out_link_'+(out?'outer':'inner')+(Math.abs(l-ch.t)>1e-5?'_span':'');
      if(!plates[id]){
        const r=h*(out?0.445:0.5), p=[];
        for(let j=0;j<=12;j++){
          const a=Math.PI*(j/12-0.5);
          p.push([l+r*Math.cos(a),r*Math.sin(a)]);
        }
        p.push([l*0.68,r*0.8],[l*0.32,r*0.8]);
        for(let j=0;j<=12;j++){
          const a=Math.PI*(j/12+0.5);
          p.push([r*Math.cos(a),r*Math.sin(a)]);
        }
        p.push([l*0.32,-r*0.8],[l*0.68,-r*0.8]);
        const hole=(out?pin:d*0.72)+0.05;
        plates[id]=[op('Контур пластины',-thick/2,thick/2,{p}),
          op('Отверстия под шарниры',-thick,thick,[circle(hole),circle(hole,l)],true)];
      }
      place('out_pin','Валик цепи',shank,u,v,0,bright);
      place('out_roller','Ролик цепи с втулкой',roller,u,v,0,steel);
      for(const sign of [-1,1])place(id,out?'Пластина наружная':'Пластина внутренняя',
        plates[id],u,v,sign*((out?mid:inner)+thick/2),out?dark:iron,angle);
    }
  }

  // Зажим кантователя. Как и на общем виде, размеры кронштейна и
  // траверсы привязаны к радиусу ведомой звёздочки.
  function clamp(R,q,beta,place) {
    const ch=R.chn, a=ch.a, r=q.r2, h=Math.max(12,r*0.12), w=Math.max(28,r*0.32);
    const j=r*0.7, ground=-q.c2[2], half=(0.93*ch.chain.Bvn-0.15)/2;
    const edge=ch.chain.b/2+4, center=edge+h;
    const hub=h*0.9, reach=h*0.5;
    const gear={z:ch.z2,pitch:q.pitch2,roller:ch.chain.d1,outer:r,hub,d:h,
      b:half*2,lo:-edge+1,hi:edge};
    place('out_driven','Звёздочка ведомая',wheel(gear,beta),a,0,0,rim);
    const j1=-center-h*0.5-2, j0=j1-h;
    place('out_clamp_shaft','Вал зажима',[
      cyl('Вал',j0-2,edge+3,reach),
      cyl('Упорный буртик',edge,edge+3,h*0.68)
    ],a,0,0,bright);
    const mount=[op('Опорная плита',-h,h,rect(-w,ground,w,ground+h)),
      op('Стойка',-h/2,h/2,rect(-w*0.48,ground+0.5*h,w*0.48,0)),
      cyl('Бобышка опоры',-h*0.5,h*0.5,h*0.98)];
    for(const dir of [-1,1])mount.push(op('Ребро жёсткости',-0.2*h,0.2*h,{p:[
      [dir*w*0.4,ground+0.8*h],[dir*w*0.86,ground+0.8*h],[dir*w*0.4,ground+3.1*h]
    ]}));
    mount.push(bore(-h/2,h/2,0.69*h),op('Крепёжные отверстия',ground-1,ground+h+1,
      [-1,1].map(s=>circle(h*0.154,w*s*0.73,h*0.49)),true,'XOZ'));
    place('out_bracket','Стойка зажима',mount,a,0,-center,cast);
    const mountingBolt=[op('Стержень',0,h+0.2,circle(h*0.145),false,'XOZ'),
      op('Головка',h,h*1.24,ngon(h*0.25),false,'XOZ')];
    for(const dir of [-1,1])place('out_mount_bolt','Болт стойки',mountingBolt,
      a+dir*w*0.73,ground,-center+h*0.49,bright);
    place('out_sleeve','Втулка опоры',ring(-h/2,h/2,h*0.69,reach),a,0,-center,steel);
    const bar=[op('Траверса',j0,j1,{p:[[-j+6,-h],[j-6,-h],[j,-h+6],[j,h-6],
      [j-6,h],[-j+6,h],[-j,h-6],[-j,-h+6]]}),bore(j0,j1,reach)];
    const holes=[];
    for(const sign of [-1,1]) {
      const x=j*sign*0.715;
      for(const y of [-h/2,h/2])holes.push(circle(0.13*h,x,y));
    }
    bar.push(op('Крепление губок',j0-1,j1+1,holes,true));
    place('out_crossarm','Траверса зажима',bar,a,0,0,iron);
    const jaw=[op('Губка',-h*0.2,0,rect(-j*0.135,-h,j*0.135,h)),
      op('Отверстия',-h*0.3,1,[circle(h*0.134,0,-h/2),circle(h*0.134,0,h/2)],true)];
    const screw=[cyl('Стержень',-h*0.21,h,h*0.125),
      op('Головка',-h*0.37,-h*0.2,ngon(h*0.222))];
    for(const sign of [-1,1]){
      const x=a+sign*j*0.715;
      place('out_jaw','Губка зажима',jaw,x,0,j0,steel);
      for(const y of [-h/2,h/2])place('out_jaw_bolt','Болт губки',screw,x,y,j0,bright);
    }
  }

  // Барабан. Локальная координата вдоль его вала растёт от звёздочки
  // к глухой крышке, то есть в направлении −X рамы.
  function conveyor(R,q,beta,place) {
    const g=root.DRWDRUM.geom(R), { sp,dr,Db,Bb,Wh,H0,Lb,hx,tb,Rh,cov }=g;
    const ch=R.chn,a=ch.a, key=dr.keys.find(k=>k.joint==='sprocket2');
    const dk=dr.keys.find(k=>k.joint==='drum');
    const gear={z:ch.z2,pitch:q.pitch2,roller:ch.chain.d1,outer:q.r2,
      hub:sp.hubD/2,d:dr.dv,b:sp.b,lo:-sp.c,hi:sp.c,key};
    place('out_driven','Звёздочка ведомая',wheel(gear,beta),a,0,0,rim);
    const part=(id,name,ops,z,color,x=0,y=0)=>place(id,name,ops,a-x,y,sp.c-z,color,0,true);
    // Соседние выдавливания объединяем внутри большего диаметра.
    // Действительные координаты уступов остаются равны размерам чертежа.
    const shaft=g.segs.map(([u,v,d],i)=>{
      const lo=i && g.segs[i-1][2]>=d ? u-0.2 : u;
      const hi=i+1<g.segs.length && g.segs[i+1][2]>d ? v+0.2 : v;
      return cyl('Ступень '+(i+1),lo,hi,d/2);
    });
    function shaftKey(k,center,id){
      if(!k)return;
      const cut=k.d/2-k.t1;
      shaft.push(op('Паз под шпонку',cut,k.d/2+1,keyProfile(k,center),true,'XOZ'));
      part(id,'Шпонка '+k.b+'×'+k.h+'×'+k.l,[op('Шпонка',cut,cut+k.h,keyProfile(k),false,'XOZ')],center,iron);
    }
    shaftKey(key,sp.c,'out_key_star');
    if(dk) for(const x of root.DRWDRUM.keyCenters(g,dk)) shaftKey(dk,x,'out_key_drum');
    part('out_shaft','Вал барабана',shaft,0,steel);
    part('out_shell','Обечайка барабана',ring(-Bb/2,Bb/2,Db/2,Db/2-g.s),g.xC,iron);
    for(let i=0;i<2;i++){
      const sign=i===0?1:-1, t=g.td/2, pos=g.discs[i], h=g.hubL;
      const lo=sign>0 ? -t : t-h, hi=sign>0 ? h-t : t;
      const disk=[cyl('Диск',-t,t,Db/2-g.s),cyl('Ступица',lo,hi,g.hubD/2),
        bore(lo,hi,dr.dbar/2)];
      if(dk)disk.push(op('Паз',lo-1,hi+1,rect(-dk.b/2,0,dk.b/2,dr.dbar/2+dk.t2),true));
      part('out_end_disk_'+i,'Диск барабана со ступицей',disk,pos,rim);
    }
    for(const [idx,c] of [g.xB,g.xA].entries()) {
      // Проходная крышка со стороны звёздочки охватывает ступицу.
      // Два торцевых углубления в лапе освобождают место под фланцы.
      const left=-Wh/2, right=Wh/2, bottom=-H0, seat=g.D/2;
      const relief=sp.hubD/2+0.8, rb=(seat+Rh)/2;
      // Выступ подошвы оставляет осевой зазор у диска звёздочки.
      const lip=Math.min(10,g.xB+left-sp.c-sp.b*0.33-0.5);
      const holes=Array.from({length:4},(_,j)=>{
        const t=tau*(j+0.5)/4;
        return circle(cov.dks*0.55,rb*Math.cos(t),rb*Math.sin(t));
      });
      const housing=[cyl('Корпус опоры',left,right,Rh),
        op('Подошва',left-lip,right+lip,rect(-Lb/2,bottom,Lb/2,bottom+tb)),
        op('Стойки',left,right,rect(-Rh*0.75,bottom+tb/2,Rh*0.75,0))];
      for(const sign of [-1,1])housing.push(op('Косынка',-7,7,{p:[
        [sign*Rh*0.70,-Rh*0.4],[sign*(Rh-7),bottom+tb-2],[sign*Rh*0.70,bottom+tb-2]
      ]}));
      housing.push(bore(left,right,seat),
        op('Подрезка лапы у крышки',left-11,left,circle(Rh+0.25),true),
        op('Подрезка лапы у крышки',right,right+11,circle(Rh+0.25),true),
        op('Крепление крышек',left-1,right+1,holes,true),
        op('Фундаментные отверстия',bottom-1,bottom+tb+1,
          [circle(g.hole/2,-hx),circle(g.hole/2,hx)],true,'XOZ'));
      part('out_support','Корпус подшипника',housing,c,cast);
      const len=tb+30, tw=4, top=bottom+tb;
      const anchor=[op('Стержень',-len,0.2,circle(8),false,'XOZ'),
        op('Шестигранная головка',0,10,ngon(24/Math.sqrt(3)),false,'XOZ')];
      const washer=[op('Пружинная шайба',0,tw,circle(12.8),false,'XOZ'),
        op('Отверстие',-1,tw+1,circle(8.2),true,'XOZ'),
        op('Разрез',-1,tw+1,rect(7,-1,14,1),true,'XOZ')];
      for(const x of [-hx,hx]) {
        part('out_support_washer','Шайба 16',washer,c,bright,x,top);
        part('out_support_bolt','Болт М16×'+len,anchor,c,steel,x,top+tw);
      }
      const bearingWidth=g.B, t=bearingWidth/2, inner=dr.dp/2;
      const border=(seat-inner)*0.245;
      part('out_inner','Внутреннее кольцо подшипника',ring(-t,t,inner+border,inner),c,bright);
      part('out_outer','Наружное кольцо подшипника',ring(-t,t,seat,seat-border),c,bright);
      const rolling=[cyl('Тело качения',-0.78*t,0.78*t,(seat-inner)/2-border)];
      for(let j=0;j<12;j++){
        const th=tau*j/12,r=(seat+inner)/2;
        part('out_rolling','Тело качения',rolling,c,steel,r*Math.cos(th),r*Math.sin(th));
      }
      for(const dir of [-1,1]){
        const blind=idx===1 && dir===1, drive=idx===0 && dir===-1;
        const thick=drive ? Math.min(cov.t,c+left-sp.c-sp.b*0.33-5.8) : cov.t;
        const d=drive ? relief : Math.max(inner,dr.dbar/2)+1;
        const cover=[cyl('Фланец',-thick/2,thick/2,cov.Df/2),
          op('Отверстия для винтов',-thick/2-1,thick/2+1,holes,true)];
        if(!blind)cover.push(bore(-thick/2,thick/2,d));
        const loc=c+dir*(Wh/2+thick/2);
        part('out_lid_'+(blind?'blind':drive?'hub':'through'),blind?'Крышка глухая':'Крышка сквозная',
          cover,loc,steel);
        const bolt=[cyl('Стержень',-20,0.2,cov.dks/2),
          op('Головка',0,5.3,ngon(13/Math.sqrt(3)))];
        for(const hole of holes) {
          const [x,y]=hole.c;
          place('out_lid_screw','Винт крышки М8×20',bolt,a-x,y,sp.c-loc-dir*thick/2,bright,0,dir>0);
        }
      }
    }
  }

  function build(R,L,add) {
    if(R.task===1) { vertical(R,L,add); return; }
    const sp=L.M.parts.find(p=>p.kind==='sprocket');
    const it=sp && L.M.asm.items.find(q=>q.file===sp.file);
    if(!it || !R.chn)throw Error('Для выходного узла нужна ведущая звёздочка');
    const toFrame=w=>({fx:w[0],fy:dot(w,L.fyAx),fz:dot(w,L.up)+L.zOff});
    const q=root.DRWTRANSMISSION.scene(R,sp,it,toFrame);
    const U=q.ax===0 ? [0,1,0] : [-1,0,0], N=cross(U,up), seen=new Set();
    function place(id,name,ops,u,v,w,color,theta=0,reverse=false){
      const pos=q.c1.map((x,j)=>x+u*U[j]+v*up[j]+w*N[j]);
      const c=Math.cos(theta), s=Math.sin(theta);
      const X=U.map((x,j)=>(reverse?-1:1)*(c*x+s*up[j]));
      const Y=U.map((x,j)=>-s*x+c*up[j]);
      add(id,name,seen.has(id)?null:ops,pos,X.concat(Y),color);
      seen.add(id);
    }
    const {path,beta}=joints(R.chn);
    chain(R.chn,path,place);
    if(R.task===3)clamp(R,q,beta,place);
    if(R.task===6)conveyor(R,q,beta,place);
  }
  root.DRIVE_OUTPUT3D={build};
})(typeof window !== 'undefined' ? window : globalThis);
