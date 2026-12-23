'use strict';
const A = AdapterDrawer;
const $ = (s) => document.querySelector(s);
const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const KEY = 'adapter-drawer';
const WORD = { yes: 'Yes', check: 'Check', no: 'No' };

// The plug symbol printed on adapters: the dot in the middle is the centre of the plug
function symbol(centre) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  const right = centre === '+', plus = (x) => `M${x - 4} 12h8M${x} 8v8`, minus = (x) => `M${x - 4} 12h8`;
  svg.setAttribute('viewBox', '0 0 74 24');
  svg.setAttribute('class', 'symbol');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', `Symbol for centre ${right ? 'positive' : 'negative'}`);
  const parts = [['circle', { cx: 10, cy: 12, r: 8 }], ['circle', { cx: 64, cy: 12, r: 8 }], ['circle', { cx: 38, cy: 12, r: 2.5, class: 'dot' }], ['path', { d: 'M18 12h11M38 12h18' }], ['path', { d: 'M43 4.6A9 9 0 1 0 43 19.4' }], ['path', { d: right ? minus(10) + plus(64) : plus(10) + minus(64) }]];
  for (const [tag, at] of parts) { const e = document.createElementNS(ns, tag); for (const k in at) e.setAttribute(k, at[k]); svg.append(e); }
  return svg;
}
document.querySelectorAll('[data-symbol]').forEach((e) => e.prepend(symbol(e.dataset.symbol)));

let list = { devices: [], adapters: [] }, picked = null, undo = null;
try { list = A.openList(localStorage.getItem(KEY)); } catch { /* first visit, or storage is off */ }
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { say('This browser will not keep your list. Use "Save as a file".', true); } };

function say(text, bad = false, action = null) {
  $('#said').className = 'hint' + (bad ? ' bad' : '');
  $('#said').replaceChildren(text);
  if (action) $('#said').append(' ', make('button', { type: 'button', className: 'remove', textContent: 'Undo', onclick: action }));
}

// ---- the form ----
$('#plug').append(make('option', { value: '', textContent: 'Not sure' }), ...A.PLUGS.map((p) => make('option', { value: p, textContent: A.plugName(p) })));
const type = () => $('[name="type"]:checked').value;

function setPlug(p) {
  if (p && ![...$('#plug').options].some((o) => o.value === p)) $('#plug').append(make('option', { value: p, textContent: A.plugName(p) }));
  $('#plug').value = p || '';
}
function centreRow() { $('#centre').hidden = $('#kind').value === 'AC' || /USB/.test($('#plug').value); }

$('#label').oninput = (e) => {
  const f = A.parse(e.target.value), hint = $('#hint');
  hint.className = 'hint';
  if (f.several) {
    hint.className = 'hint bad';
    hint.textContent = `This charger offers ${f.several.join(', ')} V. It is probably a USB-C charger, which this table does not cover.`;
    return;
  }
  if (f.volts) $('#volts').value = f.volts;
  if (f.amps) $('#amps').value = f.amps;
  if (f.kind) $('#kind').value = f.kind;
  if (f.plug) setPlug(f.plug);
  if (f.centre) $(`[name="centre"][value="${f.centre}"]`).checked = true;
  centreRow();
  const got = [f.volts && 'volts', f.amps && 'amps', f.kind && 'power type', f.plug && 'plug size', f.centre && 'plug symbol'].filter(Boolean);
  hint.textContent = got.length ? `Filled in: ${got.join(', ')}. Check them below.` : 'Type the OUTPUT line and the boxes below fill in.';
};
$('#kind').onchange = $('#plug').onchange = centreRow;

$('#form').onchange = (e) => {
  if (e.target.name !== 'type') return;
  const device = type() === 'devices';
  $('#amps-label').textContent = device ? 'Amps it needs (A)' : 'Amps it can give (A)';
  $('#name').placeholder = device ? 'Living room router' : 'Old router adapter';
  $('#label').placeholder = device ? '12V 1A' : 'OUTPUT: 12V 1.5A';
  $('#add').textContent = device ? 'Add this device' : 'Add this adapter';
};

$('#form').onsubmit = (e) => {
  e.preventDefault();
  const number = (id, most) => {
    const text = $(id).value.trim().replace(',', '.').replace(/\s*[va]$/i, '');
    const n = text === '' ? null : Number(text), ok = n === null || (n > 0 && n <= most);
    $(id).setAttribute('aria-invalid', String(!ok));
    return ok ? n : undefined;
  };
  const volts = number('#volts', 1000), amps = number('#amps', 100000), name = $('#name').value.trim();
  $('#name').setAttribute('aria-invalid', String(!name));
  if (!name) { say('Give it a name, so you can find it in the drawer.', true); return $('#name').focus(); }
  if (volts === undefined || amps === undefined) { say('Volts and amps must be numbers, like 12 or 1.5.', true); return $(volts === undefined ? '#volts' : '#amps').focus(); }
  const milli = amps >= 100; // nobody has a 100 A adapter in a drawer, but many labels say 1500 mA
  const item = A.clean({ name, volts, amps: milli ? amps / 1000 : amps, kind: $('#kind').value, centre: $('#centre').hidden ? null : $('[name="centre"]:checked').value, plug: $('#plug').value });
  const what = type();
  list[what].push(item);
  store();
  $('#form').reset();
  $(`[name="type"][value="${what}"]`).checked = true;
  $(`[name="type"][value="${what}"]`).dispatchEvent(new Event('change', { bubbles: true }));
  centreRow();
  $('#hint').textContent = 'Type the OUTPUT line and the boxes below fill in.';
  $('#hint').className = 'hint';
  say(`Added ${item.name}.${milli ? ` ${amps} looked like milliamps, so it was saved as ${amps / 1000} A.` : ''}`);
  $('#name').focus();
  draw();
};

