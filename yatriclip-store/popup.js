const FIELDS = [
  { key: 'name', label: 'Full name' },
  { key: 'age', label: 'Age' },
  { key: 'gender', label: 'Gender' },
  { key: 'idType', label: 'ID type' },
  { key: 'idNumber', label: 'ID number', sensitive: true }
];
const CONTACT = [
  { key: 'mobile', label: 'Mobile' },
  { key: 'email', label: 'Email' },
  { key: 'city', label: 'City' },
  { key: 'state', label: 'State' },
  { key: 'country', label: 'Country' },
  { key: 'pincode', label: 'Pincode' }
];
const emptyContact = () => Object.fromEntries(CONTACT.map(c => [c.key, '']));
const MAX_PILGRIMS = 500; // sanity guard only
const GENDERS = ['', 'Male', 'Female', 'Other'];
const ID_TYPES = ['', 'Aadhaar', 'Passport', 'PAN', 'Voter ID', 'Driving licence'];

let state = { contact: emptyContact(), pilgrims: [] };
let editing = null;       // pilgrim id, 'contact', or 'new'
let queue = [];
let qi = 0;

const app = document.getElementById('app');
const toastEl = document.getElementById('toast');
let toastTimer;

function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') n.className = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v);
  }
  kids.flat().forEach(c => n.append(c));
  return n;
}
function toast(msg, ms) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), ms || (msg.length > 40 ? 3200 : 1500));
}
function mask(v) { return v.length > 4 ? '•'.repeat(v.length - 4) + v.slice(-4) : v; }
function legacyCopy(value) {
  const ta = document.createElement('textarea');
  ta.value = value;
  ta.setAttribute('readonly', '');
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.append(ta);
  ta.focus();
  ta.select();
  ta.setSelectionRange(0, value.length);
  let ok = false;
  try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
  ta.remove();
  return ok;
}
async function copy(value, label) {
  let ok = false;
  try { await navigator.clipboard.writeText(value); ok = true; }
  catch (e) { ok = legacyCopy(value); }
  toast(ok ? 'Copied ' + label : 'Copy failed for ' + label);
  return ok;
}
const persist = () => chrome.storage.local.set({ data: state });

function valueRow(label, value, sensitive, copyLabel) {
  const shown = value ? (sensitive ? mask(value) : value) : 'Not set';
  return el('div', { class: 'row' },
    el('span', { class: 'label' }, label),
    el('span', { class: 'val' + (value ? '' : ' empty'), title: value && !sensitive ? value : null }, shown),
    el('button', { disabled: value ? null : 'true', 'aria-label': 'Copy ' + copyLabel,
      onclick: () => copy(value, copyLabel) }, 'Copy'));
}

function field(labelText, input) { return el('label', {}, labelText, input); }
function selectInput(name, options, value) {
  const s = el('select', { name }, options.map(o => el('option', { value: o }, o || 'Select')));
  s.value = options.includes(value) ? value : '';
  return s;
}

function editForm(title, defs, data, onSave, onDelete) {
  const inputs = {};
  const form = el('form', { onsubmit: e => {
    e.preventDefault();
    const out = {};
    for (const d of defs) out[d.key] = inputs[d.key].value.trim();
    onSave(out);
  } });
  form.append(el('strong', {}, title));
  for (const d of defs) {
    let inp;
    if (d.key === 'gender') inp = selectInput(d.key, GENDERS, data[d.key] || '');
    else if (d.key === 'idType') inp = selectInput(d.key, ID_TYPES, data[d.key] || '');
    else inp = el('input', { name: d.key, value: data[d.key] || '', autocomplete: 'off',
      type: d.key === 'email' ? 'email' : 'text',
      inputmode: (d.key === 'age' || d.key === 'mobile' || d.key === 'pincode') ? 'numeric' : 'text' });
    inputs[d.key] = inp;
    form.append(field(d.label, inp));
  }
  const bar = el('div', { class: 'actions' },
    el('button', { type: 'submit', class: 'primary' }, 'Save'),
    el('button', { type: 'button', onclick: () => { editing = null; render(); } }, 'Cancel'));
  if (onDelete) bar.append(el('button', { type: 'button', onclick: onDelete }, 'Delete'));
  form.append(bar);
  return form;
}

function buildQueue(scope = 'all') {
  const q = [];
  if (scope === 'all' || scope === 'contact') {
    for (const c of CONTACT) if (state.contact[c.key]) q.push({ label: 'Contact · ' + c.label, value: state.contact[c.key] });
  }
  state.pilgrims.forEach((p, i) => {
    if (scope !== 'all' && scope !== p.id) return;
    const who = p.name || 'Person ' + (i + 1);
    for (const f of FIELDS) if (p[f.key]) q.push({ label: who + ' · ' + f.label, value: p[f.key] });
  });
  return q;
}
function startStep(scope) {
  queue = buildQueue(scope); qi = 0; editing = null;
  if (!queue.length) { toast('Nothing to copy yet'); render(); return; }
  render();
}
function advance() {
  qi++;
  if (qi >= queue.length) { queue = []; toast('All fields done'); }
  render();
}

