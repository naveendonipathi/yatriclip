const PBKDF2_ITERS = 600000;
const MIN_ITERS = 10000;
const MAX_ITERS = 2000000;
const MIN_LOCK_LEN = 6;
const IDLE_LOCK_MS = 5 * 60 * 1000;

let state = defaultState();
let editing = null;       // pilgrim id, 'contact', or 'new'
let panel = null;         // 'profiles', 'widget', 'export', 'import-decrypt', 'pin', or null
let fieldsPanel = null;   // 'contact', 'pilgrims', or null
let pendingImport = null; // encrypted backup awaiting passphrase
let queue = [];
let qi = 0;
let stepScope = 'all';
let locked = false;
let grantedOrigins = [];

const app = document.getElementById('app');
const footerEl = document.getElementById('footer');
const floatBtn = document.getElementById('floatBtn');
const lockNowBtn = document.getElementById('lockNowBtn');
const pinBtn = document.getElementById('pinBtn');
const toastEl = document.getElementById('toast');
let toastTimer;
let idleTimer;

function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') { if (v) n.className = v; }
    else if (k === 'checked') n.checked = Boolean(v);
    else if (k === 'disabled') n.disabled = Boolean(v);
    else if (k === 'value') n.value = v ?? '';
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (v !== null && v !== undefined && v !== false) n.setAttribute(k, v);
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
  try { ok = document.execCommand('copy'); } catch { ok = false; }
  ta.remove();
  return ok;
}

async function copy(value, label) {
  let ok = false;
  try { await navigator.clipboard.writeText(value); ok = true; }
  catch { ok = legacyCopy(value); }
  toast(ok ? 'Copied ' + label : 'Copy failed for ' + label);
  return ok;
}

// Web Crypto helpers (PBKDF2-SHA256 + AES-GCM)
function toBase64(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin);
}
function fromBase64(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
async function importKeyMaterial(passphrase) {
  return crypto.subtle.importKey('raw', new TextEncoder().encode(passphrase), 'PBKDF2', false, ['deriveBits', 'deriveKey']);
}
async function hashPin(pin, existingSalt, iterations = PBKDF2_ITERS) {
  const salt = existingSalt || crypto.getRandomValues(new Uint8Array(16));
  const mat = await importKeyMaterial(pin);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations, hash: 'SHA-256' }, mat, 256);
  return { salt: toBase64(salt), hash: toBase64(new Uint8Array(bits)), iterations };
}
async function verifyPin(pin, pinObj) {
  if (!pinObj?.salt || !pinObj?.hash) return false;
  try {
    const salt = fromBase64(pinObj.salt);
    const derived = await hashPin(pin, salt, pinObj.iterations || PBKDF2_ITERS);
    const a = fromBase64(derived.hash);
    const b = fromBase64(pinObj.hash);
    if (a.length !== b.length) return false;
    let diff = 0;
    for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
    return diff === 0;
  } catch { return false; }
}
async function deriveAesKey(passphrase, salt, iterations, usages) {
  const mat = await importKeyMaterial(passphrase);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    mat,
    { name: 'AES-GCM', length: 256 },
    false,
    usages
  );
}
async function encryptJson(obj, passphrase) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(passphrase, salt, PBKDF2_ITERS, ['encrypt']);
  const plain = new TextEncoder().encode(JSON.stringify(obj));
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plain);
  return {
    yatriclipEncrypted: true,
    kdf: 'PBKDF2-SHA256',
    iterations: PBKDF2_ITERS,
    salt: toBase64(salt),
    iv: toBase64(iv),
    cipher: 'AES-GCM',
    data: toBase64(new Uint8Array(cipher))
  };
}
async function decryptJson(env, passphrase) {
  const iters = env.iterations === undefined ? PBKDF2_ITERS : Number(env.iterations);
  if (!Number.isInteger(iters) || iters < MIN_ITERS || iters > MAX_ITERS) throw new Error('bad');
  const salt = fromBase64(env.salt);
  const iv = fromBase64(env.iv);
  const cipher = fromBase64(env.data);
  const key = await deriveAesKey(passphrase, salt, iters, ['decrypt']);
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, cipher);
  return JSON.parse(new TextDecoder().decode(plain));
}

const activeProfile = () => activeProfileFrom(state);
const buildQueue = (scope = 'all') => buildQueueForProfile(activeProfile(), scope);

function syncStepperSession() {
  const payload = queue.length
    ? { active: true, profileId: activeProfile().id, scope: stepScope, index: qi }
    : null;
  chrome.storage.session.set({ stepper: payload }).catch(() => {});
  chrome.runtime.sendMessage({ type: 'widget:broadcast' }).catch(() => {});
}

function clearQueue() {
  queue = [];
  qi = 0;
  syncStepperSession();
}

