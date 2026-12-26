// Ortak yardımcılar: DOM, API, ses.
export const app = { profile: null, run: () => Date.now().toString(36) };

export function h(tag, attrs, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs || {})) {
    if (value === false || value == null) continue;
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else if (key === 'class') el.className = value;
    else if (key === 'value') el.value = value;
    else if (key === 'checked') el.checked = value;
    else el.setAttribute(key, value === true ? '' : value);
  }
  el.append(...clean(children));
  return el;
}

// Boş koşulların ekrana 'false', 'undefined' ya da '0' yazmasını engeller.
const clean = (children) => children.flat(3).filter((c) => c != null && c !== false && c !== 0);
export const put = (el, ...children) => el.replaceChildren(...clean(children));

export function svg(tag, attrs, ...children) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs || {})) el.setAttribute(k, v);
  el.append(...children.flat());
  return el;
}

export const card = (title, ...body) => h('section', { class: 'card' }, title && h('h2', null, title), body);
export const btn = (label, onclick, cls = '', attrs = {}) =>
  h('button', { type: 'button', class: 'btn ' + cls, onclick, ...attrs }, label);
export const link = (label, href, cls = '') => h('a', { class: 'btn ' + cls, href }, label);
export const bar = (percent) => {
  const fill = h('i');
  fill.style.width = Math.max(0, Math.min(100, percent)) + '%';
  return h('div', { class: 'bar', role: 'progressbar', 'aria-valuenow': Math.round(percent), 'aria-valuemin': 0, 'aria-valuemax': 100 }, fill);
};

export function toast(message) {
  const box = document.getElementById('toast');
  const item = h('div', null, message);
  box.append(item);
  setTimeout(() => item.remove(), 6000);
}

// Telefon sürümünde sunucu yoktur: aynı istekler tarayıcı içindeki Python'a gider.
export const phone = document.documentElement.dataset.runtime === 'phone';
let worker = null;
let counter = 0;
const waiting = new Map();

export function startPhone() {
  return new Promise((ok, fail) => {
    worker = new Worker('worker.js', { type: 'module' });
    worker.onerror = () => fail(new Error('Uygulama motoru yüklenemedi.'));
    worker.onmessage = ({ data }) => {
      if (data.ready) ok();
      else if (data.failed) fail(new Error(data.failed));
      else { waiting.get(data.id)?.(data); waiting.delete(data.id); }
    };
  });
}

async function phoneApi(path, body) {
  const id = ++counter;
  const reply = await new Promise((done) => {
    waiting.set(id, done);
    worker.postMessage({ id, path, body: body === undefined ? '' : JSON.stringify(body) });
  });
  if (reply.status !== 200) {
    toast(reply.result.error || 'Hata oluştu.');
    throw new Error(reply.result.error);
  }
  return reply.result;
}

