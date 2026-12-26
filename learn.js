// Ders, kelime kartı, günlük oturum, konuşma ve kütüphane ekranları.
import { h, put, btn, link, card, bar, api, toast, app, speak, listenButtons, recorder, waveform, stopSpeaking } from './core.js';
import { run, question } from './player.js';

// ---------------------------------------------------------------- dersler
export async function lessons(view) {
  const list = await api('lessons');
  view.append(h('h1', null, 'Dersler'),
    h('p', { class: 'muted' }, 'Bir sonraki ders, öncekinin mini sınavından en az %75 alınca açılır.'),
    h('div', { class: 'grid' }, list.map((l) => h('section', { class: 'card' },
      h('p', { class: 'small muted' }, `${l.id}. gün · ${l.level}`), h('h2', null, l.title),
      l.passed ? h('span', { class: 'chip ok' }, `Geçildi %${l.score}`) : l.score != null ? h('span', { class: 'chip warn' }, `Tekrar gerekli %${l.score}`) : !l.unlocked && h('span', { class: 'chip' }, 'Kilitli'),
      h('div', { class: 'row' }, l.unlocked ? link(l.passed ? 'Tekrar et' : l.step ? 'Devam et' : 'Başla', `#/lesson/${l.id}`, l.passed ? '' : 'primary')
        : link('Yine de aç', `#/lesson/${l.id}`, 'ghost small'))))));
}

function exampleCard(ex, lesson) {
  const extra = h('div', { hidden: true },
    h('p', null, h('b', null, 'Kelime analizi: '), ex.en.replace(/[.?!,]/g, '').split(' ').map((w) => {
      const found = lesson.breakdown.find((b) => b[0].toLowerCase() === w.toLowerCase());
      return found ? `${w} = ${found[1]}` : w;
    }).join(' · ')),
    h('p', null, h('b', null, 'Neden böyle? '), lesson.explain[lesson.explain.length - 1]),
    lesson.contrast && h('p', { class: 'muted' }, lesson.contrast));
  const similar = h('p', { hidden: true, class: 'muted' }, 'Benzer: ' + lesson.real.map((r) => `${r.en} (${r.tr})`).join(' · '));
  return h('div', { class: 'card' },
    h('p', { class: 'big' }, ex.en),
    app.profile.showSay && h('p', { class: 'say' }, ex.say),
    h('p', null, ex.tr),
    listenButtons(ex.en, { words: true }),
    recorder(),
    h('div', { class: 'row' },
      btn('Kelime analizi / Neden böyle?', () => { extra.hidden = !extra.hidden; }, 'small'),
      btn('Benzer örnekler', () => { similar.hidden = !similar.hidden; }, 'small')),
    extra, similar);
}