function persist() {
  chrome.storage.local.set({ data: state }).then(() => {
    chrome.runtime.sendMessage({ type: 'widget:broadcast' }).catch(() => {});
  }).catch(() => {});
}

async function loadGrantedOrigins() {
  try {
    const { origins = [] } = await chrome.permissions.getAll();
    grantedOrigins = origins;
  } catch { grantedOrigins = []; }
}

// Auto-lock / lock screen controls
function resetIdleTimer() {
  clearTimeout(idleTimer);
  if (state.pinHash && state.autoLock && !locked) {
    idleTimer = setTimeout(() => lockNow(true), IDLE_LOCK_MS);
  }
}
function lockNow(clearSession = true) {
  if (!state.pinHash || locked) return;
  locked = true;
  editing = null;
  panel = null;
  fieldsPanel = null;
  pendingImport = null;
  queue = [];
  qi = 0;
  clearTimeout(idleTimer);
  if (clearSession) {
    chrome.storage.session.set({ unlocked: false, stepper: null }).catch(() => {});
    chrome.runtime.sendMessage({ type: 'widget:broadcast' }).catch(() => {});
  }
  render();
}
document.addEventListener('pointerdown', resetIdleTimer);
document.addEventListener('keydown', resetIdleTimer);
document.addEventListener('visibilitychange', () => {
  if (document.hidden && state.pinHash && state.autoLock && !locked) lockNow(false);
});

// Sync if floating widget updates stepper or session lock state
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'session') return;
  if (changes.unlocked && changes.unlocked.newValue === false && state.pinHash && !locked) {
    lockNow(false);
    return;
  }
  if (changes.stepper && !locked) {
    resetIdleTimer();
    const st = changes.stepper.newValue;
    const prof = activeProfile();
    if (st && st.active && st.profileId === prof.id) {
      stepScope = st.scope || 'all';
      const nextQ = buildQueue(stepScope);
      if (st.index >= 0 && st.index < nextQ.length) {
        queue = nextQ;
        qi = st.index;
        render();
        return;
      }
    }
    if (queue.length) {
      queue = [];
      qi = 0;
      render();
    }
  }
});

// UI builders
function valueRow(label, value, sensitive, copyLabel, rowId) {
  const shown = value ? (sensitive ? mask(value) : value) : 'Not set';
  const isActive = Boolean(queue.length && queue[qi]?.rowId === rowId);
  return el('div', { class: 'row' + (isActive ? ' active' : '') },
    el('span', { class: 'label' }, label),
    el('span', { class: 'val' + (value ? '' : ' empty'), title: value && !sensitive ? value : null }, shown),
    el('button', { disabled: !value, 'aria-label': 'Copy ' + copyLabel,
      onclick: () => copy(value, copyLabel) }, 'Copy'));
}

function field(labelText, input) { return el('label', {}, labelText, input); }
function selectInput(name, options, value) {
  const sEl = el('select', { name }, options.map(o => el('option', { value: o }, o || 'Select')));
  sEl.value = options.includes(value) ? value : '';
  return sEl;
}

function fieldToggleGroup(defs, selectedKeys, onChange) {
  let current = [...selectedKeys];
  return el('div', { class: 'field-toggles' }, defs.map(d => {
    const chk = el('input', { type: 'checkbox', checked: current.includes(d.key),
      onchange: e => {
        if (!e.target.checked && current.length <= 1) {
          e.target.checked = true;
          toast('Keep at least one field visible');
          return;
        }
        current = defs.map(x => x.key).filter(k => k === d.key ? e.target.checked : current.includes(k));
        onChange(current);
      } });
    return el('label', {}, chk, d.label);
  }));
}

function editForm(title, defs, data, visibleKeys, onSave, onDelete) {
  let vis = [...visibleKeys];
  const inputs = {};
  for (const d of defs) {
    if (d.key === 'gender') inputs[d.key] = selectInput(d.key, GENDERS, data[d.key] || '');
    else if (d.key === 'idType') inputs[d.key] = selectInput(d.key, ID_TYPES, data[d.key] || '');
    else inputs[d.key] = el('input', { name: d.key, value: data[d.key] || '', autocomplete: 'off',
      type: d.key === 'email' ? 'email' : 'text',
      inputmode: (d.key === 'age' || d.key === 'mobile' || d.key === 'pincode') ? 'numeric' : 'text' });
  }
  const fieldsBox = el('div', { style: 'display:grid;gap:8px' });
  const syncFields = () => {
    fieldsBox.replaceChildren(...defs.filter(d => vis.includes(d.key)).map(d => field(d.label, inputs[d.key])));
  };
  syncFields();

  const form = el('form', { onsubmit: e => {
    e.preventDefault();
    const out = {};
    for (const d of defs) {
      out[d.key] = vis.includes(d.key) ? inputs[d.key].value.trim() : (data[d.key] || '');
    }
    onSave(out, vis);
  } });
  form.append(
    el('strong', {}, title),
    field('Fields to show', fieldToggleGroup(defs, vis, next => { vis = next; syncFields(); })),
    fieldsBox
  );
  const bar = el('div', { class: 'actions' },
    el('button', { type: 'submit', class: 'primary' }, 'Save'),
    el('button', { type: 'button', onclick: () => { editing = null; render(); } }, 'Cancel'));
  if (onDelete) bar.append(el('button', { type: 'button', onclick: onDelete }, 'Delete'));
  form.append(bar);
  return form;
}

