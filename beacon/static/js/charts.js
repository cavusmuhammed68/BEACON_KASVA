/* Small SVG chart library for the EaR Lab: line charts with a hover read-out,
   and grouped histograms. No external dependencies. */
(function () {
  'use strict';
  var NS = 'http://www.w3.org/2000/svg';
  function el(tag, attrs, parent) {
    var node = document.createElementNS(NS, tag);
    Object.keys(attrs || {}).forEach(function (k) { node.setAttribute(k, attrs[k]); });
    if (parent) { parent.appendChild(node); }
    return node;
  }
  function pct(v) { return (v * 100 < 10 ? (v * 100).toFixed(1) : Math.round(v * 100)) + '%'; }
  function niceMax(v) {
    if (v <= 0) { return 0.1; }
    var steps = [0.02, 0.05, 0.1, 0.2, 0.25, 0.4, 0.5, 0.6, 0.8, 1];
    for (var i = 0; i < steps.length; i++) { if (v <= steps[i]) { return steps[i]; } }
    return 1;
  }
  function tickCount(max) { // intervals that give round percentages
    var map = { 0.02: 4, 0.05: 5, 0.1: 5, 0.2: 4, 0.25: 5, 0.4: 4, 0.5: 5, 0.6: 6, 0.8: 4, 1: 5 };
    return map[max] || 4;
  }
  function clear(container) { while (container.firstChild) { container.removeChild(container.firstChild); } }
  function legend(container, series, block) {
    var list = document.createElement('ul');
    list.className = 'chart-legend';
    series.forEach(function (s) {
      var li = document.createElement('li');
      var sw = document.createElement('span');
      sw.className = 'swatch' + (s.dash ? ' swatch-dash' : '') + (block ? ' swatch-block' : '');
      if (block) { sw.style.background = s.color; } else { sw.style.borderTopColor = s.color; }
      li.appendChild(sw);
      li.appendChild(document.createTextNode(s.name));
      list.appendChild(li);
    });
    container.parentNode.insertBefore(list, container.nextSibling);
    return list;
  }

  function line(container, cfg) {
    clear(container);
    var old = container.parentNode.querySelector('.chart-legend');
    if (old) { old.remove(); }
    var W = 720, H = 360, m = { l: 54, r: 18, t: 14, b: 42 };
    var iw = W - m.l - m.r, ih = H - m.t - m.b;
    var allValues = [];
    cfg.series.forEach(function (s) { allValues = allValues.concat(s.values); });
    var yMax = niceMax(Math.max.apply(null, allValues) * 1.08);
    var xs = cfg.x, n = xs.length;
    var X = function (i) { return m.l + (n === 1 ? 0 : i / (n - 1) * iw); };
    var Y = function (v) { return m.t + ih - v / yMax * ih; };
    var svg = el('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': cfg.label || 'Line chart' }, container);
    var grid = el('g', { 'class': 'grid' }, svg);
    var axis = el('g', { 'class': 'axis' }, svg);
    var ticks = tickCount(yMax);
    for (var k = 0; k <= ticks; k++) {
      var v = yMax * k / ticks, yy = Y(v);
      el('line', { x1: m.l, x2: W - m.r, y1: yy, y2: yy }, grid);
      var lab = el('text', { x: m.l - 8, y: yy + 4, 'text-anchor': 'end' }, axis); lab.textContent = pct(v);
    }
    xs.forEach(function (x, i) {
      if (x === 1 || x % 3 === 0) {
        var tx = el('text', { x: X(i), y: H - m.b + 20, 'text-anchor': 'middle' }, axis); tx.textContent = x + 'h';
      }
    });
    el('line', { 'class': 'axis-line', x1: m.l, x2: W - m.r, y1: m.t + ih, y2: m.t + ih }, svg);
    var xl = el('text', { x: m.l + iw / 2, y: H - 4, 'text-anchor': 'middle' }, axis); xl.textContent = cfg.xLabel || '';
    if (cfg.marker) {
      var mi = xs.indexOf(cfg.marker.x);
      if (mi >= 0) {
        el('line', { x1: X(mi), x2: X(mi), y1: m.t, y2: m.t + ih, stroke: '#172033', 'stroke-dasharray': '4 4', 'stroke-width': 1.2 }, svg);
        var mt = el('text', { x: X(mi) + 6, y: m.t + 12, 'font-size': 12, fill: '#172033', 'font-weight': 600 }, svg); mt.textContent = cfg.marker.label;
      }
    }
    cfg.series.forEach(function (s) {
      var d = s.values.map(function (v, i) { return (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1); }).join(' ');
      el('path', { d: d, fill: 'none', stroke: s.color, 'stroke-width': s.width || 2.6, 'stroke-dasharray': s.dash ? '7 5' : 'none', 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, svg);
    });
    legend(container, cfg.series, false);
    // Hover read-out
    var guide = el('line', { y1: m.t, y2: m.t + ih, stroke: '#5F687A', 'stroke-width': 1, opacity: 0 }, svg);
    var tip = document.createElement('div'); tip.className = 'chart-tip'; tip.hidden = true; container.appendChild(tip);
    var hit = el('rect', { x: m.l, y: m.t, width: iw, height: ih, fill: 'transparent' }, svg);
    function show(evt) {
      var box = svg.getBoundingClientRect();
      var sx = (evt.clientX - box.left) / box.width * W;
      var i = Math.max(0, Math.min(n - 1, Math.round((sx - m.l) / iw * (n - 1))));
      guide.setAttribute('x1', X(i)); guide.setAttribute('x2', X(i)); guide.setAttribute('opacity', 1);
      tip.innerHTML = '';
      var head = document.createElement('strong'); head.textContent = 'Hour ' + xs[i]; tip.appendChild(head);
      cfg.series.forEach(function (s) {
        var line = document.createElement('div'); line.textContent = s.name + ': ' + pct(s.values[i]); tip.appendChild(line);
      });
      tip.hidden = false;
      tip.style.left = (X(i) / W * 100) + '%';
      tip.style.top = (m.t / H * 100 + 8) + '%';
    }
    hit.addEventListener('mousemove', show);
    hit.addEventListener('mouseleave', function () { tip.hidden = true; guide.setAttribute('opacity', 0); });
  }

  function histogram(container, cfg) {
    clear(container);
    var old = container.parentNode.querySelector('.chart-legend');
    if (old) { old.remove(); }
    var W = 720, H = 280, m = { l: 54, r: 18, t: 10, b: 42 };
    var iw = W - m.l - m.r, ih = H - m.t - m.b;
    var bins = cfg.series[0].values.length;
    var all = [];
    cfg.series.forEach(function (s) { all = all.concat(s.values); });
    var yMax = niceMax(Math.max.apply(null, all) * 1.05);
    var svg = el('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': cfg.label || 'Histogram' }, container);
    var grid = el('g', { 'class': 'grid' }, svg), axis = el('g', { 'class': 'axis' }, svg);
    var ticks = tickCount(yMax);
    for (var k = 0; k <= ticks; k++) {
      var v = yMax * k / ticks, yy = m.t + ih - v / yMax * ih;
      el('line', { x1: m.l, x2: W - m.r, y1: yy, y2: yy }, grid);
      var lab = el('text', { x: m.l - 8, y: yy + 4, 'text-anchor': 'end' }, axis); lab.textContent = pct(v);
    }
    var bw = iw / bins, groups = cfg.series.length, gap = 2;
    cfg.series.forEach(function (s, si) {
      s.values.forEach(function (v, b) {
        var h = v / yMax * ih;
        var x = m.l + b * bw + gap + si * (bw - 2 * gap) / groups;
        el('rect', { x: x.toFixed(1), y: (m.t + ih - h).toFixed(1), width: ((bw - 2 * gap) / groups - 1).toFixed(1), height: h.toFixed(1), fill: s.color }, svg);
      });
    });
    for (var t = 0; t <= bins; t += 4) {
      var tx = el('text', { x: m.l + t * bw, y: H - m.b + 20, 'text-anchor': 'middle' }, axis); tx.textContent = Math.round(t / bins * 100) + '%';
    }
    el('line', { 'class': 'axis-line', x1: m.l, x2: W - m.r, y1: m.t + ih, y2: m.t + ih }, svg);
    var xl = el('text', { x: m.l + iw / 2, y: H - 4, 'text-anchor': 'middle' }, axis); xl.textContent = cfg.xLabel || '';
    legend(container, cfg.series, true);
  }

  window.BeaconCharts = { line: line, histogram: histogram, pct: pct };
})();
