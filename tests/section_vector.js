'use strict';
// node tests/section_vector.js
// Проверяем геометрию в миллиметрах, не эталонный снимок экрана.
const assert=require('node:assert/strict');

function check(ctx) {
  const V=ctx.SECTION_VECTOR;
  const X=[1,0,0], Y=[0,1,0], Z=[0,0,1];
  const cyl=(a,b,r,cut=false)=>({base:'YOZ',a,b,cut,loops:[{c:[0,0,r]}]});
  const body=(ops,pos=[0,0,0])=>({pos,axes:[...X,...Y],ops,box:[-20,-30,-30,20,30,30]});
  const ring=body([cyl(-12,12,17.8321),cyl(-13,13,6.4512,true)]);
  const close=(a,b)=>Math.abs(a-b)<1e-6;
  const q={axis:0,at:1.75};
  // Торцевой срез с отверстием — ровно две окружности и два кольца штриховки.
  for (const side of [-1,1]) {
    const d=V.project([ring],Y,[0,0,side],{...q,side});
    assert.equal(d.lines.length+d.thin.length,0);
    assert.equal(d.arcs.length,2);
    for (const r of [17.8321,6.4512]) assert.ok(d.arcs.some(a=>close(a[2],r)&&close(a[4]-a[3],360)));
    assert.equal(d.hatches[0].rings.length,2);
  }
  // Небольшой вырез сохраняется на фоне большой детали даже без увеличения.
  const metal=body([cyl(-1,1,500),{base:'YOZ',a:-2,b:2,cut:true,loops:[{c:[25.2,0.631,0.12]}]}]);
  metal.box=[-1,-500,-500,1,500,500];
  const fine=V.project([metal],Y,Z,{axis:0,at:0});
  assert.equal(fine.arcs.length,2);
  assert.ok(fine.arcs.some(a=>close(a[0],25.2)&&close(a[1],0.631)&&close(a[2],.12)));
  // Дальний контур не должен проступать сквозь сплошную переднюю грань.
  const front=V.project([ring,body([cyl(14,15,20)])],Y,Z);
  assert.equal(front.arcs.length,1);
  assert.equal(front.arcs[0][2],20);
  // Реальные границы двух деталей и разные направления смежной штриховки.
  const pair=V.project([ring,body([cyl(-12,12,6.4512)])],Y,Z,q);
  assert.equal(pair.arcs.length,2);
  assert.equal(pair.hatches.length,2);
  assert.equal(pair.hatches[0].ang,-pair.hatches[1].ang);
  // Смещённое продольное сечение цилиндра даёт хорду, а не сеточную лесенку.
  const chord=V.project([body([cyl(-9,9,10)])],X,Y,{axis:2,at:-6});
  assert.equal(chord.hatches[0].rings.length,1);
  assert.equal(chord.hatches[0].rings[0].length,4);
  for (const [x,y] of chord.hatches[0].rings[0]) assert.ok(close(Math.abs(y),8)&&close(Math.abs(x),9));
  // Образующие фаски остаются прямыми.
  const cone=cyl(0,10,9);
  cone.loops[0].radii=[9,4];
  const tapered=V.project([body([cone])],X,Y,{axis:2,at:0});
  assert.equal(tapered.hatches[0].rings[0].length,4);
  assert.equal(tapered.lines.length,4);
  const ball=V.project([{...body([]),ball:[0,0,0,5]}],X,Y);
  assert.equal(ball.arcs.length,1);
  assert.equal(ball.arcs[0][2],5);
  const keyed={kind:'shaft',geom:{segs:[{d:55,l:83,key:{b:16,l:70,t1:6}}]}};
  const ops=ctx.MODEL_GEOMETRY.drawingOperations(keyed);
  const edge=V.project([body(ops)],X,Y),lip=Math.sqrt(27.5**2-8**2);
  assert.ok(edge.lines.some(([a,b])=>close(a[0],14.5)&&close(b[0],68.5)&&
    close(a[1],lip)&&close(b[1],lip)),'Боковая проекция паза должна замыкать контур вала');
  const plan=V.project([body(ops)],X,[0,0,-1]);
  assert.ok(plan.arcs.some(a=>close(a[2],8)),'Закругления паза должны оставаться дугами');
}
module.exports=check;
if (require.main===module) check(require('./load').load());
