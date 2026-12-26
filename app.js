// Yönlendirme, ana sayfa, sınavlar, gelişim, hatalar, ATLAS ve ayarlar.
import { h, svg, btn, link, card, bar, api, toast, app, speak, listenButtons, stopSpeaking, canSpeak, canRecognize, phone, startPhone, saveFile } from './core.js';
import { run, question } from './player.js';
import * as learn from './learn.js';

const ICONS = {
  home: 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10', play: 'M7 5l12 7-12 7z', book: 'M4 5a3 3 0 013-2h13v15H7a3 3 0 00-3 2zM4 20a2 2 0 002 1h14',
  cards: 'M3 8h13v12H3zM8 4h13v12', mic: 'M12 3a3 3 0 013 3v5a3 3 0 01-6 0V6a3 3 0 013-3zM5 11a7 7 0 0014 0M12 18v3', head: 'M4 14v-2a8 8 0 0116 0v2M4 14h4v6H4zM16 14h4v6h-4z',
  check: 'M9 11l3 3 8-8M20 13v7H4V4h10', chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2', alert: 'M12 3l10 18H2zM12 10v5M12 18v.5', chat: 'M4 4h16v12H9l-5 4z',
  gear: 'M12 8a4 4 0 100 8 4 4 0 000-8zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2',
};
const NAV = [['', 'Ana sayfa', 'home'], ['session', 'Bugünkü dersim', 'play'], ['lessons', 'Dersler', 'book'], ['words', 'Kelimeler', 'cards'], ['speaking', 'Konuşma', 'mic'],
  ['library', 'Dinleme ve okuma', 'head'], ['exams', 'Sınavlar', 'check'], ['progress', 'Gelişim', 'chart'], ['mistakes', 'Hata defteri', 'alert'], ['atlas', 'ATLAS öğretmen', 'chat'], ['settings', 'Ayarlar', 'gear']];
