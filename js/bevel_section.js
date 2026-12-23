/* Осевой разрез конического колеса. Координаты в системе детали КОМПАС:
 * X вдоль вала, начало в середине ступицы, шпоночный паз со стороны +Y. */
(function (root) {
  'use strict';

  // В плоскости паза фреза снимает и часть фаски отверстия.
  function keyway(ring, floor) {
    const out = [];
    for (let i=0, j=ring.length-1; i<ring.length; j=i++) {
      const [x,y] = ring[i], [a,b] = ring[j];
      if ((y>floor) !== (b>floor)) out.push([a+(x-a)*(floor-b)/(y-b),floor]);
      if (y>floor) out.push([x,y]);
    }
    return out;
  }

  function project(part, U, V, choice) {
    const g=part?.geom, p=g?.prof, n=choice?.axis;
    if (part?.kind!=='bevel' || ![1,2].includes(n) || !Number.isFinite(choice.at) ||
        Math.abs(choice.at)>1e-6 || p?.length!==15 || !g.hubx || !(g.dfe>0) ||
        !(g.Re>g.b && g.b>0) || Math.abs(U[n])+Math.abs(V[n])>1e-8) return null;
    const radial=3-n;
    const map=([x,r])=>[x*U[0]+r*U[radial],x*V[0]+r*V[radial]];
    const [left,right]=g.hubx;
    const lines=[], rings=[], axes=[[[left-6,0],[right+6,0]].map(map)];

    // Точки 5 и 6 — внутренняя и наружная вершины зуба из build_bevel.
    // На каждом торце пересекаем образующую с расчётным конусом впадин.
    const flank=(tip,back,r)=>[tip[0]+(back[0]-tip[0])*(tip[1]-r)/(tip[1]-back[1]),r];
    const rf=g.dfe/2, q=1-g.b/g.Re;
    const inner=flank(p[5],p[4],rf*q), outer=flank(p[6],p[7],rf);
    const profile=root.DRAWINGS.wheelProfile(g,'bevel');
    const center=(profile.x0+profile.x1)/2;
    const compact=points=>points.filter(([x,y],i)=>i===0 || x!==points[i-1][0] || y!==points[i-1][1]);
    const outline=compact(p);
    const body=compact([...p.slice(0,5),inner,outer,...p.slice(7)]);
    const bore=g.dbore/2, bottom=bore+(g.key?.t2 || 0);
    const slotted=sign=>n===2 && g.key && (sign>0 || g.key.two);
    const lip=(sign,r)=>sign*(slotted(sign) ? Math.sqrt(r*r-(g.key.b/2)**2) : r);
    for (const sign of [1,-1]) {
      const side=ring=>ring.map(([x,r])=>map([x,sign*r]));
      const section=ring=>side(slotted(sign) ? keyway(ring,bottom) : ring);
      // ГОСТ 2.402-68, пп. 8–10. Зуб не штрихуем, впадину проводим
      // основной линией, делительный конус — штрихпунктирной.
      const contour=section(outline);
      lines.push([...contour,contour[0]],side([inner,outer]));
      rings.push(section(body));
      axes.push(side(profile.pitch.map(([x,r])=>[center-x,r])));

      // Видимый за срезом край малого торца венца до поверхности ступицы.
      // При короткой ступице пересечение может попасть на её фаску.
      const x=p[5][0], hub=x<=right ? p[2][1]-Math.max(0,x-p[2][0]) : 0;
      lines.push(side([[x,hub],p[5]]));
      if (slotted(sign)) {
        // Проекция кромки пересечения стенки паза с отверстием и фасками.
        lines.push([p[12],p[13],p[14],p[0]].map(([x,r])=>map([x,lip(sign,r)])));
      }
    }
    // Задняя половина отверстия видна между двумя областями штриховки.
    for (const [x,r] of [p[12],p[0]]) {
      lines.push([-1,1].map(s=>map([x,s*(slotted(s) ? Math.max(r,bottom) : r)])));
    }
    // При взгляде со стороны −Y на стенке отверстия остаётся паз +Y.
    // Если пазов два, один из них виден с любой стороны разреза Y=0.
    const halfSlot=n===1 && g.key && (choice.side===-1 || g.key.two) ? g.key.b/2 : 0;
    for (const [x,r] of [p[13],p[14]]) {
      if (halfSlot) {
        // Фаска обрывается у стенок паза, через его дно кромка не проходит.
        for (const s of [1,-1]) lines.push([halfSlot,r].map(y=>map([x,s*y])));
      } else lines.push([-1,1].map(s=>map([x,lip(s,r)])));
    }
    if (halfSlot) for (const s of [1,-1]) {
      lines.push([left,right].map(x=>map([x,s*halfSlot])));
    }
    return {lines,arcs:[],rings,axes,thin:[]};
  }
  root.BEVEL_SECTION={project};
})(typeof window !== 'undefined' ? window : globalThis);
