'use strict';

// Фотография задания 3, с. 7. Проверяем не только наличие файлов, но
// и соответствие фактических осей сборки осевой линии цепи на листе.
module.exports = function checkTurner(ctx, R, P, T, F, sheets, exported, fail) {
  const close=(x,y)=>Math.abs(x-y)<0.001;
  const g=R.clamp,ch=R.chn;
  const eq=(ok,msg)=>{if(!ok)fail('Кантователь: '+msg);};
  const page=id=>sheets.find(d=>d.id===id);
  const items=id=>exported.drive.items.filter(it=>it.file===id+'.m3d');
  const part=id=>exported.parts.find(p=>p.id===id);
  const at=id=>items(id)[0];
  const strict=!process.argv[3];
  if(strict){
    const i=P.v-1;
    eq(P.Pout===[3.5,2.5,2,3,3.8,4,5,4.5,4.2,4.8][i] &&
      P.nout===[20,30,40,45,35,25,22,32,42,27][i],'исходные данные');
    eq(P.L===6 && P.Kg===0.7 && P.Kc===0.3 &&
      JSON.stringify(P.load)==='[[1,0.2],[0.8,0.3],[0.55,0.5]]','ресурс и график нагрузки');
    eq(P.O.chainAngle===0 && Math.abs(R.nOut/P.nout-1)<=0.05,'угол цепи и частота зажима');
    eq(R.ch1.ok && R.ch2.ok && R.BR1.ok && R.BR2.ok && R.keys.every(k=>k.ok),'проверки редуктора');
    const order=['Электродвигатель','Муфта','Редуктор','Цепь ','Ведущий зажим'];
    const spec=exported.specs.find(s=>s.file==='spec_privod.cdw').sections.flatMap(s=>s.items);
    for(const d of sheets.filter(d=>/^(obshiy_vid|eskiz_vo)/.test(d.id))){
      const xs=order.map(name=>{
        const pos=spec.find(q=>q.name.startsWith(name))?.pos;
        return d.sh.p.find(q=>q.t==='D' && q.k==='P' && q.ns.includes(pos))?.a[0];
      });
      eq(xs.every((x,j)=>Number.isFinite(x) && (!j || x>xs[j-1])),d.id+' — порядок узлов');
    }
    const views=page('obshiy_vid').sh.cutViews;
    eq(views.length===2 && [1,2].every(v=>views.some(q=>q.u===0 && q.ku<0 && q.v===v && q.kv>0)),
      'ориентация двух проекций');
    for(const [id,segments] of [['val_cherv',R.shafts.I],['val_kolesa',R.shafts.II]]) {
      const actual=part(id).geom.segs;
      eq(segments.length===actual.length && segments.every((s,i)=>close(s.d,actual[i].d) && close(s.l,actual[i].l)),
        id+' — длины и диаметры ступеней до округления');
    }
    const front=views.find(v=>v.v===1);
    const pins=items('drive_out_pin'), rollers=items('drive_out_roller');
    eq(pins.length===ch.Lp && rollers.length===ch.Lp && pins.every((pin,i)=>
      pin.pos.every((v,j)=>close(v,rollers[i].pos[j]))),'число звеньев и совмещение роликов с пальцами');
    if (front) {
      // Сверяем общий вид с координатами сборки, не вызывая повторно расчёт цепи.
      const holes=page('obshiy_vid').sh.p.filter(q=>q.t==='C' && Math.abs(q.a[2]-Math.abs(front.ku)*ch.chain.d/2)<0.01);
      eq(pins.every(({pos})=>holes.some(({a})=>Math.hypot(a[0]-front.x-pos[0]*front.ku,
        a[1]-front.y-pos[1]*front.kv)<0.01)), 'центры шарниров на общем виде и в сборке');
    }
    const parameter=(id,label)=>exported.drawings.find(d=>d.part===id)?.table.find(row=>row[1]===label)?.[2];
    const nf=ctx.DRWCORE.fmtNum;
    eq(parameter('koleso_cherv','aw')===nf(R.g.aw,3),'межосевое расстояние червячной пары');
    for(const [id,z,dd,De] of [['zvezdochka',ch.z1,ch.dd1,ch.De1],['zvezdochka_vedomaya',ch.z2,ch.dd2,ch.De2]]){
      const geom=part(id).geom;
      eq(geom.z===z && close(geom.dd,dd) && close(geom.De,De) && close(geom.b,0.93*ch.chain.Bvn-0.15),
        id+' — геометрия венца по расчёту');
      eq(parameter(id,'t')===nf(ch.t,3) && parameter(id,'d1')===nf(ch.chain.d1,2) && parameter(id,'dд')===nf(dd,3),
        id+' — точность шага, диаметра ролика и делительного диаметра');
    }
    eq(part('koleso_cherv').material.includes(R.mt.mat.name),'материал червячного венца');
    for(const [id,n] of [['zazhim_sb',8],['mufta',6]]){
      const d=page(id), file=ctx.DRIVE_GUIDE.specFile(d);
      const spec=exported.specs.find(s=>s.file===file);
      const nodes=ctx.DRIVE_GUIDE.parts(d,spec,R);
      eq(nodes.length===n && nodes.every(p=>p.lines.length && d.sh.p.some(q=>q.k==='P' && q.ns.includes(p.pos))),
        id+' — позиции и подсветка узлов');
    }
    eq(ctx.KOMPAS.sheetData(page('zazhim_sb')).spec==='spec_zazhim.spw','связь чертежа зажима со спецификацией');
    const clampSpec=exported.specs.find(s=>s.file==='spec_zazhim.cdw');
    for(const id of ['val_zazhima','zvezdochka_vedomaya']){
      const d=page(id), row=clampSpec.sections.flatMap(s=>s.items).find(q=>q.code===d.code);
      eq(row?.fmt===d.fmt.replace('A','А') && row.name===part(id).name,id+' — обозначение, формат и наименование');
    }
    eq(g.key.ok && 1000*g.T/ctx.MECH.Wnet(g.d,g.key).Wp<=P.O.tauIII,'кручение и смятие шпонок вала III');
    eq(g.sleeveL*2<g.supportL && g.supportL+g.hubL<g.bar && g.key.l<g.hubL,'зазоры опор и длина шпонки');
    eq(g.T>=R.K.TIII && g.T>=9550*P.Pout/R.nOut,'расчётный момент вала III');
  }
  for(const [id,n] of Object.entries({val_zazhima:1,zvezdochka_vedomaya:1,drive_out_bracket:1,
    drive_out_clamp_key:2,drive_out_sleeve:2,drive_out_crossarm:1,drive_out_jaw:2,drive_out_jaw_bolt:4,
    drive_out_mount_bolt:4,drive_out_mount_nut:4,drive_out_mount_washer:8})){
    eq(items(id).length===(T.koff?.['p:'+id]?0:n),'комплектность '+id);
  }
  if(!strict)return;
  const star=at('zvezdochka_vedomaya'),leading=at('zvezdochka'),shaft=at('val_zazhima');
  const [x,y,z]=star.pos;
  eq(close(leading.pos[0]-x,ch.a) && close(leading.pos[1],y) && close(leading.pos[2],z),
    'межосевое расстояние и плоскость цепи');
  const gear=part('zvezdochka_vedomaya').geom;
  eq(gear.z===ch.z2 && close(gear.dd,ch.dd2) && gear.dbore===g.d && gear.lst===g.hubL,'ведомая звёздочка');
  const segs=part('val_zazhima').geom.segs;
  eq(segs.length===3 && segs[1].d===g.D && segs[1].l===g.bar-g.hubL &&
    [segs[0],segs[2]].every(s=>s.d===g.d && s.l===g.hubL && s.key.l===g.key.l),'профиль вала III');
  eq(shaft.axes[2]===1 && shaft.axes[4]===1 && close(shaft.pos[2]+g.hubL/2,z),'посадка звёздочки на вал');
  eq(close(at('drive_out_crossarm').pos[2],z+g.bar),'траверса на противоположном конце вала');
  for(const id of ['val_zazhima','drive_out_bracket','drive_out_crossarm','drive_out_sleeve','drive_out_clamp_key']){
    eq(items(id).every(it=>close(it.pos[0],x) && close(it.pos[1],y)),id+' — соосность');
  }
  const pad=F.padC;
  for(const {fx,fy} of F.clampHoles){
    eq(Math.min(fx-pad.x1,pad.x2-fx,fy-pad.y1,pad.y2-fy)>=20,'доступ к гайкам стойки');
    eq(close(Math.abs(fx-x),g.hx) && close(Math.abs(fy+z+g.center),g.hy),'расположение отверстий в стойке');
    eq(items('drive_out_mount_bolt').some(it=>close(it.pos[0],fx) && close(it.pos[2],-fy)),'болты и отверстия рамы');
  }
};
