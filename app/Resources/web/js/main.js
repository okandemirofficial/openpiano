// Uygulama denetleyicisi: ScoreView + Practice + Keyboard'u bağlar, Swift'e API sunar (PT.app).
(() => {
  const $ = (id) => document.getElementById(id);
  const scrollEl = $("score-scroll");
  const view = new PT.ScoreView($("score"), scrollEl);
  const practice = new PT.Practice();
  const keyboard = new PT.Keyboard($("keyboard"), { onPress: (m, on) => (on ? noteOn(m, 80) : noteOff(m)) });

  const t = (key, vars) => PT.i18n.t(key, vars);
  const label = (n) => PT.notes.label(n); // nota adı, etkin dilde
  let hand = "both";
  let finished = false;
  let feedbackTimer = null;

  // --- Akış modu / döngü durumu (zamanlama: flow.js) ---
  const flow = new PT.Flow();
  const BPM_MIN = 20, BPM_MAX = 200;
  const EARLY_MS = 130;       // bir sonraki adımın notasına bu kadar erken basmak isabet sayılır
  let mode = "wait";          // "wait" | "flow"
  let metronome = false;      // akışta WebAudio vuruş sesi
  let autoTempo = false;      // temiz turda tempoyu %5 artır
  let flowTimer = null;
  const early = new Set();    // erken basılan (sıradaki adıma ait) notalar
  let loop = null;            // ölçü aralığı {a, b} (0 tabanlı, dahil)
  let loopOn = false;
  let lapCount = 0;
  let lapBase = null;         // tur başındaki istatistik

  const inHand = (staff) => hand === "both" || (hand === "right" ? staff === 0 : staff !== 0);
  const hasMine = (i) => { const s = view.stepStaves[i]; return !!s && [...s].some(inHand); };

  // --- Adım yönetimi -------------------------------------------------------

  function loadStep() {
    if (mode === "flow") return loadFlowStep();
    view.clearGhosts();
    const r = loopSteps();
    let wraps = 0;
    for (;;) {
      if (r && view.index > r.to) {
        if (++wraps > 1) { // döngüde bu ele ait nota yok: döngüyü kapat
          loopOn = false; applyLoop();
          feedback(t("loop.noNotes"), "bad");
          return loadStep();
        }
        lap();
        view.goTo(r.from);
      }
      if (view.index >= view.total) return finish();
      if (hasMine(view.index)) break;
      view.next();
    }
    if (r && view.index >= r.from && view.index <= r.to) view.clearDecorationsRange(view.index, view.index);
    const all = view.targets();
    const mine = all.filter((t) => inHand(t.staff));
    const other = new Set(all.filter((t) => !inHand(t.staff)).map((t) => t.midi));
    practice.setTargets(mine, other);
    updateUI();
  }

  function finish() {
    finished = true;
    stopFlow();
    practice.setTargets([], new Set());
    renderFinished();
    $("finished").classList.remove("hidden");
    updateUI();
    PT.bridge.post("finished", { correct: practice.correct, wrong: practice.wrong, missed: practice.missed, mode });
  }

  function renderFinished() {
    const { correct, wrong, missed } = practice;
    $("finished-stats").textContent = t(mode === "flow" ? "finished.flow" : "finished.wait", { correct, wrong, missed, acc: accuracy() });
  }

  function restart() {
    if (!view.loaded) return;
    finished = false;
    stopFlow();
    $("finished").classList.add("hidden");
    practice.resetStats();
    lapCount = 0; lapBase = practice.snapshot();
    view.clearDecorations();
    const r = loopSteps();
    view.goTo(r ? r.from : 0);
    loadStep();
  }

  function seek(i) {
    if (!view.loaded || i < 0) return;
    finished = false;
    stopFlow();
    $("finished").classList.add("hidden");
    view.goTo(i);
    loadStep();
  }

  function skip() {
    if (!view.loaded || finished) return;
    stopFlow();
    view.next();
    if (mode === "flow" && view.index >= view.total) return finish();
    loadStep();
  }

  function prev() {
    if (!view.loaded) return;
    let i = Math.min(view.index, view.total) - 1;
    while (mode === "wait" && i > 0 && !hasMine(i)) i--;
    seek(Math.max(0, i));
  }

  // --- MIDI ----------------------------------------------------------------

  function noteOn(midi, velocity) {
    if (!view.loaded || finished) { keyboard.down(midi, "neutral"); return; }
    if (mode === "flow") return flowNoteOn(midi);
    const result = practice.noteOn(midi);
    const stepAtPress = view.index;
    switch (result) {
      case "hit":
        keyboard.down(midi, "ok");
        view.color(practice.hits, "pt-hit");
        feedback(`✓ ${nameOf(midi)}`, "ok");
        break;
      case "complete": {
        keyboard.down(midi, "ok");
        const done = [...practice.targets.values()];
        view.decorate(done, practice.mistakesHere ? "pt-mistake" : "pt-done");
        feedback(`✓ ${nameOf(midi)}`, "ok");
        view.next();
        loadStep();
        break;
      }
      case "repeat":
        keyboard.down(midi, "ok");
        break;
      case "ignored":
        keyboard.down(midi, "neutral");
        break;
      case "wrong": {
        keyboard.down(midi, "bad");
        view.showGhost(midi, inHand);
        const expected = practice.pending.map(label).join(" ");
        feedback(t("feedback.wrongExpected", { played: PT.notes.midiName(midi), expected }), "bad");
        const pending = practice.pending;
        view.color(pending, "pt-wrong");
        setTimeout(() => { if (view.index === stepAtPress) view.color(pending.filter((t) => !practice.targets.get(t.midi)?.hit), null); }, 350);
        break;
      }
    }
    updateUI();
  }

  function noteOff(midi) { keyboard.up(midi); } // yanlış nota halkası adım değişene kadar kalır

  function nameOf(midi) {
    const n = practice.targets.get(midi);
    return n ? label(n) : PT.notes.midiName(midi);
  }

  // --- UI ------------------------------------------------------------------

  function feedback(text, cls, ms) {
    const el = $("st-feedback");
    el.textContent = text;
    el.className = "st-cell st-center " + cls;
    clearTimeout(feedbackTimer);
    feedbackTimer = setTimeout(() => { el.textContent = ""; el.className = "st-cell st-center"; }, ms || (cls === "bad" ? 2500 : 900));
  }

  function updateUI() {
    const loaded = view.loaded;
    $("empty").classList.toggle("hidden", loaded);
    $("score").classList.toggle("unloaded", !loaded);
    const pending = loaded && !finished ? practice.pending : [];
    keyboard.setExpected(new Map(pending.map((n) => [n.midi, label(n)])));
    $("st-pos").textContent = loaded
      ? t("status.measure", { n: Math.min(view.currentMeasure || view.measureCount, view.measureCount), total: view.measureCount, hand: t("hand." + hand) })
      : "";
    const flowHint = mode === "flow" && loaded && !finished
      ? (flow.state === "idle" ? t("flow.idle") : flow.state === "paused" ? t("flow.paused") : "")
      : "";
    $("st-expected").innerHTML = flowHint && flow.state !== "playing" && flow.state !== "countin"
      ? `<span class="st-hint">${flowHint}</span>`
      : pending.length
        ? t("status.expected") + " " + pending.slice().sort((a, b) => b.midi - a.midi).map((n) => `<b>${label(n)}</b>`).join(" ")
        : (finished ? t("status.done") : "");
    const acc = accuracy();
    const missed = mode === "flow" || practice.missed ? ` &nbsp;<span class="miss-n">○ ${practice.missed}</span>` : "";
    $("st-score").innerHTML = loaded ? `<span class="ok-n">✓ ${practice.correct}</span>${missed} &nbsp;<span class="bad-n">✗ ${practice.wrong}</span> &nbsp;${t("percent", { n: acc })}` : "";
    const modeEl = $("st-mode");
    if (modeEl) {
      const parts = [t("mode." + mode, { bpm: flow.bpm })];
      if (loop && loopOn) parts.push(`⟲ ${loop.a + 1}–${loop.b + 1}` + (lapCount ? " · " + t("status.lap", { n: lapCount }) : ""));
      modeEl.textContent = loaded ? parts.join(" · ") : "";
      modeEl.classList.toggle("flow-on", mode === "flow" && flow.active);
    }
  }

  function accuracy() {
    const total = practice.correct + practice.wrong + practice.missed;
    return total ? Math.round((practice.correct / total) * 100) : 100;
  }

  // --- Akış modu -----------------------------------------------------------

  /** Akışta mevcut adımın hedeflerini yükler (bekle modunun aksine boş/diğer el adımları atlanmaz). */
  function loadFlowStep() {
    view.clearGhosts();
    if (view.index >= view.total) { practice.setTargets([], new Set()); updateUI(); return; }
    view.clearDecorationsRange(view.index, view.index);
    const all = view.targets();
    practice.setTargets(all.filter((t) => inHand(t.staff)), new Set(all.filter((t) => !inHand(t.staff)).map((t) => t.midi)));
    for (const m of early) if (practice.preHit(m)) view.color(all.filter((t) => t.midi === m && inHand(t.staff)), "pt-hit");
    early.clear();
    updateUI();
  }

  /** Süresi dolan adımı işaretle: basılanlar yeşil, basılmayanlar kaçırıldı. */
  function expireFlowStep() {
    const hits = practice.hits;
    const missed = practice.expire();
    view.decorate(hits, practice.mistakesHere ? "pt-mistake" : "pt-done");
    view.decorate(missed, "pt-miss");
  }

  function startFlow() {
    if (!view.loaded) return;
    if (finished) restart();
    const r = loopSteps();
    flow.setRange(r);
    let i = Math.min(view.index, view.total - 1);
    if (r && (i < r.from || i > r.to)) i = r.from;
    if (i !== view.index) view.goTo(i);
    loadFlowStep();
    if (!lapBase) lapBase = practice.snapshot();
    const ts = view.timeSignature(view.stepMeasures[i] || 0);
    flow.start(i, (ts.num * 4) / ts.den, performance.now());
    clearInterval(flowTimer);
    flowTimer = setInterval(tickFlow, 10);
    tickFlow();
  }

  function pauseFlow() {
    flow.pause();
    clearInterval(flowTimer); flowTimer = null;
    showCount(null);
    updateUI();
  }

  function stopFlow() {
    if (flow.state === "idle" && !flowTimer) return;
    flow.stop();
    clearInterval(flowTimer); flowTimer = null;
    early.clear();
    showCount(null);
  }

  function toggleFlow() {
    if (mode !== "flow" || !view.loaded) return;
    if (flow.active) pauseFlow(); else startFlow();
    updateUI();
  }

  /** Okuma egzersizi (drill.js) açıkken pratik görünümü gizlidir. */
  const drillOn = () => document.body.classList.contains("mode-drill");

  function tickFlow() {
    if (drillOn()) { pauseFlow(); return; }
    for (const e of flow.tick(performance.now())) {
      switch (e.type) {
        case "count": showCount(e.n); click(false); break;
        case "go": showCount(null); break;
        case "beat": click(e.down); break;
        case "step":
          expireFlowStep();
          if (e.wrap) { lap(); view.goTo(e.index); } else view.next();
          loadFlowStep();
          break;
        case "end":
          expireFlowStep();
          while (view.index < view.total) view.next();
          finish();
          return;
      }
    }
    if (flow.state === "idle" || flow.state === "paused") { clearInterval(flowTimer); flowTimer = null; }
  }

  function flowNoteOn(midi) {
    if (flow.active) tickFlow(); // zamanlayıcı kısılmış olabilir: önce saati yakala
    if (finished) { keyboard.down(midi, "neutral"); return; }
    const now = performance.now();
    if (flow.state === "idle" || flow.state === "paused") {
      keyboard.down(midi, "neutral");
      if (flow.state === "idle") startFlow(); // ilk tuş akışı başlatır (bu tuş sayılmaz)
      updateUI();
      return;
    }
    if (flow.state === "countin") {
      // Geri sayımın son anında ilk adımın notasına erken basmak isabet sayılır
      if (flow.msToStart(now) <= EARLY_MS && practice.preHit(midi)) {
        keyboard.down(midi, "ok");
        view.color(practice.hits, "pt-hit");
      } else keyboard.down(midi, "neutral");
      updateUI();
      return;
    }
    const t = practice.targets.get(midi);
    if (!(t && !t.hit) && tryEarly(midi, now)) { keyboard.down(midi, "ok"); updateUI(); return; }
    switch (practice.noteOn(midi)) {
      case "hit": case "complete":
        keyboard.down(midi, "ok");
        view.color(practice.hits, "pt-hit");
        feedback(`✓ ${nameOf(midi)}`, "ok");
        break;
      case "repeat": keyboard.down(midi, "ok"); break;
      case "ignored": keyboard.down(midi, "neutral"); break;
      case "wrong":
        keyboard.down(midi, "bad");
        view.showGhost(midi, inHand);
        feedback(`✗ ${PT.notes.midiName(midi)}`, "bad", 1200);
        break;
    }
    updateUI();
  }

  /** Sıradaki adımın notasına, adım başlamadan EARLY_MS içinde basıldıysa onu önceden kaydet. */
  function tryEarly(midi, now) {
    if (flow.msToNext(now) > EARLY_MS || early.has(midi)) return false;
    const j = flow.range && flow.index >= flow.to ? flow.from : flow.index + 1;
    const notes = view.stepNotes[j] || [];
    if (!notes.some((t) => t.midi === midi && inHand(t.staff))) return false;
    early.add(midi);
    return true;
  }

  function showCount(n) {
    const el = $("countin");
    if (!el) return;
    el.classList.toggle("hidden", n == null);
    if (n != null) { el.textContent = n; el.classList.remove("pulse"); void el.offsetWidth; el.classList.add("pulse"); }
  }

  // Metronom: kısa WebAudio tıkı (ilk etkileşimde AudioContext açılır)
  let audio = null;
  function click(accent) {
    if (!metronome) return; // geri sayım her zaman görsel; ses sadece metronom açıkken
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === "suspended") audio.resume();
      const t = audio.currentTime + 0.005;
      const o = audio.createOscillator(), g = audio.createGain();
      o.frequency.value = accent ? 1760 : 1100;
      g.gain.setValueAtTime(accent ? 0.35 : 0.22, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
      o.connect(g).connect(audio.destination);
      o.start(t); o.stop(t + 0.06);
    } catch (_) { /* ses yoksa sessiz devam */ }
  }

  function setTempo(bpm) {
    bpm = Math.round(Math.max(BPM_MIN, Math.min(Number(bpm) || 60, BPM_MAX)));
    flow.bpm = bpm;
    updateUI();
    return bpm;
  }

  function setProgressMode(m) {
    m = m === "flow" ? "flow" : "wait";
    if (m === mode) return;
    stopFlow();
    mode = m;
    if (view.loaded && !finished) loadStep();
    updateUI();
  }

  // --- Bölüm döngüsü -------------------------------------------------------

  const curMeasureIdx = () => view.stepMeasures[Math.min(view.index, view.total - 1)] || 0;
  function loopSteps() { return loop && loopOn && view.loaded ? view.stepsOfMeasures(loop.a, loop.b) : null; }

  function applyLoop() {
    if (loop && view.loaded) {
      const last = view.measureCount - 1;
      loop = { a: Math.max(0, Math.min(loop.a, last)), b: Math.max(0, Math.min(loop.b, last)) };
      if (loop.a > loop.b) loop = { a: loop.b, b: loop.a };
    }
    view.setLoopHighlight(loop && loopOn ? loop : null);
    flow.setRange(loopSteps());
    lapCount = 0;
    lapBase = practice.snapshot();
    updateUI();
    PT.bridge.post("loop", { on: loopOn && !!loop, start: loop ? loop.a + 1 : null, end: loop ? loop.b + 1 : null });
  }

  function setLoopStart() { if (!view.loaded) return; const m = curMeasureIdx(); loop = { a: m, b: loop && loop.b >= m ? loop.b : m }; loopOn = true; applyLoop(); }
  function setLoopEnd() { if (!view.loaded) return; const m = curMeasureIdx(); loop = { a: loop && loop.a <= m ? loop.a : m, b: m }; loopOn = true; applyLoop(); }
  function toggleLoop() {
    if (!view.loaded) return;
    if (!loop) { const m = curMeasureIdx(); loop = { a: m, b: m }; loopOn = true; } else loopOn = !loopOn;
    applyLoop();
    feedback(loopOn ? t("loop.on", { a: loop.a + 1, b: loop.b + 1 }) : t("loop.off"), "ok", 1500);
  }

  /** Döngü turu tamamlandı: tur istatistiği, temiz turda (ayar açıksa) tempo artışı. */
  function lap() {
    lapCount++;
    const s = practice.snapshot();
    const b = lapBase || { correct: 0, wrong: 0, missed: 0 };
    const d = { correct: s.correct - b.correct, wrong: s.wrong - b.wrong, missed: s.missed - b.missed };
    lapBase = s;
    const clean = d.correct > 0 && d.wrong === 0 && d.missed === 0;
    let msg = t(mode === "flow" ? "lap.flow" : "lap.wait", { n: lapCount, ...d });
    if (mode === "flow" && clean && autoTempo && flow.bpm < BPM_MAX) {
      const bpm = setTempo(Math.max(flow.bpm + 1, Math.round(flow.bpm * 1.05)));
      msg += t("lap.cleanTempo", { bpm });
      PT.bridge.post("tempo", { bpm });
    } else if (clean) msg += t("lap.clean");
    feedback(msg, clean || mode === "wait" ? "ok" : "bad", 2500);
    PT.bridge.post("lap", { lap: lapCount, ...d, clean, bpm: flow.bpm, mode });
  }

  // --- Olaylar -------------------------------------------------------------

  $("score").addEventListener("click", (e) => {
    if (!view.loaded) return;
    const i = view.stepAt(e.clientX, e.clientY);
    if (e.shiftKey && i >= 0) { // Shift+tık: döngü aralığı (döngü başı ya da mevcut ölçüden tıklanan ölçüye)
      const anchor = loop && loopOn ? loop.a : curMeasureIdx();
      const m = view.stepMeasures[i];
      loop = { a: Math.min(anchor, m), b: Math.max(anchor, m) };
      loopOn = true;
      applyLoop();
      return;
    }
    seek(i);
  });
  $("restart-btn").addEventListener("click", restart);

  window.addEventListener("keydown", (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    switch (e.key) {
      case "ArrowRight": skip(); break;
      case "ArrowLeft": prev(); break;
      case "r": case "R": case "Home": restart(); break;
      case " ": if (mode !== "flow" || drillOn()) return; toggleFlow(); break;
      case "[": if (drillOn()) return; setLoopStart(); break;
      case "]": if (drillOn()) return; setLoopEnd(); break;
      case "l": case "L": if (drillOn()) return; toggleLoop(); break;
      default: return;
    }
    e.preventDefault();
  });

  let resizeTimer = null;
  let lastWidth = window.innerWidth;
  window.addEventListener("resize", () => {
    if (window.innerWidth === lastWidth) return; // sadece genişlik değişimi yeniden çizim gerektirir
    lastWidth = window.innerWidth;
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(rerender, 200);
  });

  /** Yeniden çizimden sonra mevcut adımın hedeflerini/renklerini tazeler. */
  function rerender() {
    if (!view.loaded) return;
    view.render(view.index);
    if (!finished) {
      const all = view.targets();
      practice.refreshTargets(all.filter((t) => inHand(t.staff)), new Set(all.filter((t) => !inHand(t.staff)).map((t) => t.midi)));
      view.color(practice.hits, "pt-hit");
    }
    updateUI();
  }

  // --- Swift API -----------------------------------------------------------

  function decodeBase64(b64) {
    const bin = atob(b64);
    if (bin.startsWith("PK\x03\x04")) return bin; // .mxl (zip): OSMD binary string bekler
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    return new TextDecoder("utf-8").decode(bytes);
  }

  // Dil değişince: tuş etiketleri, durum çubuğu ve bitiş kartı yeniden yazılır
  PT.i18n.onChange(() => {
    keyboard.relabel();
    if (finished) renderFinished();
    updateUI();
  });

  PT.app = {
    /** Arayüz dili: "en" | "tr" (Swift, sistem diline ya da Ayarlar'daki seçime göre çağırır) */
    setLanguage(lang) { PT.i18n.setLang(lang); },
    async loadScore({ data }) {
      try {
        finished = false;
        stopFlow();
        loop = null; loopOn = false; lapCount = 0;
        view.setLoopHighlight(null);
        $("finished").classList.add("hidden");
        $("score").classList.remove("unloaded"); // OSMD genişliği ölçebilsin
        if (!(await view.load(decodeBase64(data))))
          return; // yerine daha yeni bir loadScore geldi
        flow.setTimeline(view.stepTimes, view.endTime, view.osmd.Sheet.SourceMeasures.map((m) => m.AbsoluteTimestamp.RealValue));
        flow.setRange(null);
        practice.resetStats();
        lapBase = practice.snapshot();
        scrollEl.scrollTop = 0;
        loadStep();
        PT.bridge.post("loaded", { title: view.title, measures: view.measureCount, steps: view.total });
      } catch (err) {
        PT.bridge.post("error", { message: t("error.load", { msg: (err && err.message) || err }) });
      }
    },
    clear() {
      stopFlow();
      view.loaded = false;
      view.osmd.clear();
      practice.setTargets([], new Set());
      finished = false;
      $("finished").classList.add("hidden");
      updateUI();
    },
    midi(type, note, velocity) { type === "on" ? noteOn(note, velocity) : noteOff(note); },
    setHand(h) {
      hand = ["both", "right", "left"].includes(h) ? h : "both";
      if (view.loaded && !finished) loadStep();
      updateUI();
    },
    /** Nota boyutu (1 = %100). Yüklü nota varsa yeni boyutla yeniden dizilir. */
    setZoom(z) {
      z = Math.max(0.5, Math.min(Number(z) || 1, 4));
      if (z === view.zoom) return;
      view.setZoom(z);
      // max-width değişimi layout'a yansısın, sonra OSMD genişliği doğru ölçsün
      requestAnimationFrame(rerender);
    },
    restart,
    next: skip,
    prev,
    /** Pratik ayarları; alanlar isteğe bağlı: {mode: "wait"|"flow", bpm, metronome, autoTempo} */
    setPracticeOptions(o = {}) {
      if (o.bpm != null) setTempo(o.bpm);
      if (o.metronome != null) metronome = !!o.metronome;
      if (o.autoTempo != null) autoTempo = !!o.autoTempo;
      if (o.mode != null) setProgressMode(o.mode);
      updateUI();
    },
    /** İlerleme modu: "wait" (bekle) | "flow" (akış). (setMode, drill.js'in Pratik/Okuma seçicisidir.) */
    setProgressMode,
    setTempo,
    /** Akış: başlat / duraklat / devam (Boşluk ile aynı) */
    toggleFlow,
    /** Döngü: ölçüler 1 tabanlı, dahil; start null ise döngü kaldırılır. */
    setLoop(start, end) {
      if (start == null) { loop = null; loopOn = false; } else { loop = { a: start - 1, b: (end ?? start) - 1 }; loopOn = true; }
      applyLoop();
    },
    toggleLoop,
    loopStartHere: setLoopStart,
    loopEndHere: setLoopEnd,
    /** Test/hata ayıklama için durum özeti */
    state() {
      if (flow.active) tickFlow();
      return { loaded: view.loaded, index: view.index, total: view.total, measure: view.currentMeasure, finished,
        pending: practice.pending.map(label), correct: practice.correct, wrong: practice.wrong, hand, zoom: view.zoom,
        progress: mode, bpm: flow.bpm, flow: flow.state, missed: practice.missed, metronome, autoTempo,
        loop: loop && loopOn ? { start: loop.a + 1, end: loop.b + 1 } : null, lap: lapCount };
    },
  };

  updateUI();
  PT.bridge.post("ready");
})();
