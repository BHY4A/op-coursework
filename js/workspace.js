/* Общее рабочее пространство. Ссылки и команды ведут к действующим элементам утилиты. */
(function () {
  'use strict';
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const app = root.dataset.app;
  const $ = (s, el = document) => el.querySelector(s);
  const all = (s, el = document) => [...el.querySelectorAll(s)];
  const active = () => root.dataset.style === 'studio';
  const motion = () => !matchMedia('(prefers-reduced-motion: reduce)').matches;
  const icons = {
    panel: 'M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM9 4v16M5 8h1m-1 4h1',
    time: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 6v6l4 2',
    share: 'M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2m3 4a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2',
    book: 'M3 5q5-2 9 1 4-3 9-1v14q-5-2-9 1-4-3-9-1zM12 6v14',
    theme: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 3v18',
    search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6',
    data: 'M3 6h3m5 0h10M3 12h10m5 0h3M3 18h3m5 0h10M6 6a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0Zm7 6a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0Zm-7 6a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0Z',
    motor: 'M5 7h12l2 3v7H5zM2 9v6m17-2h3M8 4h6M8 10v4m4-4v4m4-4v4M5 20h14',
    robot: 'M5 6h14a2 2 0 0 1 2 2v10H3V8a2 2 0 0 1 2-2ZM12 3v3M7 18v3m10-3v3M8 10v2m8-2v2m-6 3h4',
    leaf: 'M20 3C11 4 2 5 4 15c2 6 12 6 15-3 1-3 1-6 1-9ZM3 21 15 9M9 15h5',
    chart: 'M3 4v16h18M6 15l4-6 4 4 6-8',
    waves: 'M2 12c4 0 4-8 7-8s3 16 6 16 3-8 7-8',
    lab: 'M9 3h6m-5 0v7l-6 9q-1 2 2 2h12q3 0 2-2l-6-9V3M8 14h8',
    blocks: 'M3 3h7v7H3zM14 14h7v7h-7zM14 6h4v4M6 14v4h4',
    info: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 11v5m0-9v.4',
    grid: 'M3 4h18v16H3zM3 9h18M3 14h18M10 9v11',
    arrow: 'M4 12h16m-7-7 7 7-7 7',
    up: 'M12 20V4m-7 7 7-7 7 7',
    report: 'M5 2h9l5 5v15H5zM14 2v6h5M9 12h6m-6 4h6',
    save: 'M5 4h14l2 5v11H3V9l2-5ZM3 9h5l1 3h6l1-3h5',
    check: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM8 12l3 3 5-6',
    close: 'M6 6l12 12M6 18 18 6'
  };
  const icon = key => `<svg class="st-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[key]}"/></svg>`;
  const projects = {
    'sapr-labs': ['Электропривод', 'Лабораторные работы 1–6', 'motor', 'Расчёт и моделирование электропривода', ['motor','waves','chart','blocks','check','lab']],
    'krrs-robot': ['Робот-балансир', 'Система управления · LQR', 'robot', 'Управление роботом-балансиром', ['robot','blocks','waves','chart','info']],
    'eco-pdv': ['Промышленная экология', 'Расчёт выбросов и сбросов', 'leaf', '', ['lab','waves','check','grid']]
  };
  const ecoTitles = {1:'Рассеивание выбросов и ПДВ', 2:'Выбросы вентиляционной установки',
    3:'Расчёт выбросов и ПДВ', 4:'Продукты сгорания ДВС', 8:'Экономический ущерб', 9:'Очистка сточных вод'};
  const project = projects[app];
  const button = (cmd, glyph, title, cls = '') => `<button type="button" class="st-only st-action ${cls}" data-jump="${cmd}">${icon(glyph)}${title}</button>`;
  function move(el) {
    if (!el) return;
    // Сначала показываем и раскрываем все уровни, включая вложенные настройки.
    const opened = [];
    for (let box = el.closest('details'); box; box = box.parentElement?.closest('details')) {
      if (!box.open) {
        box.classList.add('st-reveal');
        box.open = true;
        opened.push(box);
      }
    }
    requestAnimationFrame(() => {
      if (el.isConnected) {
        if (!el.matches('button, input, select, textarea, a, [tabindex]')) el.tabIndex = -1;
        el.focus({preventScroll:true});
        el.scrollIntoView({block:'start', behavior:motion() ? 'smooth' : 'instant'});
      }
      opened.forEach(box => box.classList.remove('st-reveal'));
    });
  }
  function section(selector) {
    if (!$(selector)) $('#rail [data-tab="data"]')?.click();
    requestAnimationFrame(() => move($(selector)));
  }
  function navigation() {
    const data = $('#rail [data-tab="data"]');
    if (!data || !active()) return;
    if (project && !$('.st-logo')) {
      $('.brand').insertAdjacentHTML('beforeend', `<div class="st-only st-logo">${icon(project[2])}</div>
        <div class="st-only st-name"><b>${project[0]}</b><small>${project[1]}</small></div>`);
    }
    const foot = $('#rail-foot');
    if (!foot || $('#rail [data-jump="save"]')) return;
    if (project) {
      all('#rail a[data-tab]').forEach((a,i) => {
        if (i < 2) a.insertAdjacentHTML('beforebegin', `<div class="st-only st-group">${i ? (app==='sapr-labs' ? 'Лабораторные работы' : 'Этапы работы') : 'Проект'}</div>`);
        a.insertAdjacentHTML('afterbegin', `<span class="st-only st-nav">${icon(i ? project[4][i-1] || 'chart' : 'data')}</span>`);
      });
      foot.insertAdjacentHTML('beforebegin','<div class="st-only st-group">Документация</div>' + button('report','report','Отчёт и файлы'));
    }
    const before = $('#rail .st-motor') || foot;
    before.insertAdjacentHTML('beforebegin', button('save','save','Сохранения'));
  }
  function cover() {
    if (!active() || !project) return;
    const head = $('#main .sheet-head');
    if (!head) return;
    const id = $('#rail [aria-current="page"]')?.dataset.tab;
    if (id !== $('#main').dataset.stPage) {
      head.closest('.sheet').classList.add('st-enter');
      $('#main').dataset.stPage = id;
    }
    if (!$('#main .data-page')) return;
    if (!head.querySelector('.st-summary')) {
      head.classList.add('st-cover');
      head.insertAdjacentHTML('beforeend', `<div class="st-only st-summary">
        <div class="st-meta"><span></span><i></i><span></span>${button('info','info','Условие')}</div>
        <h1></h1>
        <div class="st-actions">${button('calc','arrow','К расчётам','primary')}${button('report','report','Отчёт и файлы')}</div>
        </div><div class="st-only st-illustration" aria-hidden="true"><img src="img/studio.webp" width="1000" height="500" alt="" fetchpriority="high"></div>`);
      const info = $('[data-jump="info"]', head);
      info.setAttribute('aria-expanded','false');
      info.setAttribute('aria-controls','st-condition');
      head.firstElementChild.id = 'st-condition';
    }
    const task = $('#task-sel');
    const [label, variant] = all('.st-meta > span',head);
    label.textContent = task ? 'Задача ' + task.selectedOptions[0].textContent : app === 'sapr-labs' ? 'ЛР 1–6' : 'Регулятор LQR';
    variant.textContent = $('h1',head.firstElementChild).textContent;
    $('.st-summary h1',head).textContent = task ? ecoTitles[task.value] || project[0] : project[3];
    $('[data-jump="calc"]',head).disabled = !!$('.data-page .dact [id^="go-"]')?.disabled;
  }
  function execute(cmd, source) {
    if (cmd === 'info') {
      const open = source.closest('.st-cover').classList.toggle('st-expanded');
      source.setAttribute('aria-expanded', String(open));
    }
    if (cmd === 'calc') $('.data-page .dact [id^="go-"]')?.click();
    if (cmd === 'report') section('.set-rep');
    if (cmd === 'save') section('.set-saves');
    if (cmd === 'up') move($('#main'));
  }
  // Запоминаем только идентификаторы разделов, без исходных данных расчёта.
  const historyKey = app + '-studio-recent';
  let recent = [], lastTab, lastVariant;
  try {
    const saved = JSON.parse(localStorage.getItem(historyKey));
    if (Array.isArray(saved)) recent = saved.filter(v => typeof v === 'string').slice(0,4);
  } catch {}
  function trackPage() {
    if (!active()) return;
    const tab = $('#rail a[aria-current="page"]')?.dataset.tab;
    if (!tab) return;
    const variant = [$('#task-sel')?.value, $('#var-sel')?.selectedOptions[0]?.textContent].join('/');
    if (tab !== lastTab) {
      recent = [tab, ...recent.filter(id => id !== tab)].slice(0,4);
      try { localStorage.setItem(historyKey, JSON.stringify(recent)); } catch {}
    } else if (lastVariant !== variant && motion()) {
      $('.sheet')?.classList.add('st-variant');
      $('.var-box')?.animate([{scale:'.97'}, {scale:'1.025',offset:.45}, {scale:'1'}],
        {duration:320, easing:'ease-out'});
    }
    lastVariant = variant;
    lastTab = tab;
  }
  function sidebar() {
    const toggle = document.createElement('button');
    toggle.className = 'st-only icon-btn st-sidebar';
    toggle.type = 'button';
    toggle.innerHTML = icon('panel');
    toggle.setAttribute('aria-controls','rail');
    $('.brand').before(toggle);
    const width = matchMedia('(min-width:1101px)');
    let wide = false;
    try { wide = localStorage.getItem('suite-wide') === '1'; } catch {}
    function update() {
      const hide = active() && width.matches && !root.classList.contains('mdoc-on') && wide;
      root.classList.toggle('st-wide',hide);
      toggle.title = hide ? 'Показать боковую панель' : 'Скрыть боковую панель';
      toggle.setAttribute('aria-expanded',String(!hide));
      toggle.setAttribute('aria-label',toggle.title);
    }
    toggle.onclick = () => {
      wide = !wide;
      try { localStorage.setItem('suite-wide', wide ? '1' : '0'); } catch {}
      update();
    };
    width.addEventListener('change', update);
    window.addEventListener('suite:style', update);
    window.addEventListener('storage', e => {
      if (e.key === 'suite-wide') { wide = e.newValue === '1'; update(); }
    });
    new MutationObserver(update).observe(root,{attributes:true,attributeFilter:['class']});
    update();
  }
  // Поиск строится при открытии из доступных разделов, без копии текста расчётов.
  function search() {
    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'st-only st-search';
    trigger.title = 'Найти раздел, параметр или действие (Ctrl + K)';
    trigger.setAttribute('aria-label', trigger.title);
    trigger.setAttribute('aria-keyshortcuts', 'Control+K Meta+K');
    trigger.innerHTML = icon('search') + '<span>Найти</span><kbd>Ctrl K</kbd>';
    $('.var-ctl').before(trigger);
    const dialog = document.createElement('dialog');
    dialog.className = 'st-finder';
    dialog.setAttribute('aria-label','Поиск по утилите');
    dialog.innerHTML = `<div class="st-query">${icon('search')}<input type="search" aria-label="Раздел, параметр или действие" autocomplete="off" placeholder="Раздел, параметр или номер варианта" role="combobox" aria-controls="st-results" aria-expanded="true" autofocus><button type="button" aria-label="Закрыть">${icon('close')}</button></div>
      <div class="st-shortcuts" role="group" aria-label="Быстрые действия"></div>
      <div id="st-results" role="listbox" aria-label="Результаты поиска"></div><footer>↑ ↓ Выбор <span>Enter Открыть</span><span>Esc Закрыть</span></footer>`;
    document.body.append(dialog);
    const input = $('input',dialog), list = $('#st-results',dialog), quick = $('.st-shortcuts',dialog);
    const normalize = value => value.toLowerCase().replace(/ё/g,'е').replace(/\s+/g,' ').trim();
    let entries, shown, index;
    function select(i) {
      const n = shown.length;
      input.removeAttribute('aria-activedescendant');
      if (!n) return;
      index = (i+n)%n;
      const row = list.children[index];
      list.querySelector('[aria-selected=true]')?.setAttribute('aria-selected', 'false');
      row.setAttribute('aria-selected','true');
      input.setAttribute('aria-activedescendant',row.id);
      row.scrollIntoView({block:'nearest'});
    }
    function filter() {
      const query = normalize(input.value);
      const words = query.split(' ');
      quick.hidden = !!query;
      shown = entries.filter(e => (!e.command || query) && words.every(w => e.key.includes(w)));
      // Номер выбирается из текущего списка, с теми же ограничениями, что и в шапке.
      const number = query.match(/^(?:№|вариант|номер)?\s*(\d{1,3})$/)?.[1];
      if (number) {
        const select = $('#var-sel');
        const option = Array.from(select.options).find(o => !o.disabled && +o.value === +number);
        if (option && !select.disabled) shown.unshift({
          text: (project ? 'Вариант ' : '№ ') + option.textContent,
          type: 'Перейти', glyph:'grid', run() {
            if (select.value === option.value) return;
            select.value = option.value;
            select.dispatchEvent(new Event('change', {bubbles:true}));
          }
        });
      }
      const task = $('#task-sel');
      if (task && query) {
        const option = Array.from(task.options).find(o => !o.disabled &&
          o.textContent === query.replace(/^задача\s*/, '').replace(',', '.'));
        if (option) shown.unshift({
          text: 'Задача ' + option.textContent + ' · ' + ecoTitles[option.value],
          type: 'Перейти', glyph:'leaf', run() {
            if (task.value === option.value) return;
            task.value = option.value;
            task.dispatchEvent(new Event('change', {bubbles:true}));
          }
        });
      }
      list.replaceChildren();
      shown.forEach((e, i) => {
        const row = document.createElement('div');
        row.id='st-result-'+i; row.dataset.index=i; row.setAttribute('role','option');
        const text = document.createElement('span');
        text.textContent = e.text;
        if (e.glyph instanceof SVGElement) row.append(e.glyph.cloneNode(true));
        else row.innerHTML = icon(e.glyph);
        row.append(text);
        const hint = document.createElement('small'); hint.textContent=e.type; row.append(hint);
        list.append(row);
      });
      if (!shown.length) list.textContent = 'Совпадений нет. Попробуйте другое слово.';
      list.scrollTop = 0; select(0);
    }
    function open() {
      entries = [];
      quick.replaceChildren();
      const add = (text,type,run,glyph='data',command=false) => entries.push({
        text:text.trim().replace(/\s+/g,' '),key:normalize(text),type,run,glyph,command
      });
      const shortcut = (glyph, name, text, run) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.innerHTML = icon(glyph);
        btn.append(name);
        btn.title = text;
        btn.onclick = () => { dialog.close(); run(); };
        quick.append(btn);
        add(text,'Действие',run,glyph,true);
      };
      shortcut('report','Отчёт','Отчёт и файлы Word',()=>section('.set-rep'));
      shortcut('save','Сохранения','Сохранения, экспорт и импорт',()=>section('.set-saves'));
      if ($('#mdoc-btn')) shortcut('book','Методичка','Методичка PDF',()=>$('#mdoc-btn').click());
      shortcut('share','Ссылка','Скопировать ссылку на расчёт',()=>$('#share').click());
      const links = all('#rail a[data-tab]:not([hidden])');
      const previous = recent.slice(1).map(id => links.find(a => a.dataset.tab === id)).filter(Boolean).slice(0,2);
      for (const a of [...previous,...links.filter(a=>!previous.includes(a))]) {
        const was = previous.includes(a);
        add($('.t',a).textContent, was ? 'Недавно' : 'Раздел',()=>a.click(),was ? 'time' : $('.st-icon',a) || 'grid');
      }
      if (!project) {
        add('Чертежи','КОМПАС',()=>$('#rail [data-st-action="drawings"]')?.click(),'grid');
        add('3D и разрезы','КОМПАС',()=>$('#rail [data-st-action="model"]')?.click(),'blocks');
      }
      for (const h of all('#main .sheet-body h2')) add(h.textContent,'На листе',()=>move(h));
      for (const l of all('#main .data-page .fld label[for]')) {
        const field = l.control;
        if (!field || field.disabled || field.type === 'hidden') continue;
        const name = $('.st-label', l)?.textContent || $('span', l)?.textContent || l.textContent;
        const symbol = $('.sym', l)?.textContent;
        add(symbol ? name + ' · ' + symbol : name,'Параметр',()=>move(field));
      }
      const panel = $('.st-sidebar');
      if (panel.offsetWidth) add(panel.title,'Вид',()=>panel.click(),'panel');
      add($('#theme').title,'Вид',()=>$('#theme').click(),'theme');
      add('Все утилиты','Главная',()=>location.assign('../'),'grid');
      for (const other of SUITE.APPS) if (other.id !== app) {
        add(other.name,'Утилита',()=>location.assign('../' + other.id + '/'),'arrow');
      }
      input.value = ''; dialog.showModal(); input.focus(); filter();
    }
    function accept(i) { if (shown[i]) { dialog.close(); shown[i].run(); } }
    trigger.onclick = open;
    $('button',dialog).onclick = () => dialog.close();
    dialog.onclick = e => { if (e.target === dialog) dialog.close(); };
    input.oninput = filter;
    dialog.onkeydown = e => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {e.preventDefault();select(index+(e.key === 'ArrowDown'?1:-1));}
      if (e.key === 'Enter' && e.target === input && !e.isComposing) {e.preventDefault();accept(index);}
    };
    list.onclick = e => {const option=e.target.closest('[role=option]');if (option) accept(+option.dataset.index);};
    document.addEventListener('keydown', e => {
      if (!active() || !(e.ctrlKey || e.metaKey) || e.code!=='KeyK' || e.altKey || e.shiftKey) return;
      if (dialog.open) { e.preventDefault(); dialog.close(); return; }
      if ($('.modal-back, dialog[open], [aria-modal=true]')) return;
      e.preventDefault();open();
    });
    window.addEventListener('suite:style',()=>{ if (dialog.open) dialog.close(); });
  }
  function init() {
    if (!$('#main') || !$('#rail')) return;
    sidebar();
    search();
    const theme=$('#theme');
    const describe = () => {
      const dark = root.dataset.theme ? root.dataset.theme==='dark' : matchMedia('(prefers-color-scheme: dark)').matches;
      theme.title = dark ? 'Включить светлую тему' : 'Включить тёмную тему';
      theme.setAttribute('aria-label',theme.title);
    };
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change',describe);
    new MutationObserver(describe).observe(root,{attributes:true,attributeFilter:['data-theme']});
    describe();
    document.addEventListener('click',e => {
      const btn = e.target.closest('[data-jump]');
      if (btn) execute(btn.dataset.jump,btn);
    });
    function update() {
      navigation();
      cover();
      trackPage();
    }
    new MutationObserver(update).observe($('#main'),{childList:true});
    new MutationObserver(navigation).observe($('#rail'),{childList:true});
    window.addEventListener('suite:style',() => queueMicrotask(update));
    const top = document.createElement('button');
    top.className='st-only st-up';top.type='button';top.title='К началу листа';top.setAttribute('aria-label',top.title);
    top.innerHTML=icon('up');top.dataset.jump='up';
    document.body.append(top);
    function scroll() {
      const hide = window.scrollY < window.innerHeight * .8;
      if (hide !== top.hidden) top.hidden = hide;
    }
    window.addEventListener('scroll',scroll,{passive:true});scroll();
    update();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',init); else init();
})();
