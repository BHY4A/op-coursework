'use strict';
const { spawnSync } = require('node:child_process');

// В Windows python3.exe нередко является ссылкой на Microsoft Store.
const python = process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
function runPython(args, options = {}) {
  const result = spawnSync(python, args, {
    encoding: 'utf8', windowsHide: true, ...options,
    env: { ...process.env, PYTHONUTF8: '1', PYTHONIOENCODING: 'utf-8' }
  });
  if (result.error) throw result.error;
  if (result.signal) throw new Error(python + ' остановлен сигналом ' + result.signal);
  return result;
}

module.exports = { python, runPython };