function startStep(scope) {
  stepScope = scope;
  queue = buildQueue(scope);
  qi = 0;
  editing = null;
  panel = null;
  fieldsPanel = null;
  syncStepperSession();
  if (!queue.length) { toast('Nothing selected or filled to copy'); render(); return; }
  render();
}

function advance(doneMsg) {
  qi++;
  if (qi >= queue.length) { queue = []; qi = 0; toast(doneMsg || 'All fields done'); }
  syncStepperSession();
  render();
}

function stepper() {
  const item = queue[qi];
  return el('div', { class: 'stepper' },
    el('div', { class: 'txt' }, 'Next (' + (qi + 1) + ' of ' + queue.length + ')', el('b', {}, item.label)),
    el('button', { id: 'stepNext', onclick: async () => { if (await copy(item.value, item.label)) advance('Copied ' + item.label + ' — all fields done'); } }, 'Copy and next'),
    el('button', { onclick: () => advance() }, 'Skip'),
    el('button', { onclick: () => { clearQueue(); render(); } }, 'Stop'));
}

async function copySummary() {
  const prof = activeProfile();
  const visP = prof.visibleFields;
  const lines = [];
  const contactLines = activeContactDefs(prof).filter(c => prof.contact[c.key]).map(c => c.label + ': ' + prof.contact[c.key]);
  const selPilgrims = prof.pilgrims.filter(p => p.selected !== false);
  let hasIdNumber = false;

  const pushContact = () => {
    if (contactLines.length) lines.push('Contact', ...contactLines, '');
  };
  const pushPilgrims = () => {
    if (!selPilgrims.length) return;
    lines.push('Pilgrims (' + selPilgrims.length + ')');
    selPilgrims.forEach((p, i) => {
      const parts = [];
      if (visP.includes('age') && p.age) parts.push('Age ' + p.age);
      if (visP.includes('gender') && p.gender) parts.push(p.gender);
      const idTypeVal = visP.includes('idType') ? p.idType : '';
      const idNumVal = visP.includes('idNumber') ? p.idNumber : '';
      if (idTypeVal || idNumVal) {
        if (idNumVal) hasIdNumber = true;
        parts.push([idTypeVal || 'ID', idNumVal].filter(Boolean).join(': '));
      }
      const nameVal = visP.includes('name') && p.name ? p.name : 'Person ' + (i + 1);
      const head = (i + 1) + '. ' + nameVal;
      lines.push(parts.length ? head + ' — ' + parts.join(', ') : head);
    });
    lines.push('');
  };

  if (prof.stepOrder === 'pilgrims-first') { pushPilgrims(); pushContact(); }
  else { pushContact(); pushPilgrims(); }

  const text = lines.join('\n').trim();
  if (!text) { toast('Nothing selected or filled to copy'); return; }
  await copy(text, hasIdNumber ? 'summary (includes ID numbers)' : 'summary');
}

function movePilgrim(idx, delta) {
  const prof = activeProfile();
  const next = idx + delta;
  if (next < 0 || next >= prof.pilgrims.length) return;
  if ((prof.pilgrims[idx].selected !== false) !== (prof.pilgrims[next].selected !== false)) return;
  const item = prof.pilgrims.splice(idx, 1)[0];
  prof.pilgrims.splice(next, 0, item);
  clearQueue();
  persist();
  render();
}

function parseOriginPattern(raw) {
  const txt = raw.trim();
  if (!txt) return null;
  try {
    const u = new URL(txt.includes('://') ? txt : 'https://' + txt);
    if (u.protocol !== 'https:') return null;
    if (!u.hostname || !u.hostname.includes('.') || !/^[a-z0-9.-]+$/i.test(u.hostname)) return null;
    if (u.hostname.startsWith('.') || u.hostname.endsWith('.') || u.hostname.includes('..')) return null;
    return 'https://' + u.hostname + '/*';
  } catch { return null; }
}

