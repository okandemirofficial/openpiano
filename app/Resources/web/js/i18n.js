// Arayüz metinleri (en / tr). Dili Swift belirler: PT.app.setLanguage(lang) -> PT.i18n.setLang.
// Swift çağrısı gelene kadar tarayıcı dili kullanılır. Yer tutucular: {ad}.
// HTML'de sabit metinler data-i18n="anahtar" ile işaretlenir; dil değişince apply() yeniden yazar.
window.PT = window.PT || {};
PT.i18n = (() => {
  const STRINGS = {
    en: {
      "empty.title": "No score selected",
      "empty.sub": "Pick a score on the left, or drag an image / MusicXML file onto the window.",
      "finished.title": "Done 🎉",
      "finished.restart": "Start over (R)",
      "finished.flow": "✓ {correct} hit · ○ {missed} missed · ✗ {wrong} wrong · {acc}% accuracy",
      "finished.wait": "✓ {correct} correct · ✗ {wrong} wrong · {acc}% accuracy",
      "hand.both": "Both hands",
      "hand.right": "Right hand",
      "hand.left": "Left hand",
      "mode.wait": "Wait",
      "mode.flow": "Flow ♩={bpm}",
      "status.measure": "Measure {n}/{total} · {hand}",
      "status.expected": "Expected:",
      "status.done": "Done",
      "status.lap": "lap {n}",
      "flow.idle": "Press Space or any key to start",
      "flow.paused": "Paused — press Space to continue",
      "feedback.wrongExpected": "✗ {played} — expected: {expected}",
      "loop.noNotes": "No notes for this hand in the loop",
      "loop.on": "Loop: measures {a}–{b}",
      "loop.off": "Loop off",
      "lap.flow": "Lap {n}: ✓ {correct} · ○ {missed} · ✗ {wrong}",
      "lap.wait": "Lap {n}: ✓ {correct} · ✗ {wrong}",
      "lap.clean": " — clean!",
      "lap.cleanTempo": " — clean! ♩={bpm}",
      "error.load": "Could not load the score: {msg}",
      "drill.streak": "streak",
      "drill.best": "Best",
      "drill.avg": "Avg. time",
      "drill.seconds": "{n} s",
      "drill.timeout": "Time's up — the answer is <b>{name}</b>",
      "drill.wrong": "✗ {played} — the answer is <b>{name}</b>",
      "drill.paused": "<b>Paused</b><br>Press a key or Space to continue",
      "drill.start": "<b>Reading exercise</b><br>Press a key or Space to start",
      "drill.limit": "Time: {n} s",
      "drill.noLimit": "No time limit",
      "drill.accidentals": " · sharps/flats",
      "drill.keys": "Space: start/pause · R: reset",
      "range.treble": "Treble clef",
      "range.bass": "Bass clef",
      "range.both": "Grand staff",
      "percent": "{n}%",
    },
    tr: {
      "empty.title": "Nota seçilmedi",
      "empty.sub": "Soldan bir nota seç ya da pencereye bir görsel / MusicXML sürükle.",
      "finished.title": "Bitti 🎉",
      "finished.restart": "Baştan başla (R)",
      "finished.flow": "✓ {correct} isabet · ○ {missed} kaçırılan · ✗ {wrong} yanlış · %{acc} isabet",
      "finished.wait": "✓ {correct} doğru · ✗ {wrong} yanlış · %{acc} isabet",
      "hand.both": "İki el",
      "hand.right": "Sağ el",
      "hand.left": "Sol el",
      "mode.wait": "Bekle",
      "mode.flow": "Akış ♩={bpm}",
      "status.measure": "Ölçü {n}/{total} · {hand}",
      "status.expected": "Beklenen:",
      "status.done": "Bitti",
      "status.lap": "tur {n}",
      "flow.idle": "Başlamak için Boşluk ya da bir tuş",
      "flow.paused": "Duraklatıldı — devam için Boşluk",
      "feedback.wrongExpected": "✗ {played} — beklenen: {expected}",
      "loop.noNotes": "Döngüde bu ele ait nota yok",
      "loop.on": "Döngü: ölçü {a}–{b}",
      "loop.off": "Döngü kapalı",
      "lap.flow": "Tur {n}: ✓ {correct} · ○ {missed} · ✗ {wrong}",
      "lap.wait": "Tur {n}: ✓ {correct} · ✗ {wrong}",
      "lap.clean": " — temiz!",
      "lap.cleanTempo": " — temiz! ♩={bpm}",
      "error.load": "Nota yüklenemedi: {msg}",
      "drill.streak": "seri",
      "drill.best": "En iyi",
      "drill.avg": "Ort. süre",
      "drill.seconds": "{n} sn",
      "drill.timeout": "Süre doldu — doğrusu <b>{name}</b>",
      "drill.wrong": "✗ {played} — doğrusu <b>{name}</b>",
      "drill.paused": "<b>Duraklatıldı</b><br>Devam etmek için bir tuşa ya da Boşluk'a bas",
      "drill.start": "<b>Okuma egzersizi</b><br>Başlamak için bir tuşa ya da Boşluk'a bas",
      "drill.limit": "Süre: {n} sn",
      "drill.noLimit": "Süre sınırı yok",
      "drill.accidentals": " · diyez/bemol",
      "drill.keys": "Boşluk: başlat/duraklat · R: sıfırla",
      "range.treble": "Sol anahtarı",
      "range.bass": "Fa anahtarı",
      "range.both": "Büyük porte",
      "percent": "%{n}",
    },
  };

  const listeners = [];
  let lang = /^tr\b/i.test(navigator.language || "") ? "tr" : "en";

  function t(key, vars) {
    const s = (STRINGS[lang] && STRINGS[lang][key]) ?? STRINGS.en[key] ?? key;
    return vars ? s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? vars[k] : m)) : s;
  }

  /** data-i18n (textContent) işaretli öğeleri etkin dille yeniden yazar. */
  function apply(root = document) {
    document.documentElement.lang = lang;
    root.querySelectorAll("[data-i18n]").forEach((el) => { el.textContent = t(el.dataset.i18n); });
  }

  return {
    t,
    apply,
    get lang() { return lang; },
    /** "en" | "tr"; değişince apply() ve kayıtlı dinleyiciler çalışır. */
    setLang(l) {
      l = l === "tr" ? "tr" : "en";
      if (l === lang) return;
      lang = l;
      apply();
      listeners.forEach((fn) => fn(lang));
    },
    onChange(fn) { listeners.push(fn); },
  };
})();
PT.i18n.apply(); // scriptler body sonunda: öğeler hazır
