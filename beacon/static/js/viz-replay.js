/* WP4 live visual: replay of a synthetic three-day storm. Left, the region
   hour by hour; right, the share of homes without mains power and the share
   that cannot reach 999 with today's backup and with BEACON. Synthetic data;
   T4.1 will replay real DNO records of a storm such as Arwen. */
(function () {
  'use strict';
  var mapEl = document.getElementById('replay-map');
  if (!mapEl || !window.BeaconRegion || !window.BeaconViz) { return; }
  var R = window.BeaconRegion, V = window.BeaconViz;
  var chartEl = document.getElementById('replay-chart');
  var timeInput = document.getElementById('replay-time');
  var timeOut = document.getElementById('replay-time-out');
  var playBtn = document.getElementById('replay-play');
  var HOURS = 72, STEP = 0.5;
  var region = R.applyStorm(R.create(9137), 21, { offset: 0.22, slope: 0.32, speed: 6, durationScale: 2.2, strength: 0.95, baseLoss: 0.03, budget: 2.5 });
  var S = { t: 0, mode: 'today', playing: !V.reduceMotion, visible: false };
  if (V.reduceMotion) { S.t = 18; }

  var times = [], grid = [], today = [], beacon = [];
  for (var t = 0; t <= HOURS; t += STEP) {
    var g = 0, a = 0, b = 0;
    region.zones.forEach(function (z) {
      g += z.pop * R.mainsOff(z, t);
      if (!R.zoneAlive(z, t, 'today')) { a += z.pop; }
      if (!R.zoneAlive(z, t, 'beacon')) { b += z.pop; }
    });
    times.push(t); grid.push(g / region.totalPop); today.push(a / region.totalPop); beacon.push(b / region.totalPop);
  }
  function peak(series) {
    var best = 0, at = 0;
    series.forEach(function (v, i) { if (v > best) { best = v; at = times[i]; } });
    return { value: best, at: at };
  }
  var peaks = { grid: peak(grid), today: peak(today), beacon: peak(beacon) };
  function personHours(series) { return series.reduce(function (s, v) { return s + v * STEP; }, 0); }
  var avoided = 1 - personHours(beacon) / Math.max(1e-9, personHours(today));

  var map = V.canvas(mapEl, R.ASPECT, drawMap);
  function drawMap() {
    if (!map) { return; }
    var c = map.ctx, W = map.dims.W, H = map.dims.H, dpr = map.dims.dpr;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.fillStyle = R.COLORS.bg; c.fillRect(0, 0, W, H);
    R.draw(c, region, S.t, S.mode, { W: W, H: H, zoom: 1, front: true, frontPos: S.t / 6 });
    c.font = '600 14px ' + V.FONT; c.fillStyle = '#FFFFFF'; c.textAlign = 'left'; c.textBaseline = 'top';
    var day = Math.floor(S.t / 24) + 1, hour = Math.floor(S.t % 24);
    c.fillText('Day ' + day + ', hour ' + hour, 12, 10);
  }
  var chart = chartEl ? V.canvas(chartEl, 0.62, drawChart) : null;
  function drawChart() {
    if (!chart) { return; }
    var c = chart.ctx, W = chart.dims.W, H = chart.dims.H;
    c.clearRect(0, 0, W, H);
    var top = Math.max(peaks.grid.value, peaks.today.value);
    var yMax = top <= 0.4 ? 0.4 : (top <= 0.6 ? 0.6 : (top <= 0.8 ? 0.8 : 1));
    var b = { x: 46, y: 28, w: W - 62, h: H - 76 };
    var o = { xMax: HOURS, yMax: yMax, xTicks: 6, yTicks: 4, xFmt: function (v) { return v + 'h'; }, yFmt: V.pct,
              title: 'Share of homes', xLabel: 'Hours since the storm arrived' };
    V.axes(c, b, o);
    V.line(c, b, o, times, grid, { color: V.COLORS.slate, width: 2, dash: [7, 5] }, S.t);
    V.line(c, b, o, times, today, { color: V.COLORS.signal, width: 2.6 }, S.t);
    V.line(c, b, o, times, beacon, { color: V.COLORS.ink, width: 2.6 }, S.t);
    V.playhead(c, b, o, S.t);
  }
  function report() {
    var i = Math.min(times.length - 1, Math.round(S.t / STEP));
    var set = function (id, v) { var el = document.getElementById(id); if (el) { el.textContent = v; } };
    set('replay-stat-grid', V.pct(grid[i]));
    set('replay-stat-today', V.pct(today[i]));
    set('replay-stat-beacon', V.pct(beacon[i]));
    set('replay-summary', 'Over the whole storm, BEACON avoids about ' + Math.round(avoided * 100) + '% of the person-hours without 999 in this synthetic replay. Worst moment with today\u2019s backup: ' + V.pct(peaks.today.value) + ' of homes at hour ' + Math.round(peaks.today.at) + '.');
    if (timeOut) { timeOut.textContent = 'Hour ' + Math.round(S.t); }
    if (timeInput && document.activeElement !== timeInput) { timeInput.value = S.t.toFixed(1); }
  }
  function render() { drawMap(); drawChart(); report(); }
  var loop = V.loop(function (dt) {
    if (!S.playing) { return; }
    S.t += dt * (HOURS / 24);
    if (S.t > HOURS) { S.t = 0; }
    render();
  });
  function setPlaying(on) {
    S.playing = on;
    if (playBtn) { playBtn.textContent = on ? 'Pause' : 'Play'; playBtn.setAttribute('aria-pressed', on ? 'true' : 'false'); }
    if (on && S.visible) { loop.start(); }
  }
  V.whenVisible(mapEl, function (on) { S.visible = on; if (on && S.playing) { loop.start(); } else { loop.stop(); } });
  if (playBtn) { playBtn.addEventListener('click', function () { setPlaying(!S.playing); }); }
  if (timeInput) { timeInput.addEventListener('input', function () { setPlaying(false); S.t = parseFloat(timeInput.value); render(); }); }
  document.querySelectorAll('input[name="replay-mode"]').forEach(function (radio) {
    radio.addEventListener('change', function () { S.mode = radio.value; drawMap(); });
  });
  render();
})();