// ---- the table ----
function remove(what, i) {
  const [gone] = list[what].splice(i, 1);
  picked = null;
  store();
  draw();
  say(`Removed ${gone.name}.`, false, () => { list[what].splice(i, 0, gone); store(); draw(); say(`${gone.name} is back.`); });
}
const removeButton = (what, i) => make('button', { type: 'button', className: 'remove', textContent: 'Remove', ariaLabel: `Remove ${list[what][i].name}`, onclick: () => remove(what, i) });

function plate(a) {
  const p = make('div', { className: 'plate' }, make('p', { className: 'title', textContent: a.name }), make('p', { textContent: A.spec(a) }));
  if (a.plug) p.append(make('p', { className: 'dim', textContent: A.plugName(a.plug) }));
  if (a.centre) p.append(symbol(a.centre));
  return p;
}

function draw() {
  const { devices, adapters } = list, any = devices.length + adapters.length > 0;
  $('#empty').hidden = any;
  $('#full').hidden = !any;
  if (!any) return;
  const head = make('tr', {}, make('td'), ...adapters.map((a, i) => make('th', { scope: 'col' }, removeButton('adapters', i), plate(a))));
  const rows = devices.map((d, r) => make('tr', {}, make('th', { scope: 'row' }, make('b', { textContent: d.name }), make('span', { textContent: `needs ${A.spec(d)}${d.plug ? ', ' + A.plugName(d.plug) : ''}` }), make('br'), removeButton('devices', r)),
    ...adapters.map((a, c) => {
      const { answer } = A.match(d, a);
      const b = make('button', { type: 'button', className: answer, textContent: WORD[answer], onclick: () => { picked = [r, c]; draw(); $('[aria-pressed="true"]').focus(); } });
      b.setAttribute('aria-pressed', String(!!picked && picked[0] === r && picked[1] === c));
      b.setAttribute('aria-label', `${WORD[answer]}: ${a.name} with ${d.name}`);
      return make('td', {}, b);
    })));
  $('#table').replaceChildren(make('thead', {}, head), make('tbody', {}, ...rows));
  why();
  const spare = devices.length && adapters.length ? A.spare(devices, adapters) : [];
  $('#spare').textContent = spare.length ? `Not needed by anything on this list: ${spare.map((a) => a.name).join(', ')}. Electronics shops and recycling centres take old adapters.` : '';
}

function why() {
  const { devices, adapters } = list, box = $('#why');
  box.replaceChildren();
  if (!devices.length || !adapters.length) return box.append(make('p', { textContent: devices.length ? 'Now add an adapter from the drawer.' : 'Now add a device that needs power.' }));
  if (!picked) return box.append(make('p', { textContent: 'Choose any answer in the table to see the reasons.' }));
  const d = devices[picked[0]], a = adapters[picked[1]], r = A.match(d, a);
  const title = { yes: `Yes, use ${a.name} with ${d.name}`, check: `Check before you use ${a.name} with ${d.name}`, no: `Do not use ${a.name} with ${d.name}` }[r.answer];
  const tag = (ok) => (ok === false ? ['Problem', 't-no'] : ok === null ? ['Check', 't-check'] : ['Good', 't-yes']);
  box.append(make('h2', { textContent: title }), make('ul', {}, ...r.reasons.map((x) => make('li', {}, make('b', { textContent: tag(x.ok)[0], className: tag(x.ok)[1] }), make('span', { textContent: x.text })))));
}

// ---- buttons ----
$('#print').onclick = () => print();
$('#save').onclick = () => {
  const url = URL.createObjectURL(new Blob([JSON.stringify(list, null, 2)], { type: 'application/json' }));
  make('a', { href: url, download: 'adapter-drawer.json' }).click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
};
const swap = (next, text) => { const old = list; list = next; picked = null; store(); draw(); say(text, false, () => { list = old; picked = null; store(); draw(); say('Your list is back.'); }); };
$('#open').onclick = () => $('#file').click();
$('#file').onchange = async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try { swap(A.openList(await file.text()), 'Opened the saved list.'); } catch (err) { say(err.message, true); }
};
$('#clear').onclick = () => swap({ devices: [], adapters: [] }, 'Cleared the list.');

function example() {
  const it = (name, volts, amps, centre, plug, kind = 'DC') => ({ name, volts, amps, kind, centre, plug });
  list = {
    devices: [it('Wi-Fi router', 12, 1, '+', '5.5x2.1'), it('Guitar pedal', 9, 0.1, '-', '5.5x2.1'), it('LED strip', 12, 2, '+', '5.5x2.1'), it('Old laptop', 19.5, 3.34, '+', '5.5x2.5')],
    adapters: [it('Black adapter', 12, 1.5, '+', '5.5x2.1'), it('Hard drive adapter', 12, 3, null, '5.5x2.1'), it('Keyboard adapter', 9, 0.6, '-', '5.5x2.1'), it('Grey laptop charger', 19, 3.42, '+', '5.5x2.5')],
  };
  picked = [1, 0];
  draw();
}
$('#example').onclick = () => { example(); say('This is an example. Press "Clear everything" to start your own list.'); };

centreRow();
draw();
if (location.hash === '#demo' && !list.devices.length && !list.adapters.length) example();
