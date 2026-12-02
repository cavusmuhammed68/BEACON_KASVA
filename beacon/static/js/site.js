/* Site-wide behaviour: mobile navigation and character counters. */
(function () {
  'use strict';
  var toggle = document.querySelector('.nav-toggle');
  var nav = document.getElementById('site-nav');
  if (toggle && nav) {
    toggle.addEventListener('click', function () {
      var open = nav.classList.toggle('is-open');
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && nav.classList.contains('is-open')) {
        nav.classList.remove('is-open');
        toggle.setAttribute('aria-expanded', 'false');
        toggle.focus();
      }
    });
  }
  document.querySelectorAll('textarea[data-counter]').forEach(function (area) {
    var max = parseInt(area.getAttribute('maxlength'), 10);
    if (!max) { return; }
    var counter = document.createElement('span');
    counter.className = 'counter';
    counter.setAttribute('aria-live', 'polite');
    area.insertAdjacentElement('afterend', counter);
    var update = function () { counter.textContent = (max - area.value.length) + ' characters left'; };
    area.addEventListener('input', update);
    update();
  });
  window.BEACON = {
    mode: document.body.dataset.mode || 'server',
    root: document.body.dataset.root || '/',
    contact: document.body.dataset.contact || ''
  };
})();