// Inline panels (Profiles, Floating widget, Export passphrase, Import decrypt, PIN lock)
function profilesPanel() {
  const prof = activeProfile();
  const nameInp = el('input', { type: 'text', value: prof.name, autocomplete: 'off', maxlength: '40' });
  const newInp = el('input', { type: 'text', placeholder: 'e.g. Parents, Group Trip', autocomplete: 'off', maxlength: '40' });
  return el('div', { class: 'card panel-card' },
    el('form', { onsubmit: e => {
      e.preventDefault();
      const v = nameInp.value.trim();
      if (!v) { toast('Enter a profile name'); return; }
      prof.name = v;
      panel = null; persist(); render(); toast('Profile renamed');
    } },
      el('strong', {}, 'Manage trip profiles'),
      field('Current profile name', nameInp),
      el('div', { class: 'actions' },
        el('button', { type: 'submit', class: 'primary' }, 'Rename'),
        el('button', { type: 'button', onclick: () => {
          if (state.profiles.length >= MAX_PROFILES) { toast('Profile limit reached'); return; }
          const copyProf = cleanProfile({
            ...prof,
            id: crypto.randomUUID(),
            name: prof.name + ' (copy)',
            pilgrims: prof.pilgrims.map(p => ({ ...p, id: crypto.randomUUID() }))
          });
          state.profiles.push(copyProf);
          state.activeProfileId = copyProf.id;
          panel = null; editing = null; clearQueue(); persist(); render(); toast('Profile duplicated');
        } }, 'Duplicate'),
        el('button', { type: 'button', disabled: state.profiles.length <= 1, onclick: () => {
          if (state.profiles.length <= 1) return;
          if (!confirm('Delete profile "' + prof.name + '"?')) return;
          state.profiles = state.profiles.filter(x => x.id !== prof.id);
          state.activeProfileId = state.profiles[0].id;
          panel = null; editing = null; clearQueue(); persist(); render(); toast('Profile deleted');
        } }, 'Delete')),
      field('New blank profile', newInp),
      el('div', { class: 'actions' },
        el('button', { type: 'button', onclick: () => {
          if (state.profiles.length >= MAX_PROFILES) { toast('Profile limit reached'); return; }
          const np = makeProfile(newInp.value.trim() || 'Trip ' + (state.profiles.length + 1));
          state.profiles.push(np);
          state.activeProfileId = np.id;
          panel = null; editing = null; clearQueue(); persist(); render(); toast('Profile created');
        } }, 'Create blank'),
        el('button', { type: 'button', onclick: () => { panel = null; render(); } }, 'Close'))));
}

function widgetPanel() {
  const siteInp = el('input', { type: 'text', placeholder: 'e.g. booking-site.com', autocomplete: 'off' });
  const form = el('form', { onsubmit: async e => {
    e.preventDefault();
    const origin = parseOriginPattern(siteInp.value);
    if (!origin) { toast('Enter a valid HTTPS website domain'); return; }
    try {
      const granted = await chrome.permissions.request({ origins: [origin] });
      if (!granted) { toast('Permission was not granted'); return; }
      await chrome.runtime.sendMessage({ type: 'widget:syncScripts', injectOrigins: [origin] });
      await loadGrantedOrigins();
      siteInp.value = '';
      render();
      toast('Floating widget enabled on ' + origin.replace('/*', ''));
    } catch { toast('Could not enable widget for that domain'); }
  } },
    el('strong', {}, 'Floating widget (optional)'),
    el('p', { class: 'hint' }, 'Pin a draggable copy box on specific HTTPS websites. YatriClip only asks permission for sites you add here.'),
    field('Website domain (HTTPS)', siteInp),
    el('div', { class: 'actions' },
      el('button', { type: 'submit', class: 'primary' }, 'Enable on site'),
      el('button', { type: 'button', onclick: () => { panel = null; render(); } }, 'Close')));

  const card = el('div', { class: 'card panel-card' }, form);
  if (grantedOrigins.length) {
    card.append(el('strong', { style: 'display:block;margin:6px 0 4px;font-size:12.5px' }, 'Enabled sites'));
    grantedOrigins.forEach(origin => {
      card.append(el('div', { class: 'site-row' },
        el('span', { title: origin }, origin.replace('/*', '')),
        el('button', { type: 'button', onclick: async () => {
          await chrome.runtime.sendMessage({ type: 'widget:syncScripts', injectOrigins: [origin] });
          toast('Widget shown on open tabs');
        } }, 'Show'),
        el('button', { type: 'button', onclick: async () => {
          await chrome.runtime.sendMessage({ type: 'widget:revokeOrigin', origin });
          await loadGrantedOrigins();
          render();
          toast('Removed site permission');
        } }, 'Remove')));
    });
  }
  return card;
}