export async function lesson(view, id, { onDone } = {}) {
  const data = await api('lesson/' + id);
  const items = await api(`queue?kind=listen&lesson=${id}`);
  const body = h('div');
  const head = h('div');
  view.append(head, body);
  let step = data.state.passed ? 0 : Math.min(data.state.step, 6);

  const steps = [
    ['Ne öğreneceğiz?', () => card(null, h('p', { class: 'big' }, data.goal), h('h3', null, 'Neden öğreniyoruz?'), h('p', null, data.why),
      h('h3', null, 'Nerede kullanacağız?'), h('p', null, data.where))],
    ['Konu anlatımı', () => card(null, data.explain.map((p) => h('p', null, p)),
      h('h3', null, 'İngilizce yapı'), h('p', { class: 'big' }, data.rule),
      data.breakdown?.length && [h('h3', null, 'Kelime kelime'), h('table', null, data.breakdown.map(([en, tr]) => h('tr', null, h('td', null, h('b', null, en)), h('td', null, tr))))],
      data.contrast && [h('h3', null, 'Türkçeden farkı'), h('p', null, data.contrast)],
      data.words.length && [h('h3', null, 'Bu dersin kelimeleri'), h('p', null, data.words.map((w) => `${w.word} (${w.tr})`).join(' · '))])],
    ['Telaffuz ve örnekler', () => h('div', null, data.pron && card('Telaffuz', h('p', null, data.pron), h('p', { class: 'small muted' }, 'Türkçe okunuşlar yaklaşıktır; asıl kaynak duyduğunuz sestir.')),
      data.examples.map((e) => exampleCard(e, data)))],
    ['Gerçek hayat ve sık hatalar', () => h('div', null,
      data.real.length && card('Gerçek hayattan', h('ul', { class: 'list' }, data.real.map((r) => h('li', null, h('b', null, r.en), app.profile.showSay && h('div', { class: 'say' }, r.say), h('div', null, r.tr), listenButtons(r.en))))),
      data.mistakes.length && card('Sık yapılan hatalar', h('ul', { class: 'list' }, data.mistakes.map((m) => h('li', null, h('div', null, '✗ ', h('s', null, m.wrong)), h('div', null, '✓ ', h('b', null, m.right)), h('div', { class: 'muted' }, m.why))))))],
    ['Sesli uygulama', (next) => activity(items.filter((i) => i.type !== 'choice'), next)],
    ['Yazılı uygulama', () => writingBox(data.write || 'Bu derste öğrendiğiniz yapıyla üç cümle yazın.', id)],
    ['Mini sınav', () => quiz()],
  ];

  function activity(list, next) {
    const slot = h('div', { class: 'card' });
    run(slot, list, { context: 'practice', onFinish: (r) => { slot.replaceChildren(h('p', null, `${r.correct}/${r.total} doğru.`), btn('Sonraki bölüm', next, 'primary')); } });
    return slot;
  }

  function quiz() {
    const slot = h('div', { class: 'card' }, h('p', null, 'Bakmadan hatırlama zamanı. Geçmek için en az %75 gerekir.'));
    slot.append(btn('Sınava başla', async () => {
      const code = app.run();
      const questions = await api(`queue?kind=quiz&lesson=${id}&run=${code}`);
      run(slot, questions, { context: `lesson:${id}:${code}`, onFinish: async () => {
        try {
          const result = await api('lesson/complete', { id, run: code });
          summary(slot, result);
        } catch { slot.append(btn('Sınavı yeniden başlat', () => go(6), 'primary')); }
      } });
    }, 'primary'));
    return slot;
  }

  function summary(slot, result) {
    put(slot,
      result.passed && h('div', { class: 'done-mark' }, '✓'),
      h('h2', null, result.passed ? `Ders tamamlandı: %${result.score}` : `%${result.score}: bu konuyu biraz daha çalışalım`),
      h('p', null, `${result.total} sorudan ${result.correct} doğru.`),
      result.wrong.length && h('ul', { class: 'list' }, result.wrong.map((w) => h('li', null, w.prompt, ' → ', h('b', null, w.answer)))),
      h('p', null, h('b', null, 'Ders özeti: '), data.rule),
      h('p', null, h('b', null, 'Sonraki tekrar: '), result.nextReview),
      h('div', { class: 'row' },
        onDone ? btn('Oturuma devam et', onDone, 'primary') : result.passed ? link('Dersler', '#/lessons', 'primary') : null,
        !result.passed && btn('Anlatımı tekrar oku', () => go(1)),
        btn('Sınavı yinele', () => go(6))));
  }

  function go(n) {
    step = n;
    stopSpeaking();
    const [title, render] = steps[step];
    head.replaceChildren(h('p', { class: 'small muted' }, `${data.id}. ders · ${data.level} · ${step + 1}/${steps.length}`), h('h1', null, data.title), bar(((step + 1) / steps.length) * 100), h('h2', null, title));
    put(body, render(() => go(step + 1)), h('div', { class: 'row between' },
      btn('← Geri', () => go(step - 1), 'ghost', { disabled: step === 0 }),
      step < steps.length - 1 && btn('İleri →', () => go(step + 1), 'primary')));
    api('lesson/step', { id, step });
    window.scrollTo(0, 0);
  }
  go(step);
}

