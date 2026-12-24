/* Полная сборка привода. Размеры берутся из той же компоновки, что и у листа ВО.
 * Детали рамы и оборудования заданы в координатах fx, fy, fz (вверх).
 * Переход в систему КОМПАС меняет размещение, а не размеры деталей. */
(function (root) {
  'use strict';
  const unit = [1,0,0,0,1,0];
  const round = x => Math.round(x * 1e6) / 1e6;
  const rectangle = (x1,y1,x2,y2) => ({ p:[[x1,y1],[x1,y2],[x2,y2],[x2,y1]] });
  const plank = (name,a,b,x1,y1,x2,y2) =>
    ({ n:name, base:'XOY', a, b, loops:[rectangle(x1,y1,x2,y2)] });
  function drill(ops, holes, d, z, t) {
    if (holes.length) ops.push({ n:'Отверстия ⌀' + d, cut:true, base:'XOY', a:z - 1, b:z + t + 1,
      loops:holes.map(h => ({ c:[h.fx,h.fy,d/2] })) });
  }
  function frame(L, add) {
    const { F } = L, { fx0, fx1, Wf, hc, bc, tc, sc, yL, yR } = F;
    const steel = '#506574', pad = '#788a94', half = bc/2;
    if (F.plate) {
      const o = [plank('Опорная плита',-hc,0,fx0,-Wf/2,fx1,Wf/2)];
      drill(o,[F.bore],F.bore.d,-hc,hc);
      drill(o,F.floor,F.dF,-hc,hc);
      drill(o,F.redHoles,F.dRed,-hc,hc);
      drill(o,F.motHoles,F.dMot,-hc,hc);
      add('frame_plate','Опорная плита',o,undefined,undefined,steel);
    } else {
      function channel(base, a, b, c, z, dir) {
        const w=c + half*dir, i=w-dir*sc, e=c-half*dir, t=z+hc;
        return [{ n:'Швеллер №' + F.no, base,a,b,loops:[{p:[
          [w,z],[w,t],[e,t],[e,t-tc],[i,t-tc],[i,z+tc],[e,z+tc],[e,z]
        ]}] }];
      }
      for(const [j,y] of [yL,yR].entries()){
        const o=channel('YOZ',fx0,fx1,y,-hc,j ? -1 : 1);
        drill(o,F.floor.filter(q=>q.fy===y),F.dF,-hc,tc);
        add('frame_rail_'+j,'Продольный швеллер',o,undefined,undefined,steel);
      }
      F.cross.forEach((q,j)=>{
        const z=q.top ? 0 : -hc, ext=q.top ? half : -half;
        const o=channel('XOZ',yL-ext,yR+ext,q.x,z,j===0 ? -1 : 1);
        add('frame_cross_'+j,'Поперечина',o,undefined,undefined,steel);
      });
    }
    const pads=(id,label,pads,holes,d)=>pads.forEach((p,j)=>{
      const bottom=p.z0 || 0;
      const o=[plank(label,bottom,bottom+p.t,p.x1,p.y1,p.x2,p.y2)];
      drill(o,holes.filter(h=>h.fx>p.x1 && h.fx<p.x2 && h.fy>p.y1 && h.fy<p.y2),d,bottom,p.t);
      add(id+j,label,o,undefined,undefined,pad);
    });
    pads('frame_red_','Подкладка редуктора',F.padsR,F.redHoles,F.dRed);
    pads('frame_motor_','Подкладка двигателя',F.padsM,F.motHoles,F.dMot);
    if (F.footBolt) {
      const {d,s,k,m,washerD,tw,grip,L:len} = F.footBolt, top = grip - hc;
      const hex = Array.from({length:6}, (_,i) =>
        [s/Math.sqrt(3)*Math.cos(i*Math.PI/3), s/Math.sqrt(3)*Math.sin(i*Math.PI/3)]);
      const bolt = [
        {n:'Стержень',base:'XOY',a:-len,b:0,loops:[{c:[0,0,d/2]}]},
        {n:'Шестигранная головка',base:'XOY',a:0,b:k,loops:[{p:hex}]}
      ];
      const ring = (name, contour, h, hole) => [
        {n:name,base:'XOY',a:0,b:h,loops:[contour]},
        {n:'Отверстие',base:'XOY',cut:true,a:-1,b:h+1,loops:[{c:[0,0,hole/2]}]}
      ];
      const washer = ring('Шайба',{c:[0,0,washerD/2]},tw,d+1);
      const nut = ring('Гайка',{p:hex},m,d);
      for (const {fx,fy} of F.redHoles) {
        add('frame_screw',`Болт М${d}×${len}`,bolt,[fx,fy,top+tw],unit,'#aebac2');
        for (const z of [top,-hc-tw])
          add('frame_washer','Шайба '+d,washer,[fx,fy,z],unit,'#bdc9d0');
        add('frame_nut','Гайка М'+d,nut,[fx,fy,-hc-tw-m],unit,'#aebac2');
      }
      return;
    }
    const d = Math.min(F.dRed-3,F.R.H.d1 || 16), k = 0.65*d;
    const h = L.H3.lvl.zFoot - L.H3.feet.bottom;
    const nut = Array.from({length:6},(_,i)=>[0.89*d*Math.cos(i*Math.PI/3),0.89*d*Math.sin(i*Math.PI/3)]);
    const bolt = [
      {n:'Стержень',base:'XOY',a:-h-0.8*F.tr,b:0,loops:[{c:[0,0,d/2]}]},
      {n:'Шестигранная головка',base:'XOY',a:0,b:k,loops:[{p:nut}]}
    ];
    F.redHoles.forEach(q=>add('frame_screw','Крепление лапы редуктора',bolt,[q.fx,q.fy,F.tr+h],unit,'#aebac2'));
  }
  function turn(it, transform, lift = 0) {
    const a=it.axes || unit;
    return { ...it, pos:transform(it.pos).map((x,i)=>round(x+(i===1 ? lift : 0))),
      axes:[...transform(a.slice(0,3)),...transform(a.slice(3,6))].map(round) };
  }
  // Разворачиваем вертикальный редуктор вокруг Y, чтобы вал был слева.
  const faceLeft = ([x,y,z])=>[-x,y,-z];
  function build(R,P,T,reducer) {
    const L = root.DRWDRIVE.layout(R,P,T);
    const parts=[], equipment=[], seen=new Map();
    const transform=R.task===1 ? ([x,y,z])=>[-x,z,y] :
      R.task===6 ? ([x,y,z])=>[-y,z,-x] : ([x,y,z])=>[x,z,-y];
    const add=(id,name,ops,pos=[0,0,0],axes=unit,color)=>{
      if (!seen.has(id)) {
        if (!ops?.length) throw new Error('Нет геометрии ' + id);
        const part={id:'drive_'+id,file:'drive_'+id+'.m3d',kind:'ops',name,code:'',geom:{ops},
          material:'',color,drivePart:true};
        parts.push(part);
        seen.set(id,part);
      }
      equipment.push(turn({file:seen.get(id).file,pos,axes},transform));
    };
    frame(L,add);
    root.DRIVE_INPUT3D.build(R,L,add);
    root.DRIVE_OUTPUT3D.build(R,L,add);
    // В редукторе ось Y уже направлена вверх. Для привода 6 смотрим
    // вдоль выходного вала, как на виде с двумя звёздочками.
    const orient=R.task===6 ? ([x,y,z])=>[z,y,-x] : v=>v;
    const items=reducer.items.map(it=>turn(it,orient,L.zOff)).concat(equipment);
    return {parts,asm:{file:'privod.a3d',name:root.DATA.TASKS[P.task].title,
      code:reducer.code.replace(/01\.00\.00$/, '00.00.00'),items}};
  }
  root.DRIVE3D={build, left:it=>turn(it,faceLeft)};
})(window);
