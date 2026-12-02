/* EaR Lab: reads the controls, asks the Python API (or the precomputed presets
   on the static site) for results, and draws KPIs, charts and the table. */
(function () {
  'use strict';
  var form = document.getElementById('lab-form');
  if (!form || !window.BeaconCharts) { return; }
  var Charts = window.BeaconCharts;
  var mode = (window.BEACON && window.BEACON.mode) || document.body.dataset.mode || 'server';
  var root = (window.BEACON && window.BEACON.root) || document.body.dataset.root || '/';
  var results = document.getElementById('lab-results');
  var errorBox = document.getElementById('lab-error');
  var csvButton = document.getElementById('lab-csv');
  var presets = null, last = null, timer = null, requestId = 0;
  var COLORS = { baseline: '#C8102E', uniform: '#8A93A6', coordinated: '#3C7A4F', beacon: '#172033' };
  var DASH = { uniform: true };
  var defaults = {};
  Array.prototype.forEach.call(form.elements, function (input) {
    if (!input.name) { return; }
    defaults[input.name] = input.type === 'checkbox' ? input.checked : input.value;
  });

  var formats = {
    severity: function (v) { return v < 0.35 ? 'Mild ' + v : (v < 0.7 ? 'Strong ' + v : 'Extreme ' + v); },
    correlation: function (v) { return Number(v).toFixed(2); },
    budget_hours: function (v) { return v + ' h'; },
    stretch: function (v) { return Number(v).toFixed(2) + '×'; },
    target_hours: function (v) { return v + ' h'; },
    tolerance: function (v) { return v + '%'; },
    alpha: function (v) { return v + '%'; }
  };
  function refreshOutputs() {
    Object.keys(formats).forEach(function (name) {
      var out = document.getElementById('o-' + name);
      if (out && form.elements[name]) { out.textContent = formats[name](form.elements[name].value); }
    });
  }
  function params() {
    return {
      severity: parseFloat(form.severity.value),
      correlation: parseFloat(form.correlation.value),
      budget_hours: parseFloat(form.budget_hours.value),
      stretch: parseFloat(form.stretch.value),
      target_hours: parseInt(form.target_hours.value, 10),
      tolerance: parseInt(form.tolerance.value, 10) / 100,
      alpha: parseInt(form.alpha.value, 10) / 100,
      roaming: form.roaming.checked,
      priority_restoration: form.priority_restoration.checked
    };
  }
  function nearestPreset(p) {
    var best = null, bestScore = Infinity;
    presets.forEach(function (r) {
      var q = r.params;
      var score = Math.abs(q.severity - p.severity) + Math.abs(q.correlation - p.correlation) + (q.roaming === p.roaming ? 0 : 10);
      if (score < bestScore) { bestScore = score; best = r; }
    });
    return best;
  }
  function setBusy(busy) { results.setAttribute('aria-busy', busy ? 'true' : 'false'); }
  function showError(message) {
    errorBox.textContent = message;
    errorBox.hidden = false;
    setBusy(false);
  }

  function run() {
    var p = params();
    errorBox.hidden = true;
    if (mode === 'static') {
      if (!presets) {
        var node = document.getElementById('ear-presets');
        presets = node ? JSON.parse(node.textContent) : [];
        document.getElementById('lab-static-note').hidden = false;
      }
      if (!presets.length) { showError('No precomputed scenarios were found in this copy of the site.'); return; }
      render(nearestPreset(p));
      return;
    }
    var id = ++requestId;
    setBusy(true);
    fetch(root + 'api/ear', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(p)
    }).then(function (response) {
      if (!response.ok) { throw new Error('The model server answered with status ' + response.status + '.'); }
      return response.json();
    }).then(function (data) {
      if (id === requestId) { render(data); }
    }).catch(function (err) {
      showError('The results could not be updated. ' + err.message + ' Check that the Python site is still running, then change a setting to try again.');
    });
  }
  function schedule() { refreshOutputs(); window.clearTimeout(timer); timer = window.setTimeout(run, 220); }

  function bind(name, text) {
    document.querySelectorAll('[data-bind="' + name + '"]').forEach(function (node) { node.textContent = text; });
  }

  function render(data) {
    last = data;
    setBusy(false);
    var p = data.params, T = p.target_hours, ti = T - 1;
    bind('T', T); bind('alpha', Math.round(p.alpha * 100)); bind('H', p.horizon);
    var byKey = {};
    data.strategies.forEach(function (s) { byKey[s.key] = s; });
    var base = byKey.baseline.ear[ti], best = byKey.beacon.ear[ti];
    var kBase = document.getElementById('kpi-base'), kBest = document.getElementById('kpi-beacon');
    kBase.textContent = Charts.pct(base); kBase.className = base > p.tolerance ? 'is-bad' : '';
    kBest.textContent = Charts.pct(best); kBest.className = best <= p.tolerance ? 'is-good' : 'is-bad';
    document.getElementById('kpi-reduction').textContent = base > 0 ? Math.round((1 - best / base) * 100) + '%' : 'None needed';
    var g = byKey.beacon.guarantee, kg = document.getElementById('kpi-guarantee');
    kg.textContent = g.met ? 'Met' : 'Not met';
    kg.className = g.met ? 'is-good' : 'is-bad';

    Charts.line(document.getElementById('chart-ear'), {
      x: data.hours,
      xLabel: 'Hours after the grid fails',
      label: 'Emergency-Access-at-Risk by hour for four strategies',
      marker: { x: T, label: 'T = ' + T + ' h' },
      series: data.strategies.map(function (s) {
        return { name: s.label, color: COLORS[s.key], values: s.ear, dash: DASH[s.key] };
      })
    });
    Charts.histogram(document.getElementById('chart-hist'), {
      xLabel: 'Share of people without 999 access at hour ' + T,
      label: 'Distribution of losses across simulated storms',
      series: [
        { name: "Today's backup", color: COLORS.baseline, values: data.histogram.baseline },
        { name: 'BEACON co-planning with outage-mode control', color: COLORS.beacon, values: data.histogram.beacon }
      ]
    });
    var tbody = document.querySelector('#lab-table tbody');
    tbody.innerHTML = '';
    data.strategies.forEach(function (s) {
      var tr = document.createElement('tr');
      var cells = [s.label, Charts.pct(s.ear[ti]), Charts.pct(s.cvar[ti]), Math.round(s.guarantee.probability * 100) + '%'];
      cells.forEach(function (text, i) {
        var cell = document.createElement(i === 0 ? 'th' : 'td');
        if (i === 0) { cell.scope = 'row'; }
        cell.textContent = text;
        tr.appendChild(cell);
      });
      var gCell = document.createElement('td');
      var tag = document.createElement('span');
      tag.className = s.guarantee.met ? 'tag-yes' : 'tag-no';
      tag.textContent = s.guarantee.met ? 'Met' : 'Not met';
      gCell.appendChild(tag);
      tr.appendChild(gCell);
      tbody.appendChild(tr);
    });
    csvButton.disabled = false;
  }

  function downloadCsv() {
    if (!last) { return; }
    var rows = [['hour'].concat(last.strategies.reduce(function (acc, s) {
      return acc.concat([s.key + '_ear', s.key + '_cvar', s.key + '_mean']);
    }, []))];
    last.hours.forEach(function (h, i) {
      rows.push([h].concat(last.strategies.reduce(function (acc, s) { return acc.concat([s.ear[i], s.cvar[i], s.mean[i]]); }, [])));
    });
    var header = '# BEACON EaR Lab export. Illustrative synthetic model. Parameters: ' + JSON.stringify(last.params) + '\n';
    var blob = new Blob([header + rows.map(function (r) { return r.join(','); }).join('\n') + '\n'], { type: 'text/csv' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'beacon_ear_results.csv';
    document.body.appendChild(a); a.click(); a.remove();
    window.setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }

  form.addEventListener('input', function (event) {
    if (event.target.name !== 'scenario') { form.scenario.value = 'custom'; }
    schedule();
  });
  form.scenario.addEventListener('change', function () {
    var option = form.scenario.options[form.scenario.selectedIndex];
    if (option.dataset.severity) {
      form.severity.value = option.dataset.severity;
      form.correlation.value = option.dataset.correlation;
    }
    schedule();
  });
  document.getElementById('lab-reset').addEventListener('click', function () {
    Object.keys(defaults).forEach(function (name) {
      var input = form.elements[name];
      if (!input) { return; }
      if (input.type === 'checkbox') { input.checked = defaults[name]; } else { input.value = defaults[name]; }
    });
    schedule();
  });
  csvButton.addEventListener('click', downloadCsv);
  refreshOutputs();
  run();
})();