function stepper() {
  const item = queue[qi];
  return el('div', { class: 'stepper' },
    el('div', { class: 'txt' }, 'Next (' + (qi + 1) + ' of ' + queue.length + ')', el('b', {}, item.label)),
    el('button', { id: 'stepNext', onclick: async () => { if (await copy(item.value, item.label)) advance(); } }, 'Copy and next'),
    el('button', { onclick: advance }, 'Skip'),
    el('button', { onclick: () => { queue = []; render(); } }, 'Stop'));
}

function render() {
  app.replaceChildren();
  if (queue.length) app.append(stepper());

  // Contact
  app.append(el('h2', {}, 'Contact'));
  if (editing === 'contact') {
    app.append(el('div', { class: 'card' }, editForm('Edit contact', CONTACT, state.contact,
      d => { state.contact = d; editing = null; queue = []; persist(); render(); })));
  } else {
    const card = el('div', { class: 'card' });
    CONTACT.forEach(c => card.append(valueRow(c.label, state.contact[c.key], false, c.label.toLowerCase())));
    card.append(el('div', { class: 'actions' },
      el('button', { onclick: () => { editing = 'contact'; render(); } }, 'Edit contact'),
      el('button', { onclick: () => startStep('contact') }, 'Step through contact')));
    app.append(card);
  }

  // Pilgrims
  app.append(el('h2', {}, 'Pilgrims (' + state.pilgrims.length + ')'));
  if (!state.pilgrims.length && editing !== 'new')
    app.append(el('div', { class: 'empty-state' }, 'No pilgrims saved yet. Add the first one below.'));

  state.pilgrims.forEach((p, i) => {
    const title = p.name || 'Person ' + (i + 1);
    if (editing === p.id) {
      app.append(el('div', { class: 'card' }, editForm('Edit ' + title, FIELDS, p,
        d => { Object.assign(p, d); editing = null; queue = []; persist(); render(); },
        () => { if (confirm('Delete ' + title + '?')) { state.pilgrims = state.pilgrims.filter(x => x.id !== p.id); editing = null; queue = []; persist(); render(); } })));
      return;
    }
    const card = el('div', { class: 'card' },
      el('div', { class: 'card-head' }, el('strong', {}, title),
        el('div', { class: 'head-btns' },
          el('button', { onclick: () => startStep(p.id) }, 'Step'),
          el('button', { onclick: () => { editing = p.id; render(); } }, 'Edit'))));
    FIELDS.forEach(f => card.append(valueRow(f.label, p[f.key], f.sensitive, title + ' ' + f.label.toLowerCase())));
    app.append(card);
  });

  if (editing === 'new') {
    app.append(el('div', { class: 'card' }, editForm('New pilgrim', FIELDS, {},
      d => { state.pilgrims.push({ id: crypto.randomUUID(), ...d }); editing = null; queue = []; persist(); render(); })));
  } else {
    app.append(el('div', { class: 'actions' },
      el('button', { onclick: () => {
        if (state.pilgrims.length >= MAX_PILGRIMS) { toast('Limit of ' + MAX_PILGRIMS + ' people reached'); return; }
        editing = 'new'; render();
      } }, 'Add pilgrim'),
      el('button', { class: 'primary', onclick: () => startStep('all') }, 'Step through all')));
  }
  if (editing) app.querySelector('form input, form select')?.focus();
  else if (queue.length) document.getElementById('stepNext')?.focus();
}

// Backup, import, clear
document.getElementById('exportBtn').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const a = el('a', { href: URL.createObjectURL(blob), download: 'yatriclip-backup.json' });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast('Backup saved. It contains ID numbers, keep it private.');
});
document.getElementById('importBtn').addEventListener('click', () => document.getElementById('importFile').click());
document.getElementById('importFile').addEventListener('change', async e => {
  const file = e.target.files[0]; e.target.value = '';
  if (!file) return;
  try {
    const d = JSON.parse(await file.text());
    if (!d || !Array.isArray(d.pilgrims)) throw new Error('bad');
    const s = v => (typeof v === 'string' ? v : '');
    state = {
      contact: Object.fromEntries(CONTACT.map(c => [c.key, s(d.contact?.[c.key])])),
      pilgrims: d.pilgrims.slice(0, MAX_PILGRIMS).map(p => ({
        id: crypto.randomUUID(), name: s(p.name), age: s(p.age), gender: s(p.gender), idType: s(p.idType), idNumber: s(p.idNumber)
      }))
    };
    queue = []; editing = null; persist(); render();
    toast(d.pilgrims.length > MAX_PILGRIMS ? 'Imported the first ' + MAX_PILGRIMS + ' people only' : 'Backup imported');
  } catch { toast('That file is not a valid backup'); }
});
document.getElementById('clearBtn').addEventListener('click', () => {
  if (!confirm('Delete all saved details from this browser?')) return;
  state = { contact: emptyContact(), pilgrims: [] };
  queue = []; editing = null; persist(); render(); toast('All data cleared');
});

chrome.storage.local.get('data', v => {
  if (v.data) state = { contact: { ...emptyContact(), ...(v.data.contact || {}) }, pilgrims: v.data.pilgrims || [] };
  render();
});