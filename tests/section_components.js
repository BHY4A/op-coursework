// node tests/section_components.js [номер по списку ...]
'use strict';
const assert=require('node:assert/strict');
const {load}=require('./load');
const {params}=require('./cases');
const ctx=load(), K=ctx.KOMPAS, cuts=ctx.MODEL_CUTS;
const numbers=process.argv.slice(2).map(Number);
if (!numbers.length) for (let n=1;n<=30;n++) numbers.push(n);
const files=items=>Array.from(items,i=>i.file).sort();
let total=0;
for (const no of numbers) {
  const P=params(ctx.TASKS_CALC,no), R=ctx.TASKS_CALC['task'+P.task](P);
  const model=K.sectionModel(R,P,{}), all=cuts.assemblies(model);
  const drive=all.find(p=>p.id==='@drive'), asm=all.find(p=>p.id==='@assembly');
  for (const part of [drive,asm]) {
    const {rows,groups}=cuts.components(part);
    assert.equal(new Set(rows.map(r=>r.id)).size,part.items.length);
    assert.equal(groups.reduce((n,g)=>n+g.rows.length,0),rows.length);
    assert.equal(cuts.selected(part,{}),part);
    assert.equal(cuts.selected(part,{components:rows.map(r=>r.id)}),part);
    assert.equal(cuts.selected(part,{components:[]}),null);
    assert.equal(cuts.selected(part,{components:[rows[0].id,'missing']}),null);
    for (const g of groups) {
      const subset=cuts.selected(part,{components:g.rows.map(r=>r.id)});
      assert.deepEqual(files(subset.items),files(g.rows.map(r=>r.item)));
      assert.ok(subset.bounds.every(Number.isFinite));
      assert.ok(subset.bounds.every((v,i)=>i<3?v>=part.bounds[i]:v<=part.bounds[i]));
    }
    // Вхождения одного файла различаются. Отключение других деталей
    // не должно подменить выбранный экземпляр его соседом.
    const second=rows.find(r=>r.index===2);
    const choice=JSON.parse(JSON.stringify({components:[second.id]}));
    const single=cuts.selected(part,choice);
    assert.equal(single.items.length,1);
    assert.equal(single.items[0],second.item);
    assert.equal(cuts.selected(part,choice),single);
    total+=rows.length;
  }
  const driveGroup=key=>cuts.components(drive).groups.find(g=>g.key===key).rows;
  const reducer=driveGroup('reducer'), motor=driveGroup('motor');
  assert.deepEqual(files(reducer.map(r=>r.item)),files(model.exported.asm.items));
  assert.deepEqual(files(asm.items),files(model.exported.asm.items));
  assert.deepEqual(files(motor.map(r=>r.item)),files(all.find(p=>p.id==='@motor').items));
  assert.ok(driveGroup('frame').some(r=>r.item.file==='drive_air_mount_bolt.m3d'));
  if (![4,19,24].includes(no) && numbers.length>3) continue;

  // Две выборки одной сборки плюс отдельный разрез редуктора. В файле
  // КОМПАС составы должны быть независимыми даже после повторного чтения.
  const shaft=motor.find(r=>r.item.file==='drive_air_shaft.m3d').item;
  const axis=Math.abs(shaft.axes[2])<0.5 ? 2 : 0;
  const main={uid:1,view:-1,axis,at:shaft.pos[axis],format:'A3',components:motor.map(r=>r.id)};
  function one(part,row,uid) {
    const components=[row.id], b=cuts.selected(part,{components}).bounds;
    return {uid,components,format:'A3',axis:0,at:(b[0]+b[3])/2,view:-1};
  }
  const screw=driveGroup('frame').find(r=>r.index===2 && r.item.file==='drive_air_mount_bolt.m3d');
  const other=one(drive,screw,2);
  const housing=cuts.components(asm).rows.find(r=>r.item.file==='kryshka_lyuka.m3d');
  const cover=one(asm,housing,1);
  const T={modelCuts:{[P.task+'-'+P.v]:{'@drive':[main,other],'@assembly':[cover]}}};
  const result=K.data(R,P,JSON.parse(JSON.stringify(T)));
  assert.equal(result.sectionAssemblies?.length,3,JSON.stringify(K.sheets(R,P,T).cutErrors));
  for (const [part,q] of [[drive,main],[drive,other],[asm,cover]]) {
    const selected=cuts.selected(part,q);
    const d=result.sheets.find(d=>d.file===cuts.albumId(part,q)+'.cdw');
    assert.ok(d?.model3d?.source);
    const sub=result.sectionAssemblies.find(a=>a.file===d.model3d.source);
    assert.deepEqual(files(sub.items),files(selected.items));
    assert.deepEqual(Array.from(sub.bbox),Array.from(selected.bounds));
    const exportedBox=K.asmBox({parts:result.parts,asm:sub});
    assert.ok(exportedBox.every((v,i)=>Math.abs(v-selected.bounds[i])<=0.100001),'Положение при экспорте '+sub.file);
  }
}
console.log('Вариантов',numbers.length,'вхождений в сборки',total);
