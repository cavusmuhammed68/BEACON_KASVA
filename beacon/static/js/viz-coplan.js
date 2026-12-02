/* WP3 live visual: privacy-preserving co-planning between three operators.
   Each operator has private costs for hardening its mast in each of eight
   areas. A coordinator only ever sees area-level totals (with optional
   privacy noise) and sends back one price per area. This is dual
   decomposition, the building block of the ADMM protocol planned in T3.3:
   prices rise where too little backup is planned and fall where there is too
   much, until every area has exactly one unit of hardened backup. */
(function () {
  'use strict';
  var netEl = document.getElementById('coplan-net');
  if (!netEl || !window.BeaconViz) { return; }
  var V = window.BeaconViz;
  var chartEl = document.getElementById('coplan-chart');
  var statusOut = document.getElementById('coplan-status');
  var runBtn = document.getElementById('coplan-run');
  var AREAS = 8, OPS = 3, ITER = 60, MU = 1.0, ETA = 0.55;
  var OP_COLORS = ['#2E8B9B', '#D9822B', '#1F3A7A'], OP_NAMES = ['A', 'B', 'C'];
  var rnd = window.BeaconRegion ? window.BeaconRegion.random(311) : { next: Math.random };
  var cost = [];
  for (var o = 0; o < OPS; o++) {
    cost.push([]);
    for (var a = 0; a < AREAS; a++) { cost[o].push(0.6 + 0.8 * rnd.next() - (a % OPS === o ? 0.35 : 0)); }
  }
  var S = { k: 0, lambda: [], y: [], residual: [], phase: 0, noise: 0, running: false, visible: false, noiseRnd: null };

  function laplace(scale) {
    var u = S.noiseRnd.next() - 0.5;
    return -scale * Math.sign(u) * Math.log(1 - 2 * Math.abs(u));
  }
  function reset() {
    S.k = 0; S.phase = 0; S.residual = [];
    S.lambda = new Array(AREAS).fill(0.9);
    S.y = cost.map(function () { return new Array(AREAS).fill(0); });
    S.noiseRnd = window.BeaconRegion ? window.BeaconRegion.random(99) : { next: Math.random };
    step(false);
  }
  /* One round: operators best-respond privately; coordinator sees noisy totals, updates prices. */
  function step(advance) {
    for (var o = 0; o < OPS; o++) {
      for (var a = 0; a < AREAS; a++) { S.y[o][a] = Math.max(0, (S.lambda[a] - cost[o][a]) / MU); }
    }
    var gap = 0;
    for (var b = 0; b < AREAS; b++) {
      var total = S.y[0][b] + S.y[1][b] + S.y[2][b];
      gap += (1 - total) * (1 - total);
      if (advance) {
        var noisy = total + (S.noise ? laplace(S.noise * Math.pow(0.93, S.k)) : 0);
        S.lambda[b] += ETA * (1 - noisy);
      }
    }
    S.residual.push(Math.max(1e-4, Math.sqrt(gap / AREAS)));
    if (advance) { S.k++; }
  }

  // ---- network diagram
  var net = V.canvas(netEl, 0.56, drawNet);
  function nodes(W, H) {
    var cx = W / 2, cy = H * 0.5, r = Math.min(W * 0.36, H * 0.36);
    var ops = [0, 1, 2].map(function (i) {
      var ang = -Math.PI / 2 + i * 2 * Math.PI / 3;
      return { x: cx + Math.cos(ang) * r, y: cy + Math.sin(ang) * r };
    });
    return { hub: { x: cx, y: cy }, ops: ops };
  }
  function drawNet() {
    if (!net) { return; }
    var c = net.ctx, W = net.dims.W, H = net.dims.H, n = nodes(W, H);
    c.clearRect(0, 0, W, H);
    c.fillStyle = '#0F1C2E'; c.fillRect(0, 0, W, H);
    n.ops.forEach(function (p, i) {
      c.strokeStyle = 'rgba(201,211,226,0.35)'; c.lineWidth = 1.5;
      c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(n.hub.x, n.hub.y); c.stroke();
    });
    // packets: first half of a round goes up (totals), second half comes back (prices)
    if (S.running || S.k > 0) {
      n.ops.forEach(function (p, i) {
        var f = S.phase < 0.5 ? S.phase / 0.5 : (S.phase - 0.5) / 0.5;
        var from = S.phase < 0.5 ? p : n.hub, to = S.phase < 0.5 ? n.hub : p;
        var x = from.x + (to.x - from.x) * f, y = from.y + (to.y - from.y) * f;
        c.beginPath(); c.arc(x, y, 5, 0, Math.PI * 2);
        c.fillStyle = S.phase < 0.5 ? OP_COLORS[i] : '#F0B323'; c.fill();
      });
    }
    c.beginPath(); c.arc(n.hub.x, n.hub.y, 24, 0, Math.PI * 2); c.fillStyle = '#172A42'; c.fill();
    c.strokeStyle = '#F0B323'; c.lineWidth = 2; c.stroke();
    c.font = '700 20px ' + V.FONT; c.fillStyle = '#F0B323'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('\u03A3', n.hub.x, n.hub.y + 1);
    c.font = '600 12px ' + V.FONT; c.fillStyle = '#FFFFFF';
    c.fillText('Coordinator', n.hub.x, n.hub.y + 38);
    c.font = '12px ' + V.FONT; c.fillStyle = '#9FB0C8';
    c.fillText('sees area totals only', n.hub.x, n.hub.y + 54);
    n.ops.forEach(function (p, i) {
      c.beginPath(); c.arc(p.x, p.y, 22, 0, Math.PI * 2); c.fillStyle = OP_COLORS[i]; c.fill();
      c.font = '700 15px ' + V.FONT; c.fillStyle = '#FFFFFF'; c.fillText(OP_NAMES[i], p.x, p.y);
      c.font = '12px ' + V.FONT; c.fillStyle = '#C9D3E2';
      if (i === 0) { c.textAlign = 'left'; c.fillText('Operator ' + OP_NAMES[i] + ': sites and costs stay private', p.x + 30, p.y); }
      else { c.textAlign = 'center'; c.fillText('Operator ' + OP_NAMES[i] + ': sites and costs private', p.x, p.y + 36); }
      c.textAlign = 'center';
    });
  }

  // ---- charts: allocation per area and convergence
  var chart = chartEl ? V.canvas(chartEl, 0.62, drawChart) : null;
  function drawChart() {
    if (!chart) { return; }
    var c = chart.ctx, W = chart.dims.W, H = chart.dims.H;
    c.clearRect(0, 0, W, H);
    var top = { x: 46, y: 26, w: W - 62, h: H * 0.36 }, bottom = { x: 46, y: H * 0.6, w: W - 62, h: H * 0.27 };
    var o1 = { xMax: AREAS, yMax: 1.5, xTicks: AREAS, yTicks: 3, xFmt: function (v) { return v < AREAS ? 'Area ' + (v + 1) : ''; },
               yFmt: function (v) { return v.toFixed(1); }, title: 'Hardened backup planned per area (target 1.0)' };
    V.axes(c, top, o1);
    var slot = top.w / AREAS;
    for (var a = 0; a < AREAS; a++) {
      var base = top.y + top.h, x = top.x + a * slot + slot * 0.2, w = slot * 0.6;
      for (var o = 0; o < OPS; o++) {
        var h = Math.min(1.5, S.y[o][a]) / 1.5 * top.h;
        c.fillStyle = OP_COLORS[o]; c.fillRect(x, base - h, w, h); base -= h;
      }
    }
    var ty = V.mapY(top, o1, 1);
    c.save(); c.strokeStyle = V.COLORS.ink; c.setLineDash([6, 4]); c.beginPath(); c.moveTo(top.x, ty); c.lineTo(top.x + top.w, ty); c.stroke(); c.restore();
    var o2 = { xMax: ITER, yLog: true, yMinLog: -3, yMaxLog: 0, xTicks: 6, yTicks: 3,
               xFmt: function (v) { return String(Math.round(v)); }, yFmt: function (v) { return v >= 0.999 ? '1' : v.toPrecision(1); },
               title: 'Plan gap per round (log scale)', xLabel: 'Coordination round' };
    V.axes(c, bottom, o2);
    var xs = S.residual.map(function (_, i) { return i; });
    V.line(c, bottom, o2, xs, S.residual, { color: V.COLORS.wp23, width: 2.4 });
  }
  function report() {
    if (!statusOut) { return; }
    var gap = S.residual[S.residual.length - 1];
    statusOut.textContent = 'Round ' + S.k + ' of ' + ITER + '. Plan gap ' + gap.toFixed(3) + (S.k >= ITER ? '. Plan agreed.' : '.');
  }
  var loop = V.loop(function (dt) {
    if (!S.running) { return; }
    S.phase += dt / 0.45;
    if (S.phase >= 1) {
      S.phase = 0; step(true);
      if (S.k >= ITER) { S.running = false; }
      drawChart(); report();
    }
    drawNet();
  });
  function run() {
    reset(); S.running = true; drawChart(); report();
    if (S.visible) { loop.start(); }
  }
  V.whenVisible(netEl, function (on) { S.visible = on; if (on) { if (S.running) { loop.start(); } else if (S.k === 0) { run(); } } else { loop.stop(); } });
  document.querySelectorAll('input[name="coplan-noise"]').forEach(function (radio) {
    radio.addEventListener('change', function () { S.noise = parseFloat(radio.value); run(); });
  });
  if (runBtn) { runBtn.addEventListener('click', run); }
  reset();
  if (V.reduceMotion) { while (S.k < ITER) { step(true); } }
  drawNet(); drawChart(); report();
})();
