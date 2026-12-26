/* Предпросмотр исходного редуктора и экспортированной сборки привода.
 * Ортографическая проекция. Грани выдавливаний образуют события входа и
 * выхода луча, порядок операций задаёт материал в каждой точке луча. */
(function (root) {
  'use strict';
  function renderer() {
    // Функция автономна, чтобы тот же код работал в Worker и без него.
    const axes = { YOZ: [1, 2, 0], XOZ: [0, 2, 1], XOY: [0, 1, 2] };
    const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
    const cross = (a,b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
    const add = (a,b,t) => [a[0]+b[0]*t, a[1]+b[1]*t, a[2]+b[2]*t];
    const first = x => Math.ceil(x - 0.5);
    const circles = new Map();
    function circle(n) {
      if (!circles.has(n)) circles.set(n, Array.from({length:n}, (_,i) =>
        [Math.cos(i*2*Math.PI/n),Math.sin(i*2*Math.PI/n)]));
      return circles.get(n);
    }
    function light(x,y,z) {
      // Рассеянный свет, блик от софтбокса, отражение от фона.
      if (z<0) { x=-x; y=-y; z=-z; }
      const diffuse = Math.max(0, -0.42*x + 0.74*y + 0.52*z);
      const spec = Math.pow(Math.max(0, -0.29*x + 0.48*y + 0.827*z), 28);
      const rim = Math.pow(Math.max(0, 0.8*x + 0.43*y + 0.42*z), 22);
      return 0.50 + 0.48*diffuse + 0.09*y + 0.13*z + 0.29*spec + 0.23*rim;
    }

    // Пересечения рёбер с горизонталью через центр пикселя. Полуоткрытые
    // интервалы дают общую границу смежных граней без дыр и двойного счёта.
    function polygon(rows, hits, pts, code, shine) {
      let lo = rows.length, hi = 0;
      for (let i=0, j=pts.length-1; i<pts.length; j=i++) {
        let a=pts[j], b=pts[i];
        if (a[1]>b[1]) { const t=a; a=b; b=t; }
        const y0=Math.max(0,first(a[1])), y1=Math.min(rows.length,first(b[1]));
        if (y0>=y1) continue;
        lo=Math.min(lo,y0); hi=Math.max(hi,y1);
        const dy=1/(b[1]-a[1]), dx=(b[0]-a[0])*dy, dz=(b[2]-a[2])*dy;
        const dl=shine ? 0 : (b[3]-a[3])*dy;
        for (let y=y0; y<y1; y++) {
          const t=y+0.5-a[1];
          hits[y].push(a[0]+dx*t, a[2]+dz*t, shine || (a[3]+dl*t));
        }
      }
      for (let y=lo; y<hi; y++) {
        const h=hits[y];
        // У вогнутого контура (венец, паз) пересечений может быть много.
        for (let i=3; i<h.length; i+=3) {
          const x=h[i], z=h[i+1], l=h[i+2];
          let j=i;
          while (j>0 && h[j-3]>x) {
            h[j]=h[j-3]; h[j+1]=h[j-2]; h[j+2]=h[j-1]; j-=3;
          }
          h[j]=x; h[j+1]=z; h[j+2]=l;
        }
        for (let i=0; i+5<h.length; i+=6) {
          const x0=h[i], x1=h[i+3];
          if (first(x0)>=first(x1)) continue;
          rows[y].push(x0,x1,h[i+1],(h[i+4]-h[i+1])/(x1-x0),h[i+2],(h[i+5]-h[i+2])/(x1-x0),code);
        }
        h.length=0;
      }
    }

    function surfaces(rows,hits,ops,origin,basis,scale,fast) {
      for (let i=0; i<ops.length; i++) {
        const op=ops[i], [u,v,n]=axes[op.base];
        const U=basis[u], V=basis[v], N=basis[n];
        const bottom=add(origin,N,op.a*scale), len=(op.b-op.a)*scale;
        if (!(len>0)) continue;
        const rank=i+1;
        for (const loop of op.loops) {
          const c=loop.c;
          // Число граней зависит от радиуса на экране. Нормали направлены по радиусу.
          const count=c ? Math.min(256,Math.max(fast?20:40,Math.ceil(Math.PI*Math.sqrt(c[2]*scale*(fast?0.8:3))))) : 0;
          const path=c ? circle(count) : loop.p;
          const low=[], high=[];
          let area=0;
          for (let k=0, j=path.length-1; k<path.length; j=k++) {
            const p=path[k], a=c ? c[0]+c[2]*p[0] : p[0], b=c ? c[1]+c[2]*p[1] : p[1];
            const pt=add(add(bottom,U,a*scale),V,b*scale);
            low.push(pt);
            high.push(add(pt,N,len));
            area+=path[j][0]*p[1]-path[j][1]*p[0];
          }
          if (Math.abs(N[2])>1e-10) {
            const cap=light(N[0],-N[1],N[2]), code=N[2]>0 ? rank : -rank;
            polygon(rows,hits,high,code,cap);
            polygon(rows,hits,low,-code,cap);
          }
          const side=(a,b) => [a*U[0]+b*V[0],-a*U[1]-b*V[1],a*U[2]+b*V[2]];
          for (let k=0,j=path.length-1; k<path.length; j=k++) {
            const dx=path[k][0]-path[j][0], dy=path[k][1]-path[j][1], d=Math.hypot(dx,dy);
            if (d<1e-10) continue;
            const f=Math.sign(area)/d, normal=side(dy*f,-dx*f);
            if (Math.abs(normal[2])<1e-10) continue;
            if (c) {
              low[j][3]=high[j][3]=light(...side(...path[j]));
              low[k][3]=high[k][3]=light(...side(...path[k]));
            }
            polygon(rows,hits,[low[j],low[k],high[k],high[j]],normal[2]>0?rank:-rank,c ? 0 : light(...normal));
          }
        }
      }
    }

    // Отсортированные по глубине события нужны только для одной строки.
    // Пересекающиеся петли одной операции объединяются счётчиком, а не XOR.
    function lineBuffer(w) {
      let capacity=0, depth, shade, code, next;
      const head=new Int32Array(w);
      return function draw(row,y,ops,zbuf,pixels,rgb,plane,bounds,owners,instance,sectionColor) {
        const [left,right]=bounds;
        let size=1;
        for (let j=0; j<row.length; j+=7) {
          size+=Math.max(0,Math.min(right,first(row[j+1]))-Math.max(left,first(row[j])));
        }
        if (size<=1) return;
        if (size>capacity) {
          capacity=Math.max(size,2*capacity,w*8);
          depth=new Float64Array(capacity);
          shade=new Float32Array(capacity);
          code=new Int32Array(capacity);
          next=new Int32Array(capacity);
        }
        head.fill(0);
        let last=0, lo=w, hi=0;
        for (let j=0;j<row.length;j+=7) {
          const x0=Math.max(left,first(row[j])), x1=Math.min(right,first(row[j+1]));
          const dz=row[j+3], dl=row[j+5];
          lo=Math.min(lo,x0); hi=Math.max(hi,x1);
          for (let x=x0;x<x1;x++) {
            const t=x+0.5-row[j], z=row[j+2]+t*dz;
            if (z<=zbuf[y*w+x]) continue;
            const i=++last;
            depth[i]=z; shade[i]=row[j+4]+t*dl; code[i]=row[j+6];
            let prev=0, ptr=head[x];
            while (ptr && depth[ptr]>z) { prev=ptr; ptr=next[ptr]; }
            next[i]=ptr;
            if (prev) next[prev]=i; else head[x]=i;
          }
        }
        const active=new Int32Array(ops.length+1);
        for (let x=lo; x<hi; x++) {
          const idx=y*w+x;
          let event=head[x];
          if (!event || depth[event]<=zbuf[idx]) continue;
          let cut=Infinity;
          if (plane) {
            const v=plane.limit-plane.u*(x+0.5)-plane.v*(y+0.5);
            if (Math.abs(plane.d)<1e-9) {
              if (v<0) continue;
            } else cut=v/plane.d;
          }
          // Правило M3D.inOps: материал определяет последняя активная
          // операция. Сразу за передней секущей плоскостью виден срез.
          active.fill(0);
          let top=0;
          while (event) {
            let z=depth[event];
            if (z<=zbuf[idx]) break;
            const e=code[event], rank=Math.abs(e);
            if (e>0) {
              active[rank]++;
              if (rank>top) top=rank;
            } else {
              active[rank]--;
              while (top && !active[top]) top--;
            }
            const following=next[event];
            if (top && !ops[top-1].cut && (!following || z>depth[following]+1e-7)) {
              let color=rgb, l=shade[event];
              if (plane && plane.d>1e-9 && z>cut) {
                if (following && depth[following]>=cut-1e-7) { event=following; continue; }
                z=cut;
                color=sectionColor; l=1;
              } else if (plane && plane.d< -1e-9 && z<cut) break;
              if (z>zbuf[idx]) {
                zbuf[idx]=z;
                if (owners) {
                  // Знак отличает материал в плоскости от видимой грани за ней.
                  owners[idx]=color===rgb ? instance : -instance;
                  break;
                }
                pixels[idx*4]=color[0]*l; pixels[idx*4+1]=color[1]*l;
                pixels[idx*4+2]=color[2]*l; pixels[idx*4+3]=255;
              }
              break;
            }
            event=following;
          }
        }
      };
    }

    function finish(z,w,h,pixels) {
      // Локальное затенение на стыках. Сравнение симметричных пар
      // сохраняет равномерную яркость на плоских наклонных гранях.
      const r=Math.max(2,Math.round(Math.min(w,h)*0.012));
      const offsets=[1,w,w+1,w-1,r,w*r,(w+1)*r,(w-1)*r];
      for (let y=1;y<h-1;y++) for (let x=1;x<w-1;x++) {
        const i=y*w+x, d=z[i];
        if (!Number.isFinite(d)) continue;
        let ao=0,edge=0;
        const count=(x>=r && x<w-r && y>=r && y<h-r)?8:4;
        for (let j=0;j<count;j++) {
          const s=offsets[j], a=z[i-s]-d, b=z[i+s]-d;
          if (j<4 && (Math.abs(a)>4 || Math.abs(b)>4) && Math.abs(a+b)>2) edge++;
          if (a+b>1) ao+=Math.min(1,(a+b)/(j<4?5:3*r));
        }
        const shade=1.05-0.10*y/h-Math.min(0.52,ao*0.047+edge*0.062);
        pixels[i*4]*=shade; pixels[i*4+1]*=shade; pixels[i*4+2]*=shade;
      }
    }

    let scene;
    return function render({model,w,h,yaw=0,pitch=0,zoom=1,cut,fast,projection}) {
      if (model) scene=model;
      const {items,upZ}=scene;
      const co=Math.cos(yaw), si=Math.sin(yaw), cp=Math.cos(pitch), sp=Math.sin(pitch);
      const orient=([x,y,z])=>upZ ? [x,-z,y] : [x,y,z];
      const ex=projection?.U || orient([co,0,-si]), ey=projection?.V || orient([si*sp,-cp,co*sp]);
      const ez=projection ? cross(ex,ey) : orient([si*cp,sp,co*cp]);
      const project=v=>[dot(v,ex),dot(v,ey),dot(v,ez)];
      let left=Infinity, right=-Infinity, low=Infinity, high=-Infinity;
      const parts=items.map((item,index)=>{
        const {box:b,axes:a,pos}=item, x=a.slice(0,3), y=a.slice(3,6);
        const basis=[x,y,cross(x,y)].map(project), o=project(pos);
        let x1=Infinity,x2=-Infinity,y1=Infinity,y2=-Infinity,near=-Infinity,far=Infinity;
        for (const i of [0,3]) for (const j of [1,4]) for (const k of [2,5]) {
          const p=add(add(add(o,basis[0],b[i]),basis[1],b[j]),basis[2],b[k]);
          x1=Math.min(x1,p[0]); x2=Math.max(x2,p[0]); y1=Math.min(y1,p[1]); y2=Math.max(y2,p[1]);
          near=Math.max(near,p[2]);
          far=Math.min(far,p[2]);
        }
        left=Math.min(left,x1); right=Math.max(right,x2); low=Math.min(low,y1); high=Math.max(high,y2);
        return {...item,basis,o,x1,x2,y1,y2,near,far,instance:index+1};
      });
      if (projection) {
        const [pixels_,side_]=projection.high ? [12000000,7000] : [6000000,5000];
        const step=Math.max(projection.step,Math.sqrt((right-left)*(high-low)/pixels_), (right-left)/side_, (high-low)/side_);
        w=Math.ceil((right-left)/step)+8;
        h=Math.ceil((high-low)/step)+8;
      }
      const scale=projection ? Math.min((w-8)/(right-left || 1),(h-8)/(high-low || 1))
        : zoom*0.91*Math.min(w/(right-left || 1),h/(high-low || 1));
      const ox=w/2-(left+right)*scale/2, oy=h/2-(low+high)*scale/2;
      // Для обратного разреза оставляем координаты >= at. Меняем знак
      // всей плоскости, чтобы её положение в модели не сдвигалось.
      const side=cut?.side===-1 ? -1 : 1;
      const plane=cut && {limit:side*(cut.at*scale+ox*ex[cut.axis]+oy*ey[cut.axis]),
        u:side*ex[cut.axis],v:side*ey[cut.axis],d:side*ez[cut.axis]};
      const zbuf=new Float32Array(w*h).fill(-Infinity);
      const pixels=projection ? null : new Uint8ClampedArray(w*h*4);
      const owners=projection ? new Int32Array(w*h) : null;
      const rows=Array.from({length:h},()=>[]), hits=Array.from({length:h},()=>[]);
      const draw=lineBuffer(w);
      for (const {o,basis,ops,rgb,x1,x2,y1,y2,near,far,instance,whole,sectionColor} of parts) {
        // Глубина на чертеже измеряется вдоль U × V, т.е. со знаком стороны.
        if (projection && plane?.d===1 && far>=side*cut.at) continue;
        // Отсекаем невидимые элементы сборки и выходящие за габариты
        // детали части сквозных вырезов. Габариты каталога округлены.
        const pad=2+scale*0.2;
        const left=Math.max(0,Math.floor(ox+x1*scale-pad)), right=Math.min(w,Math.ceil(ox+x2*scale+pad));
        const top=Math.max(0,Math.floor(oy+y1*scale-pad)), bottom=Math.min(h,Math.ceil(oy+y2*scale+pad));
        let visible=false;
        for (let y=top; !visible && y<bottom; y++) for (let x=left; x<right; x++) {
          if (zbuf[y*w+x]<near*scale+pad) { visible=true; break; }
        }
        if (!visible) continue;
        surfaces(rows,hits,ops,[o[0]*scale+ox,o[1]*scale+oy,o[2]*scale],basis,scale,fast);
        const bounds=[left,right];
        for (let y=0;y<h;y++) if (rows[y].length) {
          if (y>=top && y<bottom) draw(rows[y],y,ops,zbuf,pixels,rgb,projection && whole ? null : plane,bounds,owners,instance,sectionColor);
          rows[y].length=0;
        }
      }
      if (projection) {
        for (let i=0;i<zbuf.length;i++) zbuf[i]/=scale;
        return {depth:zbuf,owners,w,h,x0:-ox/scale,y0:-oy/scale,step:1/scale};
      }
      if (!fast) finish(zbuf,w,h,pixels);
      return {pixels,w,h};
    };
  }

  function color(p) {
    if (/^#[0-9a-f]{6}$/i.test(p.color||'')) return p.color.slice(1).match(/../g).map(s=>parseInt(s,16));
    if (p.id==='korpus') return [100,145,165];
    if (p.id==='kryshka_korpusa') return [117,161,178];
    if (p.kind==='cover') return [133,155,169];
    if (p.kind==='shaft') return [183,196,205];
    if (p.kind==='wormwheel' || p.kind==='bevel') return [194,159,100];
    if (p.kind==='wheel'||p.kind==='sprocket') return [150,173,191];
    if (p.kind==='washer'||p.kind==='bearing') return [102,121,139];
    return [166,181,194];
  }

  function mount(canvas,model) {
    const context=canvas.getContext('2d');
    const parts=new Map(model.parts.map(p=>[p.file,p]));
    const memo=new WeakMap();
    const vertical=model.task===1 || model.parts.some(p=>p.id==='val_shesternya');
    function instance(part,pos,axes) {
      if (!part) return null;
      if (!memo.has(part)) {
        const ops=root.MODEL_GEOMETRY?.operations(part) || root.MODEL_VIEW.operations(part);
        const box=root.MODEL_GEOMETRY?.box(part) || root.KOMPAS.partBox(part);
        // Различаем материалы в плоскости сечения двигателя. Для проекций
        // признаком среза остаётся отличие от ссылки rgb.
        const rgb=color(part);
        const sectionColor=part.id.startsWith('drive_air_') ? rgb.map(c=>Math.round(c*.8+51)) : [230,116,44];
        memo.set(part,ops?.length && box ? {box,ops,rgb,sectionColor} : null);
      }
      const shape=memo.get(part);
      return shape && {...shape,pos,axes};
    }
    const identity=[1,0,0,0,1,0];
    let scene, cut=null, yaw=0, pitch=0, zoom=1, pointer=null;
    let worker, local, timer, tick, workerURL, busy=false, dirty=false, fast=false, revision=0, sent=false, stopped=false;
    let lastSize='';
    function releaseURL() {
      if (workerURL) URL.revokeObjectURL(workerURL);
      workerURL=null;
    }
    const abort=new AbortController();
    const on=(name,fn)=>canvas.addEventListener(name,fn,{signal:abort.signal,passive:false});
    function show({pixels,w,h,id}) {
      releaseURL();
      busy=false;
      if (stopped) return;
      if (id===revision) {
        if (canvas.width!==w) canvas.width=w;
        if (canvas.height!==h) canvas.height=h;
        context.putImageData(new ImageData(pixels,w,h),0,0);
      }
      if (dirty) request();
    }
    function fallback() {
      releaseURL();
      if (stopped) return;
      worker?.terminate();
      worker=null;
      busy=false;
      sent=false;
      local=renderer();
      request();
    }
    try {
      const code='const render=('+renderer.toString()+')(); self.onmessage=e=>{const frame=render(e.data);'+
        'self.postMessage({...frame,id:e.data.id},[frame.pixels.buffer]);};';
      workerURL=URL.createObjectURL(new Blob([code],{type:'text/javascript'}));
      worker=new Worker(workerURL);
      worker.onmessage=e=>show(e.data);
      worker.onerror=fallback;
    } catch { releaseURL(); local=renderer(); }
    function request() {
      dirty=true;
      if (tick || busy || stopped || !scene) return;
      tick=requestAnimationFrame(()=>{
        tick=0;
        if (stopped) return;
        const width=canvas.clientWidth, height=canvas.clientHeight;
        if (!width || !height) return;
        lastSize=width+'x'+height;
        // Отдельный бюджет для движения и чистового кадра, включая HiDPI.
        const budget=fast ? (cut ? 640000 : 320000) : (cut ? 5000000 : 3000000);
        const factor=Math.min(fast ? 1 : Math.max(2,window.devicePixelRatio || 1),
          Math.sqrt(budget/(width*height)));
        const w=Math.max(1,Math.round(width*factor)), h=Math.max(1,Math.round(height*factor));
        const msg={model:sent ? null : scene,w,h,yaw,pitch,zoom,cut,fast,id:revision};
        busy=true;
        dirty=false;
        sent=true;
        if (worker) worker.postMessage(msg);
        else show({...local(msg),id:revision});
      });
    }
    function update() {
      fast=true;
      request();
      clearTimeout(timer);
      timer=setTimeout(()=>{ fast=false; request(); },140);
    }
    function faceCut() {
      if (!cut) return;
      const {axis,side}=cut;
      if (axis===(scene.upZ ? 2 : 1)) {
        pitch=side*Math.max(0.42,Math.abs(pitch));
        return;
      }
      // После просмотра с торца вернём видимый наклон к секущей плоскости.
      if (Math.cos(pitch)<0.45) pitch=Math.sign(pitch)*0.66;
      if (axis===0) {
        if (side*Math.sin(yaw)<0) yaw=-yaw;
        if (side*Math.sin(yaw)<0.32) yaw=side*0.76;
      } else {
        const facing=scene.upZ ? -side : side;
        if (facing*Math.cos(yaw)<0) yaw=Math.PI-yaw;
        if (facing*Math.cos(yaw)<0.32) yaw=facing<0 ? 2.45 : 0.61;
      }
    }
    function reset() {
      yaw=scene.yaw;
      pitch=scene.pitch;
      zoom=1;
      faceCut();
      update();
    }
    function select(part,assembly) {
      const items=part ? [instance(part,[0,0,0],identity)] :
        (assembly?.items || model.asm?.items || []).map(it=>instance(parts.get(it.file),it.pos,it.axes));
      const underside=!part && vertical;
      const wheel=part && ['bevel','wheel','sprocket','wormwheel','bearing','cover','washer','nut'].includes(part.kind);
      scene={items:items.filter(Boolean),upZ:!vertical && (!part || part.kind==='ops'),
        yaw:underside ? Math.PI-0.60 : wheel ? 1.02 : 0.60, pitch:underside ? -0.37 : 0.42};
      revision++;
      sent=false;
      cut=null;
      reset();
    }
    function drive(motor,assembly) {
      // В privod.a3d уже входят и редуктор с подъёмом до оси двигателя,
      // и оборудование. Берём обе группы в единой экспортной системе Y вверх.
      const m=model.exported;
      if (!m?.drive?.items?.length || !m.parts?.length) return false;
      const files=new Map(m.parts.map(p=>[p.file,p]));
      const items=(motor?.items || assembly?.items || m.drive.items).map(it=>instance(files.get(it.file),it.pos,it.axes));
      if (items.some(it=>!it)) return false;
      scene=motor ? {items,motor:true,upZ:false,yaw:0.31,pitch:0.22} : {items,upZ:false,yaw:m.task===3 ? Math.PI-0.52 : 0.48,
        pitch:m.task===1 ? -0.15 : m.task===3 ? 0.25 : 0.58};
      revision++;
      sent=false;
      cut=null;
      reset();
      return true;
    }
    function plane(choice) {
      const side=choice?.side===-1 ? -1 : 1;
      if (scene.motor && choice && choice.axis!==cut?.axis) {
        yaw=choice.axis===0 ? 1.24 : scene.yaw;
        pitch=scene.pitch;
      }
      if (cut && cut.side!==side) revision++;
      cut=choice && [0,1,2].includes(choice.axis) && Number.isFinite(choice.at) ?
        {axis:choice.axis,at:choice.at,side} : null;
      faceCut();
      update();
    }
    canvas.style.touchAction='none';
    on('pointerdown',e=>{
      if (e.button!==0) return;
      canvas.setPointerCapture(e.pointerId);
      pointer={id:e.pointerId,x:e.clientX,y:e.clientY};
    });
    on('pointermove',e=>{
      if (pointer?.id!==e.pointerId) return;
      yaw-=(e.clientX-pointer.x)*0.009;
      pitch=Math.max(-1.56,Math.min(1.56,pitch+(e.clientY-pointer.y)*0.009));
      pointer.x=e.clientX;
      pointer.y=e.clientY;
      update();
    });
    on('lostpointercapture',e=>{ if (pointer?.id===e.pointerId) pointer=null; });
    on('wheel',e=>{
      e.preventDefault();
      const delta=e.deltaY*(e.deltaMode===1 ? 16 : e.deltaMode===2 ? 300 : 1);
      zoom=Math.min(8,Math.max(0.35,zoom*Math.exp(-delta*0.0015)));
      update();
    });
    on('dblclick',reset);
    const observer=new ResizeObserver(()=>{
      if (lastSize!==canvas.clientWidth+'x'+canvas.clientHeight) update();
    });
    observer.observe(canvas);
    function destroy() {
      stopped=true;
      clearTimeout(timer);
      cancelAnimationFrame(tick);
      observer.disconnect();
      abort.abort();
      worker?.terminate();
      releaseURL();
    }
    select(null);
    return {select,drive,plane,destroy};
  }
  function project(items,U,V,step,cut,high) {
    return renderer()({model:{items},projection:{U,V,step,high},cut});
  }
  root.MODEL_RENDER={mount,project};
})(typeof window !== 'undefined' ? window : globalThis);
