/* Letter builder on the static site. On the Python site the form posts to the
   server, which returns a Word file; here the browser assembles the same
   wording (exported from beacon/services/letters.py) and offers downloads. */
(function () {
  'use strict';
  var mode = (window.BEACON && window.BEACON.mode) || document.body.dataset.mode;
  var specNode = document.getElementById('letter-spec');
  var form = document.getElementById('letter-form');
  if (mode !== 'static' || !specNode || !form) { return; }
  var spec = JSON.parse(specNode.textContent);
  var S = spec.strings;
  var output = document.getElementById('letter-output');
  var paper = document.getElementById('letter-paper');
  var blocks = [];

  function val(name) { var f = form.elements[name]; return f ? String(f.value || '').trim() : ''; }
  function num(name) { var n = parseInt(val(name).replace(/[,£]/g, ''), 10); return isNaN(n) || n < 0 ? 0 : n; }
  function money(n) { return n.toLocaleString('en-GB'); }
  function fill(template, data) { return template.replace(/\{(\w+)\}/g, function (_, key) { return data[key] !== undefined ? data[key] : ''; }); }

  function build() {
    var d = {
      organisation: val('organisation'), sector: val('sector'), contact_name: val('contact_name'),
      contact_role: val('contact_role'), email: val('email'), motivation: val('motivation'),
      advisory: form.elements.advisory.checked, data_offer: val('data_offer'), staff_days: num('staff_days'),
      equipment: val('equipment'), cash: num('cash'), inkind_value: num('inkind_value'), benefits: val('benefits')
    };
    var fmt = {
      organisation: d.organisation, sector_label: spec.sectors[d.sector] || spec.sectors.other,
      data_offer: d.data_offer, staff_days: d.staff_days, equipment: d.equipment,
      cash: money(d.cash), inkind_value: money(d.inkind_value)
    };
    var out = [
      { kind: 'meta', text: S.letterhead }, { kind: 'meta', text: S.date }, { kind: 'para', text: S.to },
      { kind: 'heading', text: S.subject }, { kind: 'para', text: S.salutation }, { kind: 'para', text: fill(S.opening, fmt) }
    ];
    if (d.motivation) { out.push({ kind: 'para', text: d.motivation }); }
    out.push({ kind: 'para', text: S.understanding });
    var offers = [];
    if (d.advisory) { offers.push(S.advisory); }
    if (d.data_offer) { offers.push(fill(S.data, fmt)); }
    if (d.staff_days) { offers.push(fill(S.staff, fmt)); }
    if (d.equipment) { offers.push(fill(S.equipment, fmt)); }
    if (d.cash) { offers.push(fill(S.cash, fmt)); }
    out.push({ kind: 'para', text: fill(S.offer_intro, fmt) });
    out.push({ kind: 'bullets', items: offers.length ? offers : [S.no_offer] });
    if (d.inkind_value) { out.push({ kind: 'para', text: fill(S.value, fmt) }); }
    out.push({ kind: 'para', text: d.benefits || S.benefits_default });
    out.push({ kind: 'para', text: S.closing });
    out.push({ kind: 'para', text: S.signoff });
    var sig = [S.signature, d.contact_name, d.contact_role, d.organisation];
    if (d.email) { sig.push(d.email); }
    out.push({ kind: 'signature', items: sig });
    return out;
  }
  function render(list) {
    paper.innerHTML = '';
    list.forEach(function (b) {
      var node;
      if (b.kind === 'bullets') {
        node = document.createElement('ul');
        b.items.forEach(function (item) { var li = document.createElement('li'); li.textContent = item; node.appendChild(li); });
      } else if (b.kind === 'signature') {
        node = document.createElement('p'); node.className = 'paper-signature';
        b.items.forEach(function (item, i) { var span = document.createElement('span'); span.textContent = item; if (!i) { span.className = 'paper-meta'; } node.appendChild(span); });
      } else {
        node = document.createElement('p'); node.textContent = b.text;
        if (b.kind === 'meta') { node.className = 'paper-meta'; }
        if (b.kind === 'heading') { node.className = 'paper-subject'; }
      }
      paper.appendChild(node);
    });
  }
  function asText(list) {
    return list.map(function (b) {
      if (b.kind === 'bullets') { return b.items.map(function (i) { return '  - ' + i; }).join('\n'); }
      if (b.kind === 'signature') { return b.items.join('\n'); }
      return b.text;
    }).join('\n\n') + '\n';
  }
  function escapeHtml(s) { return s.replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function asWordHtml(list) {
    var body = list.map(function (b) {
      if (b.kind === 'bullets') { return '<ul>' + b.items.map(function (i) { return '<li>' + escapeHtml(i) + '</li>'; }).join('') + '</ul>'; }
      if (b.kind === 'signature') { return '<p>' + b.items.map(escapeHtml).join('<br>') + '</p>'; }
      if (b.kind === 'heading') { return '<p><b>' + escapeHtml(b.text) + '</b></p>'; }
      if (b.kind === 'meta') { return '<p><i>' + escapeHtml(b.text) + '</i></p>'; }
      return '<p>' + escapeHtml(b.text) + '</p>';
    }).join('\n');
    return '<html><head><meta charset="utf-8"><title>Letter of support</title></head><body style="font-family:Arial;font-size:11pt">' + body + '</body></html>';
  }
  function download(content, type, name) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([content], { type: type }));
    a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    window.setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }
  function fileStem() { return 'BEACON_letter_of_support_' + (val('organisation').replace(/[^A-Za-z0-9]+/g, '_').slice(0, 40) || 'partner'); }

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    var missing = ['organisation', 'contact_name', 'contact_role'].filter(function (n) { return !val(n); });
    form.querySelectorAll('.field').forEach(function (f) { f.classList.remove('has-error'); });
    if (missing.length) {
      missing.forEach(function (n) { form.elements[n].closest('.field').classList.add('has-error'); });
      form.elements[missing[0]].focus();
      return;
    }
    blocks = build();
    render(blocks);
    output.hidden = false;
    output.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  document.getElementById('letter-download-txt').addEventListener('click', function () { download(asText(blocks), 'text/plain;charset=utf-8', fileStem() + '.txt'); });
  document.getElementById('letter-download-doc').addEventListener('click', function () { download(asWordHtml(blocks), 'application/msword', fileStem() + '.doc'); });
})();
