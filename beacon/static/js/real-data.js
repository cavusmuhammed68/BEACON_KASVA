/* Real UK data page: live power cuts from three DNO open data portals on a
   zoomable map of England and Wales, a histogram of how long they have lasted
   so far, and survival curves from historic archives when present. The server
   refreshes the feeds every five minutes; the static copy shows the snapshot
   taken when it was built. */
(function () {
  'use strict';
  var V = window.BeaconViz;
  var mapEl = document.getElementById('real-map');
  if (!mapEl || !V) { return; }
  function readJSON(id) { var el = document.getElementById(id); try { return el ? JSON.parse(el.textContent) : null; } catch (e) { return null; } }
  var live = readJSON('live-data') || { records: [], summary: {} };
  var outline = readJSON('uk-outline') || { rings: [] };
  var historic = readJSON('historic-data') || [];
  var tip = document.getElementById('real-tip');
  var BOUNDS = { west: -5.9, east: 1.9, south: 49.85, north: 56.1 };
  var COS = Math.cos(53 * Math.PI / 180);
  var ASPECT = (BOUNDS.north - BOUNDS.south) / ((BOUNDS.east - BOUNDS.west) * COS);
  var COLORS = { k1: '#F0B323', k2: '#E8613C', k3: '#C8102E', planned: '#9FB0C8' };
  var S = { showPlanned: false, dnos: {}, hover: null };
  document.querySelectorAll('.dno-filter').forEach(function (box) { S.dnos[box.value] = box.checked; });

  function project(lon, lat, W, H) {
    return { x: (lon - BOUNDS.west) / (BOUNDS.east - BOUNDS.west) * W, y: (BOUNDS.north - lat) / (BOUNDS.north - BOUNDS.south) * H };
  }
  function visible() {
    return live.records.filter(function (r) { return S.dnos[r.source] !== false && (S.showPlanned || !r.planned); });
  }
  function colour(r) {
    if (r.planned) { return COLORS.planned; }
    var h = r.elapsed_h || 0;
    return h < 1 ? COLORS.k1 : (h < 6 ? COLORS.k2 : COLORS.k3);
  }
  function radius(r) { return Math.min(16, 3 + Math.sqrt(Math.max(1, r.customers)) * 0.55); }

  var map = V.canvas(mapEl, ASPECT, drawMap);
  var pz = window.BeaconPanZoom ? window.BeaconPanZoom(mapEl, {
    max: 14, onChange: drawMap,
    onHover: function (p, w) { hover(p, w); }, onTap: function (p, w) { hover(p, w); },
    onLeave: function () { S.hover = null; if (tip) { tip.hidden = true; } drawMap(); }
  }) : null;

  function drawMap() {
    if (!map) { return; }
    var c = map.ctx, W = map.dims.W, H = map.dims.H, dpr = map.dims.dpr;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.fillStyle = '#0B1626'; c.fillRect(0, 0, W, H);
    if (pz) { pz.apply(c, dpr); }
    var k = pz ? pz.view.k : 1;
    c.beginPath();
    outline.rings.forEach(function (ring) {
      ring.forEach(function (pt, i) { var q = project(pt[0], pt[1], W, H); if (i === 0) { c.moveTo(q.x, q.y); } else { c.lineTo(q.x, q.y); } });
      c.closePath();
    });
    c.fillStyle = '#13243A'; c.fill('evenodd');
    c.strokeStyle = '#2B4060'; c.lineWidth = 1 / k; c.stroke();
    var list = visible().slice().sort(function (a, b) { return b.customers - a.customers; });
    list.forEach(function (r) {
      var q = project(r.lon, r.lat, W, H), rad = radius(r) / Math.sqrt(k);
      c.beginPath(); c.arc(q.x, q.y, rad, 0, Math.PI * 2);
      if (r.planned) { c.strokeStyle = COLORS.planned; c.lineWidth = 1.5 / k; c.stroke(); }
      else { c.globalAlpha = 0.78; c.fillStyle = colour(r); c.fill(); c.globalAlpha = 1; c.strokeStyle = 'rgba(11,22,38,0.9)'; c.lineWidth = 1 / k; c.stroke(); }
      if (S.hover === r) { c.strokeStyle = '#FFFFFF'; c.lineWidth = 2 / k; c.stroke(); }
    });
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function hover(p, w) {
    var W = map.dims.W, H = map.dims.H, best = null, bestD = 14 / (pz ? pz.view.k : 1);
    visible().forEach(function (r) {
      var q = project(r.lon, r.lat, W, H), d = Math.hypot(q.x - w.x, q.y - w.y);
      if (d < Math.max(bestD, radius(r) / Math.sqrt(pz ? pz.view.k : 1))) { if (!best || d < bestD) { best = r; bestD = d; } }
    });
    S.hover = best;
    drawMap();
    if (!tip) { return; }
    if (!best) { tip.hidden = true; return; }
    tip.innerHTML = '';
    var add = function (text, cls) { var el = document.createElement('p'); el.textContent = text; if (cls) { el.className = cls; } tip.appendChild(el); };
    add(best.dno + (best.region ? ', ' + titleCase(best.region) : ''), 'tip-head');
    add((best.planned ? 'Planned work: ' : 'Unplanned: ') + best.customers.toLocaleString('en-GB') + ' customers off supply', best.planned ? '' : 'tip-lost');
    if (best.elapsed_h !== null && best.elapsed_h !== undefined) { add('Off for ' + best.elapsed_h.toFixed(1) + ' h so far' + (best.start ? ', since ' + when(best.start) : '')); }
    if (best.etr) { add('Estimated restoration ' + when(best.etr)); }
    if (best.category) { add(best.category, 'tip-note'); }
    tip.hidden = false;
    var frame = mapEl.parentNode.getBoundingClientRect(), cb = mapEl.getBoundingClientRect();
    tip.style.left = Math.min(frame.width - (tip.offsetWidth || 240) - 8, Math.max(8, p.x + (cb.left - frame.left) + 14)) + 'px';
    tip.style.top = Math.max(8, p.y + (cb.top - frame.top) + 14) + 'px';
  }
  function titleCase(s) { return String(s).toLowerCase().replace(/\b\w/g, function (m) { return m.toUpperCase(); }); }
  function when(iso) {
    var d = new Date(iso);
    if (isNaN(d)) { return ''; }
    return d.toLocaleString('en-GB', { weekday: 'short', hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' });
  }

  // ---- histogram of time so far
  var histEl = document.getElementById('real-hist');
  var hist = histEl ? V.canvas(histEl, 0.62, drawHist) : null;
  function drawHist() {
    if (!hist) { return; }
    var c = hist.ctx, W = hist.dims.W, H = hist.dims.H, bins = (live.summary.histogram || []);
    c.clearRect(0, 0, W, H);
    var top = Math.max.apply(null, bins.map(function (b) { return b.count; }).concat([4]));
    var yMax = Math.ceil(top / 5) * 5;
    var b = { x: 40, y: 26, w: W - 56, h: H - 70 };
    var o = { xMax: bins.length, yMax: yMax, xTicks: bins.length, yTicks: 5, xFmt: function () { return ''; }, yFmt: function (v) { return String(Math.round(v)); } };
    V.axes(c, b, o);
    var slot = b.w / bins.length;
    bins.forEach(function (bin, i) {
      var h = bin.count / yMax * b.h, x = b.x + i * slot + slot * 0.18, w = slot * 0.64;
      c.fillStyle = i === 0 ? COLORS.k1 : (i < 3 ? COLORS.k2 : COLORS.k3);
      c.fillRect(x, b.y + b.h - h, w, h);
      c.fillStyle = V.COLORS.ink; c.font = '600 13px ' + V.FONT; c.textAlign = 'center'; c.textBaseline = 'bottom';
      c.fillText(String(bin.count), x + w / 2, b.y + b.h - h - 4);
      c.fillStyle = V.COLORS.muted; c.font = '12px ' + V.FONT; c.textBaseline = 'top';
      c.fillText(bin.label, x + w / 2, b.y + b.h + 6);
    });
    [[1, '1 h'], [3, '6 h']].forEach(function (m) {
      var X = b.x + m[0] * slot;
      c.save(); c.strokeStyle = V.COLORS.ink; c.setLineDash([5, 4]); c.beginPath(); c.moveTo(X, b.y - 4); c.lineTo(X, b.y + b.h); c.stroke(); c.restore();
      c.fillStyle = V.COLORS.ink; c.font = '600 12px ' + V.FONT; c.textAlign = 'center'; c.textBaseline = 'bottom';
      c.fillText(m[1], X, b.y - 6);
    });
  }

  // ---- historic survival curves against Ofcom's backup shares
  document.querySelectorAll('.history-chart').forEach(function (el) {
    var h = historic[parseInt(el.getAttribute('data-index'), 10)];
    if (!h || !h.survival) { return; }
    var chart = V.canvas(el, 0.5, draw);
    function draw() {
      if (!chart) { return; }
      var c = chart.ctx, W = chart.dims.W, H = chart.dims.H;
      c.clearRect(0, 0, W, H);
      var b = { x: 46, y: 28, w: W - 62, h: H - 76 };
      var o = { xMax: 48, yMax: 1, xTicks: 8, yTicks: 4, xFmt: function (v) { return v + 'h'; }, yFmt: V.pct,
                title: 'Share of customer interruptions lasting longer than', xLabel: 'Duration' };
      V.axes(c, b, o);
      V.line(c, b, o, h.survival.map(function (p) { return p[0]; }), h.survival.map(function (p) { return p[1]; }), { color: V.COLORS.signal, width: 2.6 });
      [[1, 0.2], [6, 0.05]].forEach(function (pt) {
        var X = V.mapX(b, o, pt[0]), Y = V.mapY(b, o, pt[1]);
        c.beginPath(); c.arc(X, Y, 5, 0, Math.PI * 2); c.fillStyle = V.COLORS.ink; c.fill();
        c.font = '12px ' + V.FONT; c.fillStyle = V.COLORS.ink; c.textAlign = 'left'; c.textBaseline = 'bottom';
        c.fillText('About ' + Math.round(pt[1] * 100) + '% of mast sites hold at least ' + pt[0] + ' h (Ofcom)', X + 8, Y - 4);
      });
    }
  });

  // ---- filters and five-minute refresh (server mode only)
  var planned = document.getElementById('show-planned');
  if (planned) { planned.addEventListener('change', function () { S.showPlanned = planned.checked; drawMap(); }); }
  document.querySelectorAll('.dno-filter').forEach(function (box) {
    box.addEventListener('change', function () { S.dnos[box.value] = box.checked; drawMap(); });
  });
  var zi = document.getElementById('real-zoom-in');
  if (pz && zi) {
    zi.addEventListener('click', pz.zoomIn);
    document.getElementById('real-zoom-out').addEventListener('click', pz.zoomOut);
    document.getElementById('real-zoom-reset').addEventListener('click', pz.reset);
  }
  function setText(id, text) { var el = document.getElementById(id); if (el) { el.textContent = text; } }
  function refresh() {
    if (location.protocol === 'file:' || !window.fetch || document.body.getAttribute('data-mode') === 'static') { return; }
    fetch(document.body.getAttribute('data-api-live') || '/api/live-outages', { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (data) {
        if (!data || !data.summary) { return; }
        live = data;
        var s = data.summary, pct = function (n) { return s.timed ? ' (' + Math.round(100 * n / s.timed) + '%)' : ''; };
        setText('kpi-unplanned', String(s.unplanned));
        setText('kpi-customers', s.customers_off.toLocaleString('en-GB'));
        setText('kpi-1h', s.over_1h + pct(s.over_1h));
        setText('kpi-6h', s.over_6h + pct(s.over_6h));
        setText('live-updated', 'Updated ' + new Date(data.generated_at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) + '. The page refreshes every five minutes.');
        drawMap(); drawHist();
      })
      .catch(function () { /* keep showing the last good data */ });
  }
  window.setInterval(refresh, 5 * 60 * 1000);
  drawMap(); drawHist();
})();
