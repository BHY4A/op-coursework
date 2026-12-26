/* Редактор пользовательского разреза. До подтверждения работаем с копией
 * листа. Положение хранится в локальных координатах модели, не в пикселях. */
(function (root) {
  'use strict';
  const geometry = root.MODEL_GEOMETRY, cuts = root.MODEL_CUTS;
  const section = (part, choice, d) => cuts.build(part,choice,d).sheet || null;
  const fmt = n => Number(n.toFixed(3));
  // Черновик выбора хранится в окне. До подтверждения не перестраиваем
  // проекции, в том числе при выборе нескольких одинаковых экземпляров.
  function chooseComponents(dialog,part,selected,apply) {
    const catalog=cuts.components(part);
    const chosen=new Set(selected || catalog.rows.map(r=>r.id));
    const tree=dialog.querySelector('.mv-tree'), search=dialog.querySelector('[type=search]');
    const confirm=dialog.querySelector('.mv-use');
    const checks=[], entries=[];
    function check(container,rows,title) {
      const label=document.createElement('label'), input=document.createElement('input');
      input.type='checkbox';
      input.onchange=()=>{
        for (const r of rows) input.checked ? chosen.add(r.id) : chosen.delete(r.id);
        sync();
      };
      label.append(input,title);
      container.append(label);
      checks.push({input,rows});
    }
    function sync() {
      for (const {input,rows} of checks) {
        const n=rows.reduce((s,r)=>s+Number(chosen.has(r.id)),0);
        input.checked=n===rows.length;
        input.indeterminate=n>0 && n<rows.length;
      }
      confirm.disabled=!chosen.size;
      dialog.querySelector('.mv-total').textContent='Выбрано '+chosen.size+' из '+catalog.rows.length;
    }
    tree.replaceChildren();
    for (const group of catalog.groups) {
      const wrap=document.createElement('section'), heading=document.createElement('div');
      heading.className='mv-group';
      check(heading,group.rows,group.name+' ('+group.rows.length+')');
      wrap.append(heading);
      tree.append(wrap);
      const files=new Map(), lines=[];
      for (const r of group.rows) {
        if (!files.has(r.item.file)) files.set(r.item.file,[]);
        files.get(r.item.file).push(r);
      }
      for (const [file,rows] of files) {
        const line=document.createElement('div'), label=rows[0].name;
        line.className='mv-item';
        check(line,rows,label);
        wrap.append(line);
        lines.push({line,text:[group.name,label,file].join(' ').toLowerCase()});
        if (rows.length<2) continue;
        const several=document.createElement('details'), summary=document.createElement('summary');
        summary.textContent='Экземпляры ('+rows.length+')';
        several.append(summary);
        // Ролики цепи и крепёж разворачиваем по запросу.
        several.ontoggle=()=>{
          if (!several.open || several.children.length>1) return;
          for (const r of rows) {
            const coords=r.item.pos.map((v,i)=>'XYZ'[i]+' '+fmt(v)).join('  ·  ');
            check(several,[r],'№ '+r.index+'  ·  '+coords+' мм');
          }
          sync();
        };
        line.append(several);
      }
      entries.push({wrap,lines});
    }
    search.value='';
    search.oninput=()=>{
      const q=search.value.toLowerCase().trim();
      for (const {wrap,lines} of entries) {
        for (const {line,text} of lines) line.hidden=!text.includes(q);
        wrap.hidden=lines.every(l=>l.line.hidden);
      }
    };
    dialog.querySelector('.mv-none').onclick=()=>{chosen.clear(); sync();};
    dialog.querySelector('.mv-all').onclick=()=>{for(const r of catalog.rows) chosen.add(r.id); sync();};
    dialog.querySelector('.mv-cancel').onclick=()=>dialog.close();
    confirm.onclick=()=>{
      if (!chosen.size) return;
      dialog.close();
      apply(catalog.rows.filter(r=>chosen.has(r.id)).map(r=>r.id));
    };
    sync();
    dialog.showModal();
  }
  function bind(host, model, stored, apply, options = {}) {
    const assemblies=cuts.assemblies(model);
    if (!model.parts.length && !assemblies.length) { host.textContent = 'Для просмотра включите детали в составе модели.'; return; }
    host.innerHTML = `
      <div class="mv-top">
        <label>Модель <select class="mv-part"></select></label>
        <button type="button" class="btn sm mv-expand">На весь экран</button>
      </div>
      <div class="mv-list" aria-label="Разрезы модели"></div>
      <div class="mv-components" hidden>
        <label>Что разрезать <select class="mv-scope"></select></label>
        <button type="button" class="btn sm mv-custom">Выбрать детали</button>
        <span class="mv-help mv-count"></span>
      </div>
      <dialog class="mv-picker" aria-label="Выбор деталей разреза">
        <div class="mv-pickbar">
          <strong>Состав разреза</strong>
          <input type="search" aria-label="Поиск детали" placeholder="Найти деталь" autofocus>
          <button type="button" class="btn sm mv-all">Выбрать всё</button>
          <button type="button" class="btn sm mv-none">Снять всё</button>
        </div>
        <div class="mv-tree"></div>
        <div class="mv-pickbar">
          <span class="mv-total" role="status"></span>
          <button type="button" class="btn sm mv-cancel">Отмена</button>
          <button type="button" class="btn sm primary mv-use">Применить выбор</button>
        </div>
      </dialog>
      <div class="mv-grid">
        <div class="mv-model">
          <canvas width="720" height="420" aria-label="Объёмный вид модели"></canvas>
          <div class="mv-help">Вращайте мышью или пальцем. Колесо меняет масштаб, двойной щелчок возвращает исходный вид.</div>
          <div class="mv-motor" hidden>
            <button type="button" class="btn sm" data-axis="2">Вдоль вала</button>
            <button type="button" class="btn sm" data-axis="0">Поперёк ротора</button>
            <div class="mv-help">Медный цвет — обмотка статора, тёмно-серый — сердечник ротора, светлый — стержни клетки и вал. Внутренние размеры условные.</div>
          </div>
          <label class="mv-clip"><input type="checkbox" checked> Показать срез в 3D</label>
        </div>
        <div class="mv-edit">
          <div class="mv-tools">
            <label>Проекция <select class="mv-view"></select></label>
            <label>Линия разреза <select class="mv-axis"></select></label>
            <button type="button" class="btn sm mv-focus" aria-pressed="false">Увеличить просмотр</button>
          </div>
          <div class="mv-sides" role="group" aria-label="Какую часть оставить">
            <span>Оставить</span>
            <div class="mv-switch">
              <button type="button" class="mv-before"></button>
              <button type="button" class="mv-after"></button>
            </div>
            <span class="mv-limit"></span>
          </div>
          <div class="mv-paper">
            <div class="mv-drawing"></div>
            <svg class="mv-pointer" aria-hidden="true" preserveAspectRatio="none">
              <rect class="mv-area"/><rect class="mv-kept"/>
              <line class="mv-line"/><path class="mv-arrows"/><circle class="mv-dot" r="3"/>
            </svg>
            <div class="mv-drag" title="Перетащите разрез по листу" hidden></div>
          </div>
          <div class="mv-help mv-tip"></div>
          <div class="mv-position">
            <input type="range" aria-label="Положение плоскости" step="any">
            <button type="button" class="btn sm mv-center">По центру</button>
            <label class="mv-number"><span></span> <input type="number" step="any" aria-label="Точная координата в миллиметрах"> мм</label>
          </div>
        </div>
      </div>
      <div class="mv-controls">
        <label>Размещение <select class="mv-target"><option value="here">На исходном чертеже</option><option value="album">Отдельный лист</option></select></label>
        <label>Масштаб разреза <select class="mv-scale"><option value="">Авто</option><option value="max">Наибольший</option></select></label>
        <label>Формат листа <select class="mv-format"></select></label>
        <label class="mv-orient-box">Лист <select class="mv-orient"><option value="">Авто</option><option value="land">Горизонтальный</option><option value="port">Вертикальный</option></select></label>
        <label>Расположение разреза <select class="mv-layout"><option value="">Авто</option><option value="right">Справа от проекции</option><option value="left">Слева от проекции</option><option value="below">Под проекцией</option><option value="above">Над проекцией</option></select></label>
        <label>Разрез на листе <select class="mv-turn"><option value="auto">Авто</option><option value="land">Горизонтально</option><option value="port">Вертикально</option><option value="">Без поворота</option><option value="90">На четверть влево</option><option value="270">На четверть вправо</option><option value="180">Перевернуть</option><option value="custom">Свой угол</option></select></label>
        <label class="mv-angle-box" hidden>Угол, град. <input class="mv-angle" type="number" step="any" value="0" title="Положительный угол — против часовой стрелки"></label>
        <div class="mv-offset" hidden>
          <label>Сдвиг вправо, мм <input class="mv-offset-x" type="number" step="any" value="0"></label>
          <label>Вверх, мм <input class="mv-offset-y" type="number" step="any" value="0"></label>
          <button type="button" class="btn sm mv-reset-offset">Сбросить сдвиг</button>
        </div>
        <button class="btn sm mv-del" type="button">Удалить разрез</button>
        <button class="btn sm mv-separate" type="button" hidden></button>
        <button class="btn sm primary mv-build" type="button">Показать результат</button>
        <button class="btn sm primary mv-save" type="button" hidden>Сохранить</button>
      </div>
      <div class="mv-status" role="status"></div>`;
    const el = s => host.querySelector(s);
    const parts=el('.mv-part'), views=el('.mv-view'), axes=el('.mv-axis'), dest=el('.mv-target');
    const paper=el('.mv-paper'), drawing=el('.mv-drawing'), overlay=el('.mv-pointer');
    const range=el('[type=range]'), number=el('.mv-number input'), clip=el('.mv-clip input');
    const turn=el('.mv-turn'), angle=el('.mv-angle'), handle=el('.mv-drag');
    const offsetX=el('.mv-offset-x'), offsetY=el('.mv-offset-y');
    const build=el('.mv-build'), save=el('.mv-save'), del=el('.mv-del'), status=el('.mv-status');
    const scale=el('.mv-scale'), format=el('.mv-format'), tabs=el('.mv-list');
    const scopeList=el('.mv-scope'), picker=el('.mv-picker');
    let scope, selectedIds, missingScope=false;
    const separate=el('.mv-separate');
    const before=el('.mv-before'), after=el('.mv-after'), limit=el('.mv-limit');
    for (const [,s] of cuts.scales) scale.add(new Option(s,s));
    const sheets = options.sheets || [];
    const targetFor = p => sheets.find(d=>d.id===(p.target || p.id) && d.sh.cutViews?.some(v=>v.part===p.id));
    const optionFor=p=>{
      const count=cuts.entries(stored[p.id]).length;
      return new Option(p.name+(count?' · разрезов '+count:''),p.id);
    };
    for (const p of assemblies) parts.add(optionFor(p));
    for (const [label,filter] of [
      ['Детали с чертежом',p=>!!targetFor(p)], ['Остальные детали',p=>!targetFor(p)]
    ]) {
      const group = document.createElement('optgroup');
      group.label = label;
      for (const p of model.parts.filter(filter)) group.append(optionFor(p));
      if (group.children.length) parts.append(group);
    }
    const render = root.MODEL_RENDER.mount(el('canvas'),model);
    let part, b, d, view, axis, at, result, ref, generation=0, dragging=false;
    let page, crop, detail, zoomed=false;
    let active, list, uid, main, previewList, side=1;
    let draftFormats, placement, scaleEdited, pending=false;
    function message(text,error=false) {
      separate.hidden=true;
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
      handle.hidden=!result || !!result.target;
      if (!handle.hidden) {
        const [x0,y0,x1,y1]=detail;
        Object.assign(handle.style, {left:100*(x0-left)/w+'%',top:100*(H-y1-top)/h+'%',
          width:100*(x1-x0)/w+'%',height:100*(y1-y0)/h+'%'});
      }
    }
    function zoom(value) {
      zoomed=value;
      el('.mv-focus').textContent=value ? 'Весь лист':'Увеличить просмотр';
      el('.mv-focus').setAttribute('aria-pressed',String(value));
      if (page) { fit(); if (view) mark(); }
    }
    el('.mv-focus').onclick=()=>zoom(!zoomed);
    // Знак оси на виде может быть обратным. В SVG координата Y растёт вниз.
    const screenDirection = s => cuts.direction(view,{axis,side:s})*(axis===view.u?1:-1);
    function mark() {
      const [x0,y0,x1,y1]=view.bounds, H=(d || ref).sh.H;
      const vertical=axis===view.u;
      const p=vertical ? view.x+at*view.ku : H-view.y-at*view.kv;
      const put=(sel,obj)=>{ const node=el(sel); for(const [k,v] of Object.entries(obj)) node.setAttribute(k,v); };
      const dir=screenDirection(side);
      before.setAttribute('aria-pressed',String(dir<0));
      after.setAttribute('aria-pressed',String(dir>0));
      limit.textContent=condition({axis,side,at});
      put('.mv-area',{x:x0,y:H-y1,width:x1-x0,height:y1-y0});
      const edge=vertical ? (dir<0?x0:x1) : H-(dir<0?y1:y0);
      put('.mv-kept',vertical ? {x:Math.min(edge,p),y:H-y1,width:Math.abs(edge-p),height:y1-y0}
        : {x:x0,y:Math.min(edge,p),width:x1-x0,height:Math.abs(edge-p)});
      put('.mv-line',vertical ? {x1:p,x2:p,y1:H-y1-9,y2:H-y0+9} : {x1:x0-9,x2:x1+9,y1:p,y2:p});
      const px=crop.w/(paper.clientWidth||600);
      const arrow=t=>{
        const xy=(u,v)=>vertical ? [p+dir*u*px,t+v*px] : [t+v*px,p+dir*u*px];
        return 'M'+xy(-12,-2)+'L'+xy(0,-2)+'L'+xy(0,-6)+'L'+xy(10,0)+'L'+xy(0,6)+'L'+xy(0,2)+'L'+xy(-12,2)+'Z';
      };
      put('.mv-arrows',{d:vertical ? arrow(H-y1-4)+arrow(H-y0+4) : arrow(x0-4)+arrow(x1+4)});
      put('.mv-dot',{cx:vertical?p:(x0+x1)/2,cy:vertical?H-(y0+y1)/2:p,r:5*px});
    }
    function restore() {
      generation++;
      pending=false;
      if (result) { result=null; display(d || ref); }
      save.hidden=true;
      build.disabled=false;
      build.textContent='Показать результат';
      paper.classList.remove('mv-ready');
      el('.mv-tip').textContent='Перетащите оранжевую линию на чертеже. Зелёным отмечена часть, которая останется.';
    }
    const condition = q => 'XYZ'[q.axis]+(cuts.sideOf(q)>0?' ≤ ':' ≥ ')+fmt(q.at)+' мм';
    const current = () => ({uid,axis,at,side,view:d?Number(views.value):-1,scale:scale.value,format:format.value,
      ...(selectedIds ? {components:selectedIds} : {}),
      layout:el('.mv-layout').value,orient:el('.mv-orient').value,
      turn:turn.value==='custom' ? +angle.value : ['auto','port','land'].includes(turn.value) ? turn.value : +turn.value,
      ...(dest.value==='album' ? {offsetX:+offsetX.value,offsetY:+offsetY.value} : {}),
      ...(d && dest.value==='here'?{target:d.id,letter:active?.letter}:{})});
    function formats() {
      // На свободном листе можно показать разрез крупнее основной проекции.
      // Сохранённый или заданный вручную масштаб при переключении не меняем.
      if (!scaleEdited) scale.value=dest.value==='album' ? 'max' : '';
      const base=d && dest.value==='here' ? cuts.source(main) : null;
      const auto=base?.fmt || (part.id==='@motor'?'A3':part.assembly?'A1':'A3');
      const available=cuts.formats(base,part);
      if (base) {
        const order=root.DRWCORE.FMT_ORDER;
        available.push(base.fmt);
        available.sort((a,b)=>order.indexOf(a)-order.indexOf(b));
      }
      format.replaceChildren();
      const label=root.DRWCORE.fmtName(auto);
      format.add(new Option(base?'Авто от '+label:'Авто ('+label+')',''));
      for (const f of available) format.add(new Option(root.DRWCORE.fmtName(f),f));
      format.value=draftFormats[dest.value] ?? draftFormats.recent;
      if (format.selectedIndex<0) format.selectedIndex=0;
    }
    function update(value,typing=false) {
      restore();
      const valid=Number.isFinite(value) && value>=+range.min && value<=+range.max;
      build.disabled=!valid || missingScope;
      if (!valid) {
        message('Плоскость должна проходить внутри проекции, от '+range.min+' до '+range.max+' мм.',true);
        return;
      }
      at=value;
      range.value=at;
      if (!typing) number.value=at;
      render.plane(clip.checked ? current() : null);
      mark();
      el('.mv-orient-box').hidden=dest.value!=='album' || format.value==='A4';
      el('.mv-angle-box').hidden=turn.value!=='custom';
      el('.mv-offset').hidden=dest.value!=='album';
      if (missingScope) { message('Часть выбранных деталей отключена. Уточните состав разреза.',true); return; }
      if (dest.value==='album') message('На отдельном листе будут исходная проекция и разрез.');
      else if (list.some(q=>q.uid!==uid && q.target)) message('Формат листа общий для всех разрезов на этом чертеже.');
      else message(active?'Изменяется только выбранный разрез.':'');
    }
    function position(saved) {
      const vertical=axis===view.u, j=vertical?0:1, k=vertical?view.ku:view.kv, offset=vertical?view.x:view.y;
      const ends=[j,j+2].map(i=>(view.bounds[i]-offset)/k);
      before.textContent=vertical?'← Слева':'↑ Сверху';
      after.textContent=vertical?'Справа →':'Снизу ↓';
      range.min=number.min=fmt(Math.max(b[axis],Math.min(...ends))+0.01);
      range.max=number.max=fmt(Math.min(b[axis+3],Math.max(...ends))-0.01);
      el('.mv-number span').textContent='XYZ'[axis];
      const center=fmt((+range.min + +range.max)/2);
      let value=saved ?? cuts.initialAt(view,axis);
      if (selectedIds && (value<+range.min || value>+range.max)) value=center;
      if (saved==null && !selectedIds && list.some(q=>q.axis===axis && Math.abs(q.at-value)<0.01)) {
        const span=+range.max - +range.min;
        value=[-0.18,0.18,-0.32,0.32,-0.08,0.08].map(f=>fmt(center+span*f))
          .find(x=>!list.some(q=>q.axis===axis && Math.abs(q.at-x)<0.01)) ?? center;
      }
      if (saved==null && selectedIds) {
        // Центр общей рамки пары колёс или подшипников может лежать
        // между ними. Ищем плоскость через ближайшую из выбранных деталей.
        const spans=scope.items.map(item=>{
          const limits=root.KOMPAS.asmBox({parts:[scope.byFile.get(item.file)],asm:{items:[item]}});
          return [Math.max(+range.min,limits[axis]),Math.min(+range.max,limits[axis+3])];
        }).filter(([lo,hi])=>lo<hi);
        if (spans.length && !spans.some(([lo,hi])=>lo<value && value<hi)) {
          value=spans.map(([lo,hi])=>fmt((hi+lo)/2))
            .sort((a,b)=>Math.abs(a-value)-Math.abs(b-value))[0];
        }
      }
      update(value);
    }
    function changeAxis(saved) {
      restore();
      axis=+axes.value;
      if (d) view=d.sh.cutViews[+views.value];
      else {
        ref=cuts.reference(part,axis,format.value || undefined,current());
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
        if (!choice && !selectedIds) choice=cuts.initialPosition(d,view,list,part.kind==='bevel' && view.u===0?view.v:view.u,side);
      } else {
        ['X','Y','Z'].forEach((a,i)=>axes.add(new Option('Поперёк '+a,i)));
      }
      if (choice && Array.from(axes.options).some(o=>+o.value===choice.axis)) axes.value=choice.axis;
      changeAxis(choice?.axis===+axes.value ? choice.at : undefined);
    }
    function setScope(ids) {
      scope=cuts.selected(part,{components:ids});
      missingScope=!scope;
      if (missingScope) scope=part;
      selectedIds=scope===part ? null : ids;
      b=cuts.box(scope);
      const editable=['@drive','@assembly'].includes(part.id);
      el('.mv-components').hidden=!editable;
      if (editable) {
        const {groups}=cuts.components(part);
        scopeList.replaceChildren(new Option(part.id==='@drive'?'Весь привод':'Весь редуктор',''));
        for (const g of groups) scopeList.add(new Option(g.name,g.key));
        if (missingScope) {
          const unavailable=new Option('Уточните состав','missing');
          unavailable.disabled=true;
          scopeList.add(unavailable);
          scopeList.value='missing';
        }
        if (selectedIds) {
          const set=new Set(ids);
          const preset=groups.find(g=>g.rows.length===set.size && g.rows.every(r=>set.has(r.id)));
          if (!preset) scopeList.add(new Option(scope.name,'custom'));
          scopeList.value=preset?.key || 'custom';
        }
        el('.mv-count').textContent='В составе '+scope.items.length+' из '+part.items.length;
      }
      el('.mv-motor').hidden=!(part.id==='@motor' || editable && scopeList.value==='motor');
      if (part.id==='@motor') return render.drive(scope);
      if (part.id.startsWith('@drive')) return render.drive(null,scope);
      render.select(part.assembly ? null:part,part.assembly ? scope:null);
      return true;
    }
    // У отдельного двигателя ось вала X, в составе привода она может
    // идти вдоль −X или −Z. Точную координату берём по центру ротора.
    function motorPlane(transverse) {
      const rotor=scope.items.find(i=>i.file==='drive_air_rotor.m3d');
      const along=Math.abs(rotor.axes[0])>0.5 ? 0 : 2;
      const axis=transverse ? along : 2-along;
      const limits=geometry.box(scope.byFile.get(rotor.file));
      return {axis,at:fmt(rotor.pos[axis]+rotor.axes[axis]*(limits[0]+limits[3])/2)};
    }
    function changeScope(ids) {
      restore();
      zoom(false);
      if (!setScope(ids)) { message('Проверьте состав модели привода.',true); return; }
      clip.checked=true;
      // На отдельном листе исходный вид тоже строится только по выбранным
      // деталям. К исходному сборочному чертежу можно вернуться через проекции.
      placement=dest.value='album';
      if (main) {
        const independent=Array.from(views.options).find(o=>o.value==='-1');
        if (independent) independent.textContent=selectedIds ? 'Выбранные детали' : 'Другая плоскость';
      }
      views.value=-1;
      if (!selectedIds && main) views.selectedIndex=0;
      switchView(scopeList.value==='motor' ? motorPlane(false) : undefined);
    }
    scopeList.onchange=()=>{
      const preset=cuts.components(part).groups.find(g=>g.key===scopeList.value);
      changeScope(preset?.rows.map(r=>r.id));
    };
    el('.mv-custom').onclick=()=>chooseComponents(picker,part,selectedIds,changeScope);
    function select(id,preferred) {
      if (id) parts.value=id;
      restore();
      zoom(false);
      part=assemblies.find(p=>p.id===parts.value) || model.parts.find(p=>p.id===parts.value);
      if (!part) return;
      const motor=part.id==='@motor';
      el('.mv-components').hidden=true;
      const ready=part.assembly || !!geometry.operations(part);
      el('.mv-grid').classList.toggle('mv-alone',!ready);
      tabs.hidden=el('.mv-edit').hidden=el('.mv-controls').hidden=el('.mv-clip').hidden=!ready;
      if (!ready) { message('Геометрия детали недоступна.'); return; }
      main=targetFor(part);
      list=cuts.entries(stored[part.id]);
      for (const q of list) {
        const placed=main?.sections?.find(r=>r.uid===q.uid);
        if (q.target && placed) q.letter=placed.letter;
      }
      clip.checked=motor || !part.assembly || !!preferred;
      edit(list.find(q=>q.uid===preferred) || list[0]);
    }
    function edit(choice) {
      restore();
      zoom(false);
      if (!setScope(choice?.components)) {
        message('Сборка привода не полностью доступна. Проверьте состав модели.',true);
        el('.mv-edit').hidden=el('.mv-controls').hidden=el('.mv-clip').hidden=true;
        return;
      }
      active=choice;
      side=cuts.sideOf(choice);
      uid=choice?.uid ?? Math.max(0,...list.map(q=>q.uid))+1;
      const others=list.filter(q=>q.uid!==uid && q.target);
      d=cuts.source(main);
      if (d && others.length) d=cuts.compose(part,others,d).sheet || d;
      tabs.replaceChildren();
      for (const q of [...list,null]) {
        const btn=document.createElement('button');
        btn.className='mv-tab';
        btn.type='button';
        btn.setAttribute('aria-pressed',String((q?.uid || null)===(choice?.uid || null)));
        const label=q?.letter ? q.letter+'–'+q.letter : '№ '+q?.uid;
        const object=q?.components ? (cuts.selected(part,q)?.name || 'Уточните состав')+' · ' : '';
        btn.textContent=q ? label+' · '+object+condition(q)+(q.target?'':' · отдельно') : '+ Новый разрез';
        btn.onclick=()=>{clip.checked=true;edit(q);};
        tabs.append(btn);
      }
      del.hidden=!choice;
      scaleEdited=!!choice;
      scale.value=choice?.scale || '';
      el('.mv-layout').value=choice?.layout || '';
      angle.value=Number.isFinite(choice?.turn) ? choice.turn : 0;
      turn.value=choice ? (choice.turn || '') : 'auto';
      if (turn.selectedIndex<0) turn.value='custom';
      offsetX.value=choice?.offsetX || 0;
      offsetY.value=choice?.offsetY || 0;
      el('.mv-orient').value=choice?.orient || '';
      dest.options[0].disabled=!d;
      placement=d && (!choice || choice.target) ? 'here':'album';
      dest.value=placement;
      // Формат исходного чертежа общий. У каждого отдельного листа свой
      // формат, который не должен переходить на соседнюю вкладку.
      const shared=list.find(q=>q.target && q.format) || list.find(q=>q.target);
      draftFormats={recent:''};
      if (shared) draftFormats.here=shared.format || '';
      if (choice && !choice.target) draftFormats.album=choice.format || '';
      views.replaceChildren();
      if (d) {
        d.sh.cutViews.forEach((v,i)=>{
          if (v.part===part.id) views.add(new Option((v.label || (i===0?'Главная':'Вид '+(i+1)))+' · '+'XYZ'[v.u]+'XYZ'[v.v],i));
        });
        views.add(new Option(selectedIds ? 'Выбранные детали' : 'Другая плоскость',-1));
        if (choice && cuts.viewOf(part,choice,d)) views.value=choice.view || 0;
        else if (choice && !choice.target) { views.value=-1; d=null; dest.options[0].disabled=!selectedIds; }
        if (d) display(d);
      }
      views.parentElement.hidden=views.length<2;
      formats();
      if (!choice && part.id==='@motor') clip.checked=true;
      projection(choice || (part.id==='@motor' ? {axis:2,at:0} : null));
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
      clip.checked=true;
      update(fmt(Math.max(+range.min,Math.min(+range.max,snap))));
    }
    paper.onpointerdown=e=>{if(e.button===0 && !result) point(e);};
    paper.onpointermove=e=>{if(dragging && paper.hasPointerCapture(e.pointerId)) point(e);};
    paper.onlostpointercapture=()=>{dragging=false;};
    // Угол и положение меняют только вид на листе. При переносе двигаем
    // рамку, а на отпускании проверяем границы и сохраняем сдвиг в мм.
    function moveSection(dx,dy) {
      offsetX.value=dx; offsetY.value=dy;
      if (!result || result.target) { refresh(()=>update(at)); return; }
      const choice={...result,offsetX:dx,offsetY:dy};
      const moved=cuts.build(part,choice,null,cuts.source(page));
      if (!moved.sheet) {
        offsetX.value=result.offsetX || 0;
        offsetY.value=result.offsetY || 0;
        message(moved.error+' Сохранено предыдущее положение.',true);
        return;
      }
      previewList=previewList.map(q=>q.uid===uid ? choice : q);
      result=choice;
      detail=moved.rect;
      display(moved.sheet);
      message('Чтобы разрез попал в KOMPAS Build, нажмите «'+save.textContent+'».');
    }
    offsetX.onchange=offsetY.onchange=()=>moveSection(+offsetX.value,+offsetY.value);
    el('.mv-reset-offset').onclick=()=>moveSection(0,0);
    let start;
    handle.onpointerdown=e=>{
      if (e.button!==0 || start) return;
      start={x:e.clientX,y:e.clientY,id:e.pointerId};
      handle.setPointerCapture(e.pointerId);
      handle.classList.add('mv-moving');
    };
    handle.onpointermove=e=>{
      if (start?.id!==e.pointerId) return;
      handle.style.transform='translate('+(e.clientX-start.x)+'px,'+(e.clientY-start.y)+'px)';
    };
    handle.onpointerup=e=>{
      if (start?.id!==e.pointerId || !result) return;
      const {width,height}=paper.getBoundingClientRect();
      const dx=(e.clientX-start.x)*crop.w/width, dy=(start.y-e.clientY)*crop.h/height;
      if (dx || dy) moveSection(fmt(+offsetX.value+dx),fmt(+offsetY.value+dy));
    };
    handle.onlostpointercapture=()=>{
      start=null;
      handle.style.transform='';
      handle.classList.remove('mv-moving');
    };
    for (const button of host.querySelectorAll('.mv-motor button')) button.onclick=()=>{
      clip.checked=true;
      side=1;
      const next=motorPlane(+button.dataset.axis===0);
      if (d) {
        const i=d.sh.cutViews.findIndex(v=>v.part===part.id && [v.u,v.v].includes(next.axis));
        views.value=i;
        switchView(next);
      } else projection(next);
    };
    parts.onchange=()=>select();
    function refresh(change) {
      const rebuild=!!result || pending;
      change();
      if (rebuild && !build.disabled) build.click();
    }
    function switchView(position) {
      restore();
      const others=list.filter(q=>q.uid!==uid && q.target);
      d=+views.value<0 ? null:cuts.source(main);
      if (d && others.length) d=cuts.compose(part,others,d).sheet || d;
      dest.options[0].disabled=!d && !(selectedIds && main);
      dest.value=d?placement:'album';
      if (d) display(d);
      formats();
      clip.checked=true;
      projection(position);
    }
    views.onchange=()=>refresh(()=>switchView());
    axes.onchange=()=>refresh(()=>{clip.checked=true; changeAxis();});
    function keep(dir) {
      side=dir===screenDirection(1)?1:-1;
      clip.checked=true;
      refresh(()=>update(at));
    }
    before.onclick=()=>keep(-1);
    after.onclick=()=>keep(1);
    dest.onchange=()=>refresh(()=>{
      placement=dest.value;
      if (selectedIds && main && (placement==='here')!==!!d) {
        // Если ось есть на чертеже сборки, сохраняем и линию, и сторону.
        const original=cuts.source(main);
        const i=original.sh.cutViews.findIndex(v=>v.part===part.id && [v.u,v.v].includes(axis));
        if (placement==='album') views.value=-1;
        else if (i>=0) views.value=i;
        else views.selectedIndex=0;
        switchView({axis,at});
      } else { formats(); update(at); }
    });
    separate.onclick=()=>{
      draftFormats.album=format.value;
      dest.value='album';
      dest.onchange();
      if (!build.disabled) build.click();
    };
    clip.onchange=()=>render.plane(clip.checked?current():null);
    range.oninput=()=>{clip.checked=true;update(+range.value);};
    number.oninput=()=>{clip.checked=true;update(number.valueAsNumber,true);};
    el('.mv-center').onclick=()=>{clip.checked=true;update(fmt((+range.min + +range.max)/2));};
    el('.mv-expand').onclick=()=>{
      const large=host.classList.toggle('mv-large');
      el('.mv-expand').textContent=large?'Свернуть':'На весь экран';
      if (view) mark();
    };
    build.onclick=()=>{
      if (result) { restore(); mark(); message(''); return; }
      const token=++generation;
      pending=true;
      build.disabled=true;
      message('Строю разрез и проверяю место на листе…');
      requestAnimationFrame(()=>setTimeout(()=>{
        if (token!==generation || !host.isConnected) return;
        try {
          const choice=current();
          previewList=list.filter(e=>e.uid!==uid).concat(choice).sort((a,b)=>a.uid-b.uid);
          let q;
          if (choice.target) {
            const inline=previewList.filter(e=>e.target).map(e=>({...e,format:choice.format}));
            const group=cuts.compose(part,inline,main);
            if (!group.sheet) {
              message(group.error,true);
              if (choice.format) {
                separate.textContent='Показать отдельно на '+root.DRWCORE.fmtName(choice.format);
                separate.hidden=false;
              }
              return;
            }
            q={...group.results.find(r=>r.uid===uid),sheet:group.sheet};
            previewList=previewList.map(e=>e.target?{...e,format:choice.format,
              letter:group.results.find(r=>r.uid===e.uid).letter}:e);
          } else q=cuts.build(part,choice,null,d?undefined:ref);
          if (!q.sheet) { message(q.error,true); return; }
          clip.checked=true;
          render.plane(choice);
          zoom(false);
          result=choice;
          detail=q.rect;
          display(q.sheet);
          paper.classList.add('mv-ready');
          el('.mv-tip').textContent='Разрез '+q.letter+'–'+q.letter+' · масштаб '+q.scale+' · '+root.DRWCORE.fmtName(q.sheet.fmt)+' · '+(choice.target?'исходный чертёж':'новый лист');
          if (!choice.target) el('.mv-tip').textContent+='. Перетащите разрез по листу или укажите сдвиг в миллиметрах.';
          build.textContent='Изменить линию';
          save.textContent=active?'Сохранить изменения':choice.target?'Сохранить на чертеже':'Добавить в альбом';
          const warning=q.sheet.sectionWarning;
          message((warning?warning+' ':'')+'Чтобы разрез попал в KOMPAS Build, нажмите «'+save.textContent+'».',!!warning);
          if (warning) {
            separate.textContent='Показать отдельно на '+root.DRWCORE.fmtName(choice.format);
            separate.hidden=false;
          }
          save.hidden=false;
        } catch (e) { console.error(e); message('Не удалось построить разрез. Выберите другую плоскость.',true); }
        finally {pending=false;build.disabled=false;}
      },0));
    };
    scale.onchange=()=>{scaleEdited=true;refresh(()=>update(at));};
    // Ориентация листа нужна только отдельному листу: исходный чертёж не меняется.
    for (const name of ['layout','turn','angle','orient']) el('.mv-'+name).onchange=()=>refresh(()=>{
      if (d) update(at);
      else changeAxis(at);
    });
    format.onchange=()=>refresh(()=>{
      // При первом переходе на другой способ размещения сохраняем явный
      // выбор пользователя, если там ещё нет собственного формата.
      draftFormats[dest.value]=draftFormats.recent=format.value;
      if (d) update(at);
      else changeAxis(at);
    });
    save.onclick=()=>{if(result) apply(part,previewList,result);};
    del.onclick=()=>{if(active) apply(part,list.filter(q=>q.uid!==uid),null);};
    const events=new AbortController();
    document.addEventListener('keydown',e=>{
      if (e.key==='Escape' && !picker.open && host.classList.contains('mv-large')) el('.mv-expand').click();
    },{signal:events.signal});
    const cleanup=new MutationObserver(()=>{
      if (!host.isConnected) {
        cleanup.disconnect(); events.abort(); render.destroy(); generation++;
      }
    });
    cleanup.observe(document.body,{childList:true,subtree:true});
    select(options.initial,options.uid);
    return { select };
  }
  root.MODEL_VIEW = { bind, section, operations:geometry.operations };
})(window);
