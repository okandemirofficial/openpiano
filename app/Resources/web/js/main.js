// Uygulama denetleyicisi: ScoreView + Practice + Keyboard'u bağlar, Swift'e API sunar (PT.app).
(() => {
  const $ = (id) => document.getElementById(id);
  const scrollEl = $("score-scroll");
  const view = new PT.ScoreView($("score"), scrollEl);
  const practice = new PT.Practice();
  const keyboard = new PT.Keyboard($("keyboard"), { onPress: (m, on) => (on ? noteOn(m, 80) : noteOff(m)) });

  const HAND_LABEL = { both: "İki el", right: "Sağ el", left: "Sol el" };
  let hand = "both";
  let finished = false;
  let feedbackTimer = null;

  const inHand = (staff) => hand === "both" || (hand === "right" ? staff === 0 : staff !== 0);
  const hasMine = (i) => { const s = view.stepStaves[i]; return !!s && [...s].some(inHand); };

  // --- Adım yönetimi -------------------------------------------------------

  function loadStep() {
    view.clearGhosts();
    while (view.index < view.total && !hasMine(view.index)) view.next();
    if (view.index >= view.total) return finish();
    const all = view.targets();
    const mine = all.filter((t) => inHand(t.staff));
    const other = new Set(all.filter((t) => !inHand(t.staff)).map((t) => t.midi));
    practice.setTargets(mine, other);
    updateUI();
  }

  function finish() {
    finished = true;
    practice.setTargets([], new Set());
    const total = practice.correct + practice.wrong;
    const acc = total ? Math.round((practice.correct / total) * 100) : 100;
    $("finished-stats").textContent = `✓ ${practice.correct} doğru · ✗ ${practice.wrong} yanlış · %${acc} isabet`;
    $("finished").classList.remove("hidden");
    updateUI();
    PT.bridge.post("finished", { correct: practice.correct, wrong: practice.wrong });
  }

  function restart() {
    if (!view.loaded) return;
    finished = false;
    $("finished").classList.add("hidden");
    practice.resetStats();
    view.clearDecorations();
    view.goTo(0);
    loadStep();
  }

  function seek(i) {
    if (!view.loaded || i < 0) return;
    finished = false;
    $("finished").classList.add("hidden");
    view.goTo(i);
    loadStep();
  }

  function skip() {
    if (!view.loaded || finished) return;
    view.next();
    loadStep();
  }

  function prev() {
    if (!view.loaded) return;
    let i = Math.min(view.index, view.total) - 1;
    while (i > 0 && !hasMine(i)) i--;
    seek(Math.max(0, i));
  }

  // --- MIDI ----------------------------------------------------------------

  function noteOn(midi, velocity) {
    if (!view.loaded || finished) { keyboard.down(midi, "neutral"); return; }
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
        const expected = practice.pending.map((t) => t.name).join(" ");
        feedback(`✗ ${PT.notes.midiName(midi)} — beklenen: ${expected}`, "bad");
        const pending = practice.pending;
        view.color(pending, "pt-wrong");
        setTimeout(() => { if (view.index === stepAtPress) view.color(pending.filter((t) => !practice.targets.get(t.midi)?.hit), null); }, 350);
        break;
      }
    }
    updateUI();
  }

  function noteOff(midi) { keyboard.up(midi); view.hideGhost(midi); }

  function nameOf(midi) {
    const t = practice.targets.get(midi);
    return t ? t.name : PT.notes.midiName(midi);
  }

  // --- UI ------------------------------------------------------------------

  function feedback(text, cls) {
    const el = $("st-feedback");
    el.textContent = text;
    el.className = "st-cell st-center " + cls;
    clearTimeout(feedbackTimer);
    feedbackTimer = setTimeout(() => { el.textContent = ""; el.className = "st-cell st-center"; }, cls === "bad" ? 2500 : 900);
  }

  function updateUI() {
    const loaded = view.loaded;
    $("empty").classList.toggle("hidden", loaded);
    $("score").classList.toggle("unloaded", !loaded);
    const pending = loaded && !finished ? practice.pending : [];
    keyboard.setExpected(new Map(pending.map((t) => [t.midi, t.name])));
    $("st-pos").textContent = loaded ? `Ölçü ${Math.min(view.currentMeasure || view.measureCount, view.measureCount)}/${view.measureCount} · ${HAND_LABEL[hand]}` : "";
    $("st-expected").innerHTML = pending.length
      ? "Beklenen: " + pending.slice().sort((a, b) => b.midi - a.midi).map((t) => `<b>${t.name}</b>`).join(" ")
      : (finished ? "Bitti" : "");
    const total = practice.correct + practice.wrong;
    const acc = total ? Math.round((practice.correct / total) * 100) : 100;
    $("st-score").innerHTML = loaded ? `<span class="ok-n">✓ ${practice.correct}</span> &nbsp;<span class="bad-n">✗ ${practice.wrong}</span> &nbsp;%${acc}` : "";
  }

  // --- Olaylar -------------------------------------------------------------

  $("score").addEventListener("click", (e) => { if (view.loaded) seek(view.stepAt(e.clientX, e.clientY)); });
  $("restart-btn").addEventListener("click", restart);

  window.addEventListener("keydown", (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    switch (e.key) {
      case "ArrowRight": skip(); break;
      case "ArrowLeft": prev(); break;
      case "r": case "R": case "Home": restart(); break;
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

  PT.app = {
    async loadScore({ data }) {
      try {
        finished = false;
        $("finished").classList.add("hidden");
        $("score").classList.remove("unloaded"); // OSMD genişliği ölçebilsin
        await view.load(decodeBase64(data));
        practice.resetStats();
        scrollEl.scrollTop = 0;
        loadStep();
        PT.bridge.post("loaded", { title: view.title, measures: view.measureCount, steps: view.total });
      } catch (err) {
        PT.bridge.post("error", { message: "Nota yüklenemedi: " + (err && err.message || err) });
      }
    },
    clear() {
      view.loaded = false;
      view.osmd.clear();
      practice.setTargets([], new Set());
      finished = false;
      $("finished").classList.add("hidden");
      updateUI();
    },
    midi(type, note, velocity) { type === "on" ? noteOn(note, velocity) : noteOff(note); },
    setHand(h) {
      hand = HAND_LABEL[h] ? h : "both";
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
    /** Test/hata ayıklama için durum özeti */
    state() {
      return { loaded: view.loaded, index: view.index, total: view.total, measure: view.currentMeasure, finished,
        pending: practice.pending.map((t) => t.name), correct: practice.correct, wrong: practice.wrong, hand, zoom: view.zoom };
    },
  };

  updateUI();
  PT.bridge.post("ready");
})();
