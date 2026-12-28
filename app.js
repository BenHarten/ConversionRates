'use strict';

// ---- Rate sources (EUR base), tried in order ----
const SOURCES = [
  {
    url: 'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/eur.json',
    parse: d => ({ vnd: d.eur.vnd, date: d.date }),
  },
  {
    url: 'https://latest.currency-api.pages.dev/v1/currencies/eur.json',
    parse: d => ({ vnd: d.eur.vnd, date: d.date }),
  },
  {
    url: 'https://open.er-api.com/v6/latest/EUR',
    parse: d => ({
      vnd: d.rates.VND,
      date: new Date(d.time_last_update_unix * 1000).toISOString().slice(0, 10),
    }),
  },
];

const STALE_MS = 48 * 3600 * 1000;
const RATES_KEY = 'rates.v1';

// The VND field is entered in thousands: typing "1250" means 1 250 000 VND.
const VND_UNIT = 1000;
const VND_DECIMALS = 3; // "12,5" → 12 500 VND
const BANH_MI_VND = 40000; // assumed price of one bánh mì
const VND_CHIPS = [10e3, 20e3, 50e3, 100e3, 200e3, 500e3, 1e6];
const EUR_DECIMALS = 2;

// ---- Number handling ----
// Inputs group thousands with a narrow space (unambiguous in every locale) and
// accept both "." and "," as the decimal separator; display uses the locale's decimal sign.
const GROUP = '\u202F';
const DEC = (new Intl.NumberFormat().formatToParts(1.5).find(p => p.type === 'decimal') || { value: '.' }).value;
const isDecChar = c => c === '.' || c === ',';

function fmt(n, decimals) {
  return new Intl.NumberFormat(undefined, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(n);
}

/** Format for an input field: narrow-space grouping, locale decimal sign. */
function fmtInput(n, decimals) {
  const [i, f] = Math.abs(n).toFixed(decimals).split('.');
  return i.replace(/\B(?=(\d{3})+(?!\d))/g, GROUP) + (f ? DEC + f : '');
}

function compact(n) {
  if (n >= 1e6 && n % 1e6 === 0) return n / 1e6 + 'M';
  if (n >= 1e3 && n % 1e3 === 0) return n / 1e3 + 'k';
  return String(n);
}

/** Format a thousands value for the VND field, dropping needless decimals. */
function fmtThousands(k) {
  const decimals = k >= 100 ? 0 : 1;
  return fmtInput(k, decimals).replace(new RegExp('\\' + DEC + '0$'), '');
}

/** Parse the VND field (in thousands) to full VND. "m" means million VND. */
function parseVnd(text) {
  const v = parse(text);
  return /[km]\s*$/i.test(text) ? v : v * VND_UNIT;
}

/** Parse user text. Supports k / m suffixes. Returns NaN if empty. */
function parse(text) {
  let s = text.replace(/\s/g, '');
  if (!s) return NaN;
  let mult = 1;
  const suffix = s.slice(-1).toLowerCase();
  if (suffix === 'k') { mult = 1e3; s = s.slice(0, -1); }
  else if (suffix === 'm') { mult = 1e6; s = s.slice(0, -1); }
  s = s.replace(/,/g, '.');
  const last = s.lastIndexOf('.');
  if (last !== -1) s = s.slice(0, last).replace(/\./g, '') + s.slice(last); // pasted "1.234,56"
  const n = parseFloat(s);
  return Number.isFinite(n) ? n * mult : NaN;
}

/** Reformat an input's text with grouping while typing, keeping the caret in place. */
function liveFormat(el, decimals) {
  const raw = el.value;
  if (/[kKmM]\s*$/.test(raw)) return; // leave shorthand like "50k" alone until blur
  const caret = el.selectionStart ?? raw.length;
  const isSig = c => /\d/.test(c) || isDecChar(c);
  let sigBefore = 0;
  for (let i = 0; i < caret; i++) if (isSig(raw[i])) sigBefore++;

  let int = '', frac = '', seenDec = false;
  for (const c of raw) {
    if (/\d/.test(c)) {
      if (seenDec) { if (frac.length < decimals) frac += c; }
      else int += c;
    } else if (isDecChar(c) && decimals > 0 && !seenDec) {
      seenDec = true;
    }
  }
  const stripped = int.replace(/^0+(?=\d)/, '');
  sigBefore -= int.length - stripped.length;
  int = stripped;
  if (seenDec && !int) { int = '0'; sigBefore++; }

  const out = int.replace(/\B(?=(\d{3})+(?!\d))/g, GROUP) + (seenDec ? DEC + frac : '');
  if (out === raw) return;
  el.value = out;

  let pos = 0, count = 0;
  while (pos < out.length && count < sigBefore) {
    if (isSig(out[pos])) count++;
    pos++;
  }
  el.setSelectionRange(pos, pos);
}

// ---- State ----
const $ = id => document.getElementById(id);
const foreignEl = $('foreign');
const eurEl = $('eur');

let rates = loadCachedRates();
let lastEdited = 'foreign';

function loadCachedRates() {
  try {
    const r = JSON.parse(localStorage.getItem(RATES_KEY));
    if (r && r.vnd > 0) return r;
  } catch {}
  return null;
}

// ---- Conversion ----
function recompute() {
  if (!rates) return;
  const rate = rates.vnd; // VND per 1 EUR
  if (lastEdited === 'foreign') {
    const v = parseVnd(foreignEl.value);
    eurEl.value = Number.isFinite(v) ? fmtInput(v / rate, EUR_DECIMALS) : '';
  } else {
    const v = parse(eurEl.value);
    foreignEl.value = Number.isFinite(v) ? fmtThousands(v * rate / VND_UNIT) : '';
  }
  updateClearButtons();
  updateVndFull();
}

/** Show the full VND amount and its bánh mì equivalent under the field. */
function updateVndFull() {
  const v = parseVnd(foreignEl.value);
  if (!(Number.isFinite(v) && v > 0)) { $('foreign-full').textContent = ''; return; }
  const b = v / BANH_MI_VND;
  const banhMi = new Intl.NumberFormat(undefined, { maximumFractionDigits: b < 10 ? 1 : 0 }).format(b);
  $('foreign-full').textContent = `= ${fmt(Math.round(v), 0)} VND · ≈ ${banhMi} 🥖 bánh mì`;
}

function updateClearButtons() {
  for (const el of [foreignEl, eurEl]) {
    el.closest('.field').classList.toggle('has-value', el.value !== '');
  }
}

// ---- Rendering ----
function render() {
  const chips = $('chips');
  chips.replaceChildren(...VND_CHIPS.map(n => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip';
    b.textContent = compact(n) + ' ₫';
    b.addEventListener('click', () => {
      foreignEl.value = fmtThousands(n / VND_UNIT);
      lastEdited = 'foreign';
      recompute();
    });
    return b;
  }));

  renderRates();
}