function exportPanel() {
  const pass1 = el('input', { type: 'password', autocomplete: 'new-password', placeholder: 'Optional passphrase' });
  const pass2 = el('input', { type: 'password', autocomplete: 'new-password', placeholder: 'Confirm passphrase' });
  return el('div', { class: 'card panel-card' },
    el('form', { onsubmit: async e => {
      e.preventDefault();
      const p1 = pass1.value;
      const p2 = pass2.value;
      if (p1 && p1 !== p2) { toast('Passphrases do not match'); return; }
      const payload = { version: 2, activeProfileId: state.activeProfileId, profiles: state.profiles };
      let out = payload;
      if (p1) out = await encryptJson(payload, p1);
      const blob = new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' });
      const a = el('a', { href: URL.createObjectURL(blob), download: 'yatriclip-backup.json' });
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      panel = null; render();
      toast(p1 ? 'Encrypted backup saved' : 'Backup saved. It contains ID numbers, keep it private.');
    } },
      el('strong', {}, 'Export backup'),
      el('p', { class: 'hint' }, 'Leave blank for plain-text JSON, or enter a passphrase to encrypt with AES-GCM.'),
      field('Passphrase (optional)', pass1),
      field('Confirm passphrase', pass2),
      el('div', { class: 'actions' },
        el('button', { type: 'submit', class: 'primary' }, 'Download backup'),
        el('button', { type: 'button', onclick: () => { panel = null; render(); } }, 'Cancel'))));
}

function importDecryptPanel() {
  const pass = el('input', { type: 'password', autocomplete: 'current-password', placeholder: 'Enter backup passphrase' });
  return el('div', { class: 'card panel-card' },
    el('form', { onsubmit: async e => {
      e.preventDefault();
      if (!pendingImport) { panel = null; render(); return; }
      try {
        const decrypted = await decryptJson(pendingImport, pass.value);
        pendingImport = null;
        applyImportedBackup(decrypted);
      } catch {
        toast('Wrong passphrase or damaged backup');
      }
    } },
      el('strong', {}, 'Encrypted backup'),
      el('p', { class: 'hint' }, 'Enter the passphrase used when this backup was exported.'),
      field('Passphrase', pass),
      el('div', { class: 'actions' },
        el('button', { type: 'submit', class: 'primary' }, 'Unlock & import'),
        el('button', { type: 'button', onclick: () => { pendingImport = null; panel = null; render(); } }, 'Cancel'))));
}

function pinPanel() {
  const hasPin = Boolean(state.pinHash);
  const curInp = el('input', { type: 'password', autocomplete: 'current-password', placeholder: 'Current passphrase' });
  const newInp = el('input', { type: 'password', autocomplete: 'new-password', placeholder: hasPin ? 'New passphrase (blank to keep)' : 'At least ' + MIN_LOCK_LEN + ' characters' });
  const confInp = el('input', { type: 'password', autocomplete: 'new-password', placeholder: 'Confirm passphrase' });
  const autoChk = el('input', { type: 'checkbox', checked: state.autoLock });

  return el('div', { class: 'card panel-card' },
    el('form', { onsubmit: async e => {
      e.preventDefault();
      if (hasPin && !(await verifyPin(curInp.value, state.pinHash))) {
        toast('Current passphrase is incorrect'); return;
      }
      const nextPin = newInp.value;
      if (!hasPin && !nextPin) { toast('Enter a passphrase (at least ' + MIN_LOCK_LEN + ' characters)'); return; }
      if (nextPin) {
        if (nextPin.length < MIN_LOCK_LEN) { toast('Use at least ' + MIN_LOCK_LEN + ' characters'); return; }
        if (nextPin !== confInp.value) { toast('Passphrases do not match'); return; }
        state.pinHash = await hashPin(nextPin);
      }
      state.autoLock = autoChk.checked;
      panel = null;
      chrome.storage.session.set({ unlocked: true }).catch(() => {});
      persist(); resetIdleTimer(); render();
      toast(hasPin && !nextPin ? 'Lock settings saved' : 'Passphrase lock enabled');
    } },
      el('strong', {}, hasPin ? 'Panel lock settings' : 'Set panel lock'),
      el('p', { class: 'hint' }, 'Hides the YatriClip UI locally behind a passphrase (6+ chars). Stays unlocked during the current browser session until you click Lock, restart Chrome, or go 5 min idle. Stored browser data remains unencrypted; use an export passphrase for encrypted backups.'),
      hasPin ? field('Current passphrase', curInp) : '',
      field(hasPin ? 'New passphrase (optional)' : 'Passphrase (min ' + MIN_LOCK_LEN + ' chars)', newInp),
      field('Confirm passphrase', confInp),
      el('label', { class: 'check-label' }, autoChk, 'Auto-lock when hidden or after 5 min idle'),
      el('div', { class: 'actions' },
        el('button', { type: 'submit', class: 'primary' }, 'Save'),
        hasPin ? el('button', { type: 'button', onclick: async () => {
          if (!(await verifyPin(curInp.value, state.pinHash))) { toast('Enter current passphrase to remove lock'); return; }
          state.pinHash = null; panel = null; clearTimeout(idleTimer);
          chrome.storage.session.set({ unlocked: true }).catch(() => {});
          persist(); render(); toast('Panel lock removed');
        } }, 'Remove lock') : '',
        el('button', { type: 'button', onclick: () => { panel = null; render(); } }, 'Cancel'))));
}

