'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { all, params, plan } = require('./cases');
const { load } = require('./load');

test('Каждый вариант попадает ровно в одну группу', () => {
  const full = plan([]).list;
  assert.equal(full.length, 30);
  assert.deepEqual(full.slice(0, 3), [21, 11, 1]);
  for (let n = 1; n <= all.length; n++) {
    const groups = Array.from({ length: n }, (_, i) => plan(['--shard=' + (i + 1) + '/' + n]).list);
    assert.ok(groups.every(g => g.length >= Math.floor(30 / n) && g.length <= Math.ceil(30 / n)));
    assert.deepEqual(groups.flat().sort((a,b) => a-b), all);
  }
  assert.deepEqual(plan(['4','14']).list, [4,14]);
  assert.deepEqual(plan(['--update']).list, full);
});

test('Некорректный выбор и частичное обновление эталона запрещены', () => {
  for (const args of [['--shard=0/6'], ['--shard=3/2'], ['--shard=1/31'], ['--shard=abc'],
    ['--shard=1/6', '1'], ['--shard=1/6', '--update'], ['4','--update'], ['0'], ['31'], ['--typo']]) {
    assert.throws(() => plan(args));
  }
});

test('Три задания по десять разных вариантов, включая 06-07…06-10', () => {
  const { TASKS_CALC } = load();
  for (const no of all) {
    const p = params(TASKS_CALC, no);
    assert.equal(p.task, [1,3,6][Math.floor((no - 1) / 10)]);
    assert.equal(p.v, (no - 1) % 10 + 1);
  }
});
