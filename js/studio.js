/* Представление «Студия». Все действия используют вкладки и данные текущего расчёта. */
(function () {
  'use strict';
  const $ = sel => document.querySelector(sel);
  const icons = {
    cube: 'M12 2 3 7v10l9 5 9-5V7L12 2ZM3 7l9 5 9-5M12 12v10M7.5 4.5l9 5v4',
    data: 'M3 6h3m5 0h10M3 12h10m5 0h3M3 18h3m5 0h10M6 6a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0Zm7 6a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0Zm-7 6a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0Z',
    kin: 'M3 19V5m0 14h18M6 14l4-5 4 3 6-7m-5 0h5v5',
    mat: 'm2 7 10-5 10 5-10 5L2 7zm0 5 10 5 10-5M2 17l10 5 10-5',
    gear: 'm10 3 .6-1h2.8l.8 2.5 2.3 1L19 4.4l2 2-1.3 2.5.8 2.2 1.5.6v2.6l-2.4.8-1 2.1.9 2.2-2 2-2.2-1.3-2.1.7L12 22H9.8L9 19.7 7 18.6l-2.4.8-1.8-2.2L4 15l-.8-2.1L2 12V9.5l2.4-.7 1-2.1-.7-2 2.1-1.8L9 4.1 10 3ZM16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
    shaft: 'M2 9h5v6H2zM7 6h10v12H7zM17 9h5v6h-5M10 6v12m4-12v12',
    check: 'M21 12a9 9 0 1 1-9-9 9 9 0 0 1 9 9ZM8 12l3 3 5-6',
    other: 'M19 14a7 7 0 1 1-14 0c0-4 7-12 7-12s7 8 7 12ZM9 14a3 3 0 0 0 3 3',
    kompas: 'M9 5a3 3 0 1 0 6 0 3 3 0 0 0-6 0Zm1 3L4 22m10-14 6 14M3 12q9 9 18 0',
    drawings: 'M2 4h20v16H2zM6 15l6-6v6H6Zm10 0h2m-2-3h2m-2-3h2',
    report: 'M5 2h9l5 5v15H5zM14 2v6h5M9 12h6m-6 4h6',
    arrow: 'M4 12h16m-7-7 7 7-7 7',
    info: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 11v5m0-9v.4',
    motor: 'M5 7h12l2 3v7H5zM2 9v6m17-2h3M8 4h6M8 10v4m4-4v4m4-4v4M5 20h14'
  };
  const icon = id => `<svg class="st-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[id]}"/></svg>`;
  const action = (id, label, name, cls = '') => `<button type="button" class="st-only st-action ${cls}" data-st-action="${id}">${icon(name)}${label}</button>`;

  let pending;
  // Файлы КОМПАС готовятся асинхронно. Переходим к нужному блоку после его отрисовки.
  function jump(tab) {
    if (!pending) return;
    if (pending.tab !== tab) { pending = null; return; }
    const el = $(pending.selector);
    if (!el) return;
    pending = null;
    if (el.tagName === 'DETAILS') el.open = true;
    requestAnimationFrame(() => {
      if (!el.isConnected || document.documentElement.dataset.style !== 'studio') return;
      el.tabIndex = -1;
      el.focus({ preventScroll: true });
      el.scrollIntoView({ block: 'start' });
    });
  }

  function navigation(S, go) {
    $('.brand').insertAdjacentHTML('beforeend', `<div class="st-only st-logo">${icon('cube')}</div>
      <div class="st-only st-name"><b>Основы проектирования</b><small>Курсовой проект</small></div>`);
    const labels = { data: 'Проект', kin: 'Расчёты', kompas: 'Документация' };
    for (const link of document.querySelectorAll('.rail a[data-tab]')) {
      const id = link.dataset.tab;
      if (labels[id]) link.insertAdjacentHTML('beforebegin', `<div class="st-only st-group">${labels[id]}</div>`);
      link.insertAdjacentHTML('afterbegin', `<span class="st-only st-nav">${icon(id)}</span>`);
    }
    $('#rail-foot').insertAdjacentHTML('beforebegin',
      action('drawings', 'Чертежи', 'drawings') + action('model', '3D и разрезы', 'cube') + action('report', 'Отчёт Word', 'report') +
      `<div class="st-only st-motor">${icon('motor')}<div><small>Электродвигатель</small><b></b><span></span></div></div>`);
    const targets = {
      drawings: {tab: 'kompas', selector: '.dw-top'},
      model: {tab: 'kompas', selector: '#model-view'},
      report: {tab: 'data', selector: '.set-rep'}
    };
    document.addEventListener('click', e => {
      const btn = e.target.closest('[data-st-action]');
      if (!btn) return;
      const id = btn.dataset.stAction;
      if (id === 'kin') return go('kin');
      if (id === 'info') {
        const open = $('.sheet-head').classList.toggle('st-expanded');
        btn.setAttribute('aria-expanded', String(open));
        return;
      }
      pending = targets[id];
      if (S.tab === pending.tab) jump(S.tab);
      else go(pending.tab);
    });
  }

  function summary(head, P, R) {
    head.classList.add('st-cover');
    head.insertAdjacentHTML('beforeend', `<div class="st-only st-summary">
        <div class="st-meta">Задание ${Number(P.task)}<i></i>Вариант ${Number(P.v)}
          ${action('info', 'Условие', 'info')}</div>
        <h1></h1>
        <div class="st-actions">${action('kin', 'К расчётам', 'arrow', 'primary')}${action('drawings', 'Чертежи', 'drawings')}</div>
      </div><div class="st-only st-illustration" aria-hidden="true"><canvas class="st-gears" width="840" height="458"></canvas></div>`);
    $('.st-summary h1').textContent = window.DATA.TASKS[P.task].title;
    $('.sheet-head .lead').id = 'st-condition';
    const info = $('[data-st-action="info"]');
    info.setAttribute('aria-controls', 'st-condition');
    info.setAttribute('aria-expanded', 'false');
    const labels = { listNo: '№ по списку', Pout: 'Выходная мощность', Kg: 'Доля года', Kc: 'Доля суток', load: 'График нагрузки' };
    for (const [id, text] of Object.entries(labels)) {
      const label = $(`label[for="f-${id}"]`);
      label.insertAdjacentHTML('beforeend', `<span class="st-only st-label">${text}</span>`);
      label.lastChild.title = label.firstChild.textContent;
    }
    $('#f-load').insertAdjacentHTML('afterend', '<small class="st-only st-format">Доли момента и времени. Пары разделяйте знаком «;».</small>');
    updateResults(P, R);
    animateGears(head);
  }

  function updateResults(P, R) {
    $('.st-plot')?.remove();
    $('.st-insights')?.remove();
    // Высота ступени — относительный момент, ширина — доля времени.
    const total = P.load.reduce((s, [, t]) => s + Number(t), 0);
    const max = Math.max(1, ...P.load.map(([k]) => Number(k)));
    if (total > 0) {
      const bars = P.load.map(([k, t]) => `<i style="width:${100 * t / total}%;height:${100 * k / max}%"></i>`).join('');
      $('#f-load').insertAdjacentHTML('afterend', `<span class="st-only st-plot" aria-hidden="true">${bars}</span>`);
    }
    if (R && R.motor && R.K) insights(P, R);
  }

  // Величины взяты из того же кинематического расчёта, что и пояснительная записка.
  let metric = 'T', prevBars = [], prevEfficiency = 0;
  const canMove = () => !matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fmt = n => n.toLocaleString('ru-RU', { maximumFractionDigits: 1 });
  function insights(P, R) {
    const ids = P.task === 1 ? ['1B', '1T', '2T'] : P.task === 6 ? ['I','II','III','IV'] : ['I','II','III'];
    const names = ['I', 'II', 'III', 'IV'];
    const percent = R.eta * 100;
    const panel = document.createElement('aside');
    panel.className = 'st-only st-insights';
    panel.setAttribute('aria-label', 'Результаты расчёта');
    panel.innerHTML = `<div class="st-machine">
        <div class="st-efficiency">
          <svg viewBox="0 0 120 120" aria-hidden="true">
            <defs><linearGradient id="st-eff" x1="0" x2="1" y1="0" y2="1">
              <stop stop-color="#00d9bc"/><stop offset="0.48" stop-color="#04aaff"/><stop offset="1" stop-color="#445bff"/>
            </linearGradient></defs>
            <circle cx="60" cy="60" r="52" stroke="var(--line)"/>
            <circle class="st-fill" cx="60" cy="60" r="52" pathLength="100" stroke="url(#st-eff)"
              stroke-linecap="round" stroke-dasharray="100" stroke-dashoffset="${100 - percent}" transform="rotate(-90 60 60)"/>
          </svg>
          <div><b>${fmt(percent)}%</b><small>КПД</small></div>
        </div>
        <div class="st-machine-type"><small>Электродвигатель</small><strong></strong>
          <span>${fmt(R.motor.P)} кВт · ${fmt(R.motor.n)} мин⁻¹</span></div>
      </div>
      <div class="st-distribution">
        <div class="st-chart-head"><strong>Параметры валов</strong><span></span></div>
        <div class="st-metric" role="group" aria-label="Параметр вала">
          <button type="button" data-metric="T">Момент</button><button type="button" data-metric="n">Частота</button>
        </div>
        <div class="st-values" aria-live="polite"></div>
      </div>`;
    panel.querySelector('strong').textContent = R.motor.type;
    function update() {
      const values = ids.map(id => Number(R.K[metric + id]));
      const max = Math.max(...values);
      panel.querySelector('.st-chart-head span').textContent = metric === 'T' ? 'Н·м' : 'мин⁻¹';
      for (const btn of panel.querySelectorAll('button')) btn.setAttribute('aria-pressed', String(btn.dataset.metric === metric));
      const heights = values.map(v => max ? v / max * 100 : 0);
      panel.querySelector('.st-values').innerHTML = values.map((value, i) => `<div class="st-column">
        <div class="st-bar" style="height:${heights[i]}%"><b>${fmt(value)}</b></div>
        <small>${names[i]}</small></div>`).join('');
      if (canMove()) panel.querySelectorAll('.st-bar').forEach((el, i) => {
        el.animate([{ height: (prevBars[i] || 0) + '%' }, { height: el.style.height }],
          { duration: 540, delay: i * 55, easing: 'cubic-bezier(.22,1,.32,1)', fill: 'backwards' });
      });
      prevBars = heights;
    }
    panel.querySelector('.st-metric').onclick = e => {
      if (!e.target.dataset.metric || e.target.dataset.metric === metric) return;
      metric = e.target.dataset.metric;
      update();
    };
    $('.data-page').append(panel);
    update();
    if (canMove()) panel.querySelector('.st-fill').animate(
      [{strokeDashoffset: 100 - prevEfficiency}, {strokeDashoffset: 100 - percent}],
      {duration: 840, easing: 'cubic-bezier(.22,1,.32,1)'});
    prevEfficiency = percent;
  }

  // Спрайт подгружается только при первом наведении, в покое остаётся статичный WebP.
  let atlas;
  function animateGears(head) {
    const gears = head.querySelector('.st-gears');
    let target = 0, pos = 0, frame = 0, raf = 0, last = 0;
    function tick(time) {
      raf = 0;
      if (!head.isConnected || !atlas?.naturalWidth) return;
      const active = document.documentElement.dataset.style === 'studio' && canMove();
      if (!active) target = pos = 0;
      const dt = Math.min(32, time - last);
      last = time;
      pos += Math.sign(target - pos) * Math.min(dt / 12, Math.abs(target - pos) * (1 - Math.exp(-dt / 74)));
      const current = Math.round(pos);
      if (current !== frame) {
        const ctx = gears.getContext('2d');
        const { width: w, height: h } = gears;
        // 7 × 6 кадров. Вырезаем в исходном разрешении без округления позиции на экране.
        ctx.clearRect(0, 0, w, h);
        if (current) ctx.drawImage(atlas, current % 7 * w, Math.floor(current / 7) * h, w, h, 0, 0, w, h);
        gears.classList.toggle('st-spinning', current !== 0);
        frame = current;
      }
      if (Math.abs(target - pos) > .05) play();
    }
    const play = () => { if (!raf) raf = requestAnimationFrame(tick); };
    head.addEventListener('pointermove', e => {
      if (!canMove() || document.documentElement.dataset.style !== 'studio') return;
      if (!atlas) {
        atlas = new Image();
        atlas.src = 'img/studio-gears-motion.webp';
      }
      if (!atlas.complete) atlas.onload = play;
      const box = head.getBoundingClientRect();
      const x = (e.clientX - box.left) / box.width;
      target = Math.min(41, Math.max(0, 41 * (x - .1) / .86));
      head.style.setProperty('--beam', (x * 100) + '%');
      play();
    });
    head.addEventListener('pointerleave', () => {
      target = 0;
      head.style.removeProperty('--beam');
      play();
    });
  }

  function render(S, go, edited = false) {
    if (document.documentElement.dataset.style !== 'studio') { pending = null; return; }
    if (!$('.st-logo')) navigation(S, go);
    const motor = S.R && S.R.motor;
    $('.st-motor').hidden = !motor;
    if (motor) {
      $('.st-motor b').textContent = motor.type;
      $('.st-motor span').textContent = `${window.F.fnum(motor.P, 0)} кВт · ${motor.n} мин⁻¹`;
    }
    const head = $('#main .sheet-head');
    if (!head) return;
    const main = $('#main');
    if (main.dataset.stPage !== S.tab) {
      head.closest('.sheet').classList.add('st-enter');
      main.dataset.stPage = S.tab;
    }
    if (S.tab === 'data' && !head.querySelector('.st-summary')) summary(head, S.P, S.R);
    else if (S.tab === 'data' && edited) updateResults(S.P, S.R);
    if (S.tab === 'kompas' && !head.querySelector('.st-actions')) {
      head.insertAdjacentHTML('beforeend', `<div class="st-only st-actions">${action('drawings', 'Чертежи', 'drawings', 'primary')}${action('model', '3D и разрезы', 'cube')}</div>`);
    }
    jump(S.tab);
  }
  window.OP_STUDIO = { render };
})();
