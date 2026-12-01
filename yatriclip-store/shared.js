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
const MAX_PILGRIMS = 500;
const MAX_PROFILES = 50;
const GENDERS = ['', 'Male', 'Female', 'Other'];
const ID_TYPES = ['', 'Aadhaar', 'Passport', 'PAN', 'Voter ID', 'Driving licence'];

const s = v => (typeof v === 'string' ? v : '');
const emptyContact = () => Object.fromEntries(CONTACT.map(c => [c.key, '']));

function makeProfile(name = 'Default') {
  return {
    id: crypto.randomUUID(),
    name,
    stepOrder: 'contact-first',
    visibleContactFields: CONTACT.map(c => c.key),
    visibleFields: FIELDS.map(f => f.key),
    contact: emptyContact(),
    pilgrims: []
  };
}

function defaultState() {
  const p = makeProfile('Default');
  return { version: 2, activeProfileId: p.id, profiles: [p], pinHash: null, autoLock: true };
}

function cleanContact(c) {
  return Object.fromEntries(CONTACT.map(x => [x.key, s(c?.[x.key])]));
}

function cleanPilgrims(list) {
  return (Array.isArray(list) ? list : []).slice(0, MAX_PILGRIMS).map(p => ({
    id: s(p?.id) || crypto.randomUUID(),
    name: s(p?.name),
    age: s(p?.age),
    gender: s(p?.gender),
    idType: s(p?.idType),
    idNumber: s(p?.idNumber),
    selected: p?.selected !== false
  }));
}

function cleanVisible(arr, defs) {
  const valid = defs.map(d => d.key);
  if (!Array.isArray(arr)) return valid;
  const kept = valid.filter(k => arr.includes(k));
  return kept.length ? kept : valid;
}

function partitionPilgrims(prof) {
  const sel = [];
  const unsel = [];
  for (const p of prof.pilgrims) (p.selected !== false ? sel : unsel).push(p);
  prof.pilgrims = [...sel, ...unsel];
}

function cleanProfile(p, fallbackName = 'Default') {
  const prof = {
    id: s(p?.id) || crypto.randomUUID(),
    name: s(p?.name).trim() || fallbackName,
    stepOrder: p?.stepOrder === 'pilgrims-first' ? 'pilgrims-first' : 'contact-first',
    visibleContactFields: cleanVisible(p?.visibleContactFields, CONTACT),
    visibleFields: cleanVisible(p?.visibleFields, FIELDS),
    contact: cleanContact(p?.contact),
    pilgrims: cleanPilgrims(p?.pilgrims)
  };
  partitionPilgrims(prof);
  return prof;
}

function normalizeState(raw) {
  if (!raw || typeof raw !== 'object') return defaultState();
  let profiles;
  if (Array.isArray(raw.profiles) && raw.profiles.length) {
    profiles = raw.profiles.slice(0, MAX_PROFILES).map((p, i) => cleanProfile(p, 'Trip ' + (i + 1)));
  } else {
    profiles = [cleanProfile({ contact: raw.contact, pilgrims: raw.pilgrims }, 'Default')];
  }
  const activeProfileId = profiles.some(p => p.id === raw.activeProfileId) ? raw.activeProfileId : profiles[0].id;
  const pinHash = raw.pinHash?.salt && raw.pinHash?.hash ? raw.pinHash : null;
  return { version: 2, activeProfileId, profiles, pinHash, autoLock: raw.autoLock !== false };
}

const activeProfileFrom = st => st.profiles.find(p => p.id === st.activeProfileId) || st.profiles[0];
const activeContactDefs = prof => CONTACT.filter(c => prof.visibleContactFields.includes(c.key));
const activeFieldDefs = prof => FIELDS.filter(f => prof.visibleFields.includes(f.key));

function buildQueueForProfile(prof, scope = 'all') {
  const cDefs = activeContactDefs(prof);
  const pDefs = activeFieldDefs(prof);
  const q = [];
  const pushContact = () => {
    for (const c of cDefs) {
      if (prof.contact[c.key]) {
        q.push({ rowId: 'contact:' + c.key, label: 'Contact · ' + c.label, value: prof.contact[c.key] });
      }
    }
  };
  const pushPilgrims = () => {
    prof.pilgrims.forEach((p, i) => {
      if (scope === 'all' && p.selected === false) return;
      if (scope !== 'all' && scope !== p.id) return;
      const who = p.name || 'Person ' + (i + 1);
      for (const f of pDefs) {
        if (p[f.key]) q.push({ rowId: p.id + ':' + f.key, label: who + ' · ' + f.label, value: p[f.key] });
      }
    });
  };
  if (scope === 'contact') pushContact();
  else if (scope !== 'all') pushPilgrims();
  else if (prof.stepOrder === 'pilgrims-first') { pushPilgrims(); pushContact(); }
  else { pushContact(); pushPilgrims(); }
  return q;
}
