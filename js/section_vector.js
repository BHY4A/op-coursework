/* Проекции и разрезы в миллиметрах модели. Поддерживаемые тела КОМПАС —
 * выдавливания круговых и многоугольных профилей. Для ортогонального вида
 * контур образуют рёбра, образующие цилиндров и пересечения с плоскостью.
 * В точках пересечения делим их на интервалы и проверяем видимость с двух
 * сторон каждого интервала. Разрешение экрана и формат листа не участвуют. */
(function (root) {
  'use strict';
  const bases = { YOZ:[1,2,0], XOZ:[0,2,1], XOY:[0,1,2] };
  const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const tau = 2*Math.PI, eps = 1e-7;
  const round = x => Math.round(x*1e6);
  const key = (x,y) => round(x)+','+round(y);
  const angle = (x,y) => (Math.atan2(y,x)+tau)%tau;
  const range = p => [Math.min(...p),Math.max(...p)];
  const clamp = x => Math.max(0,Math.min(1,x));

  // Прямоугольное дерево для отбора локальных рёбер и операций. В сборке
  // привода тысячи профилей, но луч обычно проходит лишь через несколько.
  function tree(list) {
    if (!list.length) return null;
    let x1=Infinity, x2=-Infinity, y1=Infinity, y2=-Infinity;
    for (const q of list) {
      x1=Math.min(q.x1,x1); y1=Math.min(q.y1,y1);
      x2=Math.max(q.x2,x2); y2=Math.max(q.y2,y2);
    }
    const node={x1,y1,x2,y2};
    if (list.length<=9) node.list=list;
    else {
      const byX=x2-x1>=y2-y1;
      list.sort(byX ? (a,b)=>a.x1+a.x2-b.x1-b.x2 : (a,b)=>a.y1+a.y2-b.y1-b.y2);
      const mid=list.length>>1;
      node.a=tree(list.slice(0,mid)); node.b=tree(list.slice(mid));
    }
    return node;
  }
  function visit(n,x1,y1,x2,y2,fn) {
    if (!n || n.x2<x1 || n.y2<y1 || n.x1>x2 || n.y1>y2) return;
    if (n.list) {
      for (const q of n.list) if (q.x2>=x1 && q.y2>=y1 && q.x1<=x2 && q.y1<=y2) fn(q);
    } else {
      visit(n.a,x1,y1,x2,y2,fn); visit(n.b,x1,y1,x2,y2,fn);
    }
  }

  // Круг остаётся окружностью вплоть до Sheet.circle/arc. Общие границы
  // смежных деталей идут в документ один раз, включая частичные совпадения.
  function geometry() {
    const edges=[], seen=new Set(), straight=new Map();
    function line(x,y,u,v,error=0) {
      if (Math.hypot(u-x,v-y)<eps) return;
      if (x>u || (x===u && y>v)) { [x,u]=[u,x]; [y,v]=[v,y]; }
      const k=key(x,y)+'/'+key(u,v);
      if (seen.has(k)) return;
      seen.add(k);
      const vertical=Math.abs(x-u)<eps, horizontal=Math.abs(y-v)<eps;
      if (!error && (vertical || horizontal)) {
        const c=vertical ? x : y, id=(vertical?'v':'h')+round(c);
        if (!straight.has(id)) straight.set(id,{vertical,c,intervals:[]});
        straight.get(id).intervals.push(vertical?[Math.min(y,v),Math.max(y,v)]:[x,u]);
      } else segment(x,y,u,v,[0,1],error);
    }
    function segment(x,y,u,v,split=[0,1],error=0) {
      edges.push({x,y,dx:u-x,dy:v-y,x1:Math.min(x,u),y1:Math.min(y,v),x2:Math.max(x,u),y2:Math.max(y,v),split,error});
    }
    function circle(x,y,r) {
      const k=key(x,y)+'r'+round(r);
      if (r<eps || seen.has(k)) return;
      seen.add(k);
      edges.push({x,y,r,x1:x-r,y1:y-r,x2:x+r,y2:y+r,split:[0,tau]});
    }
    function finalize() {
      for (const {vertical,c,intervals} of straight.values()) {
        intervals.sort((a,b)=>a[0]-b[0]);
        for (let i=0;i<intervals.length;) {
          let [a,b]=intervals[i++];
          const pts=[a,b];
          while (i<intervals.length && intervals[i][0]<=b+eps) {
            const q=intervals[i++]; pts.push(q[0],q[1]); b=Math.max(b,q[1]);
          }
          const split=pts.map(t=>(t-a)/(b-a));
          if (vertical) segment(c,a,c,b,split); else segment(a,c,b,c,split);
        }
      }
      edges.forEach((e,i)=>e.id=i);
      const index=tree(edges.slice());
      for (const e of edges) visit(index,e.x1-eps,e.y1-eps,e.x2+eps,e.y2+eps,o=>{
        if (o.id>e.id) intersect(e,o);
      });
      return edges;
    }
    return {line,circle,finalize};
  }
  function intersect(a,b) {
    const x=b.x-a.x, y=b.y-a.y;
    if (a.r && b.r) {
      const d=Math.hypot(x,y);
      if (d<eps || d>a.r+b.r+eps || d<Math.abs(a.r-b.r)-eps) return;
      const t=(a.r*a.r-b.r*b.r+d*d)/(2*d*d), s=Math.sqrt(Math.max(0,a.r*a.r/(d*d)-t*t));
      for (const j of [-s,s]) {
        const u=t*x-j*y,v=t*y+j*x;
        a.split.push(angle(u,v)); b.split.push(angle(u-x,v-y));
      }
    } else if (a.r || b.r) {
      const [c,l]=a.r?[a,b]:[b,a], u=c.x-l.x,v=c.y-l.y;
      const d=l.dx*l.dx+l.dy*l.dy, t=(u*l.dx+v*l.dy)/d;
      const h=c.r*c.r-(u*l.dy-v*l.dx)**2/d;
      if (h < -eps) return;
      const s=Math.sqrt(Math.max(0,h/d));
      for (const f of [t-s,t+s]) if (f>=-eps && f<=1+eps) {
        l.split.push(clamp(f)); c.split.push(angle(f*l.dx-u,f*l.dy-v));
      }
    } else {
      const det=a.dx*b.dy-a.dy*b.dx;
      if (Math.abs(det)<1e-12) {
        if (Math.abs(x*a.dy-y*a.dx)>eps) return;
        for (const [e,o] of [[a,b],[b,a]]) {
          const t=Math.abs(e.dx)>Math.abs(e.dy);
          const s=t?(o.x-e.x)/e.dx:(o.y-e.y)/e.dy;
          e.split.push(clamp(s),clamp(s+(t?o.dx/e.dx:o.dy/e.dy)));
        }
        return;
      }
      const t=(x*b.dy-y*b.dx)/det,s=(x*a.dy-y*a.dx)/det;
      if (t>=-eps && t<=1+eps && s>=-eps && s<=1+eps) {
        a.split.push(clamp(t)); b.split.push(clamp(s));
      }
    }
  }

  function box(points) {
    const [x1,x2]=range(points.map(p=>p[0])), [y1,y2]=range(points.map(p=>p[1]));
    return {x1,y1,x2,y2};
  }
  function inside(p,x,y) {
    let hit=false;
    for (let i=0,j=p.length-1;i<p.length;j=i++) {
      const a=p[i],b=p[j];
      if ((a[1]>y)!==(b[1]>y) && x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0]) hit=!hit;
    }
    return hit;
  }

  function curve(g,point,u,v,p=point(u),q=point(v),depth=0) {
    const m=(u+v)/2, c=point(m);
    const dx=q[0]-p[0], dy=q[1]-p[1], length=Math.hypot(dx,dy);
    if (length<eps) return;
    const err=Math.abs((c[0]-p[0])*dy-(c[1]-p[1])*dx)/length;
    if (depth<22 && err>.0005) {
      curve(g,point,u,m,p,c,depth+1); curve(g,point,m,v,c,q,depth+1);
    } else g.line(...p,...q,err*1.5);
  }

  // При взгляде вдоль ширины шпоночного паза его край на цилиндре
  // проходит ниже образующей. Скругление торца пересекает цилиндр по кривой.
  function slotEdges(g,slot,pt) {
    const {mid,r,sign,half,w}=slot;
    const at=(s,t)=>pt(s,sign*Math.sqrt(Math.max(0,r*r-t*t))).slice(0,2);
    g.line(...at(mid-half,w),...at(mid+half,w));
    for (const end of [-1,1]) {
      const center=mid+end*half;
      curve(g,x=>at(center+end*x,Math.sqrt(Math.max(0,w*w-x*x))),0,w);
    }
  }

  // Срез усечённого конуса. Через ось проходит прямая образующая,
  // для смещённой плоскости аппроксимируем гиперболу с допуском 0,001 мм.
  function taperEdges(g,at,a,b,t,z,radii,limit) {
    const [r0,r1]=radii, d=Math.abs(limit-z);
    for (const sign of [-1,1]) {
      g.line(...at(a,t+sign*r0),...at(b,t+sign*r1));
      if (d<eps || d>=Math.max(r0,r1)-eps) continue;
      const point=r=>at(a+(b-a)*(r-r0)/(r1-r0),t+sign*Math.sqrt(Math.max(0,r*r-d*d)));
      const u=Math.max(r0,d), v=Math.max(r1,d);
      curve(g,point,u,v);
    }
  }
  // Интервалы поиска упорядочены от наблюдателя. Индекс служит только
  // для пропуска скрытых тел, все пересечения решаются в координатах модели.
  function spatialIndex(prisms) {
    if (!prisms.length) return ()=>[];
    const x0=Math.min(...prisms.map(p=>p.x1)), y0=Math.min(...prisms.map(p=>p.y1));
    const dx=Math.max(...prisms.map(p=>p.x2))-x0,dy=Math.max(...prisms.map(p=>p.y2))-y0;
    const nx=72, ny=72, sx=nx/(dx+.001), sy=ny/(dy+.001);
    const bins=Array.from({length:nx*ny},()=>new Map());
    for (const p of prisms) {
      const i0=Math.floor((p.x1-x0)*sx),i1=Math.floor((p.x2-x0)*sx);
      const j0=Math.floor((p.y1-y0)*sy),j1=Math.floor((p.y2-y0)*sy);
      for (let j=j0;j<=j1;j++) for (let i=i0;i<=i1;i++) {
        const bin=bins[j*nx+i];
        let body=bin.get(p.owner);
        if (!body) {
          body={owner:p.owner,clip:p.clip,top:-Infinity,prisms:[]};
          bin.set(p.owner,body);
        }
        if (!p.cut) body.top=Math.max(body.top,p.front);
        body.prisms.push(p);
      }
    }
    const cells=bins.map(b=>[...b.values()].filter(q=>q.top>-Infinity).sort((a,b)=>b.top-a.top || a.owner-b.owner));
    return (x,y)=>cells[Math.floor((y-y0)*sy)*nx+Math.floor((x-x0)*sx)] || [];
  }

  function scene(items,U,V,limit,g) {
    const N=cross(U,V), project=v=>[dot(v,U),dot(v,V),dot(v,N)];
    const prisms=[];
    for (let index=0;index<items.length;index++) {
      const {pos,axes,ops,whole,ball,box:b}=items[index];
      const X=axes.slice(0,3),Y=axes.slice(3,6);
      const basis=[X,Y,cross(X,Y)].map(project), o=project(pos);
      const back=basis.reduce((s,p,i)=>s+Math.min(p[2]*b[i],p[2]*b[i+3]),o[2]);
      if (back>=limit-eps) continue;
      const owner=index+1, clip=whole?Infinity:limit;
      if (ball) {
        const [x,y,z]=o.map((v,k)=>v+basis.reduce((s,d,i)=>s+d[k]*ball[i],0)),r=ball[3];
        g.circle(x,y,r);
        prisms.push({owner,rank:0,clip,cut:false,x1:x-r,x2:x+r,y1:y-r,y2:y+r,ball:true,x,y,z,r,front:z+r});
        continue;
      }
      for (let rank=0;rank<ops.length;rank++) {
        const op=ops[rank], [i,j,k]=bases[op.base];
        const A=basis[i],B=basis[j],D=basis[k];
        const pt=(a,b)=>[o[0]+A[0]*a+B[0]*b,o[1]+A[1]*a+B[1]*b,o[2]+A[2]*a+B[2]*b];
        if (op.slot && Math.abs(B[2])>.99999)
          slotEdges(g,op.slot,(s,t)=>o.map((v,i)=>v+A[i]*s+D[i]*t));
        const info={owner,rank,cut:op.cut,clip};
        if (Math.abs(D[2])>.99999) {
          const z=o[2]+D[2]*op.a,w=o[2]+D[2]*op.b,lo=Math.min(z,w),hi=Math.max(z,w);
          if (lo>=clip-eps) continue;
          for (const l of op.loops) {
            if (l.c) {
              const [x,y]=pt(...l.c),r=l.c[2];
              g.circle(x,y,r);
              const entry={...info,lo,hi,front:Math.min(clip,hi),x1:x-r,x2:x+r,y1:y-r,y2:y+r,x,y,r};
              if (l.radii) {
                const [r0,r1]=l.radii;
                entry.r0=r0; entry.z0=z; entry.dz=(w-z)/(r1-r0);
                g.circle(x,y,Math.min(r0,r1));
                if (lo<limit && limit<hi) g.circle(x,y,r0+(limit-z)/entry.dz);
              }
              prisms.push(entry);
            } else {
              const poly=l.p.map(p=>pt(...p));
              for (let i=0;i<poly.length;i++) {
                const next=poly[(i+1)%poly.length];
                g.line(poly[i][0],poly[i][1],next[0],next[1]);
              }
              prisms.push({...info,lo,hi,front:Math.min(clip,hi),...box(poly),poly});
            }
          }
        } else {
          if (Math.abs(D[2])>1e-5) throw Error('Наклонная ось выдавливания вне плоскости проекции');
          const h=Math.hypot(D[0],D[1]),dx=D[0]/h,dy=D[1]/h;
          const a=o[0]*dx+o[1]*dy+op.a*h, b=o[0]*dx+o[1]*dy+op.b*h;
          const at=(s,t)=>[s*dx-t*dy,s*dy+t*dx];
          const profile=p=>{const [x,y,z]=pt(...p);return [dx*y-dy*x,z];};
          const parallel=t=>g.line(...at(a,t),...at(b,t));
          for (const l of op.loops) {
            const entry={...info,a,b,dx,dy};
            let t0,t1;
            if (l.c) {
              const [t,z]=profile(l.c), r=l.c[2];
              if (z-r>=clip-eps) continue;
              Object.assign(entry,{t,z,r,front:Math.min(clip,z+r)});
              t0=t-r; t1=t+r;
              if (l.radii) {
                entry.r0=l.radii[0]; entry.dr=(l.radii[1]-l.radii[0])/(b-a);
                taperEdges(g,at,a,b,t,z,l.radii,limit);
              } else { parallel(t0); parallel(t1); }
              if (!l.radii && Math.abs(limit-z)<r) {
                const dr=Math.sqrt(r*r-(limit-z)**2);
                parallel(t-dr); parallel(t+dr);
              }
            } else {
              const poly=l.p.map(profile);
              if (!poly.some(p=>p[1]<clip-eps)) continue;
              entry.poly=poly;
              entry.front=Math.min(clip,Math.max(...poly.map(p=>p[1])));
              [t0,t1]=range(poly.map(p=>p[0]));
              for (let i=0;i<poly.length;i++) {
                const [u,v]=poly[i], [s,z]=poly[(i+1)%poly.length];
                parallel(u);
                if ((v>limit)!==(z>limit)) parallel(u+(s-u)*(limit-v)/(z-v));
              }
            }
            const p=[at(a,t0),at(a,t1),at(b,t0),at(b,t1)];
            g.line(...p[0],...p[1]); g.line(...p[2],...p[3]);
            prisms.push(Object.assign(entry,box(p)));
          }
        }
      }
    }
    return spatialIndex(prisms);
  }

  // Из всех пересечений луча оставляем переднюю видимую грань каждой детали.
  // Внутри одной детали материал задаёт последняя активная операция КОМПАС.
  function depthAt(index) {
    const events=[];
    function interval(p,lo,hi,nl=0,nh=0) {
      if (hi-lo<eps || lo>=p.clip-eps) return;
      events.push({p,z:hi,sign:1,slope:nh},{p,z:lo,sign:-1,slope:nl});
    }
    let x,y;
    function hit(p) {
      if (p.ball) {
        const h=p.r*p.r-(x-p.x)**2-(y-p.y)**2;
        if (h>0) interval(p,p.z-Math.sqrt(h),p.z+Math.sqrt(h));
      } else if (p.dz!==undefined) {
        const radius=Math.hypot(x-p.x,y-p.y);
        if (radius>=p.r) return;
        const z=p.z0+(radius-p.r0)*p.dz;
        interval(p,p.dz>0?Math.max(p.lo,z):p.lo,p.dz<0?Math.min(p.hi,z):p.hi);
      } else if (p.lo!==undefined) {
        if (p.r!==undefined ? (x-p.x)**2+(y-p.y)**2<p.r*p.r : inside(p.poly,x,y))
          interval(p,p.lo,p.hi);
      } else {
        const s=p.dx*x+p.dy*y;
        if (s<p.a || s>p.b) return;
        const t=p.dx*y-p.dy*x;
        if (p.r!==undefined) {
          const r=p.dr===undefined?p.r:p.r0+p.dr*(s-p.a);
          const u=t-p.t,v=r*r-u*u;
          if (v<=0) return;
          const h=Math.sqrt(v);
          interval(p,p.z-h,p.z+h,u/h,-u/h);
        } else {
          const poly=p.poly, xs=[];
          for (let i=0,j=poly.length-1;i<poly.length;j=i++) {
            const a=poly[i], b=poly[j];
            if ((a[0]>t)===(b[0]>t)) continue;
            const m=(b[1]-a[1])/(b[0]-a[0]);
            xs.push([a[1]+m*(t-a[0]),m]);
          }
          xs.sort((a,b)=>a[0]-b[0]);
          for (let i=1;i<xs.length;i+=2)
            interval(p,xs[i-1][0],xs[i][0],xs[i-1][1],xs[i][1]);
        }
      }
    }
    const active=[];
    return (u,v)=>{
      x=u; y=v; events.length=0;
      let id=0, best=-Infinity, sx=0,sy=0;
      for (const {owner,clip,top:front,prisms} of index(x,y)) {
        if (front<best-eps) break;
        if (front<=best+eps && owner>=Math.abs(id)) continue;
        events.length=0;
        for (const p of prisms) if (x>=p.x1 && y>=p.y1 && x<=p.x2 && y<=p.y2) hit(p);
        if (!events.length) continue;
        if (events.length>2) events.sort((a,b)=>b.z-a.z);
        let i=0;
        const end=events.length;
        active.length=0;
        let top=-1;
        while (i<end) {
          const e=events[i++], q=e.p;
          active[q.rank]=(active[q.rank]||0)+e.sign;
          if (e.sign>0) top=Math.max(top,q.rank);
          while (top>=0 && !active[top]) top--;
          if (top<0 || i>=end || events[i].z>=Math.min(e.z,clip)-eps) continue;
          const z=Math.min(e.z,clip);
          if (z<best-eps || (z<=best+eps && owner>=Math.abs(id))) break;
          let cut=false;
          if (top===q.rank) cut=q.cut;
          else for (let j=i;j<end;j++) if (events[j].p.rank===top) {cut=events[j].p.cut;break;}
          if (cut) continue;
          best=z;
          id=e.z>clip+eps ? -owner : owner;
          sx=id<0?0:-e.slope*(q.dy||0);
          sy=id<0?0:e.slope*(q.dx||0);
          break;
        }

      }
      return {id,z:best,sx,sy};
    };
  }
  function clean(ring) {
    const out=[];
    for (const p of ring) {
      while (out.length>=2) {
        const a=out[out.length-2], b=out[out.length-1];
        const d=Math.hypot(p[0]-a[0],p[1]-a[1]);
        if (d>eps && Math.abs((b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0]))>eps*d) break;
        out.pop();
      }
      out.push(p);
    }
    return out;
  }

  // Граница штриховки ориентирована материалом влево. Отверстия имеют
  // обратный обход, поэтому вложенные контуры сохраняются при передаче в CAD.
  function hatchBuilder(tolerance) {
    const areas=new Map();
    function add(owner,other,points) {
      if (!areas.has(owner)) areas.set(owner,{paths:new Map(),adj:new Set()});
      const {paths,adj}=areas.get(owner);
      if (other<0) adj.add(other);
      const a=key(...points[0]), b=key(...points.at(-1));
      if (!paths.has(a)) paths.set(a,[]);
      paths.get(a).push({b,points});
    }
    function split(e,a,b,left,right) {
      const points=[];
      if (e.r) {
        const step=2*Math.acos(Math.max(0,1-tolerance/e.r));
        const count=Math.ceil((b-a)/Math.min(step,Math.PI/8));
        for (let i=0;i<=count;i++) {
          const t=a+(b-a)*i/count;
          points.push([e.x+e.r*Math.cos(t),e.y+e.r*Math.sin(t)]);
        }
      } else {
        for (const t of [a,b]) points.push([e.x+e.dx*t,e.y+e.dy*t]);
      }
      if (left<0) add(left,right,points);
      if (right<0) add(right,left,points.slice().reverse());
    }
    function build() {
      const hatches=[];
      for (const area of [...areas.values()].sort((a,b)=>b.adj.size-a.adj.size)) {
        const used=new Set([...area.adj].map(other=>areas.get(other).style));
        area.style=0;
        while (used.has(area.style)) area.style++;
        const rings=[],paths=area.paths;
        for (const [first,queue] of paths) while (queue.length) {
          const ring=[];
          let next=first;
          do {
            const path=paths.get(next)?.pop();
            if (!path) break;
            for (let i=0;i<path.points.length-1;i++) ring.push(path.points[i]);
            next=path.b;
          } while (next!==first);
          if (next!==first || ring.length<3) continue;
          const contour=clean(ring);
          if (contour.length>=3) rings.push(contour);
        }
        if (rings.length) hatches.push({rings,ang:area.style%2?-45:45,step:2.5+Math.floor(area.style/2)});
      }
      return hatches;
    }
    return {split,build};
  }

  function project(items,U,V,choice) {
    const limit=choice ? (choice.side===-1?-choice.at:choice.at) : Infinity;
    const g=geometry(), depth=depthAt(scene(items,U,V,limit,g));
    const lines=[],thin=[],arcs=[],hatch=hatchBuilder(.001);
    for (const e of g.finalize()) {
      const len=e.r||Math.hypot(e.dx,e.dy);
      let start=null, last=0, strokes=lines;
      const flush=t=>{
        if (start===null) return;
        if (e.r) arcs.push([e.x,e.y,e.r,start*360/tau,t*360/tau]);
        else strokes.push([[e.x+e.dx*start,e.y+e.dy*start],[e.x+e.dx*t,e.y+e.dy*t]]);
        start=null;
      };
      e.split.sort((a,b)=>a-b);
      for (const t of e.split) {
        if ((t-last)*len<eps) continue;
        const mid=(last+t)/2;
        const dx=e.r?Math.cos(mid):e.dy/len, dy=e.r?Math.sin(mid):-e.dx/len;
        const x=e.x+(e.r?e.r*dx:mid*e.dx),y=e.y+(e.r?e.r*dy:mid*e.dy);
        const delta=(e.error||0)+Math.min(1e-5,(t-last)*len*.05);
        const l=depth(x-dx*delta,y-dy*delta), r=depth(x+dx*delta,y+dy*delta);
        const boundary=l.id!==r.id;
        // На непрерывной грани нет линии. Излом проверяем по нормалям, а
        // скачок глубины — с поправкой на наклон обеих смежных поверхностей.
        const jump=Math.abs(l.z-r.z+delta*((l.sx+r.sx)*dx+(l.sy+r.sy)*dy));
        const crease=l.id>0 && ((1+l.sx*r.sx+l.sy*r.sy)<.97*Math.sqrt((1+l.sx*l.sx+l.sy*l.sy)*(1+r.sx*r.sx+r.sy*r.sy)) || jump>1e-4);
        if (boundary || crease) {
          // Мелкие грани одной поверхности не должны сливаться в сплошную
          // полосу на сборочном листе. Граница среза всегда основная.
          const target=!boundary && !e.r && jump<.5 ? thin : lines;
          if (target!==strokes) { flush(last); strokes=target; }
          if (start===null) start=last;
          if (boundary && (l.id<0 || r.id<0)) hatch.split(e,last,t,l.id,r.id);
        } else flush(last);
        last=t;
      }
      flush(last);
    }
    return {lines,thin,arcs,hatches:hatch.build()};
  }
  root.SECTION_VECTOR={project};
})(typeof window!=='undefined'?window:globalThis);
