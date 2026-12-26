// Alıştırma oynatıcı: tek ekranda tek soru, kademeli ipucu, "neden yanlış?".
import { h, put, btn, api, bar, speak, canSpeak, canRecognize, recognize, listenButtons, recorder, waveform, app } from './core.js';

const LABEL = {
  choice: 'Doğru seçeneği işaretleyin', gap: 'Boşluğu doldurun', fix: 'Hatayı düzeltip cümleyi yazın',
  tr2en: 'İngilizcesini yazın', order: 'Kelimeleri sıraya dizin', dictation: 'Dinleyin ve yazın',
  speak: 'İngilizcesini sesli söyleyin', dialogue: 'Karşınızdakine İngilizce cevap verin',
};

function hintText(expected) {
  return expected.split(' ').map((w) => w[0] + '·'.repeat(Math.max(0, w.length - 1))).join(' ');
}

// Sorunun cevap alanını kurar. submit(cevap, {typed}) çağırır.
function answerArea(item, submit) {
  if (item.type === 'choice') {
    return h('div', { class: 'options' }, item.options.map((o) => btn(o, () => submit(o))));
  }
  if (item.type === 'order') {
    const chosen = h('div', { class: 'tokens', 'aria-label': 'Kurduğunuz cümle' });
    const pool = h('div', { class: 'row' });
    const move = (word) => {
      const b = btn(word, () => { (b.parentNode === pool ? chosen : pool).append(b); }, 'small');
      return b;
    };
    pool.append(...item.tokens.map(move));
    return h('div', null, chosen, pool, h('div', { class: 'row' },
      btn('Kontrol et', () => submit([...chosen.children].map((c) => c.textContent).join(' ')), 'primary')));
  }
  const input = h('input', { type: 'text', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': 'Cevabınız', placeholder: 'Cevabınız (İngilizce)' });
  const spoken = item.type === 'speak' || item.type === 'dialogue';
  const form = h('form', { onsubmit: (e) => { e.preventDefault(); if (input.value.trim()) submit(input.value, { typed: true }); } },
    h('div', { class: 'row' }, input, h('button', { class: 'btn primary', type: 'submit' }, 'Kontrol et')));
  if (!spoken) return form;
  const wave = waveform();
  let rec = null;
  const mic = btn('🎤 Bas ve konuş', () => {
    if (rec) { rec.stop(); return; }
    wave.classList.add('on');
    mic.textContent = '■ Bitir';
    try {
      rec = recognize((text) => submit(text, { typed: false }),
        () => { rec = null; wave.classList.remove('on'); mic.textContent = '🎤 Bas ve konuş'; });
    } catch { wave.classList.remove('on'); }
  }, 'primary', { disabled: !canRecognize });
  return h('div', null,
    h('div', { class: 'row' }, mic, wave),
    h('p', { class: 'small muted' }, canRecognize
      ? 'Tarayıcı sesinizi metne çevirir (Apple/Google sunucusuna gidebilir). Bu bir telaffuz puanı değildir.'
      : 'Bu tarayıcıda konuşma tanıma yok. Sesli söyleyin, sonra yazın.'),
    recorder(), form);
}

/** Tek soruyu kutuya çizer; cevaplanınca done({correct}) çağrılır. */
export function question(box, item, { context = '', done, exam = false, delayFeedback = false }) {
  let tries = 0;
  const started = Date.now();
  const feedback = h('div', { 'aria-live': 'polite' });
  const area = h('div');
  const prompt = item.type === 'dictation' ? 'Dinleyin ve duyduğunuzu yazın.' : item.prompt;

  async function submit(answer, extra = {}) {
    if (exam) { done({ answer }); return; }
    const result = await api('attempt', { id: item.id, answer, hint: tries > 0, ms: Date.now() - started, context, ...extra });
    tries += 1;
    feedback.replaceChildren();
    if (delayFeedback) { done({ ...result, answer, immediate: true }); return; }
    const typedItem = !['choice'].includes(item.type);
    if (!result.correct && tries === 1 && typedItem) {
      // Önce ipucu: öğrenciye düşünme fırsatı.
      feedback.append(h('div', { class: 'feedback warn' },
        h('p', null, h('b', null, 'Henüz değil. '), result.explanation),
        extra.typed === false && h('p', { class: 'small' }, `Duyulan: “${answer}”`),
        h('p', { class: 'muted' }, 'İpucu: ' + hintText(result.expected)),
        h('div', { class: 'row' },
          btn('Tekrar deneyeceğim', () => { feedback.replaceChildren(); area.querySelector('input')?.focus(); }, 'primary'),
          btn('Cevabı göster', () => show(result, answer, extra)))));
      return;
    }
    show(result, answer, extra);
  }

  function show(result, answer, extra) {
    area.querySelectorAll('button,input').forEach((e) => { e.disabled = true; });
    const why = h('div', { hidden: true },
      h('p', null, result.explanation || ''),
      result.rule && h('p', { class: 'small' }, 'Kural: ' + result.rule),
      result.drills?.length && h('div', null, h('p', null, h('b', null, 'Aynı kuralı üç yeni soruda deneyin:')),
        btn('Alıştırmaya başla', (e) => {
          e.target.disabled = true;
          const slot = h('div', { class: 'card' });
          why.append(slot);
          run(slot, result.drills, { context: 'drill', onFinish: (r) => slot.replaceChildren(h('p', null, `Pekiştirme: ${r.correct}/${r.total} doğru.`)) });
        }, 'small')));
    const spokenNote = extra.typed === false && (result.missing?.length || result.extra?.length)
      ? h('p', { class: 'small' }, `Eksik kelime: ${result.missing.join(', ') || '—'} · Fazla kelime: ${result.extra.join(', ') || '—'}`) : null;
    const next = btn('Devam →', () => done({ ...result, answer }), 'primary');
    feedback.replaceChildren(h('div', { class: 'feedback' + (result.correct ? '' : ' bad') },
      h('p', null, h('b', null, result.correct ? 'Doğru.' : 'Yanlış.'), result.category ? ` (${result.category})` : ''),
      extra.typed === false && h('p', { class: 'small' }, `Duyulan: “${answer}”`),
      h('p', null, result.correct ? 'Cevap: ' : 'Doğrusu: ', h('b', null, result.expected)),
      app.profile?.showSay && result.say && h('p', { class: 'say' }, result.say),
      spokenNote,
      /[a-z]/i.test(result.expected) && item.type !== 'choice' && listenButtons(result.expected),
      h('div', { class: 'row' }, !result.correct && btn('Neden yanlış yaptım?', () => { why.hidden = !why.hidden; }), next),
      why));
    next.focus();
  }

  area.append(answerArea(item, submit));
  const audio = item.audio && item.type !== 'speak';
  put(box,
    h('p', { class: 'muted small' }, `${item.instruction || LABEL[item.type] || ''} · ${item.topicName}`),
    h('p', { class: 'big' }, prompt),
    item.type === 'speak' && h('div', null, listenButtons(item.audio), h('p', { class: 'small muted' }, 'Takılırsanız önce dinleyip taklit edin (shadowing).')),
    audio && (canSpeak ? listenButtons(item.audio, { words: item.type === 'dictation' })
      : h('p', { class: 'muted' }, 'Ses desteklenmiyor. Metin: ' + item.audio)),
    item.hint && h('p', { class: 'small muted' }, 'Görev: ' + item.hint),
    area,
    !exam && h('div', { class: 'row' }, btn('Atla', () => done(null), 'ghost small')),
    feedback);
  if (audio && canSpeak) speak(item.audio);
  area.querySelector('input')?.focus();
}

/** Soruları sırayla sorar. onFinish({correct,total,answers}) */
export function run(box, items, options) {
  if (!items.length) { options.onFinish({ correct: 0, total: 0, answers: [] }); return; }
  let index = 0;
  let correct = 0;
  let total = 0;
  const answers = [];
  const slot = h('div');
  const progress = h('div');
  box.replaceChildren(progress, slot);
  const next = () => {
    if (index >= items.length) { options.onFinish({ correct, total, answers }); return; }
    const item = items[index];
    progress.replaceChildren(bar((index / items.length) * 100), h('p', { class: 'small muted' }, `Soru ${index + 1} / ${items.length}`));
    question(slot, item, { ...options, done: (result) => {
      index += 1;
      if (options.exam) answers.push({ id: item.id, answer: result.answer });
      else if (result) { total += 1; correct += result.correct ? 1 : 0; }
      next();
    } });
    if (options.exam) slot.append(h('div', { class: 'row' }, btn('Boş bırak →', () => { index += 1; answers.push({ id: item.id, answer: '' }); next(); }, 'ghost small')));
  };
  next();
}
