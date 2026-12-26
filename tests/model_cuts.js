'use strict';

// Привязка плоскости к исходному виду нужна для всех вариантов.
// Сам разрез строим на одном варианте каждого задания.
module.exports = function checkCuts(ctx, no, model, sheets, fail, R, P, T) {
  const cuts = ctx.MODEL_CUTS, geometry = ctx.MODEL_GEOMETRY;
  const parts = new Map(model.parts.map(p => [p.id, p]));
  const assemblies = cuts.assemblies(ctx.KOMPAS.sectionModel(R, P, T));
  const inside = (a, f) => a?.length === 4 && a.every(Number.isFinite) &&
    a[0] < a[2] && a[1] < a[3] && a[0] >= f.x1 && a[2] <= f.x2 && a[1] >= f.y1 && a[3] <= f.y2;
  const motor=assemblies.find(p=>p.id==='@motor');
  if (!motor || !['stator','winding','rotor','shaft','insulation','cage'].every(name=>
    motor.items.some(i=>i.file==='drive_air_'+name+'.m3d'))) return fail('Отсутствуют детали двигателя');
  const scheme=ctx.FIGS.simpleDrive(P.task);
  if (!scheme.includes('Задание '+P.task) || /NaN|undefined|Infinity/.test(scheme)) fail('Ошибка схемы привода');
  if (P.task === 3) {
    const defaults = ctx.TASKS_CALC.defaults(P.listNo, { task: 3, v: P.v });
    if (defaults.O.chainAngle !== 0) fail('По заданию 3 оси звёздочек должны быть на одной высоте');
    for (const drawing of [scheme, ctx.FIGS.scheme(3)]) {
      const positions = [...drawing.matchAll(/<text [^>]*class="pos"[^>]*>(\d+)<\/text>/g)].map(m => m[1]);
      if (positions.sort().join(',') !== '1,2,3,4,5,6') fail('На схеме кантователя нужны позиции 1–6');
      const chain = drawing.match(/<g class="roller-chain">([\s\S]*?)<\/g>/)?.[1] || '';
      const centers = [...chain.matchAll(/<circle [^>]*cy="([^"]+)"/g)].map(m => +m[1]);
      if (centers.length !== 2 || centers[0] !== centers[1]) fail('На схеме кантователя нарушено расположение звёздочек');
    }
  }
  for (const [id, target] of [['@assembly', 'reduktor_sb'], ['@drive', 'obshiy_vid']]) {
    const part = assemblies.find(p => p.id === id);
    if (part?.target !== target || !sheets.some(d => d.id === target)) return fail(id + ': нет сборки или её чертежа');
    const b = cuts.box(part);
    if (b?.length !== 6 || !b.every(Number.isFinite) || [0, 1, 2].some(i => b[i] >= b[i + 3])) {
      return fail(id + ': неверные габариты сборки');
    }
    parts.set(target, part);
  }
  for (const d of sheets) {
    const part = parts.get(d.id), views = d.sh.cutViews || [];
    if (part && !views.length) fail(d.id + ': нет привязки для разреза');
    for (const [view, projection] of views.entries()) {
      const { u, v, ku, kv, x, y, bounds } = projection;
      if (!part || projection.part !== part.id || (!part.target && (!geometry.operations(part) || !geometry.box(part)))) {
        fail(d.id + ': неверная деталь на виде ' + view);
        continue;
      }
      if (u === v || ![u, v].every(axis => [0, 1, 2].includes(axis) &&
          cuts.viewOf(part, { view, axis }, d) === projection) || !ku || !kv || Math.abs(ku) !== Math.abs(kv) ||
          bounds?.length !== 4 || ![x, y, ku, kv, ...bounds].every(Number.isFinite) ||
          bounds[0] >= bounds[2] || bounds[1] >= bounds[3]) {
        fail(d.id + ': неверные координаты или оси на виде ' + view);
        continue;
      }
      if (part.target) {
        const b = cuts.box(part);
        if (!inside(bounds, d.sh.frame)) fail(d.id + ': вид за рамкой ' + view);
        for (const axis of [u, v]) {
          const at = cuts.initialAt(projection, axis), i = axis === u ? 0 : 1;
          const pos = i ? y + at * kv : x + at * ku;
          if (!(at > b[axis] && at < b[axis + 3] && pos > bounds[i] && pos < bounds[i + 2])) {
            fail(d.id + ': начальное положение разреза вне вида ' + view + ', ось ' + axis);
          }
        }
      }
    }
  }

  const id = { 4: 'val_II', 19: 'val_kolesa', 24: 'val_I' }[no];
  if (!id) return;
  const target = sheets.find(d => d.id === id), shaft = parts.get(id);
  if (!target || !shaft) return fail(id + ': нет вала или его рабочего чертежа');
  const snapshot = () => JSON.stringify([target.sh.p, target.sh._pre, target.sh.cutViews]);
  const before = snapshot();
  const hatches = data => data.p.filter(q => q[0] === 'H' && q[1].length && q[2].length).length;
  const lint = d => ctx.DRWLINT.lint(d.sh).map(q => q.msg);
  function check(part, choice, d) {
    const { sheet, caption, error, rect } = cuts.build(part, choice, d);
    if (!sheet || error) return fail(part.id + ': не построен разрез ' + error);
    if (part.target && (!inside(rect, sheet.sh.frame) || sheet.sh.W !== d.sh.W || sheet.sh.H !== d.sh.H)) {
      fail(part.id + ': неверное размещение разреза или изменился размер листа');
    }
    if (d ? sheet.id !== d.id || sheet.sh === d.sh || cuts.source(sheet) !== d :
      sheet.id !== 'section_' + part.id || sheet.file !== sheet.id + '.cdw') fail(part.id + ': неверный лист разреза');
    const data = ctx.KOMPAS.sheetData(sheet);
    if (!caption || !data.p.some(q => q[0] === 'T' && q[5] === caption) ||
        hatches(data) <= (d ? hatches(ctx.KOMPAS.sheetData(d)) : 0)) {
      fail(part.id + ': в экспорте разреза нет названия или штриховки');
    }
    const existing = d ? lint(d) : [];
    for (const msg of lint(sheet)) {
      const i = existing.indexOf(msg);
      if (i < 0) fail(part.id + ': разрез добавил замечание ' + msg);
      else existing.splice(i, 1);
    }
  }
  const b = geometry.box(shaft);
  check(shaft, { axis: 0, at: (b[0] + b[3]) / 2, target: id, view: 0 }, target);
  if (snapshot() !== before) fail(id + ': изменился исходный лист');
  for (const part of assemblies) {
    // Двигатель доступен отдельно, у него нет исходного листа общего вида.
    if (part.id==='@motor') {
      const rotor=geometry.box(part.byFile.get('drive_air_rotor.m3d'));
      for (const axis of [0,2]) {
        const at=axis===2 ? 0 : (rotor[0]+rotor[3])/2;
        const q=cuts.build(part,{axis,at,uid:1,view:-1,side:1});
        if (!q.sheet || q.sheet.id!=='section_air_motor' || !inside(q.rect,q.sheet.sh.frame) ||
            !hatches(ctx.KOMPAS.sheetData(q.sheet))) fail('Разрез двигателя '+axis+': '+(q.error || 'ошибка листа'));
      }
      continue;
    }
    if (part.node) {
      // Узел режется на отдельном листе, а КОМПАС получает его 3D-модель.
      const b=cuts.box(part);
      const q=cuts.build(part,{axis:2,at:(b[2]+b[5])/2,uid:1,side:1});
      const m=q.sheet?.native3d;
      if (!m || m.source!=='razrez_'+part.target+'.a3d' || !inside(q.rect,q.sheet.sh.frame)) {
        fail(part.id+': не построен разрез узла '+(q.error || ''));
      }
      continue;
    }
    const d = sheets.find(s => s.id === part.target), v = d.sh.cutViews?.[0];
    if (!v) continue;
    const { axis, at } = cuts.initialPosition(d, v);
    check(part, { axis, at, view: 0, target: d.id }, d);
    check(part, { axis, at, side: -1, view: 0, target: d.id }, d);
    // Вне исходного листа у каждой сборки свой формат. Проверяем тот
    // же контракт, которым пользуются редактор и макрос КОМПАС.
    const format=part.id==='@assembly'?'A3':'A2';
    const result=cuts.build(part,{axis,at,format,uid:2});
    const page=result.sheet;
    if (!page || page.fmt!==format || page.id!==cuts.albumId(part,{uid:2}) ||
        !page.code || page.code.startsWith('@') || !inside(result.rect,page.sh.frame) ||
        !ctx.KOMPAS.sheetData(page).dims.some(q=>q.k==='C' && q.t===result.letter) ||
        lint(page).length) fail(part.id+': ошибка отдельного разреза на '+format+' '+(result.error||''));
    if (no===4) {
      const resized=cuts.compose(part,[{uid:1,axis,at,view:0,target:d.id,format:'A2'}],d);
      if (resized.sheet?.fmt!=='A2' || d.fmt!=='A1' || cuts.source(resized.sheet)!==d ||
          !inside(resized.results[0].rect,resized.sheet.sh.frame) ||
          resized.sheet.sh.cutViews.length!==d.sh.cutViews.length ||
          cuts.compose(part,[],resized.sheet).sheet!==d) fail(part.id+': не восстановился лист после смены формата');
    }
  }
  if (no === 4) {
    require('./section_vector')(ctx);
    require('./section_placement')(ctx);
    require('./section_export')(ctx,R,P,T,fail);
    // Разрез на X=12 проходит по тонкой части вала. В одном направлении
    // за плоскостью видна ступень ⌀28, в другом только торец ⌀12.
    const slab=(a,b,r)=>({base:'YOZ',a,b,loops:[{c:[0,0,r]}]});
    const stepped={id:'stepped',name:'Вал',kind:'ops',geom:{ops:[slab(0,40,6),slab(20,40,14)]}};
    const ref=cuts.reference(stepped,0), view=ref.sh.cutViews[0];
    for (const format of ['A4','A3','A2','A1','A0']) {
      // Передаём старую проекцию, как при смене формата в открытом редакторе.
      const q=cuts.build(stepped,{axis:0,at:12,format},null,ref);
      const s=q.sheet;
      if (!s || s.fmt!==format || s.sh.fmt!==format || s.landscape!==(format!=='A4') ||
          !inside(q.rect,s.sh.frame) || lint(s).length) fail('Разрез вала не поместился на '+format);
    }
    const left={uid:1,target:ref.id,axis:0,at:12};
    const right={...left,uid:2,side:-1};
    const both=cuts.compose(stepped,[left,right],ref);
    if (both.results?.length!==2) fail('Не удалось построить разрезы в обе стороны из одной точки');
    for (const q of [left,right]) {
      const s=cuts.build(stepped,q,ref);
      if (!s.sheet) { fail('Не построен разрез вала с уступом'); continue; }
      const k=Math.abs(view.ku);
      const hatch=s.sheet.sh.p.find(p=>p.t==='H')?.rings[0].map(p=>p[0]) || [];
      const arrow=s.sheet.sh._pre[ref.sh._pre.length+1].a;
      if (Math.abs((s.rect[2]-s.rect[0])/k-(q===left?12:28))>0.3 ||
          Math.abs((Math.max(...hatch)-Math.min(...hatch))/k-12)>0.3 ||
          Math.abs(arrow[2]-(view.x+q.at*view.ku))>0.01 || Math.sign(arrow[2]-arrow[0])!==(q===left?-1:1)) {
        fail('После смены стороны неверны видимый уступ, плоскость штриховки или направление стрелок');
      }
    }
    const wheel = parts.get('koleso_kon'), d = sheets.find(s => s.id === wheel.id);
    const first = { uid: 1, target: d.id, axis: 2, at: 0, view: 1, scale: '2:1' };
    const next = { uid: 2, target: d.id, axis: 1, at: 0, view: 1, scale: '1:1' };
    if (!cuts.compose(wheel,[first,{...first,uid:2}],d).error ||
        !cuts.compose(wheel,[{...first,format:'A3'}],d).error) fail('Допущено дублирование или принудительное уменьшение разреза');
    const rebuild = list => ctx.KOMPAS.sheets(R,P,{...T,modelCuts:{[P.task+'-'+P.v]:{[d.id]:list}}}).list.find(s=>s.id===d.id);
    const pair = rebuild([first, next]);
    const a=pair.sections?.find(q=>q.uid===1), b=pair.sections?.find(q=>q.uid===2);
    if (!a || !b || a.letter===b.letter || a.scale!==first.scale || b.scale!==next.scale ||
        !inside(a.rect,pair.sh.frame) || !inside(b.rect,pair.sh.frame) ||
        (a.rect[0]<b.rect[2] && a.rect[2]>b.rect[0] && a.rect[1]<b.rect[3] && a.rect[3]>b.rect[1])) {
      fail('Разрезы колеса пересеклись или потеряли масштаб');
    } else {
      const saved = {...next, letter:b.letter};
      const edited = rebuild([{...first,scale:'1:1',letter:a.letter},saved]);
      const last = rebuild([saved]);
      const clean = rebuild([]);
      if (edited.sections?.length!==2 || edited.sections.some(s=>s.scale!=='1:1') ||
          last.sections?.length!==1 || last.sections[0].letter!==b.letter || clean!==d) {
        fail('Независимое изменение и удаление разрезов не восстановило лист');
      }
      const data=ctx.KOMPAS.sheetData(pair);
      if (![a,b].every(s=>data.p.some(q=>q[0]==='T' && q[5]===s.caption)) ||
          lint(pair).length>lint(d).length) fail('Ошибка подписей или размещения на увеличенном листе колеса');
    }
    const washer = model.parts.find(p => p.kind === 'washer');
    if (washer) check(washer, { axis: 1, at: 0 });
    else fail('Нет шайбы для проверки отдельного листа разреза');
  }
};
