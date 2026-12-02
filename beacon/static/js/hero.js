/* Home-page hero: an illustrative storm crossing a synthetic region, with
   zoom, pan, full screen and an inspector for each area. Masts switch from
   mains (white) to battery (amber) and go dark (red) when the battery runs
   out. Homes stay lit while any mast in their area is alive, because 999
   calls roam onto any network. Synthetic data only. */
(function () {
  'use strict';
  var canvas = document.getElementById('outage-map');
  if (!canvas || !canvas.getContext || !window.BeaconRegion || !window.BeaconPanZoom) { return; }
  var R = window.BeaconRegion;
  var ctx = canvas.getContext('2d');
  var frame = canvas.closest('.map-frame');
  var hourOut = document.getElementById('hud-hour');
  var accessOut = document.getElementById('hud-access');
  var darkOut = document.getElementById('hud-dark');
  var slider = document.getElementById('map-hour');
  var playBtn = document.getElementById('map-play');
  var tip = document.getElementById('map-tip');
  var hint = document.getElementById('map-hint');
  var zoomLabel = document.getElementById('zoom-level');
  var reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var HOURS = 12;

  var region = R.applyStorm(R.create(20261130), 7, { offset: 0.16, slope: 0.42, speed: 1.6 });
  var state = { t: reduceMotion ? 3 : 0, mode: 'today', playing: !reduceMotion, last: null, hover: null, pinned: null };
  var W = 0, H = 0, dpr = 1, hintTimer = null;

  var pz = window.BeaconPanZoom(canvas, {
    max: 12,
    onChange: function (view) {
      if (zoomLabel) { zoomLabel.textContent = view.k.toFixed(1) + '×'; }
      draw();
    },
    onHint: function () {
      if (!hint) { return; }
      hint.hidden = false;
      window.clearTimeout(hintTimer);
      hintTimer = window.setTimeout(function () { hint.hidden = true; }, 1800);
    },
    onHover: function (p, w) { inspect(p, w, false); },
    onTap: function (p, w) { inspect(p, w, true); },
    onLeave: function () { if (!state.pinned) { state.hover = null; tip.hidden = true; draw(); } }
  });

  function toNormal(w) { return { x: w.x / W, y: w.y / H * R.ASPECT }; }
  function inspect(p, w, pin) {
    var n = toNormal(w);
    var zone = R.nearest(region, n.x, n.y, 0.035);
    if (pin) { state.pinned = zone; }
    state.hover = zone || state.pinned;
    renderTip(p);
    draw();
  }
  function renderTip(p) {
    var z = state.hover;
    if (!z || !tip) { if (tip) { tip.hidden = true; } return; }
    var t = state.t, alive = R.zoneAlive(z, t, state.mode);
    tip.innerHTML = '';
    var head = document.createElement('p'); head.className = 'tip-head';
    head.textContent = 'Area ' + z.id + ', about ' + z.households.toLocaleString('en-GB') + ' homes';
    tip.appendChild(head);
    var access = document.createElement('p');
    access.className = alive ? 'tip-ok' : 'tip-lost';
    access.textContent = alive ? '999 access available' : '999 access lost: every mast here is dark';
    tip.appendChild(access);
    var list = document.createElement('ul');
    z.masts.forEach(function (m, j) {
      var s = R.status(z, j, t, state.mode), li = document.createElement('li');
      var label = 'Operator ' + R.OPERATORS[j] + ': ';
      if (s === 'mains') { label += 'on mains'; }
      else if (s === 'battery') { label += 'on battery, ' + R.remaining(z, j, t, state.mode).toFixed(1) + ' h left'; }
      else { label += 'dark'; }
      if (state.mode === 'beacon' && j === z.designated) { label += ' (designated by BEACON)'; }
      li.textContent = label;
      li.className = 'tip-' + s;
      list.appendChild(li);
    });
    tip.appendChild(list);
    tip.hidden = false;
    if (p) {
      var fb = frame.getBoundingClientRect(), cb = canvas.getBoundingClientRect();
      var x = p.x + (cb.left - fb.left), y = p.y + (cb.top - fb.top);
      var tw = tip.offsetWidth || 240;
      tip.style.left = Math.min(fb.width - tw - 8, Math.max(8, x + 14)) + 'px';
      tip.style.top = Math.max(8, y + 14) + 'px';
    }
  }

  function resize() {
    var rect = canvas.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.max(320, rect.width); H = W * R.ASPECT;
    if (rect.height && Math.abs(rect.height - H) > 2 && document.fullscreenElement === frame) { H = rect.height; W = H / R.ASPECT; }
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    draw();
  }

  function draw() {
    if (!W) { return; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = R.COLORS.bg; ctx.fillRect(0, 0, W, H);
    pz.apply(ctx, dpr);
    var k = pz.view.k;
    var result = R.draw(ctx, region, state.t, state.mode, {
      W: W, H: H, zoom: k, front: true, frontPos: state.t / 1.6, detail: k >= 2.4, selected: state.hover
    });
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (hourOut) { hourOut.textContent = state.t.toFixed(1); }
    if (accessOut) {
      accessOut.textContent = Math.round(result.share * 100) + '%';
      accessOut.classList.toggle('is-low', result.share < 0.8);
    }
    if (darkOut) { darkOut.textContent = String(result.dark); }
    if (slider && document.activeElement !== slider) { slider.value = state.t.toFixed(1); }
    if (state.hover && tip && !tip.hidden) { renderTip(null); }
  }

  function tick(now) {
    if (!state.playing) { state.last = null; return; }
    if (state.last !== null) {
      state.t += (now - state.last) / 1000 * (HOURS / 16);
      if (state.t > HOURS) { state.t = 0; }
    }
    state.last = now;
    draw();
    window.requestAnimationFrame(tick);
  }
  function setPlaying(on) {
    state.playing = on;
    if (playBtn) { playBtn.textContent = on ? 'Pause' : 'Play'; playBtn.setAttribute('aria-pressed', on ? 'true' : 'false'); }
    if (on) { window.requestAnimationFrame(tick); }
  }

  if (playBtn) { playBtn.addEventListener('click', function () { setPlaying(!state.playing); }); }
  if (slider) { slider.addEventListener('input', function () { setPlaying(false); state.t = parseFloat(slider.value); draw(); }); }
  document.querySelectorAll('input[name="map-mode"]').forEach(function (radio) {
    radio.addEventListener('change', function () { state.mode = radio.value; draw(); });
  });
  var bind = function (id, fn) { var el = document.getElementById(id); if (el) { el.addEventListener('click', fn); } };
  bind('zoom-in', function () { pz.zoomIn(); });
  bind('zoom-out', function () { pz.zoomOut(); });
  bind('zoom-reset', function () { pz.reset(); state.pinned = null; state.hover = null; if (tip) { tip.hidden = true; } draw(); });
  bind('map-fullscreen', function () {
    if (document.fullscreenElement) { document.exitFullscreen(); }
    else if (frame.requestFullscreen) { frame.requestFullscreen(); }
  });
  document.addEventListener('fullscreenchange', function () {
    var btn = document.getElementById('map-fullscreen');
    var on = document.fullscreenElement === frame;
    if (btn) { btn.setAttribute('aria-label', on ? 'Exit full screen' : 'Full screen'); btn.setAttribute('title', on ? 'Exit full screen' : 'Full screen'); }
    window.setTimeout(resize, 60);
  });
  if (window.ResizeObserver) { new ResizeObserver(resize).observe(canvas); } else { window.addEventListener('resize', resize); }
  resize();
  setPlaying(state.playing);
})();
