'use strict';
// node tests/section_placement.js
const assert = require('node:assert/strict');

function check(ctx) {
  const cuts=ctx.MODEL_CUTS;
  const part={id:'shaft',file:'shaft.m3d',name:'Вал',kind:'ops',
    geom:{ops:[{base:'YOZ',a:0,b:70,loops:[{c:[0,0,9]}]}]}};
  const base={axis:2,at:0,side:1,format:'A3',orient:'land'};
  const close=(actual,expected)=>assert.ok(Math.abs(actual-expected)<0.002,actual+' ≠ '+expected);
  const build=options=>{
    const q=cuts.build(part,{...base,...options});
    assert.ok(q.sheet,q.error);
    const s=q.sheet.sh, r=q.rect;
    assert.ok(r[0]>s.frame.x1 && r[1]>s.frame.y1 && r[2]<s.frame.x2 && r[3]<s.frame.y2);
    assert.equal(ctx.DRWLINT.lint(s).length,0);
    assert.ok(s.p.some(p=>p.t==='D' && p.k==='C'), 'Нет обозначения секущей плоскости');
    assert.ok(s.p.some(p=>p.t==='H' && p.rings.length && p.l.length));
    assert.ok(!s.p.some(p=>p.t==='A' || (p.t==='T' && p.s.includes('°'))), 'Возвращён знак поворота');
    return q;
  };
  for (const orient of ['land','port']) for (const layout of ['above','below','right','left']) {
    for (const turn of ['land','port','auto',0,90,180,270,31.25,-37.5]) {
      const q=build({turn,orient,layout}), r=q.rect, [l,b,x,y]=q.sheet.sh.cutViews[0].bounds;
      assert.equal(q.sheet.landscape,orient==='land');
      assert.ok({above:r[1]>y, below:r[3]<b, left:r[2]<l, right:r[0]>x}[layout]);
      if (turn==='land') assert.equal(q.turn,0);
      if (turn==='port') assert.equal(q.turn,90);
      if (typeof turn==='number') close(q.turn,(turn+360)%360);
      const a=q.turn*Math.PI/180, c=Math.abs(Math.cos(a)), s=Math.abs(Math.sin(a));
      const k=cuts.scales.find(([,label])=>label===q.scale)[0];
      close(r[2]-r[0], k*(70*c+18*s));
      close(r[3]-r[1]-13, k*(70*s+18*c));
    }
  }
  const q=build({turn:25}), moved=build({turn:25,offsetX:4.5,offsetY:-6.75});
  assert.equal(q.scale,moved.scale);
  moved.rect.forEach((v,i)=>close(v-q.rect[i],i%2 ? -6.75 : 4.5));
  assert.ok(cuts.build(part,{...base,offsetX:500}).error);
  assert.ok(cuts.build(part,{...base,offsetX:160}).error);
}
module.exports=check;
if (require.main===module) check(require('./load').load());