export function writingBox(task, lessonId, onSaved) {
  const area = h('textarea', { 'aria-label': 'Yazınız', placeholder: 'İngilizce yazın…' });
  const out = h('div', { 'aria-live': 'polite' });
  return card(null, h('p', null, task), area, h('div', { class: 'row' }, btn('Denetle ve kaydet', async () => {
    const f = await api('writing', { text: area.value, lesson: lessonId });
    out.replaceChildren(h('div', { class: 'feedback' + (f.issues.length ? ' warn' : '') },
      h('p', null, `${f.sentences} cümle, ${f.words} kelime kaydedildi.`),
      f.issues.length ? h('ul', null, f.issues.map((i) => h('li', null, h('b', null, i.text), ': ', i.message))) : h('p', null, 'Bilinen hata kalıplarından biri bulunmadı.'),
      h('p', { class: 'small muted' }, f.note)));
    onSaved?.();
  }, 'primary')), out);
}

// ---------------------------------------------------------------- kelime kartları
export async function review(view, { tech = false, onDone } = {}) {
  const queue = await api('cards' + (tech ? '?tech=1' : ''));
  const slot = h('div');
  view.append(slot);
  let index = 0;
  const show = () => {
    if (index >= queue.length) {
      slot.replaceChildren(card(null, h('div', { class: 'done-mark' }, '✓'),
        h('p', null, queue.length ? `${queue.length} kartı çalıştınız.` : 'Şu an tekrar bekleyen ya da bugünlük yeni kart yok.'),
        onDone ? btn('Oturuma devam et', onDone, 'primary') : link('Kelime bankası', '#/words', 'primary')));
      return;
    }
    const c = queue[index];
    const reverse = c.reps > 0 && c.reps % 2 === 1; // aktif hatırlama: Türkçeden İngilizceye
    const started = Date.now();
    const back = h('div', { hidden: true });
    const face = h('div', { class: 'flash' },
      h('p', { class: 'big' }, reverse ? c.tr : c.word),
      h('p', { class: 'muted small' }, reverse ? 'İngilizcesini sesli söyleyin, sonra çevirin.' : 'Anlamını hatırlayın, sonra çevirin.'),
      !reverse && listenButtons(c.word));
    const flip = btn('Kartı çevir', () => {
      back.hidden = false;
      flip.hidden = true;
      speak(c.word);
    }, 'primary');
    back.append(...wordDetails(c), h('p', null, h('b', null, 'Ne kadar kolay hatırladınız?')), h('div', { class: 'row' },
      [['Hatırlamadım', 1, 'bad'], ['Zorlandım', 2, 'warn'], ['Bildim', 3, 'ok'], ['Çok kolaydı', 4, '']].map(([label, rating, cls]) =>
        btn(label, async () => {
          await api('card/review', { word: c.word.toLowerCase(), rating, ms: Date.now() - started });
          if (rating === 1) queue.push({ ...c, reps: 0 });
          index += 1;
          show();
        }, cls))));
    slot.replaceChildren(bar((index / queue.length) * 100), h('p', { class: 'small muted' }, `Kart ${index + 1}/${queue.length} · ${c.status} · ${c.why}`),
      card(null, face, flip, back));
  };
  show();
}

function wordDetails(c) {
  const note = h('textarea', { 'aria-label': 'Notum', value: c.note || '' });
  const sentence = h('input', { 'aria-label': 'Kendi cümlem', value: c.own_sentence || '' });
  const out = h('p', { class: 'small', 'aria-live': 'polite' });
  return [
    h('p', { class: 'big' }, c.picture ? c.picture + ' ' : '', c.word),
    h('p', null, app.profile.showSay && h('span', { class: 'say' }, c.say + '  '), h('span', { class: 'muted' }, `/${c.ipa}/ · ${c.pos} · ${c.level}`)),
    h('p', null, h('b', null, c.tr)),
    h('p', null, c.example, app.profile.showSay && h('span', { class: 'say' }, ' — ' + c.exampleSay), h('br'), h('span', { class: 'muted' }, c.exampleTr)),
    h('div', { class: 'row' },
      btn('▶ Amerikan', () => speak(c.word, { accent: 'en-US' }), 'small'), btn('▶ İngiliz', () => speak(c.word, { accent: 'en-GB' }), 'small'),
      btn('🐢 Yavaş', () => speak(c.word, { rate: 0.5 }), 'small'), btn('▶ Cümle', () => speak(c.example), 'small')),
    recorder(),
    h('details', null, h('summary', null, 'Kendi cümlem ve notum'),
      h('label', null, 'Bu kelimeyle kendi cümleniz'), sentence, h('label', null, 'Not / hafıza ipucu'), note,
      h('div', { class: 'row' }, btn('Kaydet', async () => {
        const r = await api('card/note', { word: c.word.toLowerCase(), note: note.value, sentence: sentence.value });
        Object.assign(c, { note: note.value, own_sentence: sentence.value });
        out.textContent = r.check.issues.length ? 'Kaydedildi. Dikkat: ' + r.check.issues.map((i) => i.message).join(' ') : 'Kaydedildi.';
      }, 'small')), out),
  ];
}

