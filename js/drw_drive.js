/* drw_drive.js — чертёж общего вида привода (00.00.00 ВО): вид спереди, вид слева и вид сверху (план).
   Редуктор изображается по его 3D-модели (силуэт объединения корпуса, крышек подшипников, концов валов, звёздочки);
   двигатель — по размерам каталога АИР; муфта, рама, цепная передача, вал с барабаном — по расчёту. */
(function (root) {
  'use strict';
  const C = root.DRWCORE, DR = root.DRAWINGS;
  const { Sheet } = C;
  const nf = (x, d) => C.fmtNum(x, d === undefined ? 0 : d);
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const CAN = { XOY: [0, 1], XOZ: [0, 2], YOZ: [1, 2] }, NRM = { XOY: 2, XOZ: 1, YOZ: 0 };

  // Границы видимости в координатах листа. Разбиение только в точках пересечения.
  const eps = 1e-8, deg = 180 / Math.PI;
  function intervals(cuts, lo, hi, keep) {
    const out = [];
    let a = lo;
    for (const b of cuts.concat(hi).sort((x,y)=>x-y)) {
      if (b <= a + eps || b > hi) continue;
      if (keep((a+b)/2)) {
        const last = out[out.length-1];
        if (last && last[1] === a) last[1] = b;
        else out.push([a,b]);
      }
      a = b;
    }
    return out;
  }
  function roots(x,y,dx,dy,cx,cy,r) {
    const l = dx*dx+dy*dy;
    if (l < eps*eps) return [];
    const t = ((cx-x)*dx+(cy-y)*dy)/l;
    const h = (r*r-(x+t*dx-cx)**2-(y+t*dy-cy)**2)/l;
    return h < 0 ? [] : [t-Math.sqrt(h), t+Math.sqrt(h)];
  }
  class Mask {
    constructor() { this.polys=[]; this.lines=[]; this.disks=[]; }
    rect(a,b,c,d) { this.poly([[a,b],[c,b],[c,d],[a,d]]); }
    circle(x,y,r) { this.disks.push([x,y,r]); }
    poly(p) {
      this.polys.push(p);
      p.forEach(([x,y],i)=>{
        const [u,v]=p[(i+1)%p.length];
        if(Math.hypot(u-x,v-y)>eps) this.lines.push([x,y,u-x,v-y]);
      });
    }
    inside(x,y) {
      return this.disks.some(([a,b,r])=>(x-a)**2+(y-b)**2 < r*r-eps) ||
        this.polys.some(p=>{
          let hit=false;
          for(let i=0,j=p.length-1;i<p.length;j=i++) {
            const a=p[i], b=p[j];
            if((a[1]>y)!==(b[1]>y) && x < a[0]+(b[0]-a[0])*(y-a[1])/(b[1]-a[1])) hit=!hit;
          }
          return hit;
        });
    }
    clip(x,y,u,v,boundary=false) {
      const dx=u-x, dy=v-y, l=Math.hypot(dx,dy), cuts=[];
      if(l<eps) return [];
      for(const [a,b,h,w] of this.lines) {
        const det=dx*w-dy*h, s=(a-x)*dy-(b-y)*dx;
        if(Math.abs(det)<eps) {
          if(Math.abs(s)<eps) cuts.push(((a-x)*dx+(b-y)*dy)/(l*l),((a+h-x)*dx+(b+w-y)*dy)/(l*l));
        } else if(s/det>=-eps && s/det<=1+eps) cuts.push(((a-x)*w-(b-y)*h)/det);
      }
      for(const c of this.disks) cuts.push(...roots(x,y,dx,dy,...c));
      return intervals(cuts,0,1,t=>{
        const X=x+t*dx,Y=y+t*dy, a=dy/l*1e-6,b=dx/l*1e-6;
        return boundary ? this.inside(X+a,Y-b)!==this.inside(X-a,Y+b) : !this.inside(X,Y);
      }).map(([a,b])=>[x+a*dx,y+a*dy,x+b*dx,y+b*dy]);
    }
    arcs(x,y,r,start=0,end=360) {
      const cuts=[], add=a=>cuts.push(start+((a-start)%360+360)%360);
      for(const [a,b,h,w] of this.lines)
        for(const t of roots(a,b,h,w,x,y,r)) if(t>=-eps && t<=1+eps) add(Math.atan2(b+t*w-y,a+t*h-x)*deg);
      for(const [a,b,s] of this.disks) {
        const d=Math.hypot(a-x,b-y);
        if(d<eps || d>s+r || d<Math.abs(s-r)) continue;
        const alpha=Math.atan2(b-y,a-x)*deg, beta=Math.acos(Math.max(-1,Math.min(1,(r*r+d*d-s*s)/(2*r*d))))*deg;
        add(alpha-beta); add(alpha+beta);
      }
      return intervals(cuts,start,end,t=>!this.inside(x+r*Math.cos(t/deg),y+r*Math.sin(t/deg))).map(([a,b])=>[x,y,r,a,b]);
    }
  }


  function projectReducer(M, view, cell) {
    const R = new Mask(), circles = [];
    const X = w => dot(w, view.ex) + view.ox, Y = w => dot(w, view.ey) + view.oy, SC = Math.hypot(...view.ex);
    const parts = {}; M.parts.forEach(p => { parts[p.file] = p; });
    const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    // корпус и крышка корпуса — по операциям выдавливания (вырезы на силуэт почти не влияют)
    M.parts.filter(p => p.kind === 'ops').forEach(p => p.geom.ops.filter(o => !o.cut).forEach(o => {
      const n = NRM[o.base], cc = CAN[o.base];
      const toW = (u, v, t) => { const w = [0, 0, 0]; w[cc[0]] = u; w[cc[1]] = v; w[n] = t; return w; };
      const along = Math.abs(view.ed[n]) > 0.9;
      o.loops.forEach(l => {
        if (along) {
          if (l.c) { const w = toW(l.c[0], l.c[1], 0); circles.push([X(w), Y(w), l.c[2] * SC]); }
          else R.poly(l.p.map(q => { const w = toW(q[0], q[1], 0); return [X(w), Y(w)]; }));
        } else {
          // боковая проекция призмы — прямоугольник: протяжённость контура вдоль видимой оси плоскости × толщина
          const pts = l.c ? [[l.c[0] - l.c[2], l.c[1] - l.c[2]], [l.c[0] + l.c[2], l.c[1] + l.c[2]]] : l.p;
          const corners = [];
          pts.forEach(q => [o.a, o.b].forEach(t => corners.push(toW(q[0], q[1], t))));
          const xs = corners.map(X), ys = corners.map(Y);
          R.rect(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys));
        }
      });
    }));
    // тела вращения из сборки: крышки подшипников, концы валов, колёса/звёздочки снаружи
    M.asm.items.forEach(it => {
      const p = parts[it.file]; if (!p || p.kind === 'ops') return;
      if (!['cover', 'shaft', 'sprocket'].includes(p.kind)) return;
      const ax = it.axes.slice(0, 3), b = p.bbox || root.KOMPAS.partBox(p); if (!b) return;
      const c0 = it.pos;
      if (Math.abs(dot(ax, view.ed)) > 0.9) { const w = c0.map((v, i) => v + ax[i] * (b[0] + b[3]) / 2); circles.push([X(w), Y(w), b[4] * SC]); }
      else if (p.kind === 'shaft') {
        p.geom.segs.reduce((x0, s) => { const w1 = c0.map((v, i) => v + ax[i] * x0), w2 = c0.map((v, i) => v + ax[i] * (x0 + s.l)); const r = s.d / 2; const dv = cross(ax, view.ed); const off = dv.map(q => q * r); R.poly([[X(w1) + dot(off, view.ex), Y(w1) + dot(off, view.ey)], [X(w2) + dot(off, view.ex), Y(w2) + dot(off, view.ey)], [X(w2) - dot(off, view.ex), Y(w2) - dot(off, view.ey)], [X(w1) - dot(off, view.ex), Y(w1) - dot(off, view.ey)]]); return x0 + s.l; }, 0);
      } else {
        const w1 = c0.map((v, i) => v + ax[i] * b[0]), w2 = c0.map((v, i) => v + ax[i] * b[3]), r = b[4];
        const dv = cross(ax, view.ed), off = dv.map(q => q * r);
        R.poly([[X(w1) + dot(off, view.ex), Y(w1) + dot(off, view.ey)], [X(w2) + dot(off, view.ex), Y(w2) + dot(off, view.ey)], [X(w2) - dot(off, view.ex), Y(w2) - dot(off, view.ey)], [X(w1) - dot(off, view.ex), Y(w1) - dot(off, view.ey)]]);
      }
    });
    // видимые линии внутри силуэта: фланец разъёма (кромки), торцы крышек подшипников, обращённые к наблюдателю
    const det = [];
    M.parts.filter(p => p.kind === 'ops').forEach(p => p.geom.ops.filter(o => !o.cut && /фланц/.test(o.n)).forEach(o => {
      const n = NRM[o.base], cc = CAN[o.base];
      if (Math.abs(view.ed[n]) > 0.9) return;
      const toW = (u, v, t) => { const w = [0, 0, 0]; w[cc[0]] = u; w[cc[1]] = v; w[n] = t; return w; };
      o.loops.forEach(l => { const pts = l.p || []; const cs = []; pts.forEach(q => [o.a, o.b].forEach(t => cs.push(toW(q[0], q[1], t)))); if (!cs.length) return; const xs = cs.map(X), ys = cs.map(Y); const x1 = Math.min(...xs), x2 = Math.max(...xs), y1 = Math.min(...ys), y2 = Math.max(...ys); if (x2 - x1 > y2 - y1) { det.push(['L', x1, y1, x2, y1], ['L', x1, y2, x2, y2]); } else { det.push(['L', x1, y1, x1, y2], ['L', x2, y1, x2, y2]); } });
    }));
    M.asm.items.forEach(it => {
      const p = parts[it.file]; if (!p || p.kind !== 'cover') return;
      const ax = it.axes.slice(0, 3); if (Math.abs(dot(ax, view.ed)) < 0.9) return;
      // Для соосных крышек показываем крепёж только со стороны наблюдателя.
      if (dot(ax, view.ed) < 0) return;
      const w = it.pos, g = p.geom, rb = (g.D + g.Df) / 4;
      det.push(['C', X(w), Y(w), g.Df * SC / 2], ['C', X(w), Y(w), (g.D / 2 - 6) * SC]);
      if (g.dks * SC < 1.15) return;
      const transverse = cross(ax, it.axes.slice(3,6));
      for (let j = 0; j < g.n; j++) {
        const a = (g.phi ?? Math.PI / g.n) + j * 2 * Math.PI / g.n;
        const center = w.map((v, i) => v + rb * (it.axes[3+i] * Math.cos(a) + transverse[i] * Math.sin(a)));
        det.push(['C', X(center), Y(center), g.dks * SC * 0.87]);
      }
    });
    const loops = R.polys.slice();
    const disks = circles.filter((c,i)=>!circles.some((d,j)=>i!==j &&
      Math.hypot(c[0]-d[0],c[1]-d[1])+c[2]<=d[2]+eps && (d[2]>c[2] || j<i)));
    // Не включать саму окружность в проверку её видимости.
    loops.arcs = disks.flatMap((c,i)=>{
      R.disks=disks.filter((_,j)=>i!==j);
      return R.arcs(...c);
    });
    R.disks=disks;
    loops.edges=R.lines.flatMap(([x,y,h,w])=>R.clip(x,y,x+h,y+w,true));
    const keys = new Set();
    loops.det = det.filter(q => {
      const key = q.join(',');
      if (keys.has(key)) return false;
      keys.add(key);
      return true;
    }).filter(q => q[0] !== 'C' || !disks.some(c => Math.hypot(c[0] - q[1], c[1] - q[2]) < 0.01 && Math.abs(c[2] - q[3]) < 0.01));
    loops.mask = R;
    return loops;
  }

  function drawArc(sh, [x, y, r, a, b], st) {
    if (b - a >= 359.999) sh.circle(x, y, r, st);
    else sh.arc(x, y, r, a, b, st);
  }

  /* ---------- компоновка привода в координатах рамы: fx — вдоль оси двигателя, fy — поперёк, fz — вверх от верха рамы */
  function layout(R, P, T) {
    const F = root.DRWFRAME.frameLayout(R, P, T); if (!F) return null;
    const M = root.KOMPAS.model3d(R, P, T, root.KOMPAS.specs(R, P, T)[0]);
    const H3 = root.M3D.housing3d(R, P, T);
    const up = H3.feet.up, zOff = F.tr - H3.feet.bottom;
    const fyAx = R.task === 1 ? [0, 0, 1] : [0, 1, 0];
    const A = root.DRWASM.asmData(R, P, T);
    const out = A.shafts[A.shafts.length - 1];
    // ориентация видов: наблюдатель главного вида — со стороны T = x × up; вид сверху (ГОСТ 2.305) — без зеркального отражения:
    // вверх на листе — от наблюдателя главного вида (−T). sT — знак fy на виде сверху (y листа = sT·fy)
    const Tv = [0, -up[2], up[1]], sig = Math.sign(dot(Tv, fyAx)) || 1, sT = -sig;
    return { F, M, H3, up, zOff, fyAx, A, out, sig, sT };
  }

  /* ---------- сцена общего вида в координатах рамы (fx, fy, fz): ящики, цилиндры, редуктор (по 3D-модели), ветви цепи */
  // Вся геометрия силового блока задана в миллиметрах в системе рамы.
  function powerUnit(R, F) {
    const m = R.motor, c = R.cp?.c || {};
    const x = F.mSh, len = m.l30 - m.l1, r = m.d30 / 2;
    const gap = 2, mid = F.mEnd - gap, outer = (c.D || 120) / 2;
    const half = Math.min((c.L1 || 2 * (c.l1 || 60)) / 2, x - mid);
    const hub = Math.min(outer * .72, Math.max(m.d1, outer * .45));
    const flange = Math.min(half * .52, outer * .38);
    return { x, len, r, mid, outer, half, hub, flange, gap, pins: c.pins };
  }

  function hexHead(sh, x, y, r) {
    sh.poly(Array.from({length:6}, (_, i) => [x + r * Math.cos(i*Math.PI/3), y + r * Math.sin(i*Math.PI/3)]), 1);
  }

  function powerElevation(sh, R, F, front, axis, k, items) {
    const m = R.motor, U = powerUnit(R, F);
    const {x, len, r, mid, outer, half, hub, flange, gap, pins} = U;
    const P = (a,b) => [a*k,(axis+b)*k];
    const line = (a,b,c,d,st=1) => sh.line(...P(a,b),...P(c,d),st);
    const box = (a,b,c,d,st=1) => sh.poly([P(a,b),P(c,b),P(c,d),P(a,d)],st);
    const end = x+len, fan = x+.82*len, left=x+.25*len, right=x+.55*len;
    const foot = Math.max(10,m.h*.14), low = -Math.min(r,m.h-foot);
    const top = m.h31-m.h, rise = Math.min(r,top-12);
    const rad = Math.min(.055*len,.13*r), cover=.88*r;
    const bottom = front ? low : -r, upper = front ? rise : r;
    if (x > mid+half) box(mid+half,-m.d1/2,x,m.d1/2);
    box(x,bottom,fan,upper);
    for(const a of [x+.065*len,fan-.045*len]) line(a,bottom,a,upper);
    const base=Math.min(cover,-bottom), cap=Math.min(cover,upper);
    line(fan,-base,end-rad,-base);
    sh.arc(...P(end-rad,-base+rad),rad*k,270,360,1);
    line(end,-base+rad,end,cap-rad);
    sh.arc(...P(end-rad,cap-rad),rad*k,0,90,1);
    line(end-rad,cap,fan,cap);
    line(fan+.025*len,-base,fan+.025*len,cap);
    const count=Math.max(2,Math.min(6,Math.floor(r*k/6)));
    for(let i=-count;i<=count;i++) {
      if(!i) continue;
      const b=i*Math.min(base,cap)/(count+1);
      line(fan+.07*len,b,end-.035*len,b,2);
      const rib=(a,c) => {
        line(a,b,c,b,2);
        if(k*r>32) line(a,b+1.3/k,c,b+1.3/k,2);
      };
      if(!front && Math.abs(b)<.6*r+2/k) {
        rib(x+.085*len,left); rib(right,fan-.065*len);
      } else rib(x+.085*len,fan-.065*len);
    }
    if(front) {
      const bevel=Math.min(6,(top-rise)/4);
      sh.poly([P(left,rise),P(left,top-bevel),P(left+bevel,top),P(right-bevel,top),P(right,top-bevel),P(right,rise)],1);
      if(k*len>65) for(const a of [left+9,right-9]) sh.circle(...P(a,top-12),2*k,1);
      line(left,top-6,right,top-6);
      for(const a of new Set(F.motHoles.map(q=>q.fx))) {
        box(a-22,-m.h,a+22,-m.h+foot);
        const h=foot-m.h;
        box(a-14,h-4,a+14,h); line(a-9,h-4,a-9,h,2); line(a+9,h-4,a+9,h,2);
        if (low > -m.h+foot) for(const side of [-1,1]) line(a+side*13,-m.h+foot,a+side*9,low);
        line(a,-m.h-3,a,low+4,3);
      }
    } else {
      box(left,-.6*r,right,.6*r);
      if(k*len>65) for(const a of [left+6,right-6]) for(const b of [-.6*r+6,.6*r-6]) sh.circle(...P(a,b),2*k,1);
      for(const hole of F.motHoles) {
        const b=hole.fy-F.axY, side=Math.sign(b);
        box(hole.fx-22,side*Math.min(.8*r,Math.abs(b)-F.dMot),hole.fx+22,side*m.b11/2);
        hexHead(sh,...P(hole.fx,b),F.dMot*k*.8);
      }
    }
    for(const sign of [-1,1]) {
      const f=mid+sign*gap, step=mid+sign*flange, tip=mid+sign*half;
      box(f,-outer,step,outer);
      box(step,-hub,tip,hub);
      const pitch=(pins?.D0 || outer*1.5)/2, h=Math.min(pins?.dp || 10,outer-pitch,pitch-hub);
      if (h*k>1) for(const dir of [-1,1]) {
        const y=pitch*dir;
        box(step,y-h/2,step+sign*h*.76,y+h/2);
        line(f,y,mid,y,2);
      }
    }
    line(mid-half-6,0,end+6,0,3);
    items.push({kind:'motor',pt:P(x+len*.66,r*.15)}, {kind:'coupling',pt:P(mid+(flange+gap)/2,outer*.54)});
  }

  function driveScene(R, L, ch) {
    const { F } = L, m = R.motor || {}, cp = (R.cp && R.cp.c) || {}, o = [];
    const box = (lo, hi, st, item) => o.push({ t: 'b', lo, hi, st: st || 1, item });
    const cyl = (ax, c, a1, a2, r, st, item, inner) => { const lo = c.slice(), hi = c.slice(); for (let i = 0; i < 3; i++) { if (i === ax) { lo[i] = Math.min(a1, a2); hi[i] = Math.max(a1, a2); } else { lo[i] = c[i] - r; hi[i] = c[i] + r; } } o.push({ t: 'c', ax, c, lo, hi, r, st: st || 1, item, inner }); };
    const b2 = F.bc / 2, axZ = F.Hin + F.tr, zM0 = F.raise + F.tm;
    // рама
    [F.yL, F.yR].forEach(y => box([F.fx0, y - b2, -F.hc], [F.fx1, y + b2, 0], 1, 'frame'));
    F.cross.forEach(c => c.top ? box([c.x - b2, F.yL - b2, 0], [c.x + b2, F.yR + b2, F.hc]) : box([c.x - b2, F.yL + b2, -F.hc], [c.x + b2, F.yR - b2, 0]));
    F.padsR.forEach(p => box([p.x1, p.y1, 0], [p.x2, p.y2, p.t]));
    // двигатель
    const Lb = (m.l30 || 400) - (m.l1 || 80), d30 = m.d30 || 2 * (m.h || 100) * 0.95, h = m.h || 100, l31 = m.l31 || 60, l10 = m.l10 || 120, b10 = m.b10 || 160, b11 = m.b11 || b10 + 40, d1 = m.d1 || 28;
    const x0 = F.mSh, xm1 = x0 + Lb, ax = zM0 + h, y = F.axY;
    F.padsM.forEach(p => box([p.x1, y - b11 / 2 - 10, p.z0], [p.x2, y + b11 / 2 + 10, p.z0 + p.t]));
    box([x0 + l31 - 22, y - b11 / 2, zM0], [x0 + l31 + l10 + 22, y + b11 / 2, zM0 + Math.max(10, h * 0.14)]);
    cyl(0, [0, y, ax], x0, xm1 - Lb * 0.18, d30 / 2, 1, 'motor');
    cyl(0, [0, y, ax], xm1 - Lb * 0.18, xm1, d30 * 0.44);
    o[o.length-1].fan=true;
    box([x0 + Lb * 0.25, y - d30 * 0.3, ax + d30 / 2 - 4], [x0 + Lb * 0.55, y + d30 * 0.3, zM0 + (m.h31 || h + d30 / 2 + 40)]);
    const U = powerUnit(R,F);
    if(U.mid+U.half<x0) cyl(0, [0, y, ax], U.mid+U.half, x0, d1/2);
    // муфта
    for(const sign of [-1,1]) {
      const end=U.mid+sign*U.flange;
      cyl(0,[0,y,axZ],U.mid+sign*U.gap,end,U.outer,1,sign<0?'coupling':null,
        U.pins ? [U.pins.D0/2,U.hub] : [U.hub]);
      cyl(0,[0,y,axZ],end,U.mid+sign*U.half,U.hub);
    }
    for(const h of F.floor) cyl(2,[h.fx,h.fy,0],-F.hc,0,F.dF/2,1,'anchor');
    // редуктор
    o.push({ t: 'red', item: 'red' });
    // цепная передача, барабан
    const { sp, spIt, W2F } = ch || {};
    if (sp && spIt && R.chn) {
      const c1 = W2F(spIt.pos), r1 = R.chn.De1 / 2, r2 = R.chn.De2 / 2, b = sp.geom.b, a = R.chn.am ?? R.chn.a, tch = R.chn.t;
      const alongFx = Math.abs(spIt.axes[0]) > 0.9, axI = alongFx ? 0 : 1;
      const c1a = [c1.fx, c1.fy, c1.fz], c2a = C.chainVector(R.chn, alongFx).map((v, i) => v + c1a[i]);
      cyl(axI, c1a, c1a[axI] - b / 2, c1a[axI] + b / 2, r1, 1, null, [r1 - tch * 0.6]);
      cyl(axI, c2a, c2a[axI] - b / 2, c2a[axI] + b / 2, r2, 2, null, [r2 - tch * 0.6]);
      o[o.length-1].sprocket=2; o[o.length-2].sprocket=1;
      o.push({ t: 'chain', ax: axI, c1: c1a, c2: c2a, r1, r2, pitch1: R.chn.dd1 / 2, pitch2: R.chn.dd2 / 2 });
      if (R.task === 3) clampBoxes(c2a, r2, b, 0).forEach((q, i) => box(q[0], q[1], 1, i === 1 ? 'clamp' : null));
      if (R.drum && alongFx) {
        const dr = R.drum, sg = -1, xm = c2a[0] + sg * ((dr.ak4 || 100) + dr.l4 / 2);
        cyl(0, [0, c2a[1], c2a[2]], xm - dr.Bb / 2, xm + dr.Bb / 2, dr.Db / 2, 1, 'drum');
        cyl(0, [0, c2a[1], c2a[2]], c2a[0], xm + sg * (dr.l4 / 2 + 40), dr.dv / 2);
        [xm - dr.l4 / 2, xm + dr.l4 / 2].forEach(x => box([x - 30, c2a[1] - dr.dp / 2 - 40, c2a[2] - dr.dp / 2 - 40], [x + 30, c2a[1] + dr.dp / 2 + 40, c2a[2] + dr.dp / 2 + 40]));
      }
    }
    return o;
  }

  /* основной вид по ГОСТ 2.305 в координатах рамы: оси листа (индекс оси рамы и знак), ось взгляда, сторона наблюдателя.
     sig = +1, если наблюдатель главного вида — со стороны +fy (знак T·fy) */
  function viewDef(vw, sig) {
    return {
      left: { u: [1, sig], v: [2, 1], d: 0, near: -1 }, right: { u: [1, -sig], v: [2, 1], d: 0, near: 1 },
      bottom: { u: [0, 1], v: [1, sig], d: 2, near: -1 }, back: { u: [0, -1], v: [2, 1], d: 1, near: -sig },
      // привод, повёрнутый на 90° вокруг вертикали (главный вид — бывший «слева»): длинная сторона ложится вдоль листа
      front: { u: [0, 1], v: [2, 1], d: 1, near: sig }, topR: { u: [1, sig], v: [0, 1], d: 2, near: 1 }, bottomR: { u: [1, sig], v: [0, -1], d: 2, near: -1 }
    }[vw];
  }

  /* вид сцены: ближние объекты закрывают дальние (пересечения контуров), круги — окружностями КОМПАС, если видны целиком */
  function genericView(L, M, scn, vw, k) {
    const { up, zOff, fyAx } = L, VD = viewDef(vw, L.sig);
    const sh = new Sheet('A1', true); sh.frame = { x1: -1e5, y1: -1e5, x2: 1e5, y2: 1e5 };
    const P = f => [VD.u[1] * f[VD.u[0]] * k, VD.v[1] * f[VD.v[0]] * k];
    const AXW = [[1, 0, 0], fyAx, up], wv = (i, s) => AXW[i].map(q => q * s * k);
    const view = { ex: wv(VD.u[0], VD.u[1]), ey: wv(VD.v[0], VD.v[1]), ed: AXW[VD.d].map(x => x * VD.near), ox: VD.u[0] === 2 ? VD.u[1] * zOff * k : 0, oy: VD.v[0] === 2 ? VD.v[1] * zOff * k : 0 };
    const red = projectReducer(M, view, 1.2);
    // глубина редуктора — по его 3D-модели (габарит силуэтов в координатах рамы)
    const RB = L.redBox || (L.redBox = (() => {
      const bb = lp => { const xs = [], ys = []; lp.forEach(l => l.forEach(p => { xs.push(p[0]); ys.push(p[1]); })); return [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]; };
      const f = bb(projectReducer(M, { ex: [1, 0, 0], ey: up, ed: fyAx, ox: 0, oy: zOff }, 2)), t = bb(projectReducer(M, { ex: [1, 0, 0], ey: fyAx, ed: up, ox: 0, oy: 0 }, 2));
      return { lo: [f[0], t[2], f[2]], hi: [f[1], t[3], f[3]] };
    })());
    const nearOf = q => {
      // Передняя звёздочка находится снаружи корпуса, в габарит редуктора входит и конец её вала.
      if(q.sprocket===1 && VD.d===q.ax && VD.near<0) return Infinity;
      if(q.item==='anchor' && VD.d===2) return .01;
      const lo = q.t === 'red' ? RB.lo : q.lo, hi = q.t === 'red' ? RB.hi : q.hi; return VD.near > 0 ? hi[VD.d] : -lo[VD.d]; };
    const list = scn.filter(q => q.t !== 'chain').slice().sort((a, b) => nearOf(b) - nearOf(a));
    const U = new Mask(), items = [];
    const seg = (x1, y1, x2, y2, st) => U.clip(x1, y1, x2, y2).forEach(q => sh.line(q[0], q[1], q[2], q[3], st));
    const circ = (x,y,r,st) => U.arcs(x,y,r).forEach(a=>drawArc(sh,a,st));
    list.forEach(q => {
      if(q.item==='anchor' && VD.d!==2) return;
      let ctr;
      if (q.t === 'red') {
        red.edges.forEach(e => seg(...e, 1));
        red.arcs.forEach(([x, y, r, a, b]) => {
          const visible = U.arcs(x,y,r,a,b);
          visible.forEach(arc => drawArc(sh, arc, 1));
        });
        (red.det || []).forEach(d => d[0] === 'L' ? seg(d[1], d[2], d[3], d[4], 1) : circ(d[1], d[2], d[3], 1));
        if (red.length) { const xs = [], ys = []; red.forEach(l => l.forEach(p => { xs.push(p[0]); ys.push(p[1]); })); ctr = [(Math.min(...xs) + Math.max(...xs)) / 2, Math.min(...ys) + (Math.max(...ys) - Math.min(...ys)) * 0.75]; }
        red.mask.polys.forEach(p=>U.poly(p));
        red.mask.disks.forEach(c=>U.circle(...c));
      } else if (q.t === 'c' && q.ax === VD.d) {
        const [cx, cy] = P(q.c);
        ctr = [cx, cy + q.r * k * 0.5];
        if(q.item==='anchor' && U.inside(cx,cy)) return;
        if (!U.inside(cx, cy) || q.r * k > 3) { circ(cx, cy, q.r * k, q.st); (q.inner || []).forEach(r => circ(cx, cy, r * k, 2)); }
        if(q.sprocket) {
          const c=scn.find(v=>v.t==='chain');
          circ(cx,cy,k*(q.sprocket===1?c.pitch1:c.pitch2),3);
        }
        if(q.fan && VD.near>0) {
          const r=q.r*k;
          circ(cx,cy,r*.85,1); circ(cx,cy,r*.21,1);
          for(let i=0;i<16;i++) {
            const a=i*Math.PI/8, dx=r*Math.cos(a), dy=r*Math.sin(a);
            seg(cx+.21*dx,cy+.21*dy,cx+.85*dx,cy+.85*dy,2);
          }
          seg(cx-r-3,cy,cx+r+3,cy,3); seg(cx,cy-r-3,cx,cy+r+3,3);
        }
        U.circle(cx, cy, q.r * k);
      } else {
        const a = P(q.lo), b = P(q.hi), x1 = Math.min(a[0], b[0]), x2 = Math.max(a[0], b[0]), y1 = Math.min(a[1], b[1]), y2 = Math.max(a[1], b[1]);
        ctr = [(x1 + x2) / 2, (y1 + y2) / 2];
        [[x1, y1, x2, y1], [x2, y1, x2, y2], [x2, y2, x1, y2], [x1, y2, x1, y1]].forEach(e => seg(...e, q.st));
        if(q.item==='motor' || q.fan) {
          for(let i=1;i<12;i++) {
            const t=i/12;
            if(VD.u[0]===0) seg(x1,y1+t*(y2-y1),x2,y1+t*(y2-y1),2);
            else seg(x1+t*(x2-x1),y1,x1+t*(x2-x1),y2,2);
          }
        }
        U.rect(x1, y1, x2, y2);
      }
      if(VD.d===0 && VD.near<0 && (q.item==='coupling'||q.item==='motor')) return;
      if (q.item && ctr) items.push({ kind: q.item, pt: ctr });
    });
    // ветви цепи (поверх — тонкими линиями, где не закрыты)
    scn.filter(q => q.t === 'chain').forEach(q => {
      const p1 = P(q.c1), p2 = P(q.c2);
      if (q.ax === VD.d) {
        const e = chainBranches(p1, p2, q.pitch1 * k, q.pitch2 * k)[0];
        if (e) items.push({kind:'chain',pt:[(e[0]+e[2])/2,(e[1]+e[3])/2]});
        chainBranches(p1, p2, q.pitch1 * k, q.pitch2 * k).forEach(e => sh.line(...e, 1));
      } else if (Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) > 1) seg(p1[0], p1[1], p2[0], p2[1], 3);
    });
    return { sh, items };
  }

  /* виды повёрнутого привода: главный — со стороны бывшего вида слева, остальные — по ГОСТ 2.305 относительно него */
  const ROT = { front: 'left', top: 'topR', left: 'back', right: 'front', back: 'right', bottom: 'bottomR' };
  function viewsRot(R, L, k) {
    const { F, M, up, zOff, fyAx } = L;
    const sp = M.parts.find(p => p.kind === 'sprocket'), spIt = sp && M.asm.items.find(i => i.file === sp.file);
    const W2F = w => ({ fx: w[0], fy: dot(w, fyAx), fz: dot(w, up) + zOff });
    const scn = driveScene(R, L, { sp, spIt, W2F });
    const VO = (C.opts.views && C.opts.views.vo) || {};
    const res = {}, items = {};
    ['front', 'top'].concat(['left', 'right', 'bottom', 'back'].filter(v => VO[v])).forEach(vw => { const g = genericView(L, M, scn, ROT[vw], k); res[vw] = { sh: g.sh }; items[vw] = g.items; });
    // цепная передача: межосевое расстояние — один раз, на виде, где звёздочки видны плашмя, иначе сверху
    const ch = scn.find(q => q.t === 'chain');
    if (ch) {
      const a = R.chn.am ?? R.chn.a;
      const faceVw = Object.keys(res).find(v => viewDef(ROT[v], L.sig).d === ch.ax);
      Object.keys(res).forEach(vw => {
        const VD = viewDef(ROT[vw], L.sig), sh = res[vw].sh, P = f => [VD.u[1] * f[VD.u[0]] * k, VD.v[1] * f[VD.v[0]] * k];
        const q1 = P(ch.c1), q2 = P(ch.c2);
        if (Math.hypot(q2[0] - q1[0], q2[1] - q1[1]) < 5) return;   // цепь — вдоль взгляда
        if (vw !== faceVw) return;
        chainDim(sh, q1, q2, Math.max(ch.r1, ch.r2), a, k);
      });
    }
    if (R.task === 1) {
      const o = L.out, tip = o.pos;
      const q = W2F(tip), x = L.sig * q.fy * k, y = q.fz * k;
      res.front.sh.leader(x, y + 2, x + 20, y - 14, 'к звёздочке', 'конвейера');
    }
    return { res, items, axZ: F.Hin + F.tr, zM0: F.raise + F.tm, rot: true };
  }

  function views(R, P, T, L, k, rot) {
    if (rot) return viewsRot(R, L, k);
    const { F, M, up, zOff, fyAx, sT } = L;
    const TY = fy => sT * fy;
    const m = R.motor || {}, cp = (R.cp && R.cp.c) || {};
    const res = {};
    const mk = () => { const sh = new Sheet('A1', true); sh.frame = { x1: -1e5, y1: -1e5, x2: 1e5, y2: 1e5 }; return sh; };
    const axZ = F.Hin + F.tr;                         // высота оси входного вала над верхом рамы
    const zM0 = F.raise + F.tm;                       // опорная плоскость лап двигателя
    const items = { front: [], top: [] };
    for (const vw of ['front', 'top']) {
      const sh = mk();
      // ось листа: x = fx; y = fz (вид спереди, смотрим вдоль +fy) или −fy (вид сверху)
      const view = vw === 'front' ? { ex: [k, 0, 0], ey: up.map(v => v * k), ed: fyAx.map(x => x * L.sig), ox: 0, oy: zOff * k } : { ex: [k, 0, 0], ey: fyAx.map(v => sT * v * k), ed: up, ox: 0, oy: 0 };
      const P2 = (fx, a) => [fx * k, a * k];          // a — fz (спереди) или −fy (сверху)
      const rect = (x1, a1, x2, a2, st) => sh.poly([P2(x1, a1), P2(x2, a1), P2(x2, a2), P2(x1, a2)], st === undefined ? 1 : st);
      // редуктор — силуэт по 3D-модели
      const sil = projectReducer(M, view, 1.2);
      const U = powerUnit(R,F), cut = (U.mid-U.half)*k;
      const center = (vw === 'front' ? axZ : TY(F.axY))*k;
      sil.edges.forEach(([a,b,c,d]) => {
        // Полумуфта закрывает выступающий конец входного вала.
        if (Math.max(Math.abs(b-center),Math.abs(d-center)) < U.hub*k && Math.max(a,c)>cut) {
          if (Math.min(a,c)>=cut) return;
          a=Math.min(a,cut); c=Math.min(c,cut);
        }
        // Продольный швеллер закрывает нижний конец выходного вала.
        if(vw==='front' && F.plate && Math.min(b,d)<F.tr*k) {
          // Передняя подкладка перекрывает нижний конец вала.
          if(Math.max(b,d)<=F.tr*k) return;
          b=Math.max(b,F.tr*k); d=Math.max(d,F.tr*k);
        }
        if (vw==='front' && !F.plate && R.task===1 && Math.min(b,d)<0) {
          sh.line(a,Math.min(0,b),c,Math.min(0,d),4);
          if(Math.max(b,d)<=0) return;
          b=Math.max(b,0); d=Math.max(d,0);
        }
        sh.line(a,b,c,d,1);
      });
      sil.arcs.forEach(a => drawArc(sh, a, 1));
      (sil.det || []).forEach(q => q[0] === 'L' ? sh.line(q[1], q[2], q[3], q[4], 1) : sh.circle(q[1], q[2], q[3], 1));
      if (R.task===1 && vw==='top') {
        const g=L.H3.geo;
        const h=g.hatch;
        const walls=g.S.cavs.map((c,j)=>({c,h:g.cavZ[j]})).filter(v=>v.c.y2+g.del>g.ys+g.tf+1);
        for(const loop of root.M3D.outline(walls.map(({c,h})=>({x1:c.x1-g.del,x2:c.x2+g.del,y1:-h-g.del,y2:h+g.del}))))
          sh.poly(loop.map(([x,z])=>P2(x,TY(z))),1);
        if(h) {
          rect(h.x1-12,TY(h.z1-12),h.x2+12,TY(h.z2+12));
          rect(h.x1,TY(h.z1),h.x2,TY(h.z2),4);
          for(const x of [h.x1-6,h.x2+6]) for(const z of [h.z1-6,h.z2+6]) sh.circle(x*k,TY(z)*k,5*k,1);
        }
        for(const [x,z] of g.holes) hexHead(sh,x*k,TY(z)*k,g.d3*.9*k);
        for(const [x,z] of g.pinC) sh.circle(x*k,TY(z)*k,4*k,1);
      }
      if(R.task===1 && vw==='front') {
        const g=L.H3.geo, z=g.ys+zOff, h=g.hatch;
        sh.line(g.flR.x1*k,z*k,g.flR.x2*k,z*k,1);
        for(const [x,a] of g.holes) if(a>g.zB-g.del) {
          const u=g.d3*.85,v=g.tf;
          rect(x-u,z+v,x+u,z+v+g.d3*.7);
          rect(x-u,z-v-g.d3,x+u,z-v);
        }
        // Видимые кромки передней стенки и мест опирания крышек.
        for(const op of L.H3.coverOps.filter(o=>!o.cut && o.base==='XOY' && o.b===g.zB))
          for(const loop of op.loops) if(loop.p) for(let j=0;j<loop.p.length;j++) {
            const [x,y]=loop.p[j],[u,v]=loop.p[(j+1)%loop.p.length];
            if(y===v && y>g.ys+g.tf) sh.line(x*k,(y+zOff)*k,u*k,(v+zOff)*k,1);
            if(x===u && Math.max(y,v)>g.ys+g.tf && Math.min(y,v)<g.ys+g.tf)
              sh.line(x*k,(Math.max(y,v)+zOff)*k,x*k,(z+g.tf)*k,1);
          }
        if(h) rect(h.x1-12,h.y+zOff,h.x2+12,h.y+zOff+6);
        for(const b of g.S.bosses.filter(b=>b.face>b.wallIn)) {
          const y=b.face+zOff;
          sh.line((b.ax-b.bossR)*k,y*k,(b.ax+b.bossR)*k,y*k,1);
        }
      }
      const rb = sh.bbox(0);
      items[vw].push({ kind: 'red', pt: [(rb.x1 + rb.x2) / 2, vw === 'front' ? rb.y2 - (rb.y2 - rb.y1) * 0.25 : (rb.y1 + rb.y2) / 2] });
      // рама
      const b2 = F.bc / 2;
      if (vw === 'front') {
        rect(F.fx0, -F.hc, F.fx1, 0);
        const wall=Math.min(F.hc*.1,F.tf || 8);
        if(!F.plate) for(const z of [-wall,wall-F.hc]) sh.line(F.fx0*k,z*k,F.fx1*k,z*k,2);
        for(const x of new Set(F.floor.map(q=>q.fx))) for(const side of [-1,1]){
          const u=(x+side*F.dF/2)*k;
          sh.line(u,-F.hc*k,u,0,4);
        }
        F.padsR.slice(0, 1).forEach(p => rect(p.x1, 0, p.x2, p.t));
        F.cross.filter(c => c.top).forEach(c => rect(c.x - b2, 0, c.x + b2, F.hc));
        F.padsM.forEach(p => {
          rect(p.x1,p.z0,p.x2,p.z0+p.t);
          if(p.box && !F.plate) for(const z of [p.z0+p.wall,p.z0+p.t-p.wall]) sh.line(p.x1*k,z*k,p.x2*k,z*k,1);
        });
        items.front.push({ kind: 'frame', pt: P2((F.fx0 + F.fx1) / 2, -F.hc / 2) });
      } else {
        const occlusion=new Mask();
        sil.mask.polys.forEach(p=>occlusion.poly(p));
        sil.mask.disks.forEach(c=>occlusion.circle(...c));
        occlusion.rect(U.x*k,center-U.r*k,(U.x+U.len*.82)*k,center+U.r*k);
        const rail=(a,b,c,d)=>{
          const corners=[P2(a,TY(b)),P2(c,TY(b)),P2(c,TY(d)),P2(a,TY(d))];
          corners.forEach((v,i)=>occlusion.clip(...v,...corners[(i+1)%4]).forEach(e=>sh.line(...e,1)));
        };
        for (const p of F.padsM.filter(p=>p.box)) {
          rail(p.x1,p.y1,p.x2,p.y2);
          occlusion.rect(p.x1*k,TY(p.y1)*k,p.x2*k,TY(p.y2)*k);
        }
        for(const p of F.padsR) {
          rail(p.x1,p.y1,p.x2,p.y2);
          occlusion.rect(p.x1*k,TY(p.y1)*k,p.x2*k,TY(p.y2)*k);
        }
        if(F.plate) rail(F.fx0,F.yL-b2-5,F.fx1,F.yR+b2+5);
        else [F.yL,F.yR].forEach(y=>rail(F.fx0,y-b2,F.fx1,y+b2));
        F.cross.forEach(c=>rail(c.x-b2,c.top?F.yL-b2:F.yL+b2,c.x+b2,c.top?F.yR+b2:F.yR-b2));
        for(const h of F.redHoles) {
          const pt=P2(h.fx,TY(h.fy));
          hexHead(sh,...pt,F.dRed*.78*k);
          sh.circle(...pt,F.dRed*.9*k,2);
        }
        const hole=F.floor.find(h=>h.fx>F.mEnd && !sil.mask.inside(h.fx*k,TY(h.fy)*k)) || F.floor.at(-1);
        if(hole) items.top.push({kind:'anchor',pt:P2(hole.fx,TY(hole.fy))});
        F.floor.forEach(h => { if(sil.mask.inside(h.fx*k,TY(h.fy)*k)) return; sh.circle(h.fx * k, TY(h.fy) * k, F.dF / 2 * k, 1); sh.line((h.fx - F.dF) * k, TY(h.fy) * k, (h.fx + F.dF) * k, TY(h.fy) * k, 3).line(h.fx * k, (TY(h.fy) - F.dF) * k, h.fx * k, (TY(h.fy) + F.dF) * k, 3); });
      }
      powerElevation(sh, R, F, vw === 'front', vw === 'front' ? axZ : TY(F.axY), k, items[vw]);
      res[vw] = { sh, view };
    }
    // цепная передача / выходной вал
    const out = L.out, sp = M.parts.find(p => p.kind === 'sprocket'), spIt = sp && M.asm.items.find(i => i.file === sp.file);
    const W2F = w => ({ fx: w[0], fy: dot(w, fyAx), fz: dot(w, up) + zOff });
    if (sp && spIt && R.chn) {
      const c1 = W2F(spIt.pos), r1 = R.chn.De1 / 2, r2 = R.chn.De2 / 2, a = R.chn.am ?? R.chn.a, b = sp.geom.b;
      const axv = spIt.axes.slice(0, 3);
      const alongFx = Math.abs(axv[0]) > 0.9;
      // ведомая звёздочка: задание 6 — на валу барабана (поперёк рамы), задание 3 — к кантователю (вдоль рамы, от двигателя)
      // Звёздочки размещены на расчётном межосевом расстоянии.
      const [dx, dy, dz] = C.chainVector(R.chn, alongFx), c2 = { fx: c1.fx + dx, fy: c1.fy + dy, fz: c1.fz + dz };
      const draw = (vw) => {
        const sh = res[vw].sh;
        const pt = q => vw === 'front' ? [q.fx * k, q.fz * k] : [q.fx * k, TY(q.fy) * k];
        const seesFace = vw === 'front' ? !alongFx : false;
        const behind = vw === 'front' && alongFx && !dz;   // ведомая звёздочка за редуктором — на виде спереди не показывается
        if (seesFace) {
          const pitch1 = R.chn.dd1 * k / 2, pitch2 = R.chn.dd2 * k / 2;
          const p1 = pt(c1), p2 = pt(c2);
          sh.circle(...p1, r1 * k, 1).circle(...p2, r2 * k, 1);
          sh.circle(...p1, pitch1, 3).circle(...p2, pitch2, 3);
          chainBranches(p1, p2, pitch1, pitch2).forEach(e => sh.line(...e, 1));
        } else {
          // вид сбоку звёздочек — прямоугольники толщиной b
          [[c1, r1, 1], [c2, r2, 2]].filter((q, i) => !(behind && i === 1)).forEach(([c, r, st]) => {
            const p = pt(c);
            if (vw === 'front') sh.poly([[p[0] - b / 2 * k, p[1] - r * k], [p[0] + b / 2 * k, p[1] - r * k], [p[0] + b / 2 * k, p[1] + r * k], [p[0] - b / 2 * k, p[1] + r * k]], st);
            else if (alongFx) sh.poly([[p[0] - b / 2 * k, p[1] - r * k], [p[0] + b / 2 * k, p[1] - r * k], [p[0] + b / 2 * k, p[1] + r * k], [p[0] - b / 2 * k, p[1] + r * k]], st);
            else sh.poly([[p[0] - r * k, p[1] - b / 2 * k], [p[0] + r * k, p[1] - b / 2 * k], [p[0] + r * k, p[1] + b / 2 * k], [p[0] - r * k, p[1] + b / 2 * k]], st);
          });
          const p1 = pt(c1), p2 = pt(c2);
          if (!behind) sh.line(p1[0], p1[1], p2[0], p2[1], 3);
        }
        const q1 = pt(c1), q2 = pt(c2);
        if (seesFace || (alongFx && vw === 'front' && !dy)) chainDim(sh, q1, q2, Math.max(r1, r2), a, k);
        if (seesFace || (alongFx && vw === 'front' && dz) || (alongFx && !dz && vw === 'top')) {
          const e = seesFace && chainBranches(q1, q2, R.chn.dd1*k/2, R.chn.dd2*k/2)[0];
          items[vw].push({ kind: 'chain', pt: e ? [(e[0]+e[2])/2,(e[1]+e[3])/2] : [(q1[0]+q2[0])/2,(q1[1]+q2[1])/2] });
        }
      };
      draw('front'); draw('top');
      if (R.task === 3) drawClamp(k, c2, r2, b, 0, TY, res, items);
      // вал конвейера с барабаном (задание 6)
      if (R.drum && alongFx) {
        const dr = R.drum, Lw = dr.l4 + 2 * 60, D = dr.Db, B = dr.Bb;
        (dz ? ['top', 'front'] : ['top']).forEach(vw => {
          const sh = res[vw].sh, st = 1;
          const ctr = { fx: c2.fx, fy: c2.fy, fz: c2.fz };
          const pt = q => vw === 'front' ? [q.fx * k, q.fz * k] : [q.fx * k, TY(q.fy) * k];
          const p = pt(ctr), sg = -1;   // барабан — в сторону от звёздочки
          const xm = p[0] + sg * (dr.ak4 || 100) * k + sg * dr.l4 / 2 * k;
          const yA = vw === 'front' ? p[1] : p[1];
          sh.poly([[xm - B / 2 * k, yA - D / 2 * k], [xm + B / 2 * k, yA - D / 2 * k], [xm + B / 2 * k, yA + D / 2 * k], [xm - B / 2 * k, yA + D / 2 * k]], st);
          sh.line(Math.min(p[0], xm - sg * Lw / 2 * k) - 6, yA, Math.max(p[0], xm + sg * Lw / 2 * k) + 6, yA, 3);
          [xm - dr.l4 / 2 * k, xm + dr.l4 / 2 * k].forEach(x => sh.poly([[x - 30 * k, yA - (dr.dp / 2 + 40) * k], [x + 30 * k, yA - (dr.dp / 2 + 40) * k], [x + 30 * k, yA + (dr.dp / 2 + 40) * k], [x - 30 * k, yA + (dr.dp / 2 + 40) * k]], st));
          sh.poly([[p[0], yA - dr.dv / 2 * k], [xm + sg * (dr.l4 / 2 + 40) * k, yA - dr.dv / 2 * k], [xm + sg * (dr.l4 / 2 + 40) * k, yA + dr.dv / 2 * k], [p[0], yA + dr.dv / 2 * k]], st);
          items[vw].push({ kind: 'drum', pt: [xm, yA + D / 4 * k] });
        });
      }
    }
    // ---- остальные основные виды (ГОСТ 2.305): слева, справа, снизу, сзади — по сцене из ящиков и цилиндров
    //      с удалением невидимых линий; какие строить — настройка DRWCORE.opts.views.vo
    const VO = (C.opts.views && C.opts.views.vo) || {};
    const want = ['left', 'right', 'bottom', 'back'].filter(v => VO[v]);
    if (want.length) {
      const scn = driveScene(R, L, { sp, spIt, W2F });
      const opposite = {left:'right', right:'left', back:'front', bottom:'bottom'};
      want.forEach(vw => { const g = genericView(L, M, scn, R.task===1 ? opposite[vw] : vw, k); res[vw] = { sh: g.sh }; items[vw] = g.items; });
    }
    // выходной вал задания 1 — к ведущей звёздочке подвесного конвейера
    if (R.task === 1) {
      // Поворот установки вокруг вертикали до нанесения размеров и надписей.
      for (const vw of ['front','top','bottom']) {
        if (!res[vw]) continue;
        const sy = vw==='front' ? 1 : -1;
        for (const q of res[vw].sh.p) {
          const a=q.a;
          a[0]*=-1; a[1]*=sy;
          if(q.t==='L') { a[2]*=-1; a[3]*=sy; }
          if(q.t==='A') {
            const span=a[4]-a[3];
            a[3]=((sy===1 ? 180-a[4] : 180+a[3])%360+360)%360;
            a[4]=a[3]+span;
          }
        }
        for(const it of items[vw]) { it.pt[0]*=-1; it.pt[1]*=sy; }
      }
      // Через проём в плите или свободный пролёт рамы проходит
      // ступица, не удлиняющая расчётный вал. Венец показан условно.
      const q = W2F(out.pos), sh = res.front.sh, x = -q.fx;
      const d = out.segs.find(s=>s.role==='out').d, hub = .8*d;
      const base = -F.hc, flange = base-(F.plate?17:25), rim = flange-12;
      const Rw = 2*d;
      const line=(u,y,v,z,st=1)=>sh.line((x+u)*k,y*k,(x+v)*k,z*k,st);
      for(const side of [-1,1]) {
        if(F.plate) line(side*F.bore.d/2,0,side*F.bore.d/2,base,4);
        line(side*hub,F.plate?0:Math.min(0,q.fz+70),side*hub,base,4);
        line(side*hub,base,side*hub,flange);
        line(side*hub,flange,side*1.35*d,flange);
        line(side*1.35*d,flange,side*1.35*d,rim);
        line(side*1.35*d,rim,side*Rw,rim);
        line(side*Rw,rim,side*Rw,rim-20);
        for(const y of [rim,rim-20]) line(side*Rw,y,side*(Rw-8),y+(y===rim?-3:3),2);
      }
      line(-1.35*d,rim,1.35*d,rim);
      line(-Rw,rim-20,Rw,rim-20);
      line(0,Math.max(0,q.fz+83),0,rim-(F.plate?26:32),3);
      items.front.push({kind:'adapter',pt:[x*k,(base-(F.plate?8:12))*k]},
        {kind:'conveyor',pt:[(x+Rw*.72)*k,(rim-10)*k]});
    }
    return { res, items, axZ, zM0, plate:F.plate };
  }

  /* общая сборка листа общего вида: виды → размеры → позиции → техтребования и характеристика → раскладка на А1.
     build.views(k) → { res: { front: { sh }, top: { sh } }, items }, build.dims(V, k) — размеры на видах */
  // Общие внешние касательные к делительным окружностям звёздочек.
  function chainDim(sh, p1, p2, r, a, k) {
    if (C.opts.noDims) return;
    const dx = p2[0] - p1[0], dy = p2[1] - p1[1], len = Math.hypot(dx, dy);
    if (!len || Math.abs(len - a * k) > 0.01) return; // размер только в натуральной проекции
    sh.attempt([12, 19, 26, 33].flatMap(d => [1,-1].map(s => () => sh.dimAligned(p1,p2,-s*dy/len,s*dx/len,r*k+d,nf(a,2)))));
  }
  function chainBranches([x1, y1], [x2, y2], r1, r2) {
    const dx = x2 - x1, dy = y2 - y1, d = Math.hypot(dx, dy);
    if (d <= Math.abs(r1 - r2)) return [];
    const ux = dx / d, uy = dy / d, t = (r1 - r2) / d, h = Math.sqrt(1 - t * t);
    return [-h, h].map(s => {
      const nx = t * ux - s * uy, ny = t * uy + s * ux;
      return [x1 + nx * r1, y1 + ny * r1, x2 + nx * r2, y2 + ny * r2];
    });
  }

  // Условный габарит зажима и его опоры: исходное задание не задаёт их размеров.
  function clampBoxes([x, y, z], r, b, base) {
    const w = Math.max(28, r * 0.32), h = Math.max(12, r * 0.12), f = y - b / 2;
    return [
      [[x - w / 2, f - 2 * h, base + h], [x + w / 2, f - h, z - h]],
      [[x - r * 0.7, f - 3 * h, z - h], [x + r * 0.7, f - 2 * h, z + h]],
      [[x - h / 2, f - 2 * h, z - h / 2], [x + h / 2, y, z + h / 2]],
      [[x - w, f - 3 * h, base], [x + w, f + h, base + h]]
    ];
  }

  function drawClamp(k, c, r, b, base, topY, res, items) {
    const boxes = clampBoxes([c.fx, c.fy, c.fz], r, b, base);
    for (const vw of ['front', 'top']) {
      const pt = q => [q[0] * k, (vw === 'front' ? q[2] : topY(q[1])) * k];
      boxes.forEach(([lo, hi], i) => {
        if (vw === 'front' && i === 2) return;
        const a = pt(lo), d = pt(hi);
        res[vw].sh.rect(a[0], Math.min(a[1], d[1]), d[0], Math.max(a[1], d[1]), 1);
        if (i === 1) items[vw].push({ kind: 'clamp', pt: [d[0], (a[1] + d[1]) / 2] });
      });
    }
  }

  function compose(R, P, T, drvSpec, build, meta) {
    const findPos = re => { let p = ''; drvSpec.sections.forEach(sc => sc.items.forEach(it => { if (!p && it.pos && re.test(it.name)) p = it.pos; })); return p; };
    const POS = { adapter: findPos(/^Ступица переходная/), conveyor: findPos(/^Звёздочка ведущая/), anchor: findPos(/^Болт фундаментный/), red: findPos(/^Редуктор/), frame: findPos(/^Рама/), drum: findPos(/барабан/), clamp: findPos(/^Ведущий зажим/), motor: findPos(/Электродвигатель/), coupling: findPos(/Муфта/), chain: findPos(/^Цепь/) };
    const K = R.K || {};
    const last = R.task === 6 ? { T: K.TIV, n: R.nOut || K.nIV } : R.task === 3 ? { T: K.TIII, n: R.nOut || K.nIII } : { T: K.Tv ?? K.T2T, n: R.nOut ?? K.n2T };
    const tech = [`1. Мощность электродвигателя ${nf((R.motor || {}).P, 1)} кВт, частота вращения ${nf((R.motor || {}).n)} мин⁻¹.`, `2. Электродвигатель ${(R.motor || {}).type || ''}.`,
      `3. Вращающий момент на выходном валу ${nf(last.T || 0, 1)} Н·м, частота вращения ${nf(last.n || 0, 1)} мин⁻¹.`, `4. Общее передаточное число привода ${nf((R.motor && last.n) ? R.motor.n / last.n : 0, 2)}.`];
    const req = ['1. *Размеры для справок.', `2. Смещение осей валов до ${R.cp && R.cp.c ? nf(R.cp.c.dr, 1) : '0,3'} мм, перекос до ${R.cp && R.cp.c ? R.cp.c.da : '1°'}.`,
      ...(R.chn ? [`3. Неплоскостность установки звёздочек до 0,2 мм на 100 мм. Провисание цепи ${nf(0.02 * (R.chn.am ?? R.chn.a), 0)} мм.`] : []),
      `${R.chn ? 4 : 3}. Ограждения муфты${R.chn ? ' и цепной передачи' : ''} условно не показаны.`, `${R.chn ? 5 : 4}. Раму крепить к полу фундаментными болтами поз. ${findPos(/^Болт фундаментный/)} М${(R.H && R.H.d1) || 16}.`];
    if (R.chn) tech.push(`5. Межосевое расстояние цепной передачи ${nf(R.chn.am ?? R.chn.a, 2)} мм, угол к горизонтали ${nf(R.chn.angle ?? 0, 2)}°.`);
    if (R.task===1 && meta.id==='obshiy_vid') req.push('5. Звёздочка показана условно. Предусмотреть проём под раму для прохода ступицы и цепи.');
    // формат — из настройки (по умолчанию А1): масштаб уменьшается, пока блок видов не поместится
    const PLAN = [];
    for (const fmt of C.fmts()) for (const [k, kt] of C.scales(1)) {
      if (meta.id==='obshiy_vid' && (fmt==='A4' || !Number.isInteger(1/k))) continue;
      PLAN.push([k,kt,fmt]);
    }
    // Для цепных передач выбираем главный вид перпендикулярно плоскости цепи.
    const orientations = fmt => meta.id === 'obshiy_vid' ? [true] : (fmt === 'A4' ? [false] : [true,false]);
    for (const [k, kt, fmt] of PLAN) for (const rot of (build.rot ? [R.task === 6] : [false])) for (const land of orientations(fmt)) {
      const V = build.views(k, rot);
      // Удаляем совпадающие рёбра соседних деталей до простановки размеров.
      for(const {sh} of Object.values(V.res)) {
        const seen=new Set();
        for(let i=sh.p.length-1;i>=0;i--) {
          const q=sh.p[i];
          if(q.g!==undefined || !['L','C','A'].includes(q.t)) continue;
          let a=q.a;
          if(q.t==='L' && (a[0]>a[2] || (a[0]===a[2] && a[1]>a[3]))) a=[a[2],a[3],a[0],a[1]];
          const key=[q.t,q.s,...a].join(',');
          if(seen.has(key)) sh.p.splice(i,1);
          else seen.add(key);
        }
      }
      const VO = (meta.id === 'obshiy_vid' && C.opts.views && C.opts.views.vo) || { top: true };
      if (VO.top === false) delete V.res.top;
      const fr = V.res.front.sh, tp = V.res.top && V.res.top.sh;
      const compact=V.plate && k===.5 && tp && fmt==='A1' && Object.keys(V.res).length===2;
      V.compact=compact;
      build.dims(V, k);
      // позиции: каждая — один раз, на первом виде, где деталь видна (главный, сверху, слева, справа, снизу, сзади)
      const usedPos = new Set();
      ['front', 'top', 'left', 'right', 'bottom', 'back'].forEach(vw => {
        if (!V.res[vw] || !V.items[vw]) return;
        const list = V.items[vw].map(it => Object.assign({ pos: POS[it.kind] || '' }, it)).filter(it => it.pos && !usedPos.has(it.pos) && usedPos.add(it.pos));
        if(compact) {
          const sheet=V.res[vw].sh,b=sheet.geoBox();
          list.forEach(({pt:[x,y],pos,kind},i)=>{
            const [u,v]=({motor:[b.x1-24,b.y2-12],coupling:[x,b.y2-12],frame:[x-22,y+52],
              red:[x,b.y2-12],adapter:[x-85,y-9],conveyor:[x+55,y+4],anchor:[x+34,y-Math.sign(y)*35]})[kind];
            sheet.posMark(x,y,u,v,[String(pos)],'r',1,'drive'+vw+i);
          });
        } else if (rot && vw==='top' && list.length) {
          const sheet=V.res[vw].sh, b=sheet.bbox(0);
          const ordered=list.sort((a,b)=>a.pt[1]-b.pt[1]);
          let prior=b.y1;
          ordered.forEach((v,i)=>{
            const y=Math.min(b.y2-10-12*(ordered.length-i-1),Math.max(prior+12,v.pt[1]));
            sheet.posMark(...v.pt,b.x2+16,y,[String(v.pos)],'r',1,'drive'+i);
            prior=y;
          });
        } else if (list.length) root.DRWASM.positions(V.res[vw].sh, list);
      });
      if (build.post) build.post(V, k);
      const sh = new Sheet(fmt, land), f = sh.frame;
      sh.occupy(sh.stamp, 2); sh.occupy(sh.reserved(), 2);
      const W = 185, hT = (arr) => { let n = 0; arr.forEach(t => { n += C.wrap(String(t), W - 8, 3.5).length; }); return n * 3.5 * 1.65; };
      if(compact) {
        sh.notes(420,12,215,req,{title:'Технические требования'});
        sh.notes(125,12,240,tech,{title:'Техническая характеристика'});
        sh.occupy({x1:100,y1:6,x2:643,y2:56},1);
      } else {
      let y0 = sh.stamp.y2 + 8;
      sh.notes(sh.stamp.x1 + 2, y0, W - 4, req, { title: 'Технические требования' }); const rq = { x1: sh.stamp.x1, y1: y0 - 2, x2: f.x2 - 2, y2: y0 + hT(req) + 9 }; sh.occupy(rq, 2);
      y0 = rq.y2 + 8;
      sh.notes(sh.stamp.x1 + 2, y0, W - 4, tech, { title: 'Техническая характеристика' }); sh.occupy({ x1: sh.stamp.x1, y1: y0 - 2, x2: f.x2 - 2, y2: y0 + hT(tech) + 9 }, 2);
      }
      // расположение видов по ГОСТ 2.305: сверху — под главным, снизу — над ним, слева — справа от главного,
      // справа — слева от него, сзади — правее вида слева; все в проекционной связи
      // виды ставятся единым блоком: каждый вплотную к главному в проекционной связи, затем блок — на свободное место листа
      const G = vw => V.res[vw] && V.res[vw].sh;
      const vs = [{ p: fr.p }];
      if (G('top')) vs.push({ p: G('top').p, rel: 'below', of: 0 });
      if (G('bottom')) vs.push({ p: G('bottom').p, rel: 'above', of: 0 });
      let iL = -1;
      if (G('left')) { iL = vs.length; vs.push({ p: G('left').p, rel: 'right', of: 0 }); }
      if (G('right')) vs.push({ p: G('right').p, rel: 'left', of: 0 });
      if (G('back')) vs.push({ p: G('back').p, rel: 'right', of: iL >= 0 ? iL : 0 });
      if (!DR.placeViews(sh, vs, { gapGeo: compact ? 13 : rot ? 12 : 20, gap: compact ? 2 : rot ? 5 : 8 })) continue;
      if (/^eskiz_vo/.test(meta.id)) sh.refineLayout?.();
      return { id: meta.id, file: meta.file, name: (root.DATA.TASKS[P.task] || {}).title || 'Привод', nameSub: meta.nameSub, scale: kt, fmt, landscape: land, sh };
    }
    return null;
  }

  function driveSheet(R, P, T, drvSpec) {
    const L = layout(R, P, T); if (!L) return null;
    const { sT } = L, sign = R.task===1 ? -1 : 1, TY = fy => sign*sT*fy;
    const F = sign===1 ? L.F : { ...L.F, fx0:-L.F.fx1, fx1:-L.F.fx0, mSh:-L.F.mSh,
      floor:L.F.floor.map(h=>({...h,fx:-h.fx})) };
    // размеры повёрнутого привода: главный вид — габариты и высота оси, вид сверху — габарит и разметка отверстий под фундаментные болты
    const dimsRot = (V, k) => {
      const fr = V.res.front.sh, tp = V.res.top && V.res.top.sh, sg = L.sig;
      {
        const b = fr.geoBox();
        fr.dimH(b.x1, b.y1, b.x2, b.y1, b.y1 - (V.compact?10:14), nf((b.x2 - b.x1) / k) + '*');
        fr.dimV(b.x2, b.y1, b.x2, b.y2, b.x2 + 14, nf((b.y2 - b.y1) / k) + '*');
        const xe = Math.min(sg * F.yL, sg * F.yR) * k;
        fr.dimV(xe, -F.hc * k, xe, V.axZ * k, Math.min(b.x1, xe) - 12, nf(V.axZ + F.hc));
      }
      if (tp) {
        const b = tp.geoBox(), PT = (fx, fy) => [sg * fy * k, fx * k];
        const fl = F.floor.slice().sort((p, q) => p.fx - q.fx || p.fy - q.fy);
        const xs = [...new Set(fl.map(h => Math.round(h.fx)))];
        const yB = sg * F.yR > sg * F.yL ? F.yL : F.yR;   // швеллер, что левее на листе — размер слева от вида
        const a = PT(xs[0], yB), c = PT(xs[xs.length - 1], yB);
        tp.dimV(a[0], a[1], c[0], c[1], b.x1 - 12, nf(xs[xs.length - 1] - xs[0]));
        const l = PT(xs[0], F.yL), r = PT(xs[0], F.yR);
        tp.dimH(l[0], l[1], r[0], r[1], Math.min(b.y1, l[1] - F.bc / 2 * k) - 12, nf(Math.abs(F.yR - F.yL)));
        tp.dimV(b.x1, b.y1, b.x1, b.y2, b.x1 - 25, nf((b.y2 - b.y1) / k) + '*');   // габарит по глубине (длина вдоль листа — на главном виде)
        const h = fl[0], p = PT(h.fx, h.fy);
        tp.attempt([[-14, -14], [14, -14], [-14, 14], [14, 14]].map(([dx, dy]) => () => tp.leader(p[0] + Math.sign(dx) * F.dF / 2 * k * 0.7, p[1] + Math.sign(dy) * F.dF / 2 * k * 0.7, p[0] + dx, p[1] + dy, `⌀${F.dF}`, `${F.floor.length} отв.`)));
      }
      // вид слева/справа — габарит по ширине, только если его нет на виде сверху (размер не повторяется, ГОСТ 2.307)
      if (!tp) ['left', 'right'].forEach(vw => { if (!V.res[vw]) return; const sd = V.res[vw].sh, b = sd.geoBox(); sd.dimH(b.x1, b.y1, b.x2, b.y1, b.y1 - 14, nf((b.x2 - b.x1) / k) + '*'); });
    };
    return compose(R, P, T, drvSpec, { rot: true, views: (k, rot) => views(R, P, T, L, k, rot), dims: (V, k) => {
      const fr = V.res.front.sh, tp = V.res.top && V.res.top.sh;
      if (V.rot) { dimsRot(V, k); return; }
      {
        const b = fr.geoBox();
        fr.dimH(b.x1, b.y1, b.x2, b.y1, b.y1 - (V.compact?10:14), nf((b.x2 - b.x1) / k) + '*');
        fr.dimV(b.x2, b.y1, b.x2, b.y2, b.x2 + 14, nf((b.y2 - b.y1) / k) + '*');
        fr.dimV(F.fx0 * k, -F.hc * k, F.fx0 * k, V.axZ * k, Math.min(b.x1,F.fx0*k) - 12, nf(V.axZ + F.hc));
      }
      if (tp) {
        const b = tp.geoBox();
        tp.dimV(b.x1, b.y1, b.x1, b.y2, b.x1 - 14, nf((b.y2 - b.y1) / k) + '*');
        const fl = F.floor.slice().sort((p, q) => p.fx - q.fx || p.fy - q.fy);
        const xs = [...new Set(fl.map(h => Math.round(h.fx)))];
        const yB = TY(F.yR) < TY(F.yL) ? F.yR : F.yL;     // швеллер, что ниже на листе — размер под видом
        tp.dimH(xs[0] * k, TY(yB) * k, xs[xs.length - 1] * k, TY(yB) * k, Math.min(b.y1, (TY(yB) - F.bc / 2) * k) - (V.compact?10:12), nf(xs[xs.length - 1] - xs[0]));
        tp.dimV(xs[xs.length - 1] * k, TY(F.yL) * k, xs[xs.length - 1] * k, TY(F.yR) * k, b.x2 + 12, nf(F.yR - F.yL));
        const h = fl.find(t=>sign*(t.fx-F.mSh)>0 && TY(t.fy)>TY(F.axY)) || fl[0];
        if(V.compact) {
          tp.leader(h.fx*k+F.dF*k*.35,TY(h.fy)*k-F.dF*k*.35,h.fx*k+90,TY(h.fy)*k-26,'⌀'+F.dF,F.floor.length+' отв.',{side:'r'});
        } else if (R.task===1) {
          const dx=k<.5 ? 66 : 16;
          tp.attempt([dx,dx+8,dx+16].map(u=>()=>tp.leader(h.fx*k+F.dF*k*.35,TY(h.fy)*k+F.dF*k*.35,h.fx*k+u,b.y2+(k<.5?18:12),`⌀${F.dF}`,`${F.floor.length} отв.`,{side:'r'})));
        } else
        tp.attempt([[-14, 14], [-14, -14], [14, -14]].map(([dx, dy]) => () => tp.leader(h.fx * k + Math.sign(dx) * F.dF / 2 * k * 0.7, TY(h.fy) * k + Math.sign(dy) * F.dF / 2 * k * 0.7, h.fx * k + dx, TY(h.fy) * k + dy, `⌀${F.dF}`, `${F.floor.length} отв.`, { side: dx > 0 ? 'r' : 'l' })));

      }
      // вид слева/справа — габарит по ширине, только если его нет на виде сверху (размер не повторяется, ГОСТ 2.307)
      if (!tp) ['left', 'right'].forEach(vw => { if (!V.res[vw]) return; const sd = V.res[vw].sh, b = sd.geoBox(); sd.dimH(b.x1, b.y1, b.x2, b.y1, b.y1 - 14, nf((b.x2 - b.x1) / k) + '*'); });
    } }, { id: 'obshiy_vid', file: 'privod_VO.cdw', nameSub: 'Чертёж общего вида' });
  }

  root.DRWDRIVE = { driveSheet, compose, projectReducer, Mask, drawClamp, chainDim, chainBranches };
})(typeof window !== 'undefined' ? window : globalThis);
