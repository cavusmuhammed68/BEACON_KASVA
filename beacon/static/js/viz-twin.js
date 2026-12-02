/* WP1 live visual: the outage-risk twin. Thousands of random storms cross the
   same synthetic region; the map shows, for every area, the probability that
   people there cannot reach 999 at hour T. The fan chart shows how the share
   of people without 999 spreads across storms, with EaR as the 95th
   percentile. Estimates sharpen as storms accumulate. Illustrative only. */
(function () {
  'use strict';
  var mapEl = document.getElementById('twin-map');
  if (!mapEl || !window.BeaconRegion || !window.BeaconViz) { return; }
  var R = window.BeaconRegion, V = window.BeaconViz;
  var fanEl = document.getElementById('twin-fan');
  var countOut = document.getElementById('twin-count');
  var hourInput = document.getElementById('twin-hour');
  var hourOut = document.getElementById('twin-hour-out');
  var earOut = document.getElementById('twin-ear');
  var tip = document.getElementById('twin-tip');
  var TOTAL = 2000, BATCH = 24, HOURS = 24;

  var region = R.create(20261130);
  var popSum = region.totalPop, extra = region.zones.map(function (z) { return Math.min(18, 2 * 3 * region.zones.length * z.pop / popSum); });
  var S = { mode: 'today', T: 6, n: 0, intervals: [], paths: [], rand: null, hover: null, quant: null };

  function reset() {
    S.n = 0; S.paths = []; S.quant = null;
    S.intervals = region.zones.map(function () { return []; });
    S.rand = R.random(4242);
  }
  function sample() {
    var rnd = S.rand;
    var offset = 0.05 + 0.6 * rnd.next(), slope = -0.35 + 0.95 * rnd.next(), strength = Math.exp(0.35 * rnd.gauss());
    var storm = rnd.gauss(), path = new Float32Array(HOURS + 1);
    region.zones.forEach(function (z, zi) {
      var track = Math.abs(z.y - (offset + slope * z.x));
      var sev = Math.max(0.08, Math.min(1, (1 - track * 2.2) * strength));
      var zl = rnd.gauss(), zd = rnd.gauss(), start = 0, end = Infinity, allDark = true;
      for (var j = 0; j < 3; j++) {
        var m = z.masts[j];
        var latent = 0.55 * storm + 0.83 * (0.77 * zl + 0.64 * rnd.gauss());
        var out = R.phi(latent) < 0.12 + 0.72 * sev;
        var d = out ? Math.exp(Math.log(2 + 12 * sev) + 0.6 * (0.6 * zd + 0.8 * rnd.gauss())) : 0;
        var b = m.auto, arrival = z.x * 1.6;
        if (S.mode === 'beacon') { if (j === z.designated) { b += extra[zi]; d *= 0.6; } b *= 1.3; }
        if (!(d > b)) { allDark = false; } else { start = Math.max(start, arrival + b); end = Math.min(end, arrival + d); }
      }
      if (allDark && end > start) {
        S.intervals[zi].push(start, end);
        for (var h = Math.floor(start) + 1; h <= Math.min(HOURS, Math.floor(end)); h++) { path[h] += z.pop; }
      }
    });
    for (var h = 0; h <= HOURS; h++) { path[h] /= popSum; }
    S.paths.push(path); S.n++;
  }
  function probability(zi, T) {
    if (!S.n) { return 0; }
    var list = S.intervals[zi], c = 0;
    for (var i = 0; i < list.length; i += 2) { if (list[i] < T && T <= list[i + 1]) { c++; } }
    return c / S.n;
  }
  function quantiles() {
    var qs = [0.05, 0.25, 0.5, 0.75, 0.95], out = qs.map(function () { return new Float32Array(HOURS + 1); });
    if (!S.n) { return out; }
    var column = new Float32Array(S.n);
    for (var h = 0; h <= HOURS; h++) {
      for (var i = 0; i < S.n; i++) { column[i] = S.paths[i][h]; }
      column.sort();
      qs.forEach(function (q, qi) { out[qi][h] = column[Math.min(S.n - 1, Math.max(0, Math.ceil(q * S.n) - 1))]; });
    }
    return out;
  }

  // ---- risk map with pan and zoom
  var map = V.canvas(mapEl, R.ASPECT, drawMap);
  var pz = window.BeaconPanZoom ? window.BeaconPanZoom(mapEl, {
    max: 8,
    onChange: drawMap,
    onHover: function (p, w) { hover(p, w); },
    onTap: function (p, w) { hover(p, w); },
    onLeave: function () { S.hover = null; if (tip) { tip.hidden = true; } drawMap(); }
  }) : null;
  function color(p) {
    var stops = [[0, [19, 36, 58]], [0.15, [92, 33, 62]], [0.4, [168, 22, 50]], [0.7, [216, 52, 64]], [1, [255, 140, 140]]];
    for (var i = 1; i < stops.length; i++) {
      if (p <= stops[i][0]) {
        var a = stops[i - 1], b = stops[i], f = (p - a[0]) / (b[0] - a[0]);
        return 'rgb(' + [0, 1, 2].map(function (c) { return Math.round(a[1][c] + (b[1][c] - a[1][c]) * f); }).join(',') + ')';
      }
    }
    return 'rgb(255,140,140)';
  }
  function hexPath(ctx, cx, cy, r) {
    ctx.beginPath();
    for (var i = 0; i < 6; i++) {
      var a = Math.PI / 6 + i * Math.PI / 3;
      var x = cx + r * Math.cos(a), y = cy + r * Math.sin(a);
      if (i === 0) { ctx.moveTo(x, y); } else { ctx.lineTo(x, y); }
    }
    ctx.closePath();
  }
  function drawMap() {
    if (!map) { return; }
    var c = map.ctx, W = map.dims.W, H = map.dims.H, dpr = map.dims.dpr;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.fillStyle = R.COLORS.bg; c.fillRect(0, 0, W, H);
    if (pz) { pz.apply(c, dpr); }
    var k = pz ? pz.view.k : 1;
    R.outlinePath(c, W, H, 1.03);
    c.fillStyle = R.COLORS.land; c.fill();
    var r = region.step * W * 0.58;
    region.zones.forEach(function (z, zi) {
      var X = z.x * W, Y = z.y / R.ASPECT * H;
      hexPath(c, X, Y, r);
      c.fillStyle = color(probability(zi, S.T)); c.fill();
      c.strokeStyle = 'rgba(11,22,38,0.9)'; c.lineWidth = 1.2 / k; c.stroke();
      if (S.mode === 'beacon') {
        var m = z.masts[z.designated];
        c.beginPath(); c.arc(m.x * W, m.y / R.ASPECT * H, 2.4 / Math.sqrt(k), 0, Math.PI * 2);
        c.fillStyle = '#FFFFFF'; c.fill();
      }
      if (k >= 2.2) {
        c.fillStyle = 'rgba(255,255,255,0.85)'; c.font = '600 ' + (11 / Math.sqrt(k)) + 'px ' + V.FONT;
        c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillText(Math.round(probability(zi, S.T) * 100) + '%', X, Y);
      }
    });
    if (S.hover) {
      hexPath(c, S.hover.x * W, S.hover.y / R.ASPECT * H, r);
      c.strokeStyle = '#FFFFFF'; c.lineWidth = 2 / k; c.stroke();
    }
    R.outlinePath(c, W, H, 1.03);
    c.strokeStyle = R.COLORS.coast; c.lineWidth = 1.5 / k; c.stroke();
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function hover(p, w) {
    var W = map.dims.W, H = map.dims.H;
    var z = R.nearest(region, w.x / W, w.y / H * R.ASPECT, 0.04);
    S.hover = z;
    if (!tip) { return; }
    if (!z) { tip.hidden = true; drawMap(); return; }
    var zi = region.zones.indexOf(z), prob = probability(zi, S.T);
    var se = S.n ? Math.sqrt(prob * (1 - prob) / S.n) : 0;
    tip.innerHTML = '';
    var a = document.createElement('p'); a.className = 'tip-head'; a.textContent = 'Area ' + z.id + ', about ' + z.households.toLocaleString('en-GB') + ' homes'; tip.appendChild(a);
    var b = document.createElement('p'); b.textContent = 'Chance of no 999 access at hour ' + S.T + ': ' + Math.round(prob * 100) + '% (plus or minus ' + Math.max(1, Math.round(1.96 * se * 100)) + ' points)'; tip.appendChild(b);
    var c = document.createElement('p'); c.className = 'tip-note'; c.textContent = 'Based on ' + S.n.toLocaleString('en-GB') + ' simulated storms'; tip.appendChild(c);
    tip.hidden = false;
    var frameEl = mapEl.parentNode, fb = frameEl.getBoundingClientRect(), cb = mapEl.getBoundingClientRect();
    tip.style.left = Math.min(fb.width - (tip.offsetWidth || 240) - 8, Math.max(8, p.x + (cb.left - fb.left) + 14)) + 'px';
    tip.style.top = Math.max(8, p.y + (cb.top - fb.top) + 14) + 'px';
    drawMap();
  }

  // ---- fan chart
  var fan = fanEl ? V.canvas(fanEl, 0.62, drawFan) : null;
  function drawFan() {
    if (!fan) { return; }
    var c = fan.ctx, W = fan.dims.W, H = fan.dims.H;
    c.clearRect(0, 0, W, H);
    var b = { x: 46, y: 30, w: W - 62, h: H - 76 };
    var q = S.quant || quantiles();
    var top = 0;
    for (var h = 0; h <= HOURS; h++) { top = Math.max(top, q[4][h]); }
    var yMax = top <= 0.1 ? 0.1 : (top <= 0.2 ? 0.2 : (top <= 0.4 ? 0.4 : (top <= 0.6 ? 0.6 : 1)));
    var opts = { xMax: HOURS, yMax: yMax, xTicks: 8, yTicks: 4, xFmt: function (v) { return v + 'h'; }, yFmt: V.pct,
                 title: 'Share of people without 999 across storms', xLabel: 'Hours after the grid fails' };
    V.axes(c, b, opts);
    var xs = []; for (var i = 0; i <= HOURS; i++) { xs.push(i); }
    function band(lo, hi, fill) {
      c.beginPath();
      xs.forEach(function (x, i) { var X = V.mapX(b, opts, x), Y = V.mapY(b, opts, hi[i]); if (i === 0) { c.moveTo(X, Y); } else { c.lineTo(X, Y); } });
      for (var j = xs.length - 1; j >= 0; j--) { c.lineTo(V.mapX(b, opts, xs[j]), V.mapY(b, opts, lo[j])); }
      c.closePath(); c.fillStyle = fill; c.fill();
    }
    band(q[0], q[4], 'rgba(47,93,159,0.16)');
    band(q[1], q[3], 'rgba(47,93,159,0.30)');
    V.line(c, b, opts, xs, Array.prototype.slice.call(q[2]), { color: V.COLORS.wp1, width: 2 });
    V.line(c, b, opts, xs, Array.prototype.slice.call(q[4]), { color: V.COLORS.signal, width: 2.6 });
    V.playhead(c, b, opts, S.T);
    c.font = '600 12px ' + V.FONT; c.fillStyle = V.COLORS.signal; c.textAlign = 'right'; c.textBaseline = 'bottom';
    c.fillText('EaR, 95th percentile', b.x + b.w, V.mapY(b, opts, q[4][HOURS]) - 6);
    if (earOut) { earOut.textContent = V.pct(q[4][S.T]); }
  }

  // ---- live loop
  var frameCount = 0;
  var loop = V.loop(function () {
    if (S.n < TOTAL) {
      for (var i = 0; i < BATCH && S.n < TOTAL; i++) { sample(); }
      frameCount++;
      if (frameCount % 4 === 0 || S.n >= TOTAL) { S.quant = quantiles(); drawFan(); }
      drawMap();
      if (countOut) { countOut.textContent = S.n.toLocaleString('en-GB'); }
    } else { loop.stop(); }
  });
  function restart() { reset(); S.quant = null; drawMap(); drawFan(); if (visible) { loop.start(); } }
  var visible = false;
  V.whenVisible(mapEl, function (on) { visible = on; if (on && S.n < TOTAL) { loop.start(); } else if (!on) { loop.stop(); } });

  if (hourInput) {
    hourInput.addEventListener('input', function () {
      S.T = parseInt(hourInput.value, 10);
      if (hourOut) { hourOut.textContent = S.T + ' h'; }
      drawMap(); drawFan();
    });
  }
  document.querySelectorAll('input[name="twin-mode"]').forEach(function (radio) {
    radio.addEventListener('change', function () { S.mode = radio.value; restart(); });
  });
  var restartBtn = document.getElementById('twin-restart');
  if (restartBtn) { restartBtn.addEventListener('click', restart); }
  var zin = document.getElementById('twin-zoom-in'), zout = document.getElementById('twin-zoom-out'), zre = document.getElementById('twin-zoom-reset');
  if (pz && zin) { zin.addEventListener('click', pz.zoomIn); zout.addEventListener('click', pz.zoomOut); zre.addEventListener('click', pz.reset); }
  reset();
  if (V.reduceMotion) { while (S.n < 600) { sample(); } S.quant = quantiles(); }
  drawMap(); drawFan();
})();
