/* Pan and zoom for canvas visuals: buttons, keyboard, mouse wheel (after a
   click on the map, or with Ctrl), drag to move, pinch on touch screens and
   double-click to zoom in. The page keeps scrolling normally until the
   visitor engages the map. */
(function () {
  'use strict';
  function BeaconPanZoom(canvas, options) {
    options = options || {};
    var min = options.min || 1, max = options.max || 10;
    var view = { k: 1, x: 0, y: 0 };
    var pointers = {}, count = 0, pinch = null, moved = false, engaged = false, downAt = null;

    function box() { return canvas.getBoundingClientRect(); }
    function local(e) { var b = box(); return { x: e.clientX - b.left, y: e.clientY - b.top }; }
    function clamp() {
      var b = box();
      view.x = Math.min(0, Math.max(b.width * (1 - view.k), view.x));
      view.y = Math.min(0, Math.max(b.height * (1 - view.k), view.y));
    }
    function changed() {
      canvas.classList.toggle('is-zoomed', view.k > 1.001);
      canvas.style.touchAction = view.k > 1.001 ? 'none' : 'pan-y';
      if (options.onChange) { options.onChange(view); }
    }
    function zoomAt(cx, cy, factor) {
      var nk = Math.min(max, Math.max(min, view.k * factor));
      if (Math.abs(nk - view.k) < 1e-6) { return; }
      view.x = cx - (cx - view.x) * nk / view.k;
      view.y = cy - (cy - view.y) * nk / view.k;
      view.k = nk;
      clamp(); changed();
    }
    function toWorld(p) { return { x: (p.x - view.x) / view.k, y: (p.y - view.y) / view.k }; }
    function engage(on) { engaged = on; canvas.classList.toggle('is-engaged', on); }
    function pts() { return Object.keys(pointers).map(function (id) { return pointers[id]; }); }

    canvas.addEventListener('wheel', function (e) {
      if (!engaged && !e.ctrlKey && !e.metaKey) { if (options.onHint) { options.onHint(); } return; }
      e.preventDefault();
      var p = local(e);
      zoomAt(p.x, p.y, Math.exp(-e.deltaY * 0.0018));
    }, { passive: false });

    canvas.addEventListener('pointerdown', function (e) {
      if (e.button !== undefined && e.button > 0) { return; }
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* older browsers */ }
      pointers[e.pointerId] = local(e); count = pts().length;
      moved = false; downAt = local(e);
      if (count === 2) {
        var p = pts(); pinch = { d: Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) || 1, k: view.k };
      }
    });
    canvas.addEventListener('pointermove', function (e) {
      var p = local(e);
      if (!pointers[e.pointerId]) { if (options.onHover) { options.onHover(p, toWorld(p)); } return; }
      var prev = pointers[e.pointerId];
      pointers[e.pointerId] = p;
      if (downAt && Math.hypot(p.x - downAt.x, p.y - downAt.y) > 4) { moved = true; }
      if (count === 1 && view.k > 1.001 && moved) {
        view.x += p.x - prev.x; view.y += p.y - prev.y; clamp(); changed();
        canvas.classList.add('is-dragging');
      } else if (count === 2 && pinch) {
        var q = pts(), d = Math.hypot(q[0].x - q[1].x, q[0].y - q[1].y);
        zoomAt((q[0].x + q[1].x) / 2, (q[0].y + q[1].y) / 2, (pinch.k * d / pinch.d) / view.k);
      }
    });
    function release(e) {
      if (pointers[e.pointerId] && !moved && count === 1) {
        engage(true);
        if (options.onTap) { var p = local(e); options.onTap(p, toWorld(p)); }
      }
      delete pointers[e.pointerId]; count = pts().length;
      if (count < 2) { pinch = null; }
      canvas.classList.remove('is-dragging');
    }
    canvas.addEventListener('pointerup', release);
    canvas.addEventListener('pointercancel', release);
    canvas.addEventListener('pointerleave', function () { if (options.onLeave) { options.onLeave(); } });
    canvas.addEventListener('mouseleave', function () { engage(false); });
    canvas.addEventListener('dblclick', function (e) { var p = local(e); zoomAt(p.x, p.y, 2); });
    canvas.addEventListener('keydown', function (e) {
      var b = box(), handled = true;
      if (e.key === '+' || e.key === '=') { zoomAt(b.width / 2, b.height / 2, 1.5); }
      else if (e.key === '-' || e.key === '_') { zoomAt(b.width / 2, b.height / 2, 1 / 1.5); }
      else if (e.key === '0') { api.reset(); }
      else if (e.key === 'ArrowLeft') { view.x += 40; clamp(); changed(); }
      else if (e.key === 'ArrowRight') { view.x -= 40; clamp(); changed(); }
      else if (e.key === 'ArrowUp') { view.y += 40; clamp(); changed(); }
      else if (e.key === 'ArrowDown') { view.y -= 40; clamp(); changed(); }
      else { handled = false; }
      if (handled) { e.preventDefault(); }
    });

    var api = {
      view: view,
      toWorld: toWorld,
      zoomIn: function () { var b = box(); zoomAt(b.width / 2, b.height / 2, 1.6); },
      zoomOut: function () { var b = box(); zoomAt(b.width / 2, b.height / 2, 1 / 1.6); },
      reset: function () { view.k = 1; view.x = 0; view.y = 0; changed(); },
      apply: function (ctx, dpr) { ctx.setTransform(dpr * view.k, 0, 0, dpr * view.k, dpr * view.x, dpr * view.y); }
    };
    changed();
    return api;
  }
  window.BeaconPanZoom = BeaconPanZoom;
})();
