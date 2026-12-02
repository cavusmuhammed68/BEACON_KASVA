/* Shared synthetic region used by the home-page map, the risk twin and the
   storm replay. Masts follow the national backup shares (80% under 1 h, 15%
   between 1 and 6 h, 5% over 6 h). Synthetic data only. */
(function () {
  'use strict';
  var ASPECT = 0.75;
  var COLORS = { bg: '#0B1626', land: '#13243A', coast: '#2B4060', grid: 'rgba(120,150,190,0.08)', mains: '#E6EDF7',
                 battery: '#F0B323', dark: '#C8102E', homeOn: '#FFE7A3', homeOff: '#33445E', storm: '120,160,220' };
  var OPERATORS = ['A', 'B', 'C'];

  function rng(seed) {
    return function () {
      seed |= 0; seed = seed + 0x6D2B79F5 | 0;
      var t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function random(seed) {
    var next = rng(seed);
    return {
      next: next,
      gauss: function () { var u = 1 - next(), v = next(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
    };
  }
  function phi(x) {
    var s = x < 0 ? -1 : 1; x = Math.abs(x) / Math.SQRT2;
    var t = 1 / (1 + 0.3275911 * x);
    var y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
    return 0.5 * (1 + s * y);
  }
  function edge(angle) { return 0.9 + 0.07 * Math.sin(3 * angle + 1.2) + 0.05 * Math.sin(7 * angle + 0.4); }
  function inside(x, y) {
    var dx = (x - 0.5) / 0.47, dy = (y - 0.375) / 0.33;
    return Math.sqrt(dx * dx + dy * dy) < edge(Math.atan2(dy, dx));
  }
  function autonomy(R) {
    var u = R.next();
    if (u < 0.8) { return 0.25 + 0.75 * R.next(); }
    if (u < 0.95) { return 1 + 5 * R.next(); }
    return 6 + 6 * R.next();
  }

  function create(seed) {
    var R = random(seed || 20261130);
    var zones = [], step = 0.064, row = 0;
    for (var gy = 0.05; gy < 0.72; gy += step * 0.866, row++) {
      for (var gx = 0.03; gx < 0.99; gx += step) {
        var x = gx + (row % 2 ? step / 2 : 0) + (R.next() - 0.5) * 0.016;
        var y = gy + (R.next() - 0.5) * 0.016;
        if (inside(x, y)) { zones.push({ id: zones.length + 1, x: x, y: y }); }
      }
    }
    var total = 0;
    zones.forEach(function (z) {
      z.pop = Math.exp(0.6 * R.gauss());
      z.households = Math.round(z.pop * 420);
      total += z.pop;
      z.homes = [];
      var n = 3 + Math.round(z.pop * 3);
      for (var i = 0; i < n; i++) {
        var a = R.next() * Math.PI * 2, r = Math.sqrt(R.next()) * 0.024;
        z.homes.push({ x: z.x + Math.cos(a) * r, y: z.y + Math.sin(a) * r * 0.9 });
      }
      z.masts = [];
      for (var o = 0; o < 3; o++) {
        var ang = o * 2.094 + R.next() * 0.5, rad = 0.011 + R.next() * 0.008;
        z.masts.push({ op: o, x: z.x + Math.cos(ang) * rad, y: z.y + Math.sin(ang) * rad, auto: autonomy(R), arrival: 0, duration: 0 });
      }
      var best = 0;
      for (var k = 1; k < 3; k++) { if (z.masts[k].auto > z.masts[best].auto) { best = k; } }
      z.designated = best;
    });
    return { zones: zones, totalPop: total, step: step };
  }

  /* Draw one storm: which masts lose mains, when, and for how long. */
  function applyStorm(region, seed, opts) {
    opts = opts || {};
    var R = random(seed || 7);
    var offset = opts.offset !== undefined ? opts.offset : 0.16;
    var slope = opts.slope !== undefined ? opts.slope : 0.42;
    var speed = opts.speed || 1.6, scale = opts.durationScale || 1, strength = opts.strength || 1, budget = opts.budget || 2;
    var baseLoss = opts.baseLoss !== undefined ? opts.baseLoss : 0.2;
    var stormFactor = R.gauss(), weightSum = 0;
    region.zones.forEach(function (z) {
      var track = Math.abs(z.y - (offset + slope * z.x));
      var severity = Math.max(0.12, Math.min(1, (1 - track * 2.4) * strength));
      var zoneLoss = R.gauss(), zoneDuration = R.gauss();
      z.severity = severity;
      z.masts.forEach(function (m) {
        var latent = 0.55 * stormFactor + 0.83 * (0.77 * zoneLoss + 0.64 * R.gauss());
        var out = phi(latent) < baseLoss + 0.72 * severity;
        m.arrival = z.x * speed + R.next() * 0.25;
        m.duration = out ? Math.exp(Math.log(3 + 11 * severity) + 0.6 * (0.6 * zoneDuration + 0.8 * R.gauss())) * scale : 0;
      });
      z.weight = z.pop * severity;
      weightSum += z.weight;
    });
    region.zones.forEach(function (z) { z.extra = Math.min(18 * scale, budget * 3 * region.zones.length * z.weight / weightSum); });
    return region;
  }

  /* BEACON: one designated mast per area gets extra backup and priority
     restoration, and outage-mode control stretches every battery by 30%. */
  function effective(z, j, mode) {
    var m = z.masts[j], backup = m.auto, duration = m.duration;
    if (mode === 'beacon') {
      if (j === z.designated) { backup += z.extra || 0; duration *= 0.6; }
      backup *= 1.3;
    }
    return { backup: backup, duration: duration, arrival: m.arrival };
  }
  function status(z, j, t, mode) {
    var e = effective(z, j, mode);
    if (!e.duration || t < e.arrival) { return 'mains'; }
    var elapsed = t - e.arrival;
    if (elapsed >= e.duration) { return 'mains'; }
    return elapsed < e.backup ? 'battery' : 'dark';
  }
  function remaining(z, j, t, mode) {
    var e = effective(z, j, mode);
    return Math.max(0, e.backup - Math.max(0, t - e.arrival));
  }
  function zoneAlive(z, t, mode) {
    for (var j = 0; j < 3; j++) { if (status(z, j, t, mode) !== 'dark') { return true; } }
    return false;
  }
  function mainsOff(z, t) {
    var off = 0;
    z.masts.forEach(function (m) { if (m.duration && t >= m.arrival && t < m.arrival + m.duration) { off++; } });
    return off / 3;
  }
  function outlinePath(ctx, W, H, grow) {
    ctx.beginPath();
    for (var i = 0; i <= 180; i++) {
      var a = i / 180 * Math.PI * 2, r = edge(a) * (grow || 1);
      var lx = 0.5 + Math.cos(a) * r * 0.47 * 1.02, ly = 0.375 + Math.sin(a) * r * 0.33 * 1.04;
      var X = lx * W, Y = ly / ASPECT * H;
      if (i === 0) { ctx.moveTo(X, Y); } else { ctx.lineTo(X, Y); }
    }
    ctx.closePath();
  }

  /* Render the region. view: {W, H, zoom, front, frontPos, detail, selected} */
  function draw(ctx, region, t, mode, view) {
    var W = view.W, H = view.H, k = view.zoom || 1;
    var px = function (v) { return v * W; }, py = function (v) { return v / ASPECT * H; };
    ctx.strokeStyle = COLORS.grid; ctx.lineWidth = 1 / k;
    for (var gx = 0; gx <= W; gx += W / 16) { ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, H); ctx.stroke(); }
    for (var gy = 0; gy <= H; gy += H / 12) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke(); }
    outlinePath(ctx, W, H);
    ctx.fillStyle = COLORS.land; ctx.fill();
    ctx.strokeStyle = COLORS.coast; ctx.lineWidth = 1.5 / k; ctx.stroke();
    if (view.front) {
      var f = view.frontPos;
      if (f > -0.2 && f < 1.2) {
        var g = ctx.createLinearGradient(px(f - 0.18), 0, px(f + 0.04), 0);
        g.addColorStop(0, 'rgba(' + COLORS.storm + ',0)'); g.addColorStop(0.75, 'rgba(' + COLORS.storm + ',0.16)'); g.addColorStop(1, 'rgba(' + COLORS.storm + ',0)');
        ctx.fillStyle = g; ctx.fillRect(px(f - 0.18), 0, px(0.22), H);
      }
    }
    var shrink = Math.sqrt(k);
    var size = Math.max(3.2, W / 170) / shrink, homeR = Math.max(1.1, W / 520) / shrink;
    var popOn = 0, dark = 0, battery = 0;
    region.zones.forEach(function (z) {
      var statuses = [0, 1, 2].map(function (j) { return status(z, j, t, mode); });
      var alive = statuses.some(function (s) { return s !== 'dark'; });
      if (alive) { popOn += z.pop; } else {
        ctx.beginPath(); ctx.arc(px(z.x), py(z.y), px(0.03), 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(200,16,46,0.16)'; ctx.fill();
      }
      if (view.selected === z) {
        ctx.beginPath(); ctx.arc(px(z.x), py(z.y), px(0.034), 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 1.5 / k; ctx.stroke();
      }
      ctx.fillStyle = alive ? COLORS.homeOn : COLORS.homeOff;
      z.homes.forEach(function (h) { ctx.beginPath(); ctx.arc(px(h.x), py(h.y), homeR, 0, Math.PI * 2); ctx.fill(); });
      statuses.forEach(function (s, j) {
        var m = z.masts[j], X = px(m.x), Y = py(m.y);
        if (s === 'dark') { dark++; } else if (s === 'battery') { battery++; }
        ctx.beginPath();
        ctx.moveTo(X, Y - size); ctx.lineTo(X + size * 0.85, Y + size * 0.7); ctx.lineTo(X - size * 0.85, Y + size * 0.7); ctx.closePath();
        ctx.fillStyle = s === 'mains' ? COLORS.mains : (s === 'battery' ? COLORS.battery : COLORS.dark);
        ctx.fill();
        if (mode === 'beacon' && j === z.designated) { ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 1 / k; ctx.stroke(); }
        if (view.detail) {
          var e = effective(z, j, mode), left = remaining(z, j, t, mode);
          var frac = s === 'mains' ? 1 : Math.min(1, left / Math.max(e.backup, 0.01));
          var bw = size * 1.9, bh = size * 0.32, bx = X - bw / 2, by = Y + size * 1.05;
          ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(bx, by, bw, bh);
          ctx.fillStyle = s === 'dark' ? COLORS.dark : (frac < 0.25 ? COLORS.dark : COLORS.battery);
          ctx.fillRect(bx, by, bw * (s === 'dark' ? 0 : frac), bh);
          ctx.fillStyle = 'rgba(230,237,247,0.9)';
          ctx.font = '600 ' + (size * 1.05) + 'px Barlow, "Segoe UI", Arial, sans-serif';
          ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
          ctx.fillText(OPERATORS[j], X + size * 0.95, Y - size * 0.15);
        }
      });
    });
    return { share: popOn / region.totalPop, dark: dark, battery: battery };
  }

  function nearest(region, nx, ny, maxDist) {
    var best = null, bestD = maxDist || 0.04;
    region.zones.forEach(function (z) {
      var d = Math.hypot(z.x - nx, z.y - ny);
      if (d < bestD) { bestD = d; best = z; }
    });
    return best;
  }

  window.BeaconRegion = {
    ASPECT: ASPECT, COLORS: COLORS, OPERATORS: OPERATORS, random: random, phi: phi,
    create: create, applyStorm: applyStorm, effective: effective, status: status, remaining: remaining,
    zoneAlive: zoneAlive, mainsOff: mainsOff, draw: draw, nearest: nearest, outlinePath: outlinePath
  };
})();