export async function words(view, tech) {
  const list = await api('words' + (tech ? '?tech=1' : ''));
  const rows = h('ul', { class: 'list' });
  const detail = h('div');
  const search = h('input', { type: 'search', placeholder: 'İngilizce ya da Türkçe ara…', 'aria-label': 'Kelime ara', oninput: () => fill() });
  const filter = h('select', { 'aria-label': 'Duruma göre süz', onchange: () => fill() },
    ['Tümü', 'Yeni', 'Öğreniliyor', 'Zorlanıyorum', 'Tekrar gerekli', 'Öğrenildi', 'Kalıcı öğrenildi'].map((s) => h('option', null, s)));
  function fill() {
    const q = search.value.toLocaleLowerCase('tr');
    const shown = list.filter((w) => (filter.value === 'Tümü' || w.status === filter.value) && (w.word.toLowerCase().includes(search.value.toLowerCase()) || w.tr.toLocaleLowerCase('tr').includes(q)));
    rows.replaceChildren(...shown.slice(0, 80).map((w) => h('li', null, h('div', { class: 'row between' },
      btn(`${w.word} — ${w.tr}`, () => { detail.replaceChildren(card(null, wordDetails(w))); detail.scrollIntoView(); }, 'ghost small'),
      h('span', { class: 'chip' }, w.status)))), h('li', { class: 'muted small' }, `${shown.length} sonuç${shown.length > 80 ? ' (ilk 80 gösteriliyor; arayarak daraltın)' : ''}`));
  }
  put(view, h('h1', null, tech ? 'Teknoloji İngilizcesi' : 'Kelime bankası'),
    h('div', { class: 'row' }, link('Kart çalış', tech ? '#/review/tech' : '#/review', 'primary'), link(tech ? 'Temel kelimeler' : 'Teknoloji terimleri', tech ? '#/words' : '#/tech')),
    tech && card('Örnek teknik cümle', h('p', { class: 'big' }, 'An error occurred while installing the package.'),
      h('p', { class: 'say' }, 'En erır ıkörd vayl instoling dı pekıc'),
      h('p', null, 'Paket kurulurken bir hata oluştu.'),
      h('p', null, 'an error = bir hata · occurred = oluştu (occur fiilinin geçmiş hâli) · while installing = kurarken · the package = (o) paket'),
      h('p', { class: 'muted' }, 'Yapı: özne + geçmiş zaman fiili + while + fiil-ing. Terminalde ve kurulum ekranlarında görürsünüz.'),
      h('p', { class: 'muted' }, 'Benzer: An error occurred while saving the file. · A warning appeared while updating the app.'),
      listenButtons('An error occurred while installing the package.', { words: true })),
    card(null, h('div', { class: 'grid' }, search, filter), rows), detail);
  fill();
}

