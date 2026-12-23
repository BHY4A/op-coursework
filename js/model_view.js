/* Редактор пользовательского разреза. До подтверждения работаем с копией
 * листа. Положение хранится в локальных координатах модели, не в пикселях. */
(function (root) {
  'use strict';
  const geometry = root.MODEL_GEOMETRY, cuts = root.MODEL_CUTS;
  const section = (part, choice, d) => cuts.build(part,choice,d).sheet || null;
  const fmt = n => Number(n.toFixed(3));
  function bind(host, model, stored, apply, options = {}) {
    if (!model.parts.length) { host.textContent = 'Для просмотра включите детали в составе модели.'; return; }
    host.innerHTML = `
      <div class="mv-top">
        <label>Модель <select class="mv-part"></select></label>
        <button type="button" class="btn sm mv-expand">На весь экран</button>
      </div>
      <div class="mv-grid">
        <div class="mv-model">
          <canvas width="720" height="420" aria-label="Объёмный вид модели"></canvas>
          <div class="mv-help">Вращайте мышью или пальцем. Колесо меняет масштаб, двойной щелчок возвращает исходный вид.</div>
          <label class="mv-clip"><input type="checkbox" checked> Показать срез в 3D</label>
        </div>
        <div class="mv-edit">
          <div class="mv-tools">
            <label>Проекция <select class="mv-view"></select></label>
            <label>Линия разреза <select class="mv-axis"></select></label>
            <button type="button" class="btn sm mv-focus" aria-pressed="false">Крупнее</button>
          </div>
          <div class="mv-paper">
            <div class="mv-drawing"></div>
            <svg class="mv-pointer" aria-hidden="true" preserveAspectRatio="none">
              <rect class="mv-area"/><line class="mv-line"/><circle class="mv-dot" r="3"/>
            </svg>
          </div>
          <div class="mv-help mv-tip">Нажмите на проекцию или перетащите оранжевую линию. Срез в 3D изменится вместе с ней.</div>
          <div class="mv-position">
            <input type="range" aria-label="Положение плоскости" step="any">
            <button type="button" class="btn sm mv-center">По центру</button>
            <label class="mv-number"><span></span> <input type="number" step="any" aria-label="Точная координата в миллиметрах"> мм</label>
          </div>
        </div>
      </div>
      <div class="mv-controls">
        <label>Размещение <select class="mv-target"><option value="here">На исходном чертеже</option><option value="album">Отдельный лист А3</option></select></label>
        <button class="btn sm mv-del" type="button">Убрать разрез</button>
        <button class="btn sm primary mv-build" type="button">Показать результат</button>
        <button class="btn sm primary mv-save" type="button" hidden>Сохранить</button>
      </div>
      <div class="mv-status" role="status"></div>`;
    const el = s => host.querySelector(s);
    const parts=el('.mv-part'), views=el('.mv-view'), axes=el('.mv-axis'), dest=el('.mv-target');
    const paper=el('.mv-paper'), drawing=el('.mv-drawing'), overlay=el('.mv-pointer');
    const range=el('[type=range]'), number=el('[type=number]'), clip=el('.mv-clip input');
    const build=el('.mv-build'), save=el('.mv-save'), del=el('.mv-del'), status=el('.mv-status');
    const assembly = !!model.asm?.items.length;
    const sheets = (options.sheets || []).map(cuts.source);
    const targetFor = p => sheets.find(d=>d.id===p.id && d.sh.cutViews?.some(v=>v.part===p.id));
    if (assembly) parts.add(new Option('Редуктор в сборе','@assembly'));
    if (model.exported?.drive?.items.length) parts.add(new Option('Привод в сборе','@drive'));
    for (const [label,filter] of [
      ['Детали с чертежом',p=>!!targetFor(p)], ['Остальные детали',p=>!targetFor(p)]
    ]) {
      const group = document.createElement('optgroup');
      group.label = label;
      for (const p of model.parts.filter(filter)) {
        group.append(new Option(p.name+(stored[p.id]?' · есть разрез':''),p.id));
      }
      if (group.children.length) parts.append(group);
    }
    const render = root.MODEL_RENDER.mount(el('canvas'),model);
    let part, b, d, view, axis, at, result, ref, generation=0, dragging=false;
    let page, crop, detail, zoomed=false;
    const instruction = 'Выберите деталь в списке, чтобы указать разрез.';
    function message(text,error=false) {
      status.textContent=text;
      status.classList.toggle('mv-error',error);
    }
    function display(sheet) {
      page=sheet;
      drawing.innerHTML=root.KOMPAS.sheetSVG(sheet,options.settings || {},{px:2400});
      fit();
    }
    // У чертежа координаты SVG в пикселях, у интерактивного слоя — в мм.
    // Одинаковое окно для обоих сохраняет точную привязку и при увеличении.
    function fit() {
      const {W,H}=page.sh;
      const rect=zoomed && (result ? detail : view?.bounds);
      let left=0, top=0, w=W, h=H;
      if (rect) {
        const [l,b,r,t]=rect;
        const pad=8+Math.max(r-l,t-b)*0.07;
        w=Math.min(W,Math.max(r-l+2*pad,(t-b+2*pad)*1.25));
        h=Math.min(H,Math.max(t-b+2*pad,w*0.52));
        left=Math.max(0,Math.min(W-w,(l+r-w)/2));
        top=Math.max(0,Math.min(H-h,H-(b+t+h)/2));
      }
      crop={left,top,w,h};
      const bounds=[left,top,w,h];
      drawing.firstElementChild.setAttribute('viewBox',bounds.map(q=>q*2400/W).join(' '));
      overlay.setAttribute('viewBox',bounds.join(' '));
      paper.style.aspectRatio=w+'/'+h;
      paper.style.maxWidth='min(100%,'+(61*w/h)+'vh)';
    }
    function zoom(value) {
      zoomed=value;
      el('.mv-focus').textContent=value ? 'Весь лист':'Крупнее';
      el('.mv-focus').setAttribute('aria-pressed',String(value));
      if (page) { fit(); if (view) mark(); }
    }
    el('.mv-focus').onclick=()=>zoom(!zoomed);
    function mark() {
      const [x0,y0,x1,y1]=view.bounds, H=(d || ref).sh.H;
      const vertical=axis===view.u;
      const p=vertical ? view.x+at*view.ku : H-view.y-at*view.kv;
      const put=(sel,obj)=>{ const node=el(sel); for(const [k,v] of Object.entries(obj)) node.setAttribute(k,v); };
      put('.mv-area',{x:x0,y:H-y1,width:x1-x0,height:y1-y0});
      put('.mv-line',vertical ? {x1:p,x2:p,y1:H-y1-9,y2:H-y0+9} : {x1:x0-9,x2:x1+9,y1:p,y2:p});
      put('.mv-dot',{cx:vertical?p:(x0+x1)/2,cy:vertical?H-(y0+y1)/2:p,r:5*crop.w/(paper.clientWidth||600)});
    }
    function restore() {
      generation++;
      if (result) { result=null; display(d || ref); }
      save.hidden=true;
      build.disabled=false;
      build.textContent='Показать результат';
      paper.classList.remove('mv-ready');
      el('.mv-tip').textContent='Нажмите на проекцию или перетащите оранжевую линию. Срез в 3D изменится вместе с ней.';
    }
    const current = () => ({axis,at,view:Number(views.value),...(d && dest.value==='here'?{target:d.id}:{})});
    function update(value,typing=false) {
      restore();
      const valid=Number.isFinite(value) && value>=+range.min && value<=+range.max;
      build.disabled=!valid;
      if (!valid) {
        message('Плоскость должна проходить внутри проекции, от '+range.min+' до '+range.max+' мм.',true);
        return;
      }
      at=value;
      range.value=at;
      if (!typing) number.value=at;
      render.plane(clip.checked ? current() : null);
      mark();
      if (!d) message('На отдельном листе будут исходная проекция и разрез.');
      else message(stored[part.id]?'При сохранении существующий разрез этой детали будет заменён.':'');
    }
    function position(saved) {
      const vertical=axis===view.u, j=vertical?0:1, k=vertical?view.ku:view.kv, offset=vertical?view.x:view.y;
      const ends=[j,j+2].map(i=>(view.bounds[i]-offset)/k);
      range.min=number.min=fmt(Math.max(b[axis],Math.min(...ends))+0.01);
      range.max=number.max=fmt(Math.min(b[axis+3],Math.max(...ends))-0.01);
      el('.mv-number span').textContent='XYZ'[axis];
      update(saved ?? fmt((+range.min + +range.max)/2));
    }
    function changeAxis(saved) {
      restore();
      axis=+axes.value;
      if (d) view=d.sh.cutViews[+views.value];
      else {
        ref=cuts.reference(part,axis);
        view=ref.sh.cutViews[0];
        display(ref);
      }
      fit();
      position(saved);
    }
    function projection(choice) {
      axes.replaceChildren();
      if (d) {
        view=d.sh.cutViews[+views.value];
        axes.add(new Option('Вертикальная · '+'XYZ'[view.u],view.u));
        axes.add(new Option('Горизонтальная · '+'XYZ'[view.v],view.v));
        if (!choice) axes.value=cuts.initialAxis(d,view);
      } else {
        ['X','Y','Z'].forEach((a,i)=>axes.add(new Option('Поперёк '+a,i)));
      }
      if (choice && Array.from(axes.options).some(o=>+o.value===choice.axis)) axes.value=choice.axis;
      changeAxis(choice?.axis===+axes.value ? choice.at : undefined);
    }
    function select(id) {
      if (id) parts.value=id;
      restore();
      zoom(false);
      part=model.parts.find(p=>p.id===parts.value);
      if (parts.value==='@drive' && !render.drive()) {
        parts.value='@assembly';
        render.select(null);
        message('Сборка привода не полностью доступна. Проверьте состав модели.',true);
        el('.mv-edit').hidden=el('.mv-controls').hidden=el('.mv-clip').hidden=true;
        return;
      }
      if (parts.value!=='@drive') render.select(part);
      const ready=!!part && !!geometry.operations(part);
      el('.mv-grid').classList.toggle('mv-alone',!ready);
      el('.mv-edit').hidden=el('.mv-controls').hidden=el('.mv-clip').hidden=!ready;
      if (!ready) { message(part?'Геометрия детали недоступна.':instruction); return; }
      b=geometry.box(part);
      d=targetFor(part);
      const choice=stored[part.id];
      del.hidden=!choice;
      dest.options[0].disabled=!d;
      dest.value=d && (!choice || choice.target) ? 'here':'album';
      views.replaceChildren();
      if (d) {
        d.sh.cutViews.forEach((v,i)=>{
          if (v.part===part.id) views.add(new Option((i===0?'Главная':'Дополнительная')+' · '+'XYZ'[v.u]+'XYZ'[v.v],i));
        });
        views.add(new Option('Другая плоскость · А3',-1));
        if (choice && cuts.viewOf(part,choice,d)) views.value=choice.view || 0;
        else if (choice && !choice.target) { views.value=-1; d=null; dest.options[0].disabled=true; }
        if (d) display(d);
      }
      views.parentElement.hidden=views.length<2;
      projection(choice);
    }
    function point(e) {
      const rect=paper.getBoundingClientRect(), {H}=page.sh;
      const x=crop.left+(e.clientX-rect.left)*crop.w/rect.width;
      const y=H-crop.top-(e.clientY-rect.top)*crop.h/rect.height;
      if (!dragging && d) {
        const i=d.sh.cutViews.findIndex(v=>{
          const [l,b,r,t]=v.bounds;
          return v.part===part.id && x>=l-5 && x<=r+5 && y>=b-5 && y<=t+5;
        });
        if (i<0) { message('Укажите точку в выделенной проекции детали.',true); return; }
        if (+views.value!==i) { views.value=i; projection(); }
      }
      if (!dragging) { dragging=true; paper.setPointerCapture(e.pointerId); }
      const n=axis===view.u ? (x-view.x)/view.ku : (y-view.y)/view.kv;
      const middle=(+range.min + +range.max)/2;
      const snap=Math.abs(n-middle)<(3*crop.w/rect.width/Math.abs(view.ku)) ? middle:n;
      update(fmt(Math.max(+range.min,Math.min(+range.max,snap))));
    }
    paper.onpointerdown=e=>{if(e.button===0 && !result) point(e);};
    paper.onpointermove=e=>{if(dragging && paper.hasPointerCapture(e.pointerId)) point(e);};
    paper.onlostpointercapture=()=>{dragging=false;};
    parts.onchange=()=>select();
    views.onchange=()=>{
      restore();
      d=+views.value<0 ? null:targetFor(part);
      dest.options[0].disabled=!d;
      dest.value=d?'here':'album';
      if (d) display(d);
      projection();
    };
    axes.onchange=()=>changeAxis();
    dest.onchange=()=>update(at);
    clip.onchange=()=>render.plane(clip.checked?current():null);
    range.oninput=()=>update(+range.value);
    number.oninput=()=>update(number.valueAsNumber,true);
    el('.mv-center').onclick=()=>position();
    el('.mv-expand').onclick=()=>{
      const large=host.classList.toggle('mv-large');
      el('.mv-expand').textContent=large?'Свернуть':'На весь экран';
      if (view) mark();
    };
    build.onclick=()=>{
      if (result) { restore(); mark(); message(''); return; }
      const token=++generation;
      build.disabled=true;
      message('Строю разрез и проверяю место на листе…');
      requestAnimationFrame(()=>setTimeout(()=>{
        if (token!==generation || !host.isConnected) return;
        try {
          const choice=current(), q=cuts.build(part,choice,d,d ? undefined : ref);
          if (!q.sheet) { message(q.error,true); return; }
          zoom(false);
          result=choice;
          detail=q.rect;
          display(q.sheet);
          paper.classList.add('mv-ready');
          el('.mv-tip').textContent='Разрез '+q.caption+' · '+q.sheet.fmt.replace('A','А')+' · '+(choice.target?'исходный чертёж':'новый лист');
          message('Проверьте положение стрелок и разреза перед сохранением.');
          build.textContent='Изменить линию';
          save.textContent=choice.target?'Сохранить на чертеже':'Добавить в альбом';
          save.hidden=false;
        } catch (e) { console.error(e); message('Не удалось построить разрез. Выберите другую плоскость.',true); }
        finally {build.disabled=false;}
      },0));
    };
    save.onclick=()=>{if(result) apply(part.id,result);};
    del.onclick=()=>apply(part.id,null);
    const events=new AbortController();
    document.addEventListener('keydown',e=>{
      if (e.key==='Escape' && host.classList.contains('mv-large')) el('.mv-expand').click();
    },{signal:events.signal});
    const cleanup=new MutationObserver(()=>{
      if (!host.isConnected) {
        cleanup.disconnect(); events.abort(); render.destroy(); generation++;
      }
    });
    cleanup.observe(document.body,{childList:true,subtree:true});
    select(options.initial);
    return { select };
  }
  root.MODEL_VIEW = { bind, section, operations:geometry.operations };
})(window);