function lockScreen() {
  const inp = el('input', { id: 'unlockPin', type: 'password', autocomplete: 'current-password', placeholder: 'Enter passphrase' });
  return el('div', { class: 'card' },
    el('form', { onsubmit: async e => {
      e.preventDefault();
      if (await verifyPin(inp.value, state.pinHash)) {
        locked = false;
        await chrome.storage.session.set({ unlocked: true }).catch(() => {});
        chrome.runtime.sendMessage({ type: 'widget:broadcast' }).catch(() => {});
        resetIdleTimer();
        render();
      } else {
        inp.value = '';
        inp.focus();
        toast('Incorrect passphrase');
      }
    } },
      el('strong', {}, 'YatriClip is locked'),
      el('p', { class: 'hint' }, 'Enter your passphrase to view saved details.'),
      field('Passphrase', inp),
      el('div', { class: 'actions' },
        el('button', { type: 'submit', class: 'primary' }, 'Unlock'),
        el('button', { type: 'button', class: 'link danger', onclick: () => {
          if (!confirm('Forgot passphrase? Delete all saved profiles and clear the panel lock?')) return;
          state = defaultState();
          locked = false; queue = []; qi = 0; editing = null; panel = null; fieldsPanel = null;
          chrome.storage.session.set({ unlocked: true, stepper: null }).catch(() => {});
          persist(); render(); toast('All data cleared');
        } }, 'Clear all data'))));
}