// iOS'ta dosya indirme güvenilmez olduğundan önce paylaşım menüsü denenir.
export async function saveFile(name, data) {
  const file = new File([JSON.stringify(data)], name, { type: 'application/json' });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); } catch { /* kullanıcı vazgeçti */ }
    return;
  }
  const a = h('a', { href: URL.createObjectURL(file), download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}

export async function api(path, body) {
  if (phone) return phoneApi(path, body);
  let response;
  try {
    response = await fetch('/api/' + path, body === undefined ? undefined : {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Altay': '1' }, body: JSON.stringify(body),
    });
  } catch {
    toast('Uygulama sunucusuna ulaşılamıyor. Terminal penceresi açık mı? Cevabınız kaydedilmedi.');
    throw new Error('offline');
  }
  const data = await response.json();
  if (!response.ok) {
    toast(data.error || 'Hata oluştu.');
    throw new Error(data.error);
  }
  return data;
}

// ---------------- ses: metinden konuşmaya ----------------
export const canSpeak = 'speechSynthesis' in window;
let voices = [];
if (canSpeak) {
  const load = () => { voices = speechSynthesis.getVoices(); };
  load();
  speechSynthesis.addEventListener?.('voiceschanged', load);
}

function pickVoice(lang) {
  const list = voices.filter((v) => v.lang.replace('_', '-') === lang);
  const preferred = ['Samantha', 'Daniel', 'Karen', 'Google US English', 'Google UK English Female'];
  return list.find((v) => preferred.includes(v.name)) || list.find((v) => v.localService) || list[0]
    || voices.find((v) => v.lang.startsWith('en'));
}

export function speak(text, { rate, accent, wave } = {}) {
  if (!canSpeak) { toast('Bu tarayıcı seslendirmeyi desteklemiyor. Metni okuyarak devam edebilirsiniz.'); return; }
  speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  const lang = accent || app.profile?.accent || 'en-US';
  utterance.lang = lang;
  const voice = pickVoice(lang);
  if (voice) utterance.voice = voice;
  utterance.rate = rate || app.profile?.rate || 1;
  app.busy = true;
  const stop = () => { app.busy = false; wave?.classList.remove('on'); };
  utterance.onend = stop;
  utterance.onerror = stop;
  wave?.classList.add('on');
  speechSynthesis.speak(utterance);
}
export const stopSpeaking = () => canSpeak && speechSynthesis.cancel();

export const waveform = () => h('span', { class: 'wave', 'aria-hidden': 'true' }, [1, 2, 3, 4, 5].map(() => h('i')));

export function listenButtons(text, { words = false } = {}) {
  const wave = waveform();
  const row = h('div', { class: 'row' },
    btn('▶ Dinle', () => speak(text, { wave }), 'small'),
    btn('🐢 Yavaş', () => speak(text, { rate: 0.5, wave }), 'small'),
    words && btn('Kelime kelime', () => speak(text.split(/\s+/).join(' . . '), { rate: 0.75, wave }), 'small'),
    wave);
  return row;
}

// ---------------- ses: kayıt (yalnızca bellekte) ----------------
let lastUrl = null;
export function recorder() {
  const audio = h('audio', { controls: true, hidden: true });
  const wave = waveform();
  let active = null;
  const button = btn('● Sesimi kaydet', async () => {
    if (active) { active.stop(); return; }
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      toast('Bu cihazda ses kaydı desteklenmiyor (HTTP üzerinden telefonda da çalışmaz). Sesli tekrar edip devam edin.');
      return;
    }
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
    catch { toast('Mikrofon izni verilmedi. Tarayıcı ayarlarından izin verebilirsiniz; yazılı çalışma etkilenmez.'); return; }
    const chunks = [];
    active = new MediaRecorder(stream);
    active.ondataavailable = (e) => chunks.push(e.data);
    active.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      if (lastUrl) URL.revokeObjectURL(lastUrl);
      lastUrl = URL.createObjectURL(new Blob(chunks, { type: active.mimeType }));
      audio.src = lastUrl;
      audio.hidden = false;
      active = null;
      app.busy = false;
      wave.classList.remove('on');
      button.textContent = '● Yeniden kaydet';
    };
    active.start();
    app.busy = true;
    wave.classList.add('on');
    button.textContent = '■ Kaydı bitir';
    const current = active;
    setTimeout(() => current.state === 'recording' && current.stop(), 30000);
  }, 'small');
  return h('div', { class: 'row' }, button, wave, audio);
}

// ---------------- ses: konuşmadan metne ----------------
const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
export const canRecognize = Boolean(Recognition);

export function recognize(onText, onEnd) {
  const rec = new Recognition();
  rec.lang = app.profile?.accent || 'en-US';
  rec.interimResults = false;
  rec.maxAlternatives = 1;
  rec.onresult = (e) => onText(e.results[0][0].transcript);
  rec.onerror = (e) => {
    const messages = {
      'not-allowed': 'Mikrofon izni reddedildi. Yazarak cevaplayabilirsiniz.',
      'service-not-allowed': 'Konuşma tanıma kapalı (Safari: Siri ve Dikte açık olmalı). Yazarak cevaplayın.',
      'no-speech': 'Ses algılanmadı. Tekrar deneyin.',
      network: 'Konuşma tanıma internet gerektiriyor. Yazarak cevaplayın.',
    };
    toast(messages[e.error] || 'Konuşma tanınamadı. Yazarak cevaplayabilirsiniz.');
  };
  rec.onend = () => { app.busy = false; onEnd(); };
  app.busy = true;
  rec.start();
  return rec;
}
