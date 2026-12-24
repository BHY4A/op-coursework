/* Установочные размеры для общего вида, эскиза, рамы и спецификации задания 1. */
(function (root) {
  'use strict';
  function sprocketGeom(R) {
    return R.sprocket;
  }

  // Строка МУВП и размеры пальцев — из расчёта выбранной муфты.
  function couplingGeom(R) {
    const c = R.cp.c, dims = R.cp.dims || c.pins;
    const D = c.D, d = R.dims.dB1, l = R.dims.lcp;
    const { D0, dp, lvt, C: gap } = dims;
    const Dst = Math.min(2 * d, D0 - 2 * dp - 4), b = lvt + 4;
    return { D, D0, d, dp, lvt, C: gap, l, L: 2 * l + gap, Dst, b };
  }

  root.DRWDETAILS1 = { sprocketGeom, couplingGeom };
})(typeof window !== 'undefined' ? window : globalThis);