function render() {
  app.replaceChildren();
  const hasPin = Boolean(state.pinHash);
  floatBtn.hidden = locked;
  lockNowBtn.hidden = locked || !hasPin;
  pinBtn.hidden = locked;
  pinBtn.textContent = hasPin ? 'Lock settings' : 'Panel lock';
  footerEl.hidden = locked;

  if (locked) {
    app.append(lockScreen());
    document.getElementById('unlockPin')?.focus();
    return;
  }

  if (queue.length) app.append(stepper());

  // Profile bar
  const sel = el('select', { 'aria-label': 'Trip profile', onchange: e => {
    state.activeProfileId = e.target.value;
    editing = null; panel = null; fieldsPanel = null; clearQueue();
    persist(); render();
  } }, state.profiles.map(p => el('option', { value: p.id }, p.name)));
  sel.value = activeProfile().id;
  app.append(el('div', { class: 'profile-bar' },
    sel,
    el('button', { onclick: () => { panel = panel === 'profiles' ? null : 'profiles'; editing = null; fieldsPanel = null; render(); } }, 'Profiles')));

  if (panel === 'profiles') app.append(profilesPanel());
  else if (panel === 'widget') app.append(widgetPanel());
  else if (panel === 'export') app.append(exportPanel());
  else if (panel === 'import-decrypt') app.append(importDecryptPanel());
  else if (panel === 'pin') app.append(pinPanel());

  const prof = activeProfile();
  const cDefs = activeContactDefs(prof);
  const pDefs = activeFieldDefs(prof);

  // Top quick bar: primary stepper & summary + layout order
  const orderSel = el('select', { 'aria-label': 'Layout and step order', onchange: e => {
    prof.stepOrder = e.target.value; clearQueue(); persist(); render();
  } },
    el('option', { value: 'contact-first' }, 'Contact first'),
    el('option', { value: 'pilgrims-first' }, 'Pilgrims first'));
  orderSel.value = prof.stepOrder;

  app.append(
    el('div', { class: 'actions' },
      el('button', { class: 'primary', onclick: () => startStep('all') }, 'Step through selected'),
      el('button', { onclick: copySummary }, 'Copy summary')),
    el('div', { class: 'order-row' }, el('span', {}, 'Layout & step order'), orderSel));

  const renderContactSection = () => {
    app.append(el('div', { class: 'section-head' },
      el('h2', {}, 'Contact'),
      el('div', { class: 'section-tools' },
        el('button', { class: 'link', onclick: () => { fieldsPanel = fieldsPanel === 'contact' ? null : 'contact'; render(); } }, 'Fields'))));
    if (fieldsPanel === 'contact') {
      app.append(el('div', { class: 'card' },
        el('strong', { style: 'display:block;margin-bottom:6px;font-size:12.5px' }, 'Show contact fields'),
        fieldToggleGroup(CONTACT, prof.visibleContactFields, next => { prof.visibleContactFields = next; clearQueue(); persist(); render(); })));
    }
    if (editing === 'contact') {
      app.append(el('div', { class: 'card' }, editForm('Edit contact', CONTACT, prof.contact, prof.visibleContactFields,
        (d, vis) => { prof.contact = d; prof.visibleContactFields = vis; editing = null; clearQueue(); persist(); render(); })));
    } else {
      const card = el('div', { class: 'card' });
      cDefs.forEach(c => card.append(valueRow(c.label, prof.contact[c.key], false, c.label.toLowerCase(), 'contact:' + c.key)));
      card.append(el('div', { class: 'actions' },
        el('button', { onclick: () => { editing = 'contact'; panel = null; fieldsPanel = null; render(); } }, 'Edit contact'),
        el('button', { onclick: () => startStep('contact') }, 'Step through contact')));
      app.append(card);
    }
  };

  const renderPilgrimsSection = () => {
    const selectedCount = prof.pilgrims.filter(p => p.selected !== false).length;
    const unselectedCount = prof.pilgrims.length - selectedCount;
    const pTools = [el('button', { class: 'link', onclick: () => { fieldsPanel = fieldsPanel === 'pilgrims' ? null : 'pilgrims'; render(); } }, 'Fields')];
    if (prof.pilgrims.length) {
      pTools.push(
        el('button', { class: 'link', onclick: () => { prof.pilgrims.forEach(p => { p.selected = true; }); clearQueue(); persist(); render(); } }, 'All'),
        el('button', { class: 'link', onclick: () => { prof.pilgrims.forEach(p => { p.selected = false; }); clearQueue(); persist(); render(); } }, 'None'));
    }
    app.append(el('div', { class: 'section-head' },
      el('h2', {}, 'Pilgrims (' + selectedCount + '/' + prof.pilgrims.length + ' selected)'),
      el('div', { class: 'section-tools' }, ...pTools)));
    if (fieldsPanel === 'pilgrims') {
      app.append(el('div', { class: 'card' },
        el('strong', { style: 'display:block;margin-bottom:6px;font-size:12.5px' }, 'Show pilgrim fields'),
        fieldToggleGroup(FIELDS, prof.visibleFields, next => { prof.visibleFields = next; clearQueue(); persist(); render(); })));
    }

    if (!prof.pilgrims.length && editing !== 'new') {
      app.append(el('div', { class: 'empty-state' }, 'No pilgrims saved yet. Add the first one below.'));
    }

    let shownUnselectedHeader = false;
    prof.pilgrims.forEach((p, i) => {
      const title = p.name || 'Person ' + (i + 1);
      const isSel = p.selected !== false;
      if (!isSel && !shownUnselectedHeader) {
        shownUnselectedHeader = true;
        app.append(el('div', { class: 'sub-label' }, 'Unselected (' + unselectedCount + ')'));
      }
      if (editing === p.id) {
        app.append(el('div', { class: 'card' }, editForm('Edit ' + title, FIELDS, p, prof.visibleFields,
          (d, vis) => { Object.assign(p, d); prof.visibleFields = vis; editing = null; clearQueue(); persist(); render(); },
          () => { if (confirm('Delete ' + title + '?')) { prof.pilgrims = prof.pilgrims.filter(x => x.id !== p.id); editing = null; clearQueue(); persist(); render(); } })));
        return;
      }
      const prevSameGroup = i > 0 && ((prof.pilgrims[i - 1].selected !== false) === isSel);
      const nextSameGroup = i < prof.pilgrims.length - 1 && ((prof.pilgrims[i + 1].selected !== false) === isSel);
      const chk = el('input', { type: 'checkbox', checked: isSel, 'aria-label': 'Include ' + title + ' in step through',
        onchange: e => {
          p.selected = e.target.checked;
          partitionPilgrims(prof);
          clearQueue();
          persist();
          render();
        } });
      const card = el('div', { class: 'card' + (isSel ? '' : ' dimmed') },
        el('div', { class: 'card-head' },
          el('div', { class: 'card-title' }, chk, el('strong', { title }, title)),
          el('div', { class: 'head-btns' },
            el('button', { class: 'icon-btn', disabled: !prevSameGroup, 'aria-label': 'Move ' + title + ' up', onclick: () => movePilgrim(i, -1) }, '↑'),
            el('button', { class: 'icon-btn', disabled: !nextSameGroup, 'aria-label': 'Move ' + title + ' down', onclick: () => movePilgrim(i, 1) }, '↓'),
            el('button', { onclick: () => startStep(p.id) }, 'Step'),
            el('button', { onclick: () => { editing = p.id; panel = null; fieldsPanel = null; render(); } }, 'Edit'))));
      pDefs.forEach(f => card.append(valueRow(f.label, p[f.key], f.sensitive, title + ' ' + f.label.toLowerCase(), p.id + ':' + f.key)));
      app.append(card);
    });

    if (editing === 'new') {
      app.append(el('div', { class: 'card' }, editForm('New pilgrim', FIELDS, {}, prof.visibleFields,
        (d, vis) => {
          prof.pilgrims.push({ id: crypto.randomUUID(), ...d, selected: true });
          partitionPilgrims(prof);
          prof.visibleFields = vis;
          editing = null; clearQueue(); persist(); render();
        })));
    } else {
      app.append(el('div', { class: 'actions' },
        el('button', { onclick: () => {
          if (prof.pilgrims.length >= MAX_PILGRIMS) { toast('Limit of ' + MAX_PILGRIMS + ' people reached'); return; }
          editing = 'new'; panel = null; fieldsPanel = null; render();
        } }, 'Add pilgrim')));
    }
  };

  if (prof.stepOrder === 'pilgrims-first') { renderPilgrimsSection(); renderContactSection(); }
  else { renderContactSection(); renderPilgrimsSection(); }

  if (queue.length) app.querySelector('.row.active')?.scrollIntoView({ block: 'nearest' });

  if (panel) app.querySelector('.panel-card input, .panel-card select')?.focus();
  else if (editing) app.querySelector('form input:not([type="checkbox"]), form select')?.focus();
  else if (queue.length) document.getElementById('stepNext')?.focus();
}

