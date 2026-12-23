'use strict';
const assert = require('node:assert/strict');
const ctx = require('./load').load(), C = ctx.TASKS_CALC, K = ctx.KOMPAS;
const place = ctx.DRAWINGS.placeViews;
let placements;
ctx.DRAWINGS.placeViews = (...args) => placements = place(...args);
let errors = 0;
const mask = new ctx.DRWDRIVE.Mask();
mask.circle(0,0,5);
assert.equal(JSON.stringify(mask.clip(-10,3,10,3)), JSON.stringify([[-10,3,-4,3],[4,3,10,3]]));
const selected=process.argv.slice(2).map(Number);
for(let n=1; n<=30; n++) {
  if(selected.length && !selected.includes(n)) continue;
  try {
    const p=C.defaults(n,n>26?{task:6,v:n-20}:undefined), r=C['task'+p.task](p), t={};
    const spec=K.specs(r,p,t)[1], f=ctx.DRWFRAME.frameLayout(r,p,t);
    const parts=spec.sections.flatMap(s=>s.items).filter(i=>i.pos);
    const anchor=parts.find(i=>i.name.startsWith('Болт фундаментный'));
    assert.equal(anchor.qty,f.floor.length);
    assert.ok(f.dF>Number(anchor.name.match(/\d+/)[0]));
    const s=ctx.DRWDRIVE.driveSheet(r,p,t,spec);
    assert.equal(s.fmt,'A1');
    assert.match(s.scale,/^1:\d+$/);
    assert.ok(s.sh.landscape && s.sh.W===841 && s.sh.H===594);
    assert.equal(placements.length,2);
    assert.equal(placements[0].dx,placements[1].dx);
    assert.ok(placements[0].dy>placements[1].dy);
    const d=K.sheetData(s);
    if(n===4) {
      assert.ok(f.plate);
      assert.equal(f.hc+f.tr+f.Hin,244);
      assert.equal(s.scale,'1:2');
      assert.equal(f.bore.d,110);
      assert.equal(d.p.filter(q=>q[0]==='C' && q[3]===f.dF/4).length,8);
      assert.ok(f.floor.every(h=>h.fx+f.dF/2<f.padsR[0].x1 || h.fx-f.dF/2>f.padsR[0].x2));
    }
    const pos=d.dims.filter(m=>m.k==='P').flatMap(m=>Array.from(m.ns,String));
    assert.equal(pos.sort().join(),parts.map(i=>String(i.pos)).sort().join());
    if(p.task===1) {
      assert.equal(f.padsM.length,1);
      assert.ok(f.padsM[0].box);
      assert.equal(f.Hin+f.tr,f.raise+f.tm+r.motor.h);
      assert.equal(pos.slice().sort().join(','),'1,2,3,4,5,6,7');
      assert.ok(parts.some(i=>i.name.startsWith('Звёздочка ведущая')));
      assert.ok(parts.some(i=>i.name.startsWith('Ступица переходная')));
      const y=id=>d.dims.find(m=>m.k==='P' && m.ns.includes(id)).a[1];
      assert.ok(y('4')<y('3') && y('3')<y('2'));
    }
    const geo=d.p.filter(q=>['L','A','C'].includes(q[0]));
    assert.ok(geo.every(q=>q.slice(1).every(Number.isFinite)));
    if(p.task!==6) {
      // Дуги кожуха должны точно приходить на отрезки с обеих сторон.
      const arcs=geo.filter(q=>q[0]==='A' && (p.task===1 ? [90,180] : [270,0]).includes(q[4]) && q[5]-q[4]===90);
      assert.ok(arcs.length>=4);
      if (p.task===1) {
        const x=re=>d.dims.find(q=>q.k==='P' && q.ns.includes(parts.find(i=>re.test(i.name)).pos)).a[0];
        assert.ok(x(/^Электродвигатель/)<x(/^Муфта/) && x(/^Муфта/)<x(/^Редуктор/));
      }
      for(const [,x,y,r,a,b] of arcs.sort((a,b)=>p.task===1?a[1]-b[1]:b[1]-a[1]).slice(0,4))
        for(const z of [a,b]) {
          const X=x+r*Math.cos(z*Math.PI/180), Y=y+r*Math.sin(z*Math.PI/180);
          assert.ok(geo.some(q=>q[0]==='L' && [1,3].some(i=>Math.hypot(X-q[i],Y-q[i+1])<.016)), 'fan joint');
        }
    }
    const warnings=ctx.DRWLINT.lint(s.sh);
    assert.equal(warnings.length,0,warnings.map(q=>q.msg).join('|'));
    console.log(n,p.task,p.v,s.fmt,s.scale,geo.length,'OK');
  } catch(e) { errors++; console.log(n,'FAIL',e.message); }
}
process.exitCode=errors?1:0;
