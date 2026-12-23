'use strict';

// Номер в тестах сквозной. В списке студентов на сайте всего 26 строк.
const all = Array.from({ length: 30 }, (_, i) => i + 1);

function parseCases(token) {
  if (token === 'all') return all.slice();
  if (!/^\d+$/.test(token) || !all.includes(Number(token))) {
    throw new Error('Ожидается номер варианта 1–30 или all, получено ' + token);
  }
  return [Number(token)];
}

function params(TC, no) {
  if (!all.includes(no)) throw new Error('Неизвестный вариант ' + no);
  return TC.defaults(no, no > 26 ? { task: 6, v: no - 20 } : undefined);
}

function plan(args) {
  const update = args.includes('--update');
  const tokens = args.filter(a => a !== '--update');
  const shard = tokens.find(a => a.startsWith('--shard'));
  if (update && tokens.length) throw new Error('Эталон можно обновить только полным запуском');
  // Первыми на каждой машине стартуют варианты с повторной сборкой без
  // размеров, затем более долгие задания с цепью. В конце остаются лёгкие.
  const ordered = all.slice().sort((a, b) => Number(b % 10 === 1) - Number(a % 10 === 1) || b - a);
  if (shard) {
    const match = /^--shard=([1-9]\d*)\/([1-9]\d*)$/.exec(shard);
    if (!match || tokens.length !== 1 || +match[1] > +match[2] || +match[2] > all.length) {
      throw new Error('Укажите только --shard=i/n, где 1 ≤ i ≤ n ≤ ' + all.length);
    }
    const list = ordered.filter((_, i) => i % +match[2] === +match[1] - 1);
    return { list, update, shard: match[1] + '/' + match[2] };
  }
  const list = tokens.length ? [...new Set(tokens.flatMap(parseCases))] : ordered;
  return { list, update };
}

module.exports = { all, parseCases, params, plan };