function applyImportedBackup(d) {
  let truncated = false;
  let nextProfiles;
  if (d && Array.isArray(d.profiles) && d.profiles.length) {
    nextProfiles = d.profiles.slice(0, MAX_PROFILES).map((p, i) => {
      if (Array.isArray(p?.pilgrims) && p.pilgrims.length > MAX_PILGRIMS) truncated = true;
      return cleanProfile({ ...p, id: crypto.randomUUID(), pilgrims: (p?.pilgrims || []).map(x => ({ ...x, id: crypto.randomUUID() })) }, 'Trip ' + (i + 1));
    });
  } else if (d && Array.isArray(d.pilgrims)) {
    if (d.pilgrims.length > MAX_PILGRIMS) truncated = true;
    nextProfiles = [cleanProfile({ contact: d.contact, pilgrims: d.pilgrims.map(x => ({ ...x, id: crypto.randomUUID() })) }, 'Default')];
  } else {
    throw new Error('bad');
  }
  state = {
    version: 2,
    activeProfileId: nextProfiles[0].id,
    profiles: nextProfiles,
    pinHash: state.pinHash,
    autoLock: state.autoLock
  };
  clearQueue(); editing = null; panel = null; fieldsPanel = null;
  persist(); render();
  toast(truncated ? 'Imported up to ' + MAX_PILGRIMS + ' people per profile' : 'Backup imported');
}

// Header & Footer bindings
floatBtn.addEventListener('click', async () => {
  if (locked) return;
  await loadGrantedOrigins();
  panel = panel === 'widget' ? null : 'widget';
  editing = null; fieldsPanel = null;
  render();
});
lockNowBtn.addEventListener('click', () => lockNow(true));
pinBtn.addEventListener('click', () => {
  if (locked) return;
  panel = panel === 'pin' ? null : 'pin';
  editing = null; fieldsPanel = null;
  render();
});
document.getElementById('exportBtn').addEventListener('click', () => {
  if (locked) return;
  panel = panel === 'export' ? null : 'export';
  editing = null; fieldsPanel = null;
  render();
});
document.getElementById('importBtn').addEventListener('click', () => {
  if (!locked) document.getElementById('importFile').click();
});
document.getElementById('importFile').addEventListener('change', async e => {
  const file = e.target.files[0]; e.target.value = '';
  if (!file || locked) return;
  try {
    const d = JSON.parse(await file.text());
    if (d && d.yatriclipEncrypted === true && d.salt && d.iv && d.data) {
      pendingImport = d;
      panel = 'import-decrypt';
      editing = null; fieldsPanel = null;
      render();
      return;
    }
    applyImportedBackup(d);
  } catch { toast('That file is not a valid backup'); }
});
document.getElementById('clearBtn').addEventListener('click', () => {
  if (!confirm('Delete all saved profiles and details from this browser?')) return;
  state = { ...defaultState(), pinHash: state.pinHash, autoLock: state.autoLock };
  clearQueue(); editing = null; panel = null; fieldsPanel = null; pendingImport = null;
  persist(); render(); toast('All data cleared');
});

Promise.all([
  chrome.storage.local.get('data'),
  chrome.storage.session.get(['unlocked', 'stepper']),
  loadGrantedOrigins()
]).then(([localRes, sessionRes]) => {
  state = normalizeState(localRes.data);
  if (state.pinHash) locked = sessionRes.unlocked !== true;
  else chrome.storage.session.set({ unlocked: true }).catch(() => {});

  if (!locked && sessionRes.stepper && sessionRes.stepper.active && sessionRes.stepper.profileId === activeProfile().id) {
    stepScope = sessionRes.stepper.scope || 'all';
    const nextQ = buildQueue(stepScope);
    if (sessionRes.stepper.index >= 0 && sessionRes.stepper.index < nextQ.length) {
      queue = nextQ;
      qi = sessionRes.stepper.index;
    }
  }
  resetIdleTimer();
  render();
});
