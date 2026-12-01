/* Interactive local-coordinate preview and supplementary section sheets. */
(function (root) {
  'use strict';
  const unit = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ];
  const planes = ['YOZ', 'XOZ', 'XOY'];
  function operations(part) {
    if (part.kind === 'ops') return part.geom.ops;
    const g = part.geom,
      circle = (r) => ({ c: [0, 0, r] });
    if (part.kind === 'shaft' && !g.segs.some((s) => s.gear?.kind === 'spur')) {
      // The shaft macro revolves the stepped outline, then mills each rounded keyway.
      const ops = [],
        cuts = [];
      let x = 0;
      for (const seg of g.segs) {
        const r = seg.d / 2;
        ops.push({ base: 'YOZ', a: x, b: x + seg.l, loops: [circle(r)] });
        if (seg.key) {
          const key = seg.key,
            radius = key.b / 2,
            mid = x + seg.l / 2;
          const path = [];
          for (const [center, start] of [
            [mid + (key.l - key.b) / 2, -Math.PI / 2],
            [mid - (key.l - key.b) / 2, Math.PI / 2],
          ]) {
            for (let j = 0; j <= 8; j++) {
              const a = start + (Math.PI * j) / 8;
              path.push([center + radius * Math.cos(a), radius * Math.sin(a)]);
            }
          }
          cuts.push({ base: 'XOZ', a: r - key.t1, b: r + 2, cut: true, loops: [{ p: path }] });
        }
        x += seg.l;
      }
      return ops.concat(cuts);
    }
    if (part.kind === 'washer')
      return [
        { base: 'YOZ', a: 0, b: g.t, loops: [circle(g.D / 2)] },
        { base: 'YOZ', a: -1, b: g.t + 1, cut: true, loops: [circle(g.d / 2)] },
      ];
    if (part.kind === 'nut') {
      const corners = Array.from({ length: 6 }, (_, i) => [
        (Math.cos((i * Math.PI) / 3) * g.s) / Math.sqrt(3),
        (Math.sin((i * Math.PI) / 3) * g.s) / Math.sqrt(3),
      ]);
      return [
        { base: 'YOZ', a: 0, b: g.m, loops: [{ p: corners }] },
        { base: 'YOZ', a: -1, b: g.m + 1, cut: true, loops: [circle(g.d / 2)] },
      ];
    }
    return null;
  }
  function section(part, choice) {
    const n = choice.axis,
      u = (n + 1) % 3,
      v = (n + 2) % 3;
    const b = root.KOMPAS.partBox(part);
    if (
      !b ||
      !Number.isInteger(n) ||
      n < 0 ||
      n > 2 ||
      !Number.isFinite(choice.at) ||
      choice.at <= b[n] ||
      choice.at >= b[n + 3]
    )
      return null;
    const ops = operations(part),
      cut = choice.at;
    if (!ops) return null;
    const rings = root.M3D.section2d(ops, unit[u], unit[v], unit[n], cut, 0.35);
    if (!rings.length) return null;
    const [a, c] = [
      [1, 2],
      [0, 2],
      [0, 1],
    ][n];
    const rect = [
      [b[a] - 2, b[c] - 2],
      [b[a + 3] + 2, b[c] - 2],
      [b[a + 3] + 2, b[c + 3] + 2],
      [b[a] - 2, b[c + 3] + 2],
    ];
    const sliced = ops.concat({ base: planes[n], a: cut, b: b[n + 3] + 2, loops: [{ p: rect }], cut: true });
    const front = root.M3D.rayView(sliced, unit[u], unit[v], 0.45);
    const ref = root.M3D.rayView(ops, unit[n], unit[v], 0.5);
    const sh = new root.DRWCORE.Sheet('A3', true);
    const limit = Math.min(165 / (b[n + 3] - b[n]), 165 / (b[u + 3] - b[u]), 155 / (b[v + 3] - b[v]));
    const k = [5, 2.5, 2, 1, 0.5, 0.4, 0.25, 0.2, 0.1, 0.05].find((s) => s <= limit) || limit;
    const y = (z) => 177 + k * (z - (b[v] + b[v + 3]) / 2);
    function view(data, axis, mid) {
      const x = (t) => mid + k * (t - (b[axis] + b[axis + 3]) / 2);
      const pt = ([s, t]) => [x(s), y(t)];
      data.lines.forEach((line) => sh.poly(line.map(pt), 1, false));
      data.arcs.forEach(([s, t, r, l, h]) =>
        h - l >= 359.99 ? sh.circle(x(s), y(t), r * k) : sh.arc(x(s), y(t), r * k, l, h),
      );
      return { x, pt };
    }
    const side = view(ref, n, 111),
      face = view(front, u, 312);
    const polygons = rings.map((r) => r.map(face.pt));
    polygons.forEach((r) => sh.poly(r, 1));
    sh.hatch(polygons);
    const x = side.x(cut);
    sh.line(x, y(b[v]) - 7, x, y(b[v + 3]) + 7, 3);
    for (const yy of [y(b[v]) - 7, y(b[v + 3]) + 7]) {
      sh.line(x, yy, x + 9, yy, 1);
      sh.line(x, yy, x + 3, yy + 1);
      sh.line(x, yy, x + 3, yy - 1);
      sh.text(x + 10, yy, 'А', { h: 5 });
    }
    sh.text(307, 268, 'А–А', { h: 6 });
    sh.text(33, 76, 'Плоскость ' + 'XYZ'[n] + ' = ' + String(cut).replace('.', ',') + ' мм', { h: 4 });
    return {
      sh,
      id: 'section_' + part.id,
      file: 'section_' + part.id + '.cdw',
      name: part.name + '\nРазрез А–А',
      code: part.code || part.id,
      fmt: 'A3',
      landscape: true,
      scale: k >= 1 ? k + ':1' : '1:' + Number((1 / k).toFixed(2)),
      material: part.material || '',
    };
  }
  function bind(host, model, stored, apply) {
    if (!model.parts.length) return;
    host.innerHTML =
      '<label>Деталь <select></select></label> <label>Плоскость <select><option>X</option><option>Y</option><option>Z</option></select></label> <label>Координата, мм <input type="number" step="any"></label> <label><input type="checkbox" checked> Отсечь переднюю часть</label><canvas width="720" height="340" aria-label="Объёмный вид детали"></canvas><p></p><button class="btn sm" type="button">Добавить разрез в альбом</button> <button class="btn sm" type="button">Убрать разрез</button>';
    const [parts, axis] = host.querySelectorAll('select'),
      pos = host.querySelector('input'),
      clip = host.querySelector('[type=checkbox]'),
      canvas = host.querySelector('canvas'),
      ctx = canvas.getContext('2d'),
      note = host.querySelector('p'),
      [add, del] = host.querySelectorAll('button');
    if (model.asm?.items.length) parts.add(new Option('Редуктор в сборе', '@assembly'));
    model.parts.forEach((p) => parts.add(new Option(p.name + ' · ' + p.id, p.id)));
    let part,
      b,
      canCut = false,
      voxels = [],
      angle = 0.65,
      pitch = 0.4;
    function draw() {
      ctx.clearRect(0, 0, 720, 340);
      const co = Math.cos(angle),
        si = Math.sin(angle),
        cp = Math.cos(pitch),
        sp = Math.sin(pitch);
      const project = ([x, y, z]) => [
        x * co - z * si,
        y * cp - (x * si + z * co) * sp,
        (x * si + z * co) * cp + y * sp,
      ];
      const n = axis.selectedIndex,
        cut = Number(pos.value);
      const pts = voxels.map((p) => ({ p, q: project(p.local) })).sort((a, b) => a.q[2] - b.q[2]);
      for (const { p, q } of pts) {
        if (canCut && clip.checked && p.world[n] > cut + p.step / 2) continue;
        ctx.fillStyle =
          canCut && Math.abs(p.world[n] - cut) < p.step / 1.6
            ? '#cc682b'
            : 'hsl(205 27% ' + (40 + q[2] * 25) + '%)';
        const size = p.size;
        ctx.fillRect(360 + q[0] * 220 - size / 2, 170 - q[1] * 220 - size / 2, size, size);
      }
    }
    function plane(reset) {
      const n = axis.selectedIndex;
      pos.min = b[n];
      pos.max = b[n + 3];
      if (reset) pos.value = Number(((b[n] + b[n + 3]) / 2).toFixed(2));
      const valid = canCut && pos.value !== '' && Number(pos.value) > b[n] && Number(pos.value) < b[n + 3];
      add.disabled = !valid;
      del.disabled = !stored[part.id];
      pos.disabled = axis.disabled = clip.disabled = !canCut;
      note.textContent = canCut
        ? 'Перетащите для вращения. Оранжевым отмечена секущая плоскость.'
        : 'Упрощённый объёмный вид. Перетащите для вращения.';
      draw();
    }
    function select() {
      part = model.parts.find((p) => p.id === parts.value);
      const assembly = !part;
      if (assembly) part = { id: '@assembly', kind: 'assembly' };
      const solids = root.CHECK3D.solids(
        assembly
          ? model
          : {
              parts: [part],
              asm: { items: [{ file: part.file, pos: [0, 0, 0], axes: [1, 0, 0, 0, 1, 0] }] },
            },
      );
      canCut = !assembly && !!operations(part);
      voxels = [];
      if (!solids.length) {
        ctx.clearRect(0, 0, 720, 340);
        note.textContent = 'Геометрия недоступна';
        add.disabled = true;
        return;
      }
      b = assembly
        ? Array.from({ length: 6 }, (_, i) => Math[i < 3 ? 'min' : 'max'](...solids.map((s) => s.box[i])))
        : root.KOMPAS.partBox(part) || solids[0].box;
      const span = Math.max(...[0, 1, 2].map((i) => b[i + 3] - b[i]));
      for (const solid of solids) {
        const bounds = assembly ? solid.box : b;
        const width = bounds.slice(3).map((v, i) => v - bounds[i]),
          step = span / (assembly ? 54 : 48);
        const counts = width.map((w) => Math.max(1, Math.ceil(w / step)));
        const ops = !assembly && operations(part);
        for (let i = 0; i < counts[0]; i++)
          for (let j = 0; j < counts[1]; j++)
            for (let k = 0; k < counts[2]; k++) {
              const world = [i, j, k].map((v, a) => bounds[a] + ((v + 0.5) * width[a]) / counts[a]);
              if (ops ? root.M3D.inOps(ops, world) : solid.inside(world, 0)) {
                let local = world.map((v, a) => (v - (b[a] + b[a + 3]) / 2) / span);
                if (assembly && model.task !== 1) local = [local[0], local[2], -local[1]];
                voxels.push({ world, local, step, size: assembly ? 5.7 : 6.4 });
              }
            }
      }
      const c = stored[part.id];
      axis.selectedIndex = c?.axis ?? 0;
      plane(true);
      if (c) {
        pos.value = c.at;
        plane(false);
      }
    }
    clip.onchange = draw;
    parts.onchange = select;
    axis.onchange = () => plane(true);
    pos.oninput = () => plane(false);
    canvas.onpointerdown = (e) => canvas.setPointerCapture(e.pointerId);
    canvas.onpointermove = (e) => {
      if (canvas.hasPointerCapture(e.pointerId)) {
        angle += e.movementX * 0.012;
        pitch = Math.max(-1.5, Math.min(1.5, pitch + e.movementY * 0.012));
        draw();
      }
    };
    add.onclick = () => {
      const c = { axis: axis.selectedIndex, at: Number(pos.value) };
      if (!section(part, c)) {
        note.textContent = 'Плоскость не пересекает материал детали.';
        return;
      }
      apply(part.id, c);
    };
    del.onclick = () => apply(part.id, null);
    select();
  }
  root.MODEL_VIEW = { bind, section, operations };
})(window);
