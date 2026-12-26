/* Локальная геометрия деталей КОМПАС для просмотра и сечений.
 * Модели до поворота сборки. Ось тел вращения X, профиль в плоскости YZ.
 * Операции «вырезать» применяются в порядке построения, как в KPY.common
 * и gear_macro.js. Для наклонной образующей берутся короткие осевые слои.
 */
(function (root) {
  'use strict';
  const pi = Math.PI, tau = 2*pi, pressure = pi/9;
  const inv = a => Math.tan(a) - a;
  const polar = (r, a) => [r*Math.cos(a), r*Math.sin(a)];
  const circle = (r, y = 0, z = 0) => ({ c: [y, z, r] });
  const poly = p => ({ p });
  const rect = (u, v, s, t) => poly([[u,v], [s,v], [s,t], [u,t]]);
  const around = (n, fn, phase = 0) => Array.from({ length:n }, (_, i) => fn(phase + tau*i/n));
  const hex = s => poly(around(6, a => polar(s/Math.sqrt(3), a)));
  const slab = (a, b, loops, cut = false, base = 'YOZ') =>
    ({ base, a, b, cut, loops: Array.isArray(loops) ? loops : [loops] });
  const cyl = (a, b, r, cut = false) => slab(a, b, circle(r), cut);
  const drawingProfiles = new WeakSet();
  const split = (lo, hi, n, fn) => {
    for (let i=0; i<n; i++) fn(lo + (hi-lo)*i/n, lo + (hi-lo)*(i+1)/n);
  };

  // Вращение ломаного профиля. Уступы остаются на точных координатах.
  // При наклонных образующих шаг по меньшей из проекций не более 0,5 мм.
  function revolve(ops, points) {
    const vector = drawingProfiles.has(ops);
    const edges = [], xs = new Set();
    points.forEach(([x, r], i) => {
      const [u, h] = points[(i+1) % points.length];
      xs.add(x);
      if (x === u) return;
      edges.push({x, r, u, h});
      const n = vector ? 1 : Math.ceil(2*Math.min(Math.abs(u-x), Math.abs(h-r)));
      for (let j=1; j<n; j++) xs.add(x + (u-x)*j/n);
    });
    const grid = [...xs].sort((a,b) => a-b), layers = [];
    for (let i=1; i<grid.length; i++) {
      const a = grid[i-1], b = grid[i], mid = (a+b)/2;
      if (b-a < 1e-8) continue;
      const rs = [];
      for (const {x,r,u,h} of edges) {
        if ((x > mid) !== (u > mid)) rs.push({radius:r + (h-r)*(mid-x)/(u-x), slope:(h-r)/(u-x)});
      }
      rs.sort((a,b) => b.radius-a.radius);
      for (let j=0; j<rs.length; j++) {
        const {radius,slope} = rs[j];
        if (radius <= 1e-8) continue;
        const row = layers[j] ||= [], prev = row.at(-1);
        if (vector && Math.abs(slope)>1e-10) {
          // На чертеже задаём усечённый конус радиусами торцов, без набора
          // узких цилиндров, используемых в интерактивном просмотре 3D.
          const r0=Math.max(0,radius+slope*(a-mid)), r1=Math.max(0,radius+slope*(b-mid));
          row.push(slab(a,b,{c:[0,0,Math.max(r0,r1)],radii:[r0,r1]},j%2===1));
        } else if (prev && !prev.loops[0].radii && prev.b === a && prev.loops[0].c[2] === radius) prev.b = b;
        else row.push(cyl(a, b, radius, j%2 === 1));
      }
    }
    for (const layer of layers) ops.push(...layer);
  }

  function slot(center, k) {
    const points = [], r = k.b/2, half = (k.l-k.b)/2;
    for (const side of [1,-1]) {
      for (let i=0; i<=8; i++) {
        const a = -side*pi/2 + pi*i/8;
        points.push([center + side*half + r*Math.cos(a), r*Math.sin(a)]);
      }
    }
    return poly(points);
  }

  function slotProfile(ops,center,k) {
    if (!drawingProfiles.has(ops)) return slot(center,k);
    const d=(k.l-k.b)/2, r=k.b/2;
    if (d<=0) return circle(r,center);
    return [circle(r,center-d),rect(center-d,-r,center+d,r),circle(r,center+d)];
  }

  // Копии одной впадины вокруг оси. Каждый ряд задаёт левую и правую
  // границы выреза на одном радиусе относительно середины впадины.
  function spaces(z, phase, rows) {
    const back = rows.slice().reverse();
    return around(z, a => poly(rows.map(([r,lo]) => polar(r,a+lo))
      .concat(back.map(([r,,hi]) => polar(r,a+hi)))), phase + pi/z);
  }

  function spur(g) {
    const z = g.z, ra = g.da/2, rf = g.df/2;
    const base = (g.m || 2*ra/(z+2))*z/2 * Math.cos(pressure);
    const start = Math.max(rf,base);
    const gap = r => pi/(2*z) - inv(pressure) + inv(Math.acos(Math.min(1,base/r)));
    const rows = [];
    if (rf < start - 0.05) rows.push([rf,-gap(start),gap(start)]);
    for (let i=0; i<=7; i++) {
      const r = i===7 ? ra+1 : start + (ra-start)*i/6;
      const h = Math.max(gap(Math.min(r,ra)),0.02/Math.max(1,r));
      rows.push([r,-h,h]);
    }
    return spaces(z,g.phase ?? 0,rows);
  }

  function bevelSpaces(z, m, cone, phase, radius, limit) {
    const virtual = m*z/(2*cone), base = virtual*Math.cos(pressure);
    const half = pi/(2*z), atBase = half + inv(pressure)/cone;
    const rows = [-1.2*m, -0.5*m, 0.25*m, m].map(h => {
      const alpha = Math.acos(Math.min(1,base/(virtual+h)));
      const gap = Math.max(0.06*half, Math.min(1.95*half, 2*half-atBase+inv(alpha)/cone+0.006/z));
      return [radius(h),-gap,gap];
    });
    const [r,lo,hi] = rows.at(-1);
    rows.push([Math.max(limit+1.5,r+0.5),lo,hi]);
    return spaces(z,phase,rows);
  }

  function bevelPinion(ops, g, x, length) {
    const angle = g.delta*pi/180, cone = Math.cos(angle), r = g.d/2, ra = g.da/2;
    const scale = 1-g.b*Math.sin(angle)/r;
    revolve(ops, [[x,0], [x+length,0], [x+length,ra], [x,scale*ra]]);
    split(x, x+length, 12, (a,b) => {
      const factor = scale+(1-scale)*(a-x)/length;
      const loops = bevelSpaces(g.z,g.m,cone,g.phase ?? -pi/2,h=>factor*(r+h*cone),ra);
      ops.push(slab(a,b,loops,true));
    });
  }

  function worm(ops, g, x, length) {
    const z = g.z, m = g.m, lead = pi*m*z, ra = g.da/2, rf = g.df/2;
    const count = Math.min(128, Math.max(12, Math.ceil(24*length/lead)));
    const relief = pi*length/(count*lead)+0.03/z;
    const half = r => (pi/2-2*(r-g.d/2)*Math.tan(pressure)/m)/z-relief;
    const top = half(ra), bottom = half(rf);
    const corners = [[rf,-bottom],[ra,-top],[ra,top],[rf,bottom],[rf,tau/z-bottom]];
    const profile = [];
    for (let i=1; i<corners.length; i++) {
      const [r0,a0] = corners[i-1], [r1,a1] = corners[i];
      const n = Math.max(3,Math.ceil(48*(a1-a0)/tau));
      for (let j=0; j<n; j++) profile.push([r0+(r1-r0)*j/n, a0+(a1-a0)*j/n]);
    }
    split(0,length,count,(a,b) => {
      const phase = (g.phase ?? pi/2) + tau*(a+b-length)/(2*lead);
      const points = around(z, t => profile.map(([r,theta]) => polar(r,t+theta)), phase).flat();
      ops.push(slab(x+a,x+b,poly(points)));
    });
  }

  function shaft(ops, segs) {
    const cuts = [];
    let x = 0;
    for (const s of segs) {
      const r = s.d/2, g = s.gear, end = x+s.l;
      if (g?.kind === 'bevel') bevelPinion(ops,g,x,s.l);
      else if (g?.kind === 'worm') worm(ops,g,x,s.l);
      else {
        ops.push(cyl(x,end,r));
        if (g?.kind === 'spur') cuts.push(slab(x,end,spur(g),true));
      }
      const k = s.key;
      if (k) for (const mid of s.keyCenters || [(x+end)/2]) {
        const loop = slotProfile(ops,mid,k);
        for (const sign of k.two ? [1,-1] : [1]) {
          const op=sign>0 ? slab(r-k.t1,r+2,loop,true,'XOZ') : slab(-r-2,-r+k.t1,loop,true,'XOZ');
          if (drawingProfiles.has(ops)) op.slot={mid,r,sign,half:(k.l-k.b)/2,w:k.b/2};
          cuts.push(op);
        }
      }
      x = end;
    }
    const hole = segs[0].endHole;
    if (hole) cuts.push(cyl(-1,hole.depth,hole.d/2,true));
    ops.push(...cuts);
  }

  function hubCut(ops, g, start = -g.lst/2, end = g.lst/2) {
    const k = g.key;
    if (!k) return;
    for (const sign of k.two ? [1,-1] : [1]) {
      const loop = rect(sign*(g.dbore/2-2),-k.b/2,sign*(g.dbore/2+k.t2),k.b/2);
      ops.push(slab(start-1,end+1,loop,true));
    }
  }

  function wheelBody(ops, g, rim, web, outside) {
    const half = g.b/2, len = g.lst/2;
    if (Array.isArray(outside)) {
      revolve(ops, [[-half,0],[half,0],...outside]);
    } else ops.push(cyl(-half,half,outside));
    ops.push(cyl(-half,half,rim,true),cyl(-web/2,web/2,rim),
      cyl(-len,len,g.dst/2),cyl(-Math.max(half,len)-1,Math.max(half,len)+1,g.dbore/2,true));
    hubCut(ops,g);
    const h = g.holes;
    if (h) {
      const loops = around(h.n, t => circle(h.d/2,...polar(h.Dc/2,t)));
      ops.push(slab(-web/2-1,web/2+1,loops,true));
    }
  }

  function bevel(ops, g) {
    const d = g.delta*pi/180, cone = Math.cos(d), sine = Math.sin(d);
    const z = g.z, m = g.mte, r = g.de/2, scale = 1-g.b*sine/r;
    const phase = g.phase ?? (-pi/2+pi/z);
    const xi = -g.b*cone, rb = g.dbore/2, rh = g.dst/2;
    const ti = g.prof?.[5] || [xi,scale*(r+m*cone)], te = g.prof?.[6] || [0,r+m*cone];
    revolve(ops,g.prof || [[xi,rb],[xi+g.lst,rb],[xi+g.lst,rh],[0,rh],
      [0,r-1.2*m*cone],te,ti,[xi,Math.max(rh,scale*(r-1.2*m*cone))]]);
    hubCut(ops,g,...(g.hubx || [xi,xi+g.lst]));
    if (ti[0] > te[0]) {
      const span = (ti[0]-te[0])/(1-scale), apex = te[0]+span;
      split(te[0]-2.2*m*sine,ti[0],14,(a,b) => {
        const radius = h => (apex-b)/(span+(m-h)*sine)*(r+h*cone);
        ops.push(slab(a,b,bevelSpaces(z,m,cone,phase,radius,te[1]),true));
      });
    } else {
      split(ti[0],te[0],14,(a,b) => {
        const k = scale+(1-scale)*(a-ti[0])/(te[0]-ti[0]);
        ops.push(slab(a,b,bevelSpaces(z,m,cone,phase,h=>k*(r+h*cone),te[1]),true));
      });
    }
  }

  function wormWheel(ops, g) {
    const { z, m, aw } = g, pitch = g.d/2, rf = g.df/2, cap = g.daM/2, hb = g.b/2;
    const arc = (x,r) => aw - Math.sqrt(Math.max(0,r*r-x*x));
    const outer = x => Math.min(cap,arc(x,g.Ra));
    const top = Array.from({length:21},(_,i) => {
      const x = hb-i*g.b/20;
      return [x,outer(x)];
    });
    wheelBody(ops,g,Math.max(g.dst/2+2,rf-g.d0),g.e,top);
    // Впадины по огибающей витка в каждом из 18 слоёв венца.
    const rw = aw-pitch, lead = m*g.z1/2, phase = g.phase ?? (-pi/2 + pi/z);
    for (let i=0; i<18; i++) {
      const a = -hb*Math.cos(pi*i/18), b = -hb*Math.cos(pi*(i+1)/18);
      const xs = Array.from({length:5}, (_,j) => a+(b-a)*j/4);
      const bottom = Math.min(...xs.map(x=>arc(x,aw-rf))), peak = Math.max(...xs.map(outer));
      const rows = [];
      for (let j=0; j<=6; j++) {
        const r = bottom+(peak-bottom)*j/6;
        let lo = Infinity, hi = -Infinity;
        for (const x of xs) {
          if (outer(x) < r-0.2*m) continue;
          const end = Math.acos(Math.min(1,arc(x,rw+m)/r));
          for (let k=-24; k<=24; k++) {
            const angle = end*k/24, h = aw-r*Math.cos(angle);
            const mid = pitch*angle-r*Math.sin(angle)+lead*Math.atan2(x,h);
            const width = m*pi/4+(rw-Math.hypot(x,h))*Math.tan(pressure)+0.02*m;
            lo = Math.min(lo,mid-width);
            hi = Math.max(hi,mid+width);
          }
        }
        rows.push([r,lo/pitch,hi/pitch]);
      }
      rows.push([cap+1,rows.at(-1)[1],rows.at(-1)[2]]);
      ops.push(slab(a,b,spaces(z,phase,rows),true));
    }
  }

  function sprocket(ops, g) {
    const pitch = g.t/(2*Math.sin(pi/g.z)), cap = g.De/2, side = 0.405*tau/g.z;
    const rr = (0.5025*g.d1 + 0.05)/Math.cos(0.165);
    wheelBody(ops,g,pitch-rr-Math.min(0.45*g.d1,0.1*pitch),0.66*g.b,cap);
    const gaps = around(g.z,t => {
      const pts = [], c = Math.cos(t), s = Math.sin(t);
      for (let j=-4; j<=4; j++) {
        const u = pitch-rr*Math.cos(j*0.33), v = rr*Math.sin(j*0.33);
        pts.push([u*c-v*s,u*s+v*c]);
      }
      pts.push(polar(cap,t+side),polar(cap+2,t+side),polar(cap+2,t),
        polar(cap+2,t-side),polar(cap,t-side));
      return poly(pts);
    });
    ops.push(slab(-g.b/2-1,g.b/2+1,gaps,true));
  }

  function cover(ops, g) {
    const {D,Df,tf,ls} = g, n = g.n ?? 4, rb = (D+Df)/4;
    ops.push(cyl(-ls,0,D/2),cyl(0,tf,Df/2));
    if (ls>3) ops.push(cyl(-ls,-3,D/2-Math.max(5,0.08*D),true));
    if (g.dSeal) ops.push(cyl(-ls-1,tf+1,g.dSeal/2,true));
    const holes = around(n,t=>circle(((g.dks ?? 8)+1)/2,...polar(rb,t)),g.phi ?? pi/n);
    ops.push(slab(-1,tf+1,holes,true));
    for (const [th,dist] of g.flats || []) {
      const c = Math.cos(th), s = Math.sin(th);
      const p = (u,v) => [(dist+u)*c-v*s,(dist+u)*s+v*c];
      ops.push(slab(-ls-1,tf+1,poly([p(0,Df),p(Df,Df),p(Df,-Df),p(0,-Df)]),true));
    }
  }

  function bearing(ops,g) {
    const half = g.B/2, r = g.d/2, R = g.D/2;
    const width = Math.max(1.5,0.22*(R-r));
    ops.push(cyl(-half,half,R),cyl(-half,half,R-width,true),
      cyl(-half,half,r+width),cyl(-half,half,r,true));
    const rm = (r+R)/2, rr = (R-r-2*width)*0.46;
    const n = Math.max(6,Math.floor(pi*rm/(1.22*rr)));
    const row = radius => around(n,t=>circle(radius,...polar(rm,t)));
    if (g.roller) ops.push(slab(-half*0.8,half*0.8,row(rr)));
    else {
      const radius = Math.min(rr,half*0.9);
      for (let i=0; i<16; i++) {
        const t = pi*i/16, u = pi*(i+1)/16;
        ops.push(slab(-radius*Math.cos(t),-radius*Math.cos(u),
          row(radius*(Math.sin(t)+Math.sin(u))/2)));
      }
    }
  }

  function build(kind,g,vector=false) {
    const ops = [];
    if (vector) drawingProfiles.add(ops);
    switch (kind) {
      case 'shaft': shaft(ops,g.segs); break;
      case 'bevel': bevel(ops,g); break;
      case 'wormwheel': wormWheel(ops,g); break;
      case 'sprocket': sprocket(ops,g); break;
      case 'wheel': {
        wheelBody(ops,g,Math.max(g.dst/2+2,g.df/2-g.d0),g.e,g.da/2);
        if (g.teeth !== false) ops.push(slab(-g.b/2-1,g.b/2+1,spur(g),true));
        break;
      }
      case 'bearing': bearing(ops,g); break;
      case 'cover': cover(ops,g); break;
      case 'washer': ops.push(cyl(0,g.t,g.D/2),cyl(-1,g.t+1,g.d/2,true)); break;
      case 'nut': ops.push(slab(0,g.m,hex(g.s)),cyl(-1,g.m+1,g.d/2,true)); break;
      case 'bolt': {
        const c = g.d/10, r = g.d/2;
        revolve(ops,[[-0.5,0],[g.L,0],[g.L,r-c],[g.L-c,r],[-0.5,r]]);
        ops.push(slab(-g.k,0,hex(g.s)));
        break;
      }
      case 'pin': {
        const c = Math.min(1,g.d/10), h = g.L/2, r = g.d/2;
        revolve(ops,[[-h,0],[h,0],[h,r-c],[h-c,r],[-h+c,r],[-h,r-c]]);
        break;
      }
      default: return null;
    }
    return ops;
  }

  const cache = new WeakMap();
  function operations(part) {
    if (!part?.geom) return null;
    if (part.kind === 'ops') return part.geom.ops;
    if (part.geom.driveOps) return part.geom.driveOps;
    if (!cache.has(part)) cache.set(part,build(part.kind,part.geom));
    return cache.get(part);
  }

  function box(part) {
    if (!part?.geom) return null;
    const g = part.geom;
    if (g.driveOps) return root.KOMPAS.partBox({kind:'ops',geom:{ops:g.driveOps}});
    // У partBox габарит округлён до 0,1 мм для журнала. Здесь границы
    // задают диапазон координат сечения, сохраняем исходную точность.
    const bounds = (a,b,r,t=r) => [a,-r,-t,b,r,t];
    switch (part.kind) {
      case 'shaft': {
        const length = g.segs.reduce((x,s)=>x+s.l,0);
        const radius = Math.max(...g.segs.map(s=>
          (s.gear?.kind === 'worm' || s.gear?.kind === 'bevel' ? s.gear.da : s.d)/2));
        return bounds(0,length,radius);
      }
      case 'wheel': case 'sprocket': case 'wormwheel': {
        const h = Math.max(g.b,g.lst)/2;
        const r = part.kind === 'wormwheel'
          ? Math.min(g.daM/2,g.aw-Math.sqrt(Math.max(0,g.Ra*g.Ra-g.b*g.b/4)))
          : (g.da || g.De)/2;
        return bounds(-h,h,r);
      }
      case 'bevel': {
        if (g.prof) {
          const x = g.prof.map(p=>p[0]);
          return bounds(Math.min(...x),Math.max(...x),Math.max(...g.prof.map(p=>p[1])));
        }
        break;
      }
      case 'bearing': return bounds(-g.B/2,g.B/2,g.D/2);
      case 'bolt': return bounds(-g.k,g.L,Math.max(g.s/Math.sqrt(3),g.d/2),Math.max(g.s,g.d)/2);
      case 'pin': return bounds(-g.L/2,g.L/2,g.d/2);
      case 'nut': return bounds(0,g.m,g.s/Math.sqrt(3),g.s/2);
      case 'washer': return bounds(0,g.t,g.D/2);
      case 'cover': if (!g.flats?.length) return bounds(-g.ls,g.tf,g.Df/2);
    }
    return root.KOMPAS.partBox(part);
  }

  const drawingCache=new WeakMap();
  function drawingOperations(part) {
    if (!part?.geom || part.kind==='ops' || part.geom.driveOps) return operations(part);
    if (!drawingCache.has(part)) drawingCache.set(part,build(part.kind,part.geom,true));
    return drawingCache.get(part);
  }
  root.MODEL_GEOMETRY = { operations, drawingOperations, box };
})(typeof window !== 'undefined' ? window : globalThis);
