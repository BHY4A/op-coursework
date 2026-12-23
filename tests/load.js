/* tests/load.js — загрузка скриптов утилиты в Node (как в браузере, по порядку из index.html), без DOM.
   Интерфейс (app.js, suite.js, debug.js) не загружается — проверяется расчёт и построение листов. */
'use strict';
const fs = require('fs'), vm = require('vm'), path = require('path');

function load(root) {
  root = root || path.resolve(__dirname, '..');
  // В новых Node глобальные объекты доступны без прокси. Math, JSON и Date берём из самой VM.
  const ctx = vm.createContext(vm.constants?.DONT_CONTEXTIFY ?? {});
  Object.assign(ctx, { console, setTimeout, clearTimeout, requestAnimationFrame: f => setTimeout(f, 0), performance });
  ctx.window = ctx; ctx.globalThis = ctx; ctx.self = ctx;
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const scripts = [...html.matchAll(/<script src="(js\/[^"?]+)/g)].map(m => m[1]).filter(s => !/app\.js|suite\.js|debug\.js/.test(s));
  for (const s of scripts) vm.runInContext(fs.readFileSync(path.join(root, s), 'utf8'), ctx, { filename: s });
  return ctx;
}
module.exports = { load };
