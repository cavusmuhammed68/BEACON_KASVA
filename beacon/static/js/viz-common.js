/* Shared helpers for the live visuals: responsive canvases, play loops that
   pause off screen, and simple canvas plotting. */
(function () {
  'use strict';
  var reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var FONT = 'Barlow, "Segoe UI", Arial, sans-serif';
  var COLORS = { ink: '#172033', muted: '#5F687A', grid: '#E3E7EE', signal: '#C8102E', amber: '#F0B323',
                 wp1: '#2F5D9F', wp23: '#3C7A4F', wp4: '#C2652A', slate: '#8A93A6', night: '#0F1C2E' };

  function canvas(el, aspect, draw) {
    var ctx = el.getContext('2d'), dims = { W: 0, H: 0, dpr: 1 };
    function resize() {
      var r = el.getBoundingClientRect();
      dims.dpr = Math.min(window.devicePixelRatio || 1, 2);
      dims.W = Math.max(240, r.width);
      dims.H = aspect ? dims.W * aspect : Math.max(160, r.height);
      el.width = Math.round(dims.W * dims.dpr); el.height = Math.round(dims.H * dims.dpr);
      ctx.setTransform(dims.dpr, 0, 0, dims.dpr, 0, 0);
      draw();
    }
    if (window.ResizeObserver) { new ResizeObserver(resize).observe(el); } else { window.addEventListener('resize', resize); }
    resize();
    return { ctx: ctx, dims: dims, resize: resize };
  }

  function whenVisible(el, cb) {
    if (!window.IntersectionObserver) { cb(true); return; }
    new IntersectionObserver(function (entries) { cb(entries[0].isIntersecting); }, { threshold: 0.05 }).observe(el);
  }

  function loop(step) {
    var active = false, last = null;
    function frame(now) {
      if (!active) { last = null; return; }
      var dt = last === null ? 0 : Math.min(0.1, (now - last) / 1000);
      last = now;
      step(dt);
      window.requestAnimationFrame(frame);
    }
    return {
      start: function () { if (!active) { active = true; window.requestAnimationFrame(frame); } },
      stop: function () { active = false; },
      running: function () { return active; }
    };
  }

  /* Axes and grid in a plot box. opts: xMax, yMax, xTicks, yTicks, xFmt, yFmt, xLabel, title, yLog */
  function axes(ctx, b, opts) {
    ctx.save();
    ctx.font = '12px ' + FONT; ctx.fillStyle = COLORS.muted; ctx.strokeStyle = COLORS.grid; ctx.lineWidth = 1;
    var yTicks = opts.yTicks || 4;
    for (var i = 0; i <= yTicks; i++) {
      var yv = opts.yLog ? Math.pow(10, opts.yMinLog + (opts.yMaxLog - opts.yMinLog) * i / yTicks) : opts.yMax * i / yTicks;
      var y = b.y + b.h - b.h * i / yTicks;
      ctx.beginPath(); ctx.moveTo(b.x, y); ctx.lineTo(b.x + b.w, y); ctx.stroke();
      ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
      ctx.fillText(opts.yFmt ? opts.yFmt(yv) : String(yv), b.x - 6, y);
    }
    var xTicks = opts.xTicks || 5;
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    for (var j = 0; j <= xTicks; j++) {
      var xv = opts.xMax * j / xTicks, x = b.x + b.w * j / xTicks;
      ctx.fillText(opts.xFmt ? opts.xFmt(xv) : String(xv), x, b.y + b.h + 6);
    }
    ctx.strokeStyle = '#3D475C';
    ctx.beginPath(); ctx.moveTo(b.x, b.y + b.h); ctx.lineTo(b.x + b.w, b.y + b.h); ctx.stroke();
    if (opts.title) {
      ctx.fillStyle = COLORS.ink; ctx.font = '600 13px ' + FONT; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
      ctx.fillText(opts.title, b.x, b.y - 8);
    }
    if (opts.xLabel) {
      ctx.fillStyle = COLORS.muted; ctx.font = '12px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      ctx.fillText(opts.xLabel, b.x + b.w / 2, b.y + b.h + 22);
    }
    ctx.restore();
  }
  function mapX(b, opts, v) { return b.x + b.w * Math.min(1, Math.max(0, v / opts.xMax)); }
  function mapY(b, opts, v) {
    if (opts.yLog) {
      var lv = Math.log10(Math.max(v, Math.pow(10, opts.yMinLog)));
      return b.y + b.h - b.h * (lv - opts.yMinLog) / (opts.yMaxLog - opts.yMinLog);
    }
    return b.y + b.h - b.h * Math.min(1, Math.max(0, v / opts.yMax));
  }
  /* Line through (xs[i], ys[i]) up to x = until. style: color, width, dash */
  function line(ctx, b, opts, xs, ys, style, until) {
    ctx.save();
    ctx.strokeStyle = style.color; ctx.lineWidth = style.width || 2.4; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.setLineDash(style.dash || []);
    ctx.beginPath();
    var started = false;
    for (var i = 0; i < xs.length; i++) {
      if (until !== undefined && xs[i] > until) { break; }
      var X = mapX(b, opts, xs[i]), Y = mapY(b, opts, ys[i]);
      if (!started) { ctx.moveTo(X, Y); started = true; } else { ctx.lineTo(X, Y); }
    }
    ctx.stroke();
    ctx.restore();
  }
  function playhead(ctx, b, opts, x) {
    var X = mapX(b, opts, x);
    ctx.save(); ctx.strokeStyle = COLORS.ink; ctx.setLineDash([4, 4]); ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(X, b.y); ctx.lineTo(X, b.y + b.h); ctx.stroke(); ctx.restore();
  }
  function pct(v) { return (v * 100 < 10 && v > 0 ? (v * 100).toFixed(1) : Math.round(v * 100)) + '%'; }

  window.BeaconViz = { reduceMotion: reduceMotion, FONT: FONT, COLORS: COLORS, canvas: canvas, whenVisible: whenVisible,
                       loop: loop, axes: axes, line: line, playhead: playhead, mapX: mapX, mapY: mapY, pct: pct };
})();