// ---------------------------------------------------------------- günlük oturum
export async function session(view, mode) {
  if (mode) await api('settings', { mode });
  const state = await api('state');
  app.profile = state.profile;
  const { blocks, reason } = state.plan;
  const block = blocks.find((b) => !b.done);
  put(view, h('h1', null, 'Bugünkü dersim'),
    h('div', { class: 'row' }, [['full', '60 dk'], ['30', '30 dk'], ['15', '15 dk'], ['10', '10 dk'], ['5', '5 dk'], ['tired', 'Yorgunum'], ['listening', 'Sadece dinleme'], ['repeat', 'Sadece tekrar']]
      .map(([m, label]) => btn(label, async () => { await api('settings', { mode: m }); location.hash = '#/session/' + m; if (mode === m) location.reload(); }, 'small', { 'aria-pressed': String(state.plan.mode === m) }))),
    reason && h('div', { class: 'feedback warn' }, reason),
    card(null, h('ol', null, blocks.map((b) => h('li', null, b.done ? '✓ ' : b === block ? '▶ ' : '', `${b.title} · ${b.minutes} dk`)))));
  const slot = h('div');
  view.append(slot);
  if (!block) {
    slot.append(card(null, h('div', { class: 'done-mark' }, '✓'), h('h2', null, `Bugünkü plan tamam, ${app.profile.title}.`),
      h('p', null, 'Yarın ilk iş bugün öğrendiklerinizi hatırlayacağız.'), link('Gelişimimi gör', '#/progress', 'primary')));
    return;
  }
  const finish = async () => {
    await api('plan/done', { block: block.id });
    stopSpeaking();
    view.replaceChildren();
    await session(view);
    window.scrollTo(0, 0);
  };
  const timer = h('p', { class: 'small muted' }, `Bu bölüm için hedef: ${block.minutes} dakika. İlerlemeniz her cevapta kaydedilir.`);
  slot.append(h('h2', null, block.title), timer);
  const body = h('div');
  slot.append(body, h('div', { class: 'row' }, btn('Bu bölümü bitir →', finish, 'ghost')));
  const lessonId = state.lesson.id;
  const studied = state.studyLesson; // pekiştirme, en son çalışılan derse göre yapılır
  const practise = async (path, context, empty) => {
    const items = await api(path);
    const box = h('div', { class: 'card' });
    body.append(box);
    if (!items.length) { box.append(h('p', null, empty), btn('Devam', finish, 'primary')); return; }
    run(box, items, { context, onFinish: (r) => box.replaceChildren(h('p', null, `Bölüm bitti: ${r.correct}/${r.total} doğru.`), btn('Sonraki bölüm', finish, 'primary')) });
  };
  if (block.id === 'review') await practise('queue?kind=review&limit=' + Math.max(5, block.minutes * 2), 'review', 'Henüz hatırlanacak bir şey yok; ilk dersinizden sonra burası dolacak.');
  else if (block.id === 'lesson') await lesson(body, lessonId, { onDone: finish });
  else if (block.id === 'vocab') await review(body, { onDone: finish });
  else if (block.id === 'listen') await practise('queue?kind=listen&lesson=' + studied, 'listen', 'Dinleme sorusu yok.');
  else if (block.id === 'talk') await practise('queue?kind=talk&lesson=' + studied, 'talk', 'Bu derste konuşma sorusu yok. Senaryolar bölümünü kullanabilirsiniz.');
  else if (block.id === 'write') {
    const data = await api('lesson/' + studied);
    body.append(writingBox(data.write || 'Bugün öğrendiklerinizle üç cümle yazın.', studied, finish));
  } else await practise('queue?kind=eval', 'eval', 'Bugün henüz cevaplanmış soru yok.');
}

// ---------------------------------------------------------------- konuşma
export async function speaking(view) {
  const lib = await api('library');
  view.append(h('h1', null, 'Konuşma senaryoları'),
    h('p', { class: 'muted' }, 'Bunlar önceden hazırlanmış diyaloglardır. Cevabınız beklenen kalıplarla karşılaştırılır; serbest yapay zekâ sohbeti için ATLAS bölümüne API anahtarı bağlayın.'),
    h('div', { class: 'grid' }, lib.scenarios.map((s) => h('a', { class: 'card linkcard', href: '#/scenario/' + s.id },
      h('h2', null, s.title), h('p', { class: 'small muted' }, `Siz: ${s.userRole} · ATLAS: ${s.aiRole}`), h('p', null, s.goal)))));
}

