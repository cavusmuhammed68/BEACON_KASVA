/* WP2 live visual: outage-mode control at one mast site with three sectors.
   Each sector has three radio layers: capacity (outer band), coverage (full
   radius) and an emergency layer (smaller radius, lowest power). Three
   strategies share the same battery:
   - Always on: nothing changes until the battery is empty.
   - Rule-based sleep: switch off capacity, then fall back to emergency-only
     at 30% charge.
   - BEACON certified control: neighbouring cells cover two sectors, so those
     go emergency-only at once; runtime assurance switches the last sector
     when the forecast says the outage will outlast the battery. Coverage
     stays above the certified floor for much longer.
   Power figures are illustrative. */
(function () {
  'use strict';
  var sitesEl = document.getElementById('control-sites');
  if (!sitesEl || !window.BeaconViz) { return; }
  var V = window.BeaconViz;
  var chartEl = document.getElementById('control-chart');
  var timeInput = document.getElementById('control-time');
  var timeOut = document.getElementById('control-time-out');
  var playBtn = document.getElementById('control-play');
  var HOURS = 10, FLOOR = 0.7, R_EMERGENCY = 0.78;
  var DRAW = { capacity: 0.12, coverage: 0.07, emergency: 0.03 };   // battery share per hour, per sector

  // Homes around the site (seeded), used to measure coverage honestly.
  var rnd = (window.BeaconRegion ? window.BeaconRegion.random(77) : { next: Math.random });
  var homes = [];
  for (var i = 0; i < 150; i++) {
    var a = rnd.next() * Math.PI * 2, r = Math.sqrt(rnd.next()) * 1.08;
    homes.push({ a: a, r: r, sector: Math.floor(((a + Math.PI / 6) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) / (2 * Math.PI / 3)) });
  }
  // Sectors 0 and 1 face neighbouring cells; sector 2 faces open country.
  var NEIGHBOUR = [true, true, false];

  function layers(cap, cov, em) { return { capacity: cap, coverage: cov, emergency: em }; }
  var STRATEGIES = [
    {
      key: 'always', name: 'Always on', color: V.COLORS.signal,
      plan: function () { return [{ until: Infinity, sectors: [layers(1, 1, 1), layers(1, 1, 1), layers(1, 1, 1)] }]; }
    },
    {
      key: 'rule', name: 'Rule-based sleep', color: V.COLORS.slate,
      plan: function () {
        return [
          { untilSoc: 0.3, sectors: [layers(0, 1, 1), layers(0, 1, 1), layers(0, 1, 1)] },
          { until: Infinity, sectors: [layers(0, 0, 1), layers(0, 0, 1), layers(0, 0, 1)] }
        ];
      }
    },
    {
      key: 'beacon', name: 'BEACON certified control', color: V.COLORS.wp23,
      plan: function () {
        return [
          { untilSoc: 0.35, sectors: [layers(0, 0, 1), layers(0, 0, 1), layers(0, 1, 1)], note: 'Two sectors handed to neighbours' },
          { until: Infinity, sectors: [layers(0, 0, 1), layers(0, 0, 1), layers(0, 0, 1)], note: 'Runtime assurance: outage forecast exceeds battery' }
        ];
      }
    }
  ];
  function rate(sectors) {
    return sectors.reduce(function (s, l) { return s + l.capacity * DRAW.capacity + l.coverage * DRAW.coverage + l.emergency * DRAW.emergency; }, 0);
  }
  function served(sectors, h, strategyKey) {
    var l = sectors[h.sector];
    if (l.coverage && h.r <= 1) { return true; }
    if (l.emergency && h.r <= R_EMERGENCY) { return true; }
    // BEACON hands two sectors to neighbouring cells; homes near the cell edge there stay covered.
    if (strategyKey === 'beacon' && NEIGHBOUR[h.sector] && h.r > 0.62 && h.r <= 1) { return true; }
    return false;
  }
  // Simulate each strategy once at fine resolution.
  var STEP = 0.02, TIMES = [];
  for (var t = 0; t <= HOURS + 1e-9; t += STEP) { TIMES.push(Math.round(t * 100) / 100); }
  STRATEGIES.forEach(function (s) {
    var phases = s.plan(), phase = 0, soc = 1, empty = null, floorUntil = null;
    s.soc = []; s.coverage = []; s.states = []; s.events = [];
    TIMES.forEach(function (t, i) {
      var ph = phases[phase];
      if (ph.untilSoc !== undefined && soc <= ph.untilSoc && phase < phases.length - 1) {
        phase++; ph = phases[phase];
        if (ph.note) { s.events.push({ t: t, text: ph.note }); }
      }
      var sectors = soc > 0 ? ph.sectors : [layers(0, 0, 0), layers(0, 0, 0), layers(0, 0, 0)];
      var cov = homes.filter(function (h) { return served(sectors, h, s.key); }).length / homes.length;
      if (soc <= 0) { cov = 0; }
      s.soc.push(soc); s.coverage.push(cov); s.states.push({ sectors: sectors, phase: phase });
      if (cov < FLOOR && floorUntil === null && t > 0) { floorUntil = t; }
      if (i < TIMES.length - 1 && soc > 0) {
        soc = Math.max(0, soc - rate(sectors) * STEP);
        if (soc === 0 && empty === null) { empty = TIMES[i + 1]; }
      }
    });
    if (s.key === 'beacon' && phases[0].note) { s.events.unshift({ t: 0, text: phases[0].note }); }
    s.empty = empty; s.floorUntil = floorUntil;
  });

  var state = { t: 0, playing: !V.reduceMotion, visible: false };
  if (V.reduceMotion) { state.t = 3; }
  function index() { return Math.min(TIMES.length - 1, Math.round(state.t / STEP)); }

  // ---- three site panels
  var sites = V.canvas(sitesEl, 0.54, drawSites);
  function drawSites() {
    if (!sites) { return; }
    var c = sites.ctx, W = sites.dims.W, H = sites.dims.H;
    c.clearRect(0, 0, W, H);
    var i = index(), panelW = W / 3;
    STRATEGIES.forEach(function (s, si) {
      var cx = panelW * si + panelW / 2, cy = H * 0.44, R0 = Math.min(panelW * 0.34, H * 0.27);
      var st = s.states[i], soc = s.soc[i], cov = s.coverage[i];
      c.fillStyle = '#0F1C2E'; c.fillRect(panelW * si + 4, 0, panelW - 8, H);
      c.font = '600 14px ' + V.FONT; c.fillStyle = '#FFFFFF'; c.textAlign = 'center'; c.textBaseline = 'top';
      c.fillText(s.name, cx, 10);
      // neighbour cells for BEACON
      if (s.key === 'beacon') {
        [0, 1].forEach(function (sec) {
          var mid = -Math.PI / 2 + sec * 2 * Math.PI / 3 + Math.PI / 3 - Math.PI / 6;
          var nx = cx + Math.cos(mid) * R0 * 1.45, ny = cy + Math.sin(mid) * R0 * 1.45;
          c.beginPath(); c.arc(nx, ny, R0 * 0.62, 0, Math.PI * 2); c.fillStyle = 'rgba(60,122,79,0.10)'; c.fill();
          c.strokeStyle = 'rgba(60,122,79,0.45)'; c.setLineDash([3, 3]); c.lineWidth = 1; c.stroke(); c.setLineDash([]);
        });
      }
      st.sectors.forEach(function (l, sec) {
        var a0 = -Math.PI / 2 - Math.PI / 6 + sec * 2 * Math.PI / 3 + 0.03, a1 = a0 + 2 * Math.PI / 3 - 0.06;
        var radius = l.coverage ? R0 : (l.emergency ? R0 * R_EMERGENCY : 0);
        if (radius) {
          c.beginPath(); c.moveTo(cx, cy); c.arc(cx, cy, radius, a0, a1); c.closePath();
          c.fillStyle = l.coverage ? 'rgba(60,122,79,0.38)' : 'rgba(240,179,35,0.30)'; c.fill();
        }
        if (l.capacity) {
          c.beginPath(); c.arc(cx, cy, R0 * 1.04, a0, a1); c.strokeStyle = 'rgba(230,237,247,0.85)'; c.lineWidth = 4; c.stroke();
        }
      });
      homes.forEach(function (h) {
        var ok = soc > 0 && served(st.sectors, h, s.key);
        var hx = cx + Math.cos(h.a - Math.PI / 2) * h.r * R0, hy = cy + Math.sin(h.a - Math.PI / 2) * h.r * R0;
        c.beginPath(); c.arc(hx, hy, 1.7, 0, Math.PI * 2); c.fillStyle = ok ? '#FFE7A3' : '#C8102E'; c.fill();
      });
      c.beginPath(); c.moveTo(cx, cy - 8); c.lineTo(cx + 6, cy + 6); c.lineTo(cx - 6, cy + 6); c.closePath();
      c.fillStyle = soc > 0 ? '#FFFFFF' : '#C8102E'; c.fill();
      // battery gauge and readouts
      var gx = panelW * si + panelW * 0.12, gw = panelW * 0.76, gy = H - 62;
      c.fillStyle = 'rgba(255,255,255,0.15)'; c.fillRect(gx, gy, gw, 10);
      c.fillStyle = soc > 0.3 ? V.COLORS.amber : V.COLORS.signal; c.fillRect(gx, gy, gw * soc, 10);
      c.font = '13px ' + V.FONT; c.fillStyle = '#C9D3E2'; c.textAlign = 'left'; c.textBaseline = 'top';
      c.fillText('Battery ' + Math.round(soc * 100) + '%', gx, gy + 16);
      c.fillStyle = cov >= FLOOR ? '#9BD3AE' : '#FF8A99';
      c.fillText('Homes covered ' + Math.round(cov * 100) + '%', gx, gy + 34);
    });
  }

  // ---- charts: battery and coverage over time
  var chart = chartEl ? V.canvas(chartEl, 0.58, drawChart) : null;
  function drawChart() {
    if (!chart) { return; }
    var c = chart.ctx, W = chart.dims.W, H = chart.dims.H;
    c.clearRect(0, 0, W, H);
    var top = { x: 46, y: 26, w: W - 62, h: H * 0.32 }, bottom = { x: 46, y: H * 0.56, w: W - 62, h: H * 0.3 };
    var o1 = { xMax: HOURS, yMax: 1, xTicks: 5, yTicks: 2, xFmt: function (v) { return v + 'h'; }, yFmt: V.pct, title: 'Battery charge' };
    var o2 = { xMax: HOURS, yMax: 1, xTicks: 5, yTicks: 2, xFmt: function (v) { return v + 'h'; }, yFmt: V.pct, title: 'Homes covered', xLabel: 'Hours after the grid fails' };
    V.axes(c, top, o1); V.axes(c, bottom, o2);
    var y = V.mapY(bottom, o2, FLOOR);
    c.save(); c.strokeStyle = V.COLORS.ink; c.setLineDash([6, 4]); c.lineWidth = 1.4;
    c.beginPath(); c.moveTo(bottom.x, y); c.lineTo(bottom.x + bottom.w, y); c.stroke(); c.restore();
    c.font = '600 12px ' + V.FONT; c.fillStyle = V.COLORS.ink; c.textAlign = 'right'; c.textBaseline = 'bottom';
    c.fillText('Certified floor 70%', bottom.x + bottom.w, y - 3);
    STRATEGIES.forEach(function (s) {
      V.line(c, top, o1, TIMES, s.soc, { color: s.color, width: 2.4, dash: s.key === 'rule' ? [7, 5] : [] }, state.t);
      V.line(c, bottom, o2, TIMES, s.coverage, { color: s.color, width: 2.4, dash: s.key === 'rule' ? [7, 5] : [] }, state.t);
    });
    V.playhead(c, top, o1, state.t); V.playhead(c, bottom, o2, state.t);
  }

  function summary() {
    STRATEGIES.forEach(function (s) {
      var el = document.getElementById('control-floor-' + s.key);
      if (el) { el.textContent = s.floorUntil === null ? 'more than ' + HOURS + ' h' : s.floorUntil.toFixed(1) + ' h'; }
    });
    var log = document.getElementById('control-events');
    if (log) {
      var ev = STRATEGIES[2].events.filter(function (e) { return e.t <= state.t; });
      log.textContent = ev.length ? ev[ev.length - 1].text + ' (hour ' + ev[ev.length - 1].t.toFixed(1) + ')' : 'Waiting for the outage';
    }
  }
  function render() {
    drawSites(); drawChart(); summary();
    if (timeOut) { timeOut.textContent = state.t.toFixed(1) + ' h'; }
    if (timeInput && document.activeElement !== timeInput) { timeInput.value = state.t.toFixed(1); }
  }
  var loop = V.loop(function (dt) {
    if (!state.playing) { return; }
    state.t += dt * (HOURS / 18);
    if (state.t > HOURS) { state.t = 0; }
    render();
  });
  function setPlaying(on) {
    state.playing = on;
    if (playBtn) { playBtn.textContent = on ? 'Pause' : 'Play'; playBtn.setAttribute('aria-pressed', on ? 'true' : 'false'); }
    if (on && state.visible) { loop.start(); }
  }
  V.whenVisible(sitesEl, function (on) { state.visible = on; if (on && state.playing) { loop.start(); } else { loop.stop(); } });
  if (playBtn) { playBtn.addEventListener('click', function () { setPlaying(!state.playing); }); }
  if (timeInput) { timeInput.addEventListener('input', function () { setPlaying(false); state.t = parseFloat(timeInput.value); render(); }); }
  render();
})();
