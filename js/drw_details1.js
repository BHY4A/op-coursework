/* Установочные размеры для общего вида, эскиза, рамы и спецификации задания 1. */
(function (root) {
  'use strict';
  // Диаметр и ширина венца взяты из общего вида 01-04. В задании 1
  // расчёта цепной передачи нет. D — наружный диаметр венца.
  // Длину ступицы согласуем с концом вала, оставляем 2 мм под прижим.
  function sprocketGeom(R) {
    const d = R.dims.dB3, l = R.dims.l3 + 2;
    const [bolt, S, H, Lbolt, tw] = d <= 36 ? [8, 13, 5.3, 20, 6]
      : d <= 50 ? [10, 17, 6.4, 25, 7] : d <= 63 ? [12, 19, 8, 30, 8] : [16, 24, 10, 40, 10];
    return { D: 208.8, Dst: Math.round(904 * d / 55) / 10, b: 20, d, l,
      Dwasher: 5 * Math.ceil(1.25 * d / 5), tw, bolt, S, H, Lbolt, centerFromBottom: 20 };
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