function renderRates() {
  const main = $('rate-main'), sub = $('rate-sub'), meta = $('rate-meta');
  if (!rates) {
    main.textContent = 'Loading rates…';
    sub.textContent = meta.textContent = '';
    return;
  }
  const r = rates.vnd;
  main.textContent = `1 EUR = ${fmt(r, 0)} VND`;
  sub.textContent = `${fmt(100000, 0)} VND = ${fmt(100000 / r, 2)} EUR`;

  const day = new Date(rates.date + 'T00:00:00');
  const dateStr = isNaN(day) ? rates.date
    : day.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  const stale = Date.now() - rates.fetchedAt > STALE_MS;
  meta.textContent = `Rates from ${dateStr}` + (stale ? ' · outdated, tap ⟳ when online' : '');
  meta.classList.toggle('stale', stale);
}

let snackTimer;
function snackbar(msg) {
  const s = $('snackbar');
  s.textContent = msg;
  s.classList.add('show');
  clearTimeout(snackTimer);
  snackTimer = setTimeout(() => s.classList.remove('show'), 3500);
}

// ---- Fetching ----
async function fetchJson(url, timeoutMs = 8000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { cache: 'no-store', signal: ctrl.signal });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return await res.json();
  } finally {
    clearTimeout(t);
  }
}

let refreshing = false;
async function refreshRates({ manual = false } = {}) {
  if (refreshing) return;
  refreshing = true;
  $('refresh').classList.add('spinning');
  try {
    for (const src of SOURCES) {
      try {
        const r = src.parse(await fetchJson(src.url));
        if (r.vnd > 0) {
          rates = { ...r, fetchedAt: Date.now() };
          localStorage.setItem(RATES_KEY, JSON.stringify(rates));
          renderRates();
          recompute();
          if (manual) snackbar('Rates updated');
          return;
        }
      } catch (e) {
        console.warn('Rate source failed:', src.url, e);
      }
    }
    snackbar(rates ? 'Offline: using saved rates' : 'Could not load rates. Check your connection.');
  } finally {
    refreshing = false;
    $('refresh').classList.remove('spinning');
  }
}

// ---- Events ----
foreignEl.addEventListener('input', () => {
  lastEdited = 'foreign';
  liveFormat(foreignEl, VND_DECIMALS);
  recompute();
});
eurEl.addEventListener('input', () => {
  lastEdited = 'eur';
  liveFormat(eurEl, EUR_DECIMALS);
  recompute();
});
// Normalise shorthand ("50k" = 50 000 VND, "2m" = 2 000 000 VND) to thousands on blur
foreignEl.addEventListener('blur', () => {
  const v = parseVnd(foreignEl.value);
  if (Number.isFinite(v) && /[kKmM]\s*$/.test(foreignEl.value)) {
    foreignEl.value = fmtThousands(v / VND_UNIT);
    updateVndFull();
  }
});
for (const el of [foreignEl, eurEl]) {
  el.addEventListener('focus', () => el.select());
  el.addEventListener('keydown', e => { if (e.key === 'Enter') el.blur(); });
}

document.querySelectorAll('[data-clear]').forEach(b => b.addEventListener('click', e => {
  e.preventDefault();
  foreignEl.value = eurEl.value = '';
  updateClearButtons();
  updateVndFull();
  $(b.dataset.clear).focus();
}));

$('refresh').addEventListener('click', () => refreshRates({ manual: true }));

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && rates && Date.now() - rates.fetchedAt > 6 * 3600 * 1000) {
    refreshRates();
  }
});

// ---- Init ----
render();
updateClearButtons();
refreshRates();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(console.warn));
}