export async function scenario(view, id) {
  const s = await api('scenario/' + id);
  const log = h('div');
  const slot = h('div', { class: 'card' });
  const atEnd = () => app.profile.correction === 'end';
  view.append(h('h1', null, s.title), h('p', { class: 'muted' }, `${s.goal}. Siz: ${s.userRole}, ATLAS: ${s.aiRole}.`));
  const level = h('select', { 'aria-label': 'Zorluk' }, ['Kolay', 'Normal', 'Zor'].map((x) => h('option', null, x)));
  level.value = 'Normal';
  const correction = h('select', { 'aria-label': 'Düzeltme zamanı', onchange: async () => { app.profile = await api('settings', { correction: correction.value }); } },
    h('option', { value: 'instant' }, 'Hataları anında düzelt'), h('option', { value: 'end' }, 'Konuşma sonunda düzelt'));
  correction.value = app.profile.correction;
  const setup = card(null, h('h3', null, 'Kullanacağınız kalıplar'),
    h('ul', null, s.turns.filter((t) => t.who === 'user').map((t) => h('li', null, t.example))),
    h('div', { class: 'grid' }, level, correction), btn('Konuşmaya başla', () => { setup.remove(); view.append(log, slot); step(); }, 'primary'));
  view.append(setup);
  let index = 0;
  const report = [];
  function step() {
    const turn = s.turns[index];
    if (!turn) {
      slot.replaceChildren(h('h2', null, 'Konuşma değerlendirmesi'),
        h('p', null, `${report.length} cevabın ${report.filter((r) => r.correct).length} tanesi beklenen kalıba uydu.`),
        h('ul', { class: 'list' }, report.map((r) => h('li', null, h('div', null, `Siz: ${r.answer}`), !r.correct && h('div', null, 'Örnek cevap: ', h('b', null, r.expected)), !r.correct && h('div', { class: 'muted small' }, r.explanation)))),
        h('p', { class: 'small muted' }, 'Listede olmayan bir cevap da doğal İngilizce olabilir.'),
        link('Başka senaryo', '#/speaking', 'primary'));
      return;
    }
    index += 1;
    if (turn.who === 'atlas') {
      const tr = h('div', { class: 'small', hidden: level.value !== 'Kolay' }, turn.tr);
      const text = h('div', { hidden: level.value === 'Zor' }, h('b', null, turn.en), app.profile.showSay && level.value === 'Kolay' && h('div', { class: 'say' }, turn.say));
      log.append(h('div', { class: 'msg' }, text, tr, h('div', { class: 'row' },
        btn('▶', () => speak(turn.en), 'small', { 'aria-label': 'Dinle' }),
        btn('Metni göster', () => { text.hidden = false; }, 'ghost small'), btn('Türkçesi', () => { tr.hidden = !tr.hidden; }, 'ghost small'))));
      speak(turn.en);
      step();
      return;
    }
    const item = { id: turn.item, type: 'dialogue', topicName: 'Sıra sizde', prompt: turn.hint, skill: 'konuşma' };
    question(slot, item, { context: 'scenario:' + s.id, delayFeedback: atEnd(), done: (r) => {
      if (r) { report.push({ ...r, answer: r.answer ?? r.expected }); log.append(h('div', { class: 'msg user' }, r.answer ?? r.expected)); }
      step();
    } });
    const hint = h('p', { class: 'muted', hidden: level.value !== 'Kolay' }, 'Örnek: ' + turn.example);
    slot.append(btn('İpucu', () => { hint.hidden = false; }, 'ghost small'), hint);
  }
}

// ---------------------------------------------------------------- dinleme ve okuma
export async function library(view) {
  const lib = await api('library');
  view.append(h('h1', null, 'Dinleme ve okuma'),
    card('Dinleme metinleri', h('div', { class: 'row' }, lib.listening.map((l) => link(`${l.id}. ${l.title}`, '#/listening/' + l.id, 'small')))),
    card('Kısa hikâyeler', h('div', { class: 'row' }, lib.stories.map((s) => link(s.title, '#/story/' + s.id, 'small')))),
    card('Zor sesler', h('ul', { class: 'list' }, SOUNDS.map(([name, how, words]) => h('li', null, h('b', null, name), h('p', null, how), h('p', { class: 'muted' }, words),
      listenButtons(words.replace(/[–·]/g, ',')), recorder())))));
}

