// Anonymous usage counts, sent to PostHog (EU). Only runs on the live site.
//
//   dsa_opened   the game was opened (with the page they came from)
//   dsa_click    a button was pressed
//   dsa_played   first move of a visit in a room
//   dsa_solved   a door was opened
//   dsa_written  a solution was written from memory (with the number of hints)
//
// No names, no typed text, no recordings. Events made offline wait in
// localStorage and are sent when the connection is back.

const LIVE = ['elchuzade.com'];
const URL_ = 'https://eu.i.posthog.com/batch/';
const KEY = 'phc_z6MLh8wS89ADoNWWKws8K9e7hjwStpm39kdJHDNR9fpA';   // public, write-only
const ID = 'code-rooms-visitor', QUEUE = 'code-rooms-unsent';

const on = LIVE.includes(location.hostname) && !navigator.globalPrivacyControl && navigator.doNotTrack !== '1';
const newId = () => crypto.randomUUID();
const visit = on ? newId() : '';

const read = (k, other) => { try { return JSON.parse(localStorage.getItem(k)) ?? other; } catch { return other; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage blocked */ } };

let who = '', base = {}, queue = [], sending = false, timer = 0;

if (on) {
  who = read(ID, null);
  const returning = !!who;
  if (!who) { who = newId(); write(ID, who); }
  queue = read(QUEUE, []);
  const ua = navigator.userAgent;
  const pick = list => list.find(([re]) => re.test(ua))?.[1] ?? 'Other';
  base = {
    visit, returning,
    source: new URLSearchParams(location.search).get('from') || '',   // share links as ?from=linkedin
    $process_person_profile: false,       // counts only, no person records
    $host: location.host,
    $pathname: location.pathname,
    $device_type: pick([[/iPad|Tablet/, 'Tablet'], [/Mobi|Android/, 'Mobile'], [/./, 'Desktop']]),
    $os: pick([[/iPhone|iPad/, 'iOS'], [/Android/, 'Android'], [/Windows/, 'Windows'], [/Mac/, 'Mac OS X'], [/Linux/, 'Linux']]),
    $browser: pick([[/Edg/, 'Microsoft Edge'], [/SamsungBrowser/, 'Samsung Internet'], [/OPR/, 'Opera'], [/Firefox|FxiOS/, 'Firefox'], [/Chrome|CriOS/, 'Chrome'], [/Safari/, 'Safari']]),
  };
  window.addEventListener('online', send);
  window.addEventListener('pagehide', send);
  document.addEventListener('click', e => {
    const b = e.target.closest?.('button, #projector');
    if (b && !b.closest('.keys')) track('dsa_click', { button: b.dataset.track || (b.closest('#projector') ? 'projector' : b.id) || b.textContent.trim().slice(0, 40), screen: document.body.dataset.screen || 'home' });
  }, true);
}

export function track(event, props = {}) {
  if (!on) return;
  queue.push({ event, distinct_id: who, uuid: newId(), timestamp: new Date().toISOString(), properties: { ...base, ...props } });
  queue = queue.slice(-200);
  write(QUEUE, queue);
  clearTimeout(timer);
  timer = setTimeout(send, 1500);
}

async function send() {
  if (sending || !queue.length || !navigator.onLine) return;
  sending = true;
  const batch = queue.slice(0, 50);
  try {
    const res = await fetch(URL_, { method: 'POST', keepalive: true, body: JSON.stringify({ api_key: KEY, batch }) });
    if (res.ok) {
      const sent = new Set(batch.map(e => e.uuid));
      queue = queue.filter(e => !sent.has(e.uuid));
      write(QUEUE, queue);
    }
  } catch { /* blocked or offline: try again with the next event */ }
  sending = false;
}
