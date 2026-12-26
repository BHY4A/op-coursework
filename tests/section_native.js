'use strict';
// node tests/section_native.js — геометрия листов в настоящем 30_drawings.py
// после выполнения API5/7 в эмуляторе, в том числе при отключённых размерах.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync } = require('node:child_process');
const assert = require('node:assert/strict');
const ctx = require('./load').load(), K = ctx.KOMPAS;
const P = require('./cases').params(ctx.TASKS_CALC, 4), R = ctx.TASKS_CALC.task1(P);
const shaft = K.sectionModel(R, P, {}).parts.find(p => p.id === 'val_II');
const b = ctx.MODEL_GEOMETRY.box(shaft);
const choices = {
  val_II: [{ uid: 1, axis: 0, at: (b[0]+b[3])/2, format: 'A2', side: -1, turn: 27.5 }],
  '@motor': [{ uid: 1, axis: 1, at: 0, format: 'A3', side: 1, turn: 32.5 }],
  koleso_kon: [{ uid: 1, axis: 2, at: 0, format: 'A2', view: 1, target: 'koleso_kon', letter: 'Ж' }]
};
const T = { modelCuts: { [P.task+'-'+P.v]: choices } };
const macro = K.files(R, P, T).find(f => f.path === '30_drawings.py').gen();
const payload = JSON.parse(macro.match(/DATA = json\.loads\(r"""([\s\S]*?)"""\)/)[1]);
const sections = payload.sheets.filter(s => s.hasSections);
assert.equal(sections.length, 3);
for (const [part, [q]] of Object.entries(choices)) {
  const sheet = sections.find(s => q.target ? s.file === q.target+'.cdw' : s.model3d?.part === part);
  assert.ok(sheet?.p.some(p => p[0] === 'H'), part);
  if (!q.target) {
    for (const key of ['axis', 'at', 'side', 'turn']) assert.equal(sheet.model3d[key], q[key], key);
    assert.ok(!sheet.p.some(p => p[0] === 'T' && p[5].includes('°')), part);
  }
}
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kompas-section-'));
const file = path.join(tmp, '30_drawings.py');
try {
  fs.writeFileSync(file, macro);
  const py = process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
  execFileSync(py, ['-B', path.join(__dirname, 'kompas_emu', 'section_native.py'), file, tmp],
    { stdio: 'inherit', env: { ...process.env, PYTHONUTF8: '1' } });
} finally {
  if (path.dirname(fs.realpathSync(tmp)) === fs.realpathSync(os.tmpdir()) && path.basename(tmp).startsWith('kompas-section-'))
    fs.rmSync(tmp, { recursive: true, force: true });
}