const icon = (name) => svg('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.8', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' }, svg('path', { d: ICONS[name] }));
const navLink = ([path, label, name], short) => h('a', { href: '#/' + path, 'data-path': path }, icon(name), h('span', null, short || label));

// ---------------------------------------------------------------- grafikler
function barChart(rows, label) {
  const max = Math.max(10, ...rows.map((r) => r.minutes));
  const w = 320 / rows.length;
  return svg('svg', { viewBox: '0 0 320 130', class: 'chart', role: 'img', 'aria-label': label + ': ' + rows.map((r) => `${r.day} ${r.minutes} dakika`).join(', ') },
    rows.map((r, i) => [
      svg('rect', { x: i * w + w * 0.18, y: 105 - (r.minutes / max) * 90, width: w * 0.64, height: Math.max(1, (r.minutes / max) * 90), rx: 3, fill: 'var(--accent)' }, svg('title', {}, `${r.day}: ${r.minutes} dk`)),
      rows.length <= 10 && svg('text', { x: i * w + w / 2, y: 120, 'text-anchor': 'middle' }, r.day.slice(8) + '.' + r.day.slice(5, 7)),
      rows.length <= 10 && r.minutes > 0 && svg('text', { x: i * w + w / 2, y: 100 - (r.minutes / max) * 90, 'text-anchor': 'middle' }, String(Math.round(r.minutes))),
    ].filter(Boolean)));
}
function radar(skills) {
  const names = Object.keys(skills);
  const point = (i, v) => { const a = -Math.PI / 2 + (i * 2 * Math.PI) / names.length; return [150 + Math.cos(a) * v * 0.9, 120 + Math.sin(a) * v * 0.9]; };
  const ring = (v) => names.map((_, i) => point(i, v).join(',')).join(' ');
  return svg('svg', { viewBox: '0 0 300 240', class: 'chart', role: 'img', 'aria-label': 'Beceri grafiği: ' + names.map((n) => `${n} ${skills[n].percent ?? 'veri yok'}`).join(', ') },
    [25, 50, 75, 100].map((v) => svg('polygon', { points: ring(v), fill: 'none', stroke: 'var(--line)' })),
    svg('polygon', { points: names.map((n, i) => point(i, skills[n].n >= 5 ? skills[n].percent : 0).join(',')).join(' '), fill: 'rgba(59,130,246,.3)', stroke: 'var(--accent)', 'stroke-width': 2 }),
    names.map((n, i) => { const [x, y] = point(i, 122); return svg('text', { x, y, 'text-anchor': 'middle' }, `${n} ${skills[n].n >= 5 ? '%' + skills[n].percent : '—'}`); }));
}
const heat = (days) => h('div', { class: 'heat', role: 'img', 'aria-label': `Son ${days.length} günde ${days.filter((d) => d.minutes >= 1).length} gün çalışıldı` },
  days.map((d) => h('i', { title: `${d.day}: ${d.minutes} dk`, 'data-l': d.minutes >= 45 ? 3 : d.minutes >= 15 ? 2 : d.minutes >= 1 ? 1 : 0 })));
const tile = (value, label) => h('div', { class: 'tile' }, h('b', null, String(value)), h('span', null, label));
const pct = (r) => (r?.n ? '%' + r.percent : '—');

// ---------------------------------------------------------------- ana sayfa
async function home(view) {
  const s = await api('state');
  app.profile = s.profile;
  if (!s.profile.onboarded) return welcome(view);
  const goal = s.plan.blocks.reduce((a, b) => a + b.minutes, 0);
  const done = Math.floor(s.seconds / 60);
  view.append(
    h('h1', null, `Hoş geldiniz ${s.profile.title}.`), h('p', { class: 'muted' }, 'Bugün İngilizcenizi bir adım daha ilerletelim.'),
    card('ATLAS’ın tavsiyesi', h('p', null, s.advice), h('div', { class: 'row' },
      link(s.plan.blocks.some((b) => b.done) || s.lesson.step ? 'Kaldığım yerden devam et' : 'Bugünkü derse başla', '#/session', 'primary'),
      link('Konuşma pratiğine başla', '#/speaking'))),
    h('div', { class: 'tiles' }, tile(`${done} / ${goal} dk`, 'Bugün aktif çalışma'), tile(`${Math.max(0, goal - done)} dk`, 'Kalan süre'),
      tile(`${s.profile.level} → ${s.profile.target}`, 'Mevcut (tahmini) → hedef'), tile(s.words.learned, 'Çalışılan kelime'), tile(s.words.due, 'Tekrar bekleyen'), tile(`${s.passed} / ${s.counts.dersler}`, 'Geçilen ders')),
    bar((done / goal) * 100),
    h('div', { class: 'grid', style: 'margin-top:16px' },
      card('Bugünün hedefi ve programı', h('p', null, `${s.lesson.id}. ders: ${s.lesson.title}`), h('ul', { class: 'list' }, s.plan.blocks.map((b) => h('li', null, `${b.done ? '✓' : '○'} ${b.title} · ${b.minutes} dk`)))),
      card('Haftalık çalışma (dakika)', barChart(s.week, 'Haftalık çalışma'), h('h3', null, 'Öğrenme takvimi'), heat(s.calendar)),
      card('Son ders', h('p', null, s.lastLesson || 'Henüz tamamlanan bir ders denemesi yok.')),
      card('Son hatalar', s.mistakes.length ? h('ul', { class: 'list' }, s.mistakes.map((m) => h('li', null, h('s', null, m.wrong_answer), ' → ', h('b', null, m.expected), h('div', { class: 'small muted' }, m.patternName)))) : h('p', { class: 'muted' }, 'Kayıtlı hata yok.'),
        link('Hata defteri', '#/mistakes', 'small'))));
}

function welcome(view) {
  const t = app.profile.title;
  const text = `Hoş geldiniz ${t}. Ben ATLAS. İngilizce öğrenme yolculuğunuz boyunca kişisel öğretmeniniz olacağım.`;
  const start = async (hash) => { app.profile = await api('settings', { onboarded: true }); location.hash = hash; };
  view.append(card(null, h('h1', null, text),
    h('p', null, 'Sizi sıfırdan başlayarak adım adım ilerleteceğim. Anlamadığınız hiçbir konuyu geçmek zorunda değilsiniz. İstediğiniz zaman bana neden diye sorabilirsiniz.'),
    h('p', { class: 'big' }, 'Bugün ilk İngilizce cümlelerimizi kuracağız.'),
    h('div', { class: 'row' }, btn('Sıfırdan başla: ilk ders', () => start('#/lesson/1'), 'primary'), btn('Önce seviye tespiti', () => start('#/exam/placement')),
      canSpeak && btn('▶ ATLAS’ı dinle', () => speak('Hello. I am Atlas. Today we will make our first English sentences.'))),
    h('p', { class: 'small muted' }, 'ATLAS bir yazılımdır. API anahtarı bağlanmadıkça hazır ders içeriği ve kural tabanlı kontrolle çalışır. Verileriniz yalnızca bu cihazda saklanır.'),
    phone && !matchMedia('(display-mode: standalone)').matches && !navigator.standalone && h('div', { class: 'feedback warn' },
      h('b', null, 'Başlamadan önce: '), 'Safari’de Paylaş → “Ana Ekrana Ekle” deyin ve uygulamayı ana ekrandaki simgeden açın. Safari sekmesindeki ilerleme ile ana ekrandaki ilerleme ayrı saklanır.')));
}

// ---------------------------------------------------------------- sınavlar
async function exams(view) {
  const data = await api('exams');
  const names = Object.fromEntries(data.exams.map((e) => [e.id, e.title]));
  view.append(h('h1', null, 'Sınav merkezi'), h('p', { class: 'muted' }, 'Sınav sırasında geri bildirim verilmez; sonuçta her yanlış açıklanır. Seviye sonuçları tahminidir, resmî sertifika değildir.'),
    h('div', { class: 'grid' }, data.exams.map((e) => card(e.title, h('p', { class: 'muted' }, e.description),
      e.size ? link(`Başla (${e.size} soru)`, '#/exam/' + e.id, 'primary') : h('p', { class: 'small' }, 'Henüz yeterli veri yok: önce ders ya da kelime çalışın.')))),
    card('Geçmiş sonuçlar', data.results.length ? h('ul', { class: 'list' }, data.results.map((r) => h('li', null, `${r.at.slice(0, 10)} · ${names[r.exam_id]} · ${r.correct}/${r.total}`))) : h('p', { class: 'muted' }, 'Henüz sınav yok.')));
}

async function exam(view, id) {
  const code = app.run();
  const items = await api(`exam/${id}?run=${code}`);
  const slot = h('div', { class: 'card' });
  view.append(h('h1', null, 'Sınav'), slot);
  if (!items.length) { slot.append(h('p', null, 'Bu sınav için henüz veri yok.'), link('Sınavlar', '#/exams')); return; }
  const started = Date.now();
  run(slot, items, { exam: true, onFinish: async ({ answers }) => {
    const r = await api('exam/submit', { id, run: code, answers, seconds: Math.round((Date.now() - started) / 1000) });
    slot.replaceChildren(h('h2', null, `Sonuç: %${r.percent}`),
      h('div', { class: 'tiles' }, tile(r.correct, 'Doğru'), tile(r.wrong, 'Yanlış'), tile(r.blank, 'Boş'), tile(`${Math.floor(r.seconds / 60)} dk ${r.seconds % 60} sn`, 'Süre')),
      h('p', null, h('b', null, 'Güçlü: '), r.strong.join(', ') || 'henüz belirlenemedi'), h('p', null, h('b', null, 'Zayıf: '), r.weak.join(', ') || 'belirgin yok'),
      h('p', null, h('b', null, 'Sonraki plan: '), r.advice),
      h('ul', { class: 'list' }, r.detail.filter((d) => !d.correct).map((d) => h('li', null, h('div', null, d.prompt), h('div', null, `Cevabınız: ${d.answer || '—'} · Doğrusu: `, h('b', null, d.expected)), h('div', { class: 'small muted' }, d.explanation)))),
      h('p', { class: 'small muted' }, r.disclaimer), link('Sınavlar', '#/exams', 'primary'));
  } });
}

// ---------------------------------------------------------------- gelişim
async function progress(view, range = 'week') {
  const d = await api('analytics?range=' + range);
  const slots = Object.entries(d.hours);
  view.append(h('h1', null, 'Gelişim'),
    h('div', { class: 'row' }, [['day', 'Günlük'], ['week', 'Haftalık'], ['month', 'Aylık'], ['all', 'Tüm zamanlar']].map(([r, label]) => link(label, '#/progress/' + r, range === r ? 'primary small' : 'small'))),
    card('Haftalık öğretmen raporu', h('p', null, d.report)),
    h('div', { class: 'tiles' }, tile(d.minutes + ' dk', 'Seçili dönem'), tile(d.totalMinutes + ' dk', 'Toplam süre'), tile(d.studyDays, 'Çalışılan gün'), tile(d.answers.n, 'Cevap'),
      tile(pct(d.answers), 'Doğruluk'), tile(pct(d.noHint), 'İpucusuz doğruluk'), tile(pct(d.weekLater), '1 hafta sonra hatırlama'), tile(d.avgSeconds ? d.avgSeconds + ' sn' : '—', 'Ort. cevap süresi'),
      tile(d.words.learned, 'Çalışılan kelime'), tile(d.words.permanent, 'Kalıcı kelime'), tile(d.words.forgotten, 'Unutulmuş kelime'), tile(d.words.due, 'Bekleyen tekrar'), tile(`${d.lessons.passed}/${d.lessons.total}`, 'Ders tamamlama')),
    h('div', { class: 'grid' },
      card('Çalışma süresi (dakika)', barChart(d.daily, 'Günlük çalışma süresi')),
      card('Beceriler', radar(d.skills), h('p', { class: 'small muted' }, 'En az 5 cevabı olmayan beceri “—” görünür. Telaffuz ölçümü yapılmadığı için telaffuz puanı yoktur.')),
      card('En sık hatalar', d.patterns.length ? h('ul', { class: 'list' }, d.patterns.map((p) => h('li', null, `${p.name}: ${p.n} kez`))) : h('p', { class: 'muted' }, 'Veri yok.')),
      card('Saat ve soru türü', slots.length ? h('table', null, slots.map(([k, v]) => h('tr', null, h('td', null, k), h('td', null, `${pct(v)} (${v.n})`))), Object.entries(d.types).map(([k, v]) => h('tr', null, h('td', null, k), h('td', null, `${pct(v)} (${v.n})`)))) : h('p', { class: 'muted' }, 'Veri yok.'))),
    card('Konu haritası (0–100)', d.topics.length ? h('ul', { class: 'list' }, d.topics.map((t) => h('li', null,
      h('div', { class: 'row between' }, h('span', null, t.name), h('span', { class: 'chip ' + (t.score == null ? '' : t.score >= 75 ? 'ok' : t.score >= 60 ? 'warn' : 'bad') }, t.score == null ? t.label : `${t.score} · ${t.label}`)),
      t.score != null && bar(t.score), h('div', { class: 'small muted' }, t.note)))) : h('p', { class: 'muted' }, 'Cevap verdikçe konular burada görünecek.')),
    card('Çalışma takvimi (12 hafta)', heat(d.calendar)));
}

// ---------------------------------------------------------------- hata defteri
async function mistakes(view) {
  const d = await api('mistakes');
  const slot = h('div');
  view.append(h('h1', null, 'Hata defteri'), h('p', { class: 'muted' }, `${d.mistakes.length} açık hata, ${d.resolved} kapanmış. Bir hata, iki ayrı günde doğru cevaplanınca kapanır.`), slot,
    d.mistakes.map((m) => card(null, h('p', { class: 'small muted' }, `${m.topicName} · ${m.patternName} · ${m.count} kez`), h('p', null, m.prompt),
      h('p', null, h('s', null, m.wrong_answer), ' → ', h('b', null, m.expected)), h('p', { class: 'muted' }, m.explanation),
      h('div', { class: 'row' }, listenButtons(m.expected), btn('Bu hatayı çalış', async () => {
        let items = await api('queue?kind=drill&pattern=' + encodeURIComponent(m.pattern));
        const box = h('div', { class: 'card' });
        slot.replaceChildren(box);
        if (!items.length) items = (await api('queue?kind=review&limit=6'));
        run(box, items, { context: 'mistakes', onFinish: (r) => box.replaceChildren(h('p', null, `${r.correct}/${r.total} doğru.`)) });
        window.scrollTo(0, 0);
      }, 'primary small')))));
}

// ---------------------------------------------------------------- ATLAS
async function atlas(view) {
  const data = await api('chat');
  const log = h('div', { 'aria-live': 'polite' });
  const add = (m) => {
    const box = h('div', { class: 'msg' + (m.role === 'user' ? ' user' : '') }, m.text);
    log.append(box);
    if (m.say) box.append(listenButtons(m.say));
    if (m.link) box.append(h('div', { class: 'row' }, link(m.link[1], m.link[0], 'small')));
    if (m.item) { const slot = h('div', { class: 'card' }); log.append(slot); question(slot, m.item, { context: 'atlas', done: () => slot.remove() }); }
    box.scrollIntoView({ block: 'nearest' });
  };
  data.messages.forEach(add);
  if (!data.messages.length) add({ role: 'atlas', text: `${app.profile.title}, buradayım. Aşağıdaki düğmelerden birine dokunun ya da yazın.` });
  const input = h('input', { 'aria-label': 'ATLAS’a mesaj', placeholder: 'ATLAS’a yazın…' });
  const send = async (text) => {
    if (!text.trim()) return;
    input.value = '';
    add({ role: 'user', text });
    const reply = await api('chat', { text });
    if (reply.error) toast(reply.error + ' Ders asistanı moduyla yanıtladım.');
    if (reply.say) speak(reply.say, { rate: reply.slow ? 0.5 : undefined });
    add({ role: 'atlas', ...reply });
  };
  view.append(h('h1', null, 'ATLAS'),
    h('div', { class: 'feedback' + (data.ai.ready ? '' : ' warn') }, data.ai.ready
      ? `Yapay zekâ sohbeti açık (${data.ai.model}). Mesajlarınız ve öğrenme özetiniz sağlayıcıya gönderilir. Bu ay: ${data.ai.spent} $ / ${data.ai.budget} $${data.ai.warn ? ' — bütçenin %80’i aşıldı' : ''}`
      : `Ders asistanı modu (yapay zekâ sohbeti değil). ${phone ? 'Telefon sürümünde yapay zekâ sohbeti yok.' : data.ai.reason}`),
    h('div', { class: 'row' }, ['Anlamadım', 'Daha basit anlat', 'Örnek ver', 'Neden böyle?', 'Bana soru sor', 'Beni sınava al', 'Yanlışlarımı göster', 'Bugün öğrendiklerimi özetle', 'Bugün biraz yorgunum', 'Sadece konuşma çalışalım', 'Önceki derse dönelim'].map((c) => btn(c, () => send(c), 'small'))),
    log, h('form', { onsubmit: (e) => { e.preventDefault(); send(input.value); } }, h('div', { class: 'row' }, input, h('button', { class: 'btn primary', type: 'submit' }, 'Gönder'))));
}

// ---------------------------------------------------------------- ayarlar
async function settings(view) {
  const state = await api('state');
  const p = state.profile;
  app.profile = p;
  const save = async (changes) => { app.profile = await api('settings', changes); apply(); toast('Kaydedildi.'); };
  const select = (key, label, options) => {
    const el = h('select', { id: key, onchange: () => save({ [key]: typeof p[key] === 'number' ? Number(el.value) : el.value }) }, options.map(([v, t]) => h('option', { value: v }, t)));
    el.value = String(p[key]);
    return h('div', null, h('label', { for: key }, label), el);
  };
  const text = (key, label, type = 'text') => h('div', null, h('label', { for: key }, label), h('input', { id: key, type, value: String(p[key]), onchange: (e) => save({ [key]: type === 'number' ? Number(e.target.value) : e.target.value }) }));
  const check = (key, label) => h('label', null, h('input', { type: 'checkbox', checked: p[key], onchange: (e) => save({ [key]: e.target.checked }) }), ' ' + label);
  const file = h('input', { type: 'file', accept: '.json,application/json', id: 'restore', onchange: async () => {
    if (!file.files[0]) return;
    if (!confirm('Mevcut ilerlemeniz bu yedekle değiştirilecek (önce otomatik bir kopya alınır). Devam edilsin mi?')) { file.value = ''; return; }
    let payload;
    try { payload = JSON.parse(await file.files[0].text()); } catch { toast('Dosya okunamadı: geçerli bir JSON değil.'); return; }
    await api('import', payload);
    location.hash = '#/';
    location.reload();
  } });
  const confirmInput = h('input', { id: 'wipe', placeholder: 'SİL' });
  const deleteBackups = h('input', { type: 'checkbox' });
  view.append(h('h1', null, 'Ayarlar'),
    card('Profil', h('div', { class: 'grid' }, text('name', 'Ad'), text('title', 'Hitap'), text('goal', 'Hedefim'), text('newWordsPerDay', 'Günlük yeni kelime', 'number'),
      select('level', 'Mevcut seviye (kendi tahmininiz)', ['Pre-A1', 'A1', 'A2', 'B1', 'B2', 'C1'].map((x) => [x, x])), select('target', 'Hedef seviye', ['A1', 'A2', 'B1', 'B2', 'C1'].map((x) => [x, x])))),
    card('Görünüm ve ses', h('div', { class: 'grid' }, select('theme', 'Tema', [['dark', 'Koyu'], ['light', 'Açık']]), select('accent', 'Aksan', [['en-US', 'Amerikan'], ['en-GB', 'İngiliz']]), select('rate', 'Konuşma hızı', [[0.5, '0.50x'], [0.75, '0.75x'], [1, '1.00x'], [1.25, '1.25x']]), select('correction', 'Senaryoda düzeltme', [['instant', 'Anında'], ['end', 'Konuşma sonunda']])),
      check('showSay', 'Türkçe okunuşları göster'), check('reduceMotion', 'Hareketi azalt'), check('breakReminder', '25 dakikada bir mola hatırlat'),
      h('div', { class: 'row' }, btn('Sesi dene', () => speak('I am ready.'))),
      h('p', { class: 'small muted' }, `Bu tarayıcıda seslendirme: ${canSpeak ? 'var' : 'yok'} · konuşma tanıma: ${canRecognize ? 'var' : 'yok'}. Ses kayıtlarınız saklanmaz; sayfadan çıkınca silinir.`)),
    !phone && card('Yapay zekâ (isteğe bağlı, ücretli)', select('aiProvider', 'Sağlayıcı', [['off', 'Kapalı'], ['anthropic', 'Anthropic (Claude)'], ['openai', 'OpenAI veya uyumlu / yerel']]),
      text('aiBudget', 'Aylık bütçe sınırı ($)', 'number'),
      h('p', { class: 'small' }, state.ai.ready ? `Hazır: ${state.ai.model}` : state.ai.reason),
      h('p', { class: 'small muted' }, 'Anahtar tarayıcıya girilmez; proje klasöründeki .env dosyasına yazılır. Ayrıntı: AI_AYARLARI.md')),
    card('Verilerim', phone && h('p', { class: 'small' }, 'İlerlemeniz yalnızca bu telefonda. Haftada bir yedek alın; uygulamayı silerseniz veriler de silinir.'),
      h('div', { class: 'row' }, btn('Yedek al', async () => saveFile(`altay-yedek-${new Date().toISOString().slice(0, 10)}.json`, await api('export')), 'primary'),
        btn('Eğitim içeriğini indir (JSON)', async () => saveFile('altay-egitim-icerigi.json', await api('content-export')))),
      h('label', { for: 'restore' }, 'Yedekten geri yükle'), file,
      h('h3', null, 'Tüm verilerimi sil'), h('label', { for: 'wipe' }, 'Onaylamak için SİL yazın'), confirmInput,
      h('label', null, deleteBackups, ' Bilgisayardaki otomatik yedekleri de sil (geri alınamaz)'),
      h('div', { class: 'row' }, btn('Verilerimi sil', async () => { await api('wipe', { confirm: confirmInput.value, deleteBackups: deleteBackups.checked }); location.hash = '#/'; location.reload(); }, 'bad'))));
}

// ---------------------------------------------------------------- yönlendirme
const routes = {
  '': home, session: learn.session, lessons: learn.lessons, lesson: (v, id) => learn.lesson(v, Number(id)),
  words: (v) => learn.words(v, false), tech: (v) => learn.words(v, true), review: (v, which) => learn.review(v, { tech: which === 'tech' }),
  speaking: learn.speaking, scenario: learn.scenario, library: learn.library, listening: learn.listening, story: learn.story,
  exams, exam, progress, mistakes, atlas, settings,
};

function apply() {
  document.documentElement.dataset.theme = app.profile.theme;
  document.body.classList.toggle('still', app.profile.reduceMotion);
}

async function render() {
  stopSpeaking();
  const [, path = '', arg] = location.hash.split('/');
  const main = document.getElementById('main');
  const view = h('div');
  main.replaceChildren(view);
  document.body.classList.remove('menu-open');
  document.querySelectorAll('nav a').forEach((a) => a.toggleAttribute('aria-current', false));
  document.querySelectorAll(`nav a[data-path="${path}"]`).forEach((a) => a.setAttribute('aria-current', 'page'));
  try {
    await (routes[path] || home)(view, arg);
  } catch (error) {
    console.error(error);
    view.append(card('Bu ekran açılamadı', h('p', null, 'Sunucunun çalıştığından emin olup yeniden deneyin.'), btn('Yeniden dene', render, 'primary')));
  }
}

// Aktif süre: sekme görünür VE son 60 sn içinde etkileşim (ya da ses çalışıyor) ise sayılır.
let lastInput = Date.now();
let activeSeconds = 0;
['pointerdown', 'keydown', 'scroll'].forEach((e) => addEventListener(e, () => { lastInput = Date.now(); }, { passive: true }));
setInterval(async () => {
  if (document.visibilityState !== 'visible' || (!app.busy && Date.now() - lastInput > 60000)) return;
  try { await api('heartbeat', {}); } catch { return; }
  activeSeconds += 15;
  if (app.profile?.breakReminder && activeSeconds % 1500 === 0) toast('25 dakikadır çalışıyorsunuz. İsterseniz 5 dakika mola verin; ilerlemeniz kayıtlı.');
}, 15000);

async function boot() {
  document.getElementById('side').append(...NAV.map((n) => navLink(n)));
  document.getElementById('bottom').append(...[[NAV[0], 'Ana'], [NAV[1], 'Ders'], [NAV[3], 'Kelime'], [NAV[4], 'Konuş'], [NAV[9], 'ATLAS']].map(([n, s]) => navLink(n, s)));
  const menu = document.getElementById('menu');
  menu.addEventListener('click', () => {
    const narrow = matchMedia('(max-width: 820px)').matches;
    const on = document.body.classList.toggle(narrow ? 'menu-open' : 'collapsed');
    menu.setAttribute('aria-expanded', String(narrow ? on : !on));
  });
  const focus = document.getElementById('focus');
  focus.addEventListener('click', () => {
    const on = document.body.classList.toggle('focus');
    focus.setAttribute('aria-pressed', String(on));
    focus.textContent = on ? 'Odaktan çık' : 'Odak modu';
  });
  if (phone) {
    const main = document.getElementById('main');
    main.replaceChildren(card('Hazırlanıyor…', h('p', null, 'İlk açılış biraz sürebilir. İnternet yalnızca ilk kez gerekir.')));
    try {
      await startPhone();
    } catch (error) {
      main.replaceChildren(card('Açılamadı', h('p', null, 'İnternet bağlantısını kontrol edip yeniden deneyin.'), h('p', { class: 'small muted' }, String(error.message)), btn('Yeniden dene', () => location.reload(), 'primary')));
      return;
    }
    navigator.storage?.persist?.();
  }
  app.profile = (await api('state')).profile;
  apply();
  addEventListener('hashchange', render);
  await render();
  navigator.serviceWorker?.register('sw.js').catch(() => {});
}
boot();
