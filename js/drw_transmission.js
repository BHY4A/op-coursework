/* Цепная передача на общем виде заданий 3 и 6. Обе проекции получены
 * в системе рамы: u от ведущей звёздочки к ведомой, v вверх либо вдоль
 * выходного вала. Геометрия в мм, толщина линий в мм листа. */
(function (root) {
  'use strict';
  const tau = 2 * Math.PI;
  const mark = root.DRWCORE.markDrivePart;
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
    return {path,beta,n,n2};
  }

  // Профиль звёздочки без ступицы, в координатах плоскости цепи.
  function sprocket(z,pitch,roller,outer,phase,driven=true) {
    const points=[], step=tau/z, rr=(0.5025*roller+0.05)/Math.cos(0.165);
    for(let i=0;i<z;i++) {
      const t=phase+i*step, c=Math.cos(t), s=Math.sin(t);
      for(let j=-4;j<=4;j++) {
        const u=pitch-rr*Math.cos(j*0.33), v=rr*Math.sin(j*0.33)*(driven ? 1+0.003*j*j : 1);
        points.push([u*c-v*s,u*s+v*c]);
      }
      for(const f of [0.405,0.5,0.595])
        points.push([outer*Math.cos(t+step*f),outer*Math.sin(t+step*f)]);
    }
    const web=pitch-rr-Math.min(0.45*roller,0.1*pitch);
    return {points,web};
  }

  function scene(R, sp, spIt, W2F) {
    const {fx,fy,fz} = W2F(spIt.pos), ax = Math.abs(spIt.axes[0]) > 0.9 ? 0 : 1;
    const ch = R.chn, c1 = [fx,fy,fz], c2 = c1.slice();
    c2[1-ax] += ax === 0 ? ch.a : -ch.a;
    return {t:'chain', R, ax, c1, c2, g:sp.geom, r1:ch.De1/2, r2:ch.De2/2,
      pitch1:ch.dd1/2, pitch2:ch.dd2/2};
  }

  function draw(q, VD, k, sh, items, prior) {
    const { R, ax, c1, c2, g, r1, r2, pitch1:f, pitch2:s } = q;
    const ch = R.chn, { a, t, chain } = ch, dr = R.drum && root.DRWDRUM.geom(R);
    const front = VD.d === ax, plan = VD.d === 2;
    const Raster = root.DRWDRIVE.Raster, mask = new Raster(0.3);
    const p = i => [VD.u[0] === i ? VD.u[1] : 0, VD.v[0] === i ? VD.v[1] : 0];
    const orig = [VD.u[1]*c1[VD.u[0]], VD.v[1]*c1[VD.v[0]]];
    const U = front || plan ? p(1-ax).map(x => ax ? -x : x) : p(ax).map(x => -x);
    const V = plan ? p(ax).map(x => -x) : p(2);
    const pt = (x,y) => [k*(orig[0]+x*U[0]+y*V[0]), k*(orig[1]+x*U[1]+y*V[1])];
    const line = (x,y,u,w,st=1) => mask.clip(...pt(x,y),...pt(u,w)).forEach(l=>sh.line(...l,st));
    function poly(points,st=1,closed=true) {
      for (let i=0;i<points.length-(closed?0:1);i++) line(...points[i],...points[(i+1)%points.length],st);
    }
    function box(x,y,u,v,st=1) { poly([[x,y],[u,y],[u,v],[x,v]],st); }
    function block(x,y,u,v) { mask.rect(...pt(x,y),...pt(u,v)); }
    function disc(x,y,r,st=1) {
      const [cx,cy] = pt(x,y), rr = r*k;
      const n = Math.max(12, Math.ceil(tau*rr/0.55));
      let start = null;
      for(let j=0;j<=n;j++) {
        const theta = tau*(j+0.5)/n;
        if(j<n && !mask.inside(cx+rr*Math.cos(theta), cy+rr*Math.sin(theta))) {
          if(start===null) start=j;
        } else if (start!==null) {
          if(j-start===n) sh.circle(cx,cy,rr,st);
          else sh.arc(cx,cy,rr,360*start/n,360*j/n,st);
          start=null;
        }
      }
    }
    function axes(x,y,r) {
      const end = r + 2.5/k;
      line(x-end,y,x+end,y,3); line(x,y-end,x,y+end,3);
    }
    function screw(x,y,d) {
      const rr=d*0.93;
      poly(Array.from({length:6},(_,i)=>[x+rr*Math.cos(tau*i/6),y+rr*Math.sin(tau*i/6)]));
      disc(x,y,d*0.67,2);
    }
    const add = (kind,x,y) => items.push({kind,pt:pt(x,y)});
    // Ближняя проекция заслоняет узел. Координаты исходных дуг сохраняются.
    function hideBehind(src, cover) {
      if(!cover) return;
      const next=[];
      for(const q of src) {
        const a = q.a;
        if(q.t==='L') {
          cover.clip(...a).forEach(l=>next.push({...q,a:l}));
        } else if (q.t==='C' || q.t==='A') {
          const start=a[3] || 0;
          let end = q.t==='C' ? 360 : a[4]; while(end<=start) end+=360;
          const n=Math.max(16,Math.ceil(a[2]*(end-start)*Math.PI/90));
          const angle=j=>start+j*(end-start)/n;
          let first=null;
          for(let j=0;j<=n;j++){
            const t=angle(j+0.5)*Math.PI/180;
            if(j<n && !cover.inside(a[0]+a[2]*Math.cos(t),a[1]+a[2]*Math.sin(t))) {
              if(first===null)first=j;
            } else if(first!==null){
              next.push(j-first===n ? q : {...q,t:'A',a:[...a.slice(0,3),angle(first),angle(j)]});
              first=null;
            }
          }
        } else next.push(q);
      }
      src.length=0;
      for(const obj of next)src.push(obj);
    }
    const start=sh.p.length;
    const pad = chain.h/2, half = chain.b/2, cl = R.clamp;
    // У зажима одна ось с ведомой звёздочкой. При взгляде со стороны
    // звёздочек траверса за диском, её контур показываем штриховой линией.
    function clampFace(behind) {
      const {w,h,j,tb,hx,D,hubD,d,bossD} = cl, ground=-c2[2];
      box(a-w,ground,a+w,ground+tb);
      for(const sign of [-1,1]) {
        const x=a+sign*hx, z=ground+tb, upright=a+sign*D/2;
        box(x-15,z,x+15,z+3);
        box(x-12,z+3,x+12,z+13);
        line(x,ground-4,x,z+17,3);
        line(upright,z,upright,-Math.sqrt(bossD**2-D**2)/2);
        line(x-sign*23,z,upright,z+80);
        const tip=a+sign*j, side=a+sign*Math.sqrt((hubD/2)**2-h**2);
        const edge=[[side,h],[tip-sign*6,h],[tip,h-6],[tip,-h+6],[tip-sign*6,-h],[side,-h]];
        if (behind) {
          for(let i=1;i<edge.length;i++)sh.line(...pt(...edge[i-1]),...pt(...edge[i]),4);
          for(const f of [0.58,0.85])sh.line(...pt(a+sign*j*f,-h),...pt(a+sign*j*f,h),4);
          const end=Math.min(-h,-Math.sqrt(bossD**2-D**2)/2);
          sh.line(...pt(upright,end),...pt(upright,Math.max(z,-r2+chain.h)),4);
        } else {
          poly(edge,1,false);
          box(a+sign*j*0.58,-h,a+sign*j*0.85,h);
          for(const y of [-h/2,h/2])screw(a+sign*j*0.715,y,10);
        }
      }
      if (behind) {
        sh.circle(...pt(a,0),bossD*k/2,4);
        return;
      }
      disc(a,0,hubD/2); disc(a,0,d/2);
      add('clamp',a-j*0.48,h*0.45);
      block(a-w,ground,a+w,ground+tb); block(a-D/2,ground+tb,a+D/2,-h);
      block(a-j,-h,a+j,h);
      mask.circle(...pt(a,0),hubD*k/2);
      disc(a,0,bossD/2);
      mask.circle(...pt(a,0),bossD*k/2);
    }
    function drumFace() {
      const {Rh:r,H0,tb,Lb,hx,Db,s:wall,cov,D} = dr, w=Lb/2, b=-H0;
      box(a-w,b,a+w,b+tb);
      for(const sign of [-1,1]) {
        const h=a+sign*hx;
        box(h-13,b+tb,h+13,b+tb+3);
        box(h-11,b+tb+3,h+11,b+tb+13);
        line(h,b-5,h,b+tb+17,3);
        line(a+sign*r,0,a+sign*r,b+tb);
        line(a+sign*r,-r*0.55,a+sign*(r+15),b+tb);
      }
      const plate=cov.Df/2;
      disc(a,0,plate);disc(a,0,plate-3,2);disc(a,0,D/2,4);
      for(let i=0;i<6;i++) {
        const ang=tau*(i+0.5)/6, r=(plate+D/2)/2;
        screw(a+r*Math.cos(ang),r*Math.sin(ang),cov.dks);
      }
      axes(a,0,plate);
      block(a-w,b,a+w,b+tb);block(a-r,b+tb,a+r,0); mask.circle(...pt(a,0),plate*k);
      disc(a,0,Db/2);disc(a,0,Db/2-wall);
      add('drum',a-Db*0.33,Db*0.12);
      mask.circle(...pt(a,0),Db*k/2);
    }
    function wheel(center,pitch,maxR,z,shaft,hub,phase,key) {
      const {points,web}=sprocket(z,pitch,chain.d1,maxR,phase,center!==0);
      poly(points.map(([x,y])=>[center+x,y]),2);disc(center,0,web);
      disc(center,0,pitch,3);
      if(!mask.inside(...pt(center,0))) {
        disc(center,0,hub/2);disc(center,0,hub/2-3,2);
        disc(center,0,shaft/2);disc(center,0,shaft/2-2,2);
        const w=key ? key.b : Math.min(shaft/4,18), depth=key ? key.t1 : w*0.35;
        box(center-w/2,shaft/2-depth,center+w/2,shaft/2-depth+(key ? key.h : w*0.54));
      }
      axes(center,0,maxR+pad);
    }
    function chainFace() {
      // Пальцы на общем виде совпадают со сборкой и впадинами обоих венцов.
      const {path,beta,n,n2}=joints(ch);
      // Общая нормаль смежных звеньев замыкает контур на обеих дугах.
      const normals=path.map(([x,y],i)=>{
        const [x0,y0]=path[(i+ch.Lp-1)%ch.Lp],[x1,y1]=path[(i+1)%ch.Lp];
        const norm=pad/Math.hypot(x1-x0,y1-y0);
        return sign=>[x-sign*(y1-y0)*norm,y+sign*(x1-x0)*norm];
      });
      const strips=[];
      for(let i=0;i<ch.Lp;i++){
        const j=(i+1)%ch.Lp;
        const [u,v]=path[i],[w,h]=path[j],len=Math.hypot(w-u,h-v);
        const ux=(w-u)/len,uy=(h-v)/len;
        const rad=pad*(i%2 ? 0.85 : 1), sides=[];
        for(const sign of [-1,1]){
          const p=(a,b)=>[u+ux*a-uy*sign*b,v+uy*a+ux*sign*b];
          const side=[normals[i](sign),p(len*0.20,rad*0.92),p(len*0.38,rad*0.77),
            p(len*0.62,rad*0.77),p(len*0.80,rad*0.92),normals[j](sign)];
          poly(side,2,false);
          sides.push(side);
        }
        disc(u,v,chain.d/2,1);
        if(k*t>8)disc(u,v,chain.d1/2,2);
        strips.push(sides[0].concat(sides[1].reverse()));
      }
      for(const strip of strips)mask.poly(strip.map(q=>pt(...q)));
      // Выноска под межосевым размером указывает на середину пластины,
      // а не на пересечение контуров ролика и пальца.
      // У барабана середину пролёта занимает надпись габаритного
      // размера. Отводим позицию цепи в сторону ведомой звёздочки.
      const i=n+n2+Math.floor(n*(dr ? 0.30 : 0.50));
      add('chain',(path[i][0]+path[i+1][0])/2,(path[i][1]+path[i+1][1])/2);
      wheel(0,f,r1,ch.z1,g.dbore,g.dst,0,g.key);
      wheel(a,s,r2,ch.z2,dr?dr.dr.dv:cl.d,dr?dr.sp.hubD:cl.hubD,beta,dr ? (dr.dr.keys || []).find(key=>key.joint==='sprocket2') : cl.key);
      mask.circle(...pt(0,0),r1*k);
      mask.circle(...pt(a,0),r2*k);
    }
    function clampPlan() {
      const {bar,center,b,w,j,hy,hx,t,hubD,hubL,supportL,bossD,jawT}=cl;
      const section=(x,y,u,z)=>{box(x,y,u,z);block(x,y,u,z);};
      const edge=bar+t/2, y1=center-supportL/2, y2=center+supportL/2;
      section(a-hubD/2,bar-hubL/2,a+hubD/2,bar+hubL/2);
      section(a-j,bar-t/2,a+j,edge);
      section(a-bossD/2,y1,a+bossD/2,y2);
      for(const sign of [-1,1]) {
        const x=a+sign*j*0.715;
        section(x-j*0.135,edge,x+j*0.135,edge+jawT);
        section(x-8.5,edge+jawT,x+8.5,edge+jawT+6.4);
        for(const s of [-1,1]) {
          disc(a+sign*hx,center+s*hy,15);
          screw(a+sign*hx,center+s*hy,16);
        }
        for(const s of [-1,1])line(a+sign*bossD/2,center+s*7,a+sign*(hx-23),center+s*7);
      }
      section(a-w,center-b,a+w,center+b);
      sh.line(...pt(a,-hubL/2-9),...pt(a,bar+hubL/2+9),3);
      for (const sign of [-1,1])sh.line(...pt(a+sign*cl.D/2,y1),...pt(a+sign*cl.D/2,y2),4);
      add('clamp',a-j*0.5,bar);
    }
    function drumProfile(plan,shift=0) {
      const {Bb,Db,Rh,Wh,H0,Lb,hx,tb,s:wall,cov,discs,td,sp,xC,xB,xA}=dr;
      const B=xB-sp.c,A=xA-sp.c,center=xC-sp.c,lo=center-Bb/2,hi=center+Bb/2;
      const P=(u,y)=>plan?[a+u,y]:[y,shift+u];
      const rect=(x,y,u,w,st=1)=>box(...P(x,y),...P(u,w),st);
      const ln=(x,y,u,w,st=1)=>line(...P(x,y),...P(u,w),st);
      const r=Db/2,shaft=dr.d/2;
      rect(-r,lo,r,hi);
      ln(-r,lo+5,r,lo+5,2);
      ln(-r,hi-5,r,hi-5,2);
      for(const sign of [-1,1]) {
        ln(sign*(r-wall),lo,sign*(r-wall),hi,4);
        if(sp.hubL/2<B-Wh/2-cov.t) ln(sign*shaft,sp.hubL/2,sign*shaft,B-Wh/2-cov.t);
        ln(sign*shaft,B+Wh/2+cov.t,sign*shaft,lo);
        ln(sign*shaft,hi,sign*shaft,A-Wh/2-cov.t);
        ln(sign*dr.dr.dbar/2,lo,sign*dr.dr.dbar/2,hi,4);
      }
      for(const d of discs) rect(-r+wall,d-sp.c-td/2,r-wall,d-sp.c+td/2,4);
      for(const hub of dr.hubC) rect(-dr.hubD/2,hub-sp.c-dr.hubL/2,dr.hubD/2,hub-sp.c+dr.hubL/2,4);
      for(const z of [A,B]){
        const left=z-Wh/2,right=z+Wh/2;
        if(plan) {
          for(const sg of [-1,1]) {
            rect(sg*Rh,left-10,sg*Lb/2,right+10);
            ln(sg*Rh,left+10,sg*(Rh+16),z,2);
            ln(sg*Rh,right-10,sg*(Rh+16),z,2);
            screw(...P(sg*hx,z),16);
          }
          rect(-Rh,left,Rh,right);
          ln(-Rh*0.77,left,-Rh*0.77,right,2);
          ln(Rh*0.77,left,Rh*0.77,right,2);
        } else {
          rect(-H0,left-10,-H0+tb,right+10);
          rect(-H0+tb,left,Rh,right);
          ln(0,left,0,right);
        }
        rect(-cov.Df/2,left-cov.t,cov.Df/2,left);
        rect(-cov.Df/2,right,cov.Df/2,right+cov.t);
        ln(-Rh-5,z,Rh+5,z,3);
      }
      ln(0,-sp.hubL/2-12,0,A+Wh/2+cov.t+12,3);
      add('drum',...P(r*0.48,center));
    }
    function rollers(lo,hi,endView) {
      const row=(x,y,u,v,st)=>endView?line(y,x,v,u,st):line(x,y,u,v,st);
      const outer=half*0.84,inner=chain.Bvn/2;
      // Боковые пластины, чередующиеся наружные и внутренние звенья,
      // выступающие торцы пальцев. Ветви в плане совпадают.
      const count=Math.max(2,Math.round((hi-lo)/t)), dx=(hi-lo)/count;
      for(let i=0;i<=count;i++) {
        const u=lo+i*dx;
        for(const sign of [-1,1]){
          const edge=sign*(i%2 ? outer : outer*0.84);
          if(i<count) {
            row(u,edge,u+dx,edge);
            row(u,sign*inner,u+dx,sign*inner,2);
          }
          row(u,sign*outer*0.84,u,sign*half,2);
          if(i===0 || i===count) {
            const end=u+(i===0?-1:1)*chain.d1/2;
            row(u,sign*outer*0.84,end,sign*outer*0.84);
            row(end,sign*outer*0.84,end,sign*inner);
          }
        }
        row(u-chain.d1/2,-inner,u-chain.d1/2,inner,2);
        row(u+chain.d1/2,-inner,u+chain.d1/2,inner,2);
        row(u,-half,u,half,3);
      }
    }
    function chainEdge() {
      const outer=half*0.84,inner=chain.Bvn/2;
      rollers(-f,a+s,false);
      block(-f-chain.d1/2,-outer,a+s+chain.d1/2,outer);
      add('chain',a/2,inner*0.5);
      box(-g.dst/2,-g.lst/2,g.dst/2,g.lst/2);
      line(0,-g.lst/2-7,0,g.lst/2+7,3);
      block(-g.dst/2,-g.lst/2,g.dst/2,g.lst/2);
      if(dr) {
        const toCover=dr.xB-dr.sp.c-dr.Wh/2-dr.cov.t;
        box(a-dr.sp.hubD/2,-dr.sp.hubL/2,a+dr.sp.hubD/2,Math.min(dr.sp.hubL/2,toCover));
      } else {
        box(a-cl.hubD/2,-cl.hubL/2,a+cl.hubD/2,cl.hubL/2);
        block(a-cl.hubD/2,-cl.hubL/2,a+cl.hubD/2,cl.hubL/2);
      }
      const supportStart=mark(sh,start,'chain');
      if(dr) drumProfile(true); else clampPlan();
      mark(sh,supportStart,dr?'drum':'clamp');
    }
    if(front) {
      if(VD.near<0) {
        if(dr) drumFace(); else clampFace();
      }
      const chainStart=mark(sh,start,dr?'drum':'clamp');
      chainFace();
      mark(sh,chainStart,'chain');
      if(VD.near<0 && dr || VD.near>0 && cl) {
        const back=sh.p.splice(0,start);
        hideBehind(back,mask);
        sh.p.unshift(...back);
        if(cl) {
          const first=sh.p.length;
          clampFace(true);
          mark(sh,first,'clamp');
        }
      } else {
        const linked=sh.p.splice(start);
        hideBehind(linked,prior);
        sh.p.push(...linked);
      }
    } else if(plan) {
      chainEdge();
      const back=sh.p.splice(0,start);
      hideBehind(back,mask);
      sh.p.unshift(...back);
    } else {
      // Оси звёздочек совпадают в проекции вдоль межосевой линии.
      const support = dr ? dr.sp.hubL : cl.hubL, hub = dr ? dr.sp.hubD : cl.hubD;
      const nearDriven = VD.near === (ax === 0 ? 1 : -1);
      const outside = Math.max(s,f);
      rollers(-outside,outside,true);
      block(-half*0.84,-outside-chain.d1/2,half*0.84,outside+chain.d1/2);
      add('chain',chain.Bvn/4,outside*0.8);
      const lip = dr ? Math.min(support/2,dr.xB-dr.sp.c-dr.Wh/2-dr.cov.t) : support/2;
      box(-support/2,-hub/2,lip,hub/2);
      const supportStart=mark(sh,start,'chain');
      if(dr) drumProfile(false);
      else {
        const {bar,center,b,h,t,supportL,bossD,jawT,tb,hy}=cl,ground=-c2[2];
        const section=(x,y,u,z)=>{box(x,y,u,z);block(x,y,u,z);};
        section(bar-t/2,-h,bar+t/2,h);
        section(bar+t/2,-h,bar+t/2+jawT,h);
        for(const sign of [-1,1]){
          const y=sign*h/2, x=center+sign*hy, foot=ground+tb;
          section(bar+t/2+jawT,y-8.5,bar+t/2+jawT+6.4,y+8.5);
          section(x-15,foot,x+15,foot+3);
          section(x-12,foot+3,x+12,foot+13);
        }
        section(bar-support/2,-hub/2,bar+support/2,hub/2);
        section(center-supportL/2,-bossD/2,center+supportL/2,bossD/2);
        section(center-b,ground+tb,center+b,-bossD/2);
        section(center-b,ground,center+b,ground+tb);
        sh.line(...pt(-support/2-5,0),...pt(bar+support/2+5,0),3);
        add('clamp',bar,h*0.4);
      }
      if (dr) line(-support/2-5,0,support/2+5,0,3);
      mark(sh,supportStart,dr?'drum':'clamp');
      if (nearDriven) {
        const back=sh.p.splice(0,start);
        hideBehind(back,mask);sh.p.unshift(...back);
      } else {
        const linked=sh.p.splice(start);
        hideBehind(linked,prior);sh.p.push(...linked);
      }
    }
  }

  // Резервный вариант для А1 при длинной цепи в задании 6.
  // В этот момент на листе только геометрия, размеры ещё не нанесены.
  function shortenPair(q,res,items,k) {
    const { c1, R }=q, { a, chain }=R.chn;
    const x=-c1[1]*k, y=c1[2]*k;
    const front=res.front.sh.geoBox(), top=res.top.sh.geoBox();
    // Из ширины портретного листа оставляем место под рамку и размеры.
    const target=594-110;
    const span=Math.max(front.x2,top.x2)-Math.min(front.x1,top.x1);
    const cut=Math.ceil(span-target);
    const clearance=(a*k-cut)/2-4;
    if (cut<=0 || clearance<=k*(Math.max(q.r1,q.r2,R.drum.Db/2)+chain.h)+8) return 0;
    const {sp,xC}=root.DRWDRUM.geom(R);
    const drum=[q.c2[0]+sp.c-xC,q.c2[1],q.c2[2]];
    for(const vw of ['front','top']) {
      const sh=res[vw].sh, face=vw==='front';
      // Удаляем одинаковый участок свободного пролёта в двух проекциях.
      // Контуры реальных звеньев, диаметры и наклон касательных сохранены.
      const center=x-a*k/2, left=center-cut/2-4, right=center+cut/2+4;
      const cuts=[[],[]], keep=[];
      for(const p of sh.p) {
        const a=p.a;
        if(p.t!=='L') {
          if(a[0]<left)keep.push(root.DRAWINGS.shiftPrim(p,cut,0));
          else if(a[0]>right) keep.push(p);
          continue;
        }
        if(a[0]>a[2])[a[0],a[1],a[2],a[3]]=[a[2],a[3],a[0],a[1]];
        const at=X=>a[1]+(a[3]-a[1])*(X-a[0])/(a[2]-a[0]);
        if(a[0]<=left){
          if(a[2]>left){ const h=at(left); cuts[0].push(h); keep.push({...p,a:[a[0]+cut,a[1],left+cut,h]}); }
          else keep.push(root.DRAWINGS.shiftPrim(p,cut,0));
        }
        if(a[2]>=right){
          if(a[0]<right){ const h=at(right); cuts[1].push(h); keep.push({...p,a:[right,h,a[2],a[3]]}); }
          else keep.push(p);
        }
      }
      sh.p=keep;
      // Начало координат ведомой части после разрыва смещено на cut.
      sh.chainBreak={left:left+cut,right,cut,drum};
      const breakStart=sh.p.length;
      cuts.forEach((ys,i)=>{
        const u=i?right:left+cut;
        for(const row of face?[ys.filter(v=>v<y),ys.filter(v=>v>y)]:[ys]){
          if(!row.length)continue;
          const bottom=Math.min(...row)-1.5,top=Math.max(...row)+1.5,v=(bottom+top)/2;
          sh.line(u,bottom,u,v-1.6,2).line(u,v-1.6,u+1.6,v-0.8,2)
            .line(u+1.6,v-0.8,u-1.6,v+0.8,2).line(u-1.6,v+0.8,u,v+1.6,2).line(u,v+1.6,u,top,2);
        }
      });
      mark(sh,breakStart,'chain');
      for(const item of items[vw]) {
        if(item.kind==='chain'){
          const l=(x-right-20)/k, d=(q.pitch2-q.pitch1)/a;
          item.pt=[right+20,face?y-(q.pitch1+d*l)*k/Math.sqrt(1-d*d):c1[0]*k];
        }else if(item.pt[0]<left)item.pt[0]+=cut;
      }
    }
    return cut;
  }
  root.DRWTRANSMISSION = { scene, draw, shortenPair, joints, sprocket };
})(typeof window !== 'undefined' ? window : globalThis);