const SOUNDS = [
  ['TH (θ / ð)', 'Dil ucunu üst ve alt dişlerin arasına hafifçe koyup hava üfleyin. think sesi ötümsüz, this ötümlüdür.', 'think · three · this · mother'],
  ['W ve V', 'W: dudakları “u” gibi yuvarlayın, dişler değmez. V: üst dişler alt dudağa değer.', 'wine · vine · west · vest'],
  ['R', 'Dil ucu damağa değmeden hafifçe geri kıvrılır; Türkçedeki gibi titretilmez.', 'red · car · work · friend'],
  ['Kısa ve uzun i', 'ship sesinde ağız gevşek ve kısa; sheep sesinde dudaklar yana gerilir, ses uzar.', 'ship · sheep · live · leave'],
  ['Schwa (ə)', 'Vurgusuz hecelerdeki gevşek, kısa “ı” benzeri ses. İngilizcede en sık duyulan ünlüdür.', 'about · teacher · banana · support'],
  ['Sondaki sessizler', 'Kelime sonundaki sesi yutmayın ve sertleştirmeyin: bad sonunda d ötümlü kalır.', 'bad · bat · dog · dock'],
  ['Kelime vurgusu', 'Her çok heceli kelimede bir hece daha güçlüdür; yanlış vurgu anlaşılmayı zorlaştırır.', 'hotel · computer · engineer · develop'],
  ['Bağlantılı konuşma', 'Sessizle biten kelime, ünlüyle başlayana bağlanır.', 'wake up · get up · an apple · turn off'],
  ['Ses düşmesi', 'Hızlı konuşmada t ve d gibi sesler zayıflar ya da düşer.', 'next day · last night · I don’t know'],
];

export async function listening(view, id) {
  const data = await api('listening/' + id);
  let hidden = true;
  const lines = h('ul', { class: 'list' });
  const fill = () => lines.replaceChildren(...data.lines.map((l, i) => h('li', null,
    h('div', null, hidden ? h('span', { class: 'muted' }, `${i + 1}. cümle (metin gizli)`) : [h('b', null, l.en), app.profile.showSay && h('div', { class: 'say' }, l.say), h('div', { class: 'muted' }, l.tr)]),
    listenButtons(l.en, { words: true }), recorder())));
  const wave = waveform();
  const slot = h('div', { class: 'card' });
  view.append(h('h1', null, data.title), h('p', { class: 'muted' }, 'Önce metne bakmadan dinleyin, soruyu cevaplayın, sonra metni açıp tekrar edin.'),
    h('div', { class: 'row' }, btn('▶ Tamamını dinle', () => speak(data.lines.map((l) => l.en).join(' '), { wave }), 'primary'), btn('Durdur', stopSpeaking),
      [0.5, 0.75, 1, 1.25].map((r) => btn(r + 'x', () => speak(data.lines.map((l) => l.en).join(' '), { rate: r, wave }), 'small')), wave),
    slot, card(null, btn('Metni göster / gizle', () => { hidden = !hidden; fill(); }), lines));
  fill();
  question(slot, data.item, { context: 'listening', done: () => slot.replaceChildren(h('p', null, 'Soru tamamlandı. Şimdi metni açıp cümle cümle tekrar edin.')) });
  stopSpeaking();
}

export async function story(view, id) {
  const s = await api('story/' + id);
  const tr = h('p', { class: 'muted', hidden: true }, s.tr);
  const slot = h('div', { class: 'card' });
  view.append(h('h1', null, s.title), card(null, h('p', { class: 'big' }, s.en), listenButtons(s.en),
    h('div', { class: 'row' }, btn('Türkçesini göster', () => { tr.hidden = !tr.hidden; })), tr), slot);
  question(slot, s.item, { context: 'story', done: () => slot.replaceChildren(h('p', null, 'Tamamlandı.'), link('Diğer metinler', '#/library', 'primary')) });
  slot.querySelector('input')?.blur();
  window.scrollTo(0, 0);
}
