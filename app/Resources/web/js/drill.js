// Okuma egzersizi (nota okuma drill'i): porte üzerinde tek nota gösterir, kullanıcı MIDI'de o notaya basar.
// İpucu yok: deneme sırasında ekran klavyesinde beklenen tuş vurgulanmaz, nota adı yazmaz, Do etiketleri gizlenir.
// Yanlış / zaman aşımından sonra doğru cevap kısa süre gösterilir (geri bildirim), sonra yeni nota gelir.
// main.js'den SONRA yüklenir: PT.app'e setMode / setDrillOptions / drillState ... ekler, PT.app.midi'yi sarmalar.
// Ayarların sahibi Swift'tir (UserDefaults); en iyi seri değişince "drillBest" mesajıyla Swift'e bildirilir.
(() => {
  const $ = (id) => document.getElementById(id);

  const STEP_SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const SEMI_STEP = { 0: "C", 2: "D", 4: "E", 5: "F", 7: "G", 9: "A", 11: "B" };
  // Nota aralıkları (MIDI, uçlar dahil): sol anahtarı Do4–Do6, fa anahtarı Mi2–Do4 (en fazla 1-2 ek çizgi)
  const RANGES = { treble: [60, 84], bass: [40, 60] };
  const RANGES_ALL = ["treble", "bass", "both"];
  const t = (key, vars) => PT.i18n.t(key, vars);
  const FEEDBACK_MS = 1200; // yanlış/zaman aşımı sonrası doğru cevabın gösterilme süresi
  const DRAW_ZOOM = 2;      // varsayılan (%150) boyutta OSMD zoom'u
  const DRAW_WIDTH = 150;   // OSMD birimiyle porte genişliği
  const KEY_LOW = 21;       // ekran klavyesinin ilk tuşu (keyboard.js varsayılanı)

  const opts = { timeLimitOn: true, timeLimit: 3, range: "treble", accidentals: false };
  let mode = "practice";
  let phase = "idle";       // idle | loading | running | feedback | paused
  let current = null;       // { midi, step, alter, octave, staff, name }
  let shownAt = 0;
  let token = 0;            // eski zamanlayıcı/çizimleri geçersiz kılmak için
  let timeoutTimer = null;
  let feedbackTimer = null;
  let flashTimer = null;
  let zoom = 1;
  const stats = { correct: 0, wrong: 0, timeouts: 0, streak: 0, best: 0, rtSum: 0, rtCount: 0 };

  // --- DOM -----------------------------------------------------------------

  const root = document.createElement("div");
  root.id = "drill";
  root.className = "hidden";
  root.innerHTML = `
    <div class="drill-stats">
      <div class="drill-streak"><div id="drill-streak-n">0</div><div class="drill-lbl" data-i18n="drill.streak"></div></div>
      <div class="drill-side">
        <div><span class="drill-lbl" data-i18n="drill.best"></span> <b id="drill-best">0</b></div>
        <div><span class="ok-n" id="drill-ok">✓ 0</span> &nbsp;<span class="bad-n" id="drill-bad">✗ 0</span> &nbsp;<span id="drill-acc"></span></div>
        <div><span class="drill-lbl" data-i18n="drill.avg"></span> <b id="drill-rt">–</b></div>
      </div>
    </div>
    <div class="drill-stage">
      <div id="drill-score"></div>
      <div id="drill-answer"></div>
      <div id="drill-overlay"></div>
    </div>
    <div class="drill-timer"><div id="drill-timer-bar"></div></div>
    <div id="drill-hint" class="drill-hint"></div>`;
  document.body.insertBefore(root, $("statusbar"));
  PT.i18n.apply(root);

  const osmd = new opensheetmusicdisplay.OpenSheetMusicDisplay($("drill-score"), {
    backend: "svg",
    autoResize: false,
    drawTitle: false,
    drawSubtitle: false,
    drawComposer: false,
    drawLyricist: false,
    drawCredits: false,
    drawPartNames: false,
    drawPartAbbreviations: false,
    drawMeasureNumbers: false,
    drawTimeSignatures: false,
    disableCursor: true,
  });
  // Tek ölçülük çizimde gereksiz sayfa boşluklarını kıs
  Object.assign(osmd.EngravingRules, { PageTopMargin: 1, PageBottomMargin: 1, PageLeftMargin: 4, PageRightMargin: 2 });

  // --- Nota seçimi -----------------------------------------------------------

  /** midi + yazım -> nota nesnesi. alter: -1 bemol, 0, +1 diyez. */
  function makeNote(midi, alter, staff) {
    const base = midi - alter;
    const step = SEMI_STEP[((base % 12) + 12) % 12];
    return { midi, step, alter, octave: Math.floor(base / 12) - 1, staff, fund: STEP_SEMI[step] }; // ad: PT.notes.label
  }

  /** Seçili aralıktaki tüm aday notalar (siyah tuşlar diyez ve bemol olarak iki yazımla). */
  function candidates() {
    const staves = opts.range === "both" ? ["treble", "bass"] : [opts.range];
    const list = [];
    for (const s of staves) {
      const [lo, hi] = RANGES[s];
      const staff = s === "treble" ? 1 : 2;
      for (let m = lo; m <= hi; m++) {
        if (!PT.notes.isBlack(m)) list.push(makeNote(m, 0, staff));
        else if (opts.accidentals) {
          list.push(makeNote(m, 1, staff));
          if (m - 1 >= lo || m + 1 <= hi) list.push(makeNote(m, -1, staff));
        }
      }
    }
    return list;
  }

  /** Rastgele nota; büyük portede iki porte eşit olasılıklı. Aynı tuş art arda gelmez. */
  function pick() {
    let list = candidates().filter((n) => !current || n.midi !== current.midi);
    if (opts.range === "both") {
      const staff = Math.random() < 0.5 ? 1 : 2;
      const onStaff = list.filter((n) => n.staff === staff);
      if (onStaff.length) list = onStaff;
    }
    return list[Math.floor(Math.random() * list.length)];
  }

  // --- Çizim (OSMD ile tek ölçülük MusicXML) ---------------------------------

  function musicXML(note) {
    const grand = opts.range === "both";
    const clefs = grand
      ? `<staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef>`
      : opts.range === "bass" ? `<clef><sign>F</sign><line>4</line></clef>` : `<clef><sign>G</sign><line>2</line></clef>`;
    const staffTag = (n) => (grand ? `<staff>${n}</staff>` : "");
    const rest = (staff, voice) => `<note print-object="no"><rest/><duration>4</duration><voice>${voice}</voice><type>whole</type>${staffTag(staff)}</note>`;
    let body;
    if (note) {
      const acc = note.alter ? `<accidental>${note.alter > 0 ? "sharp" : "flat"}</accidental>` : "";
      const alter = note.alter ? `<alter>${note.alter}</alter>` : "";
      const n = `<note><pitch><step>${note.step}</step>${alter}<octave>${note.octave}</octave></pitch><duration>4</duration><voice>1</voice><type>whole</type>${acc}${staffTag(note.staff)}</note>`;
      body = grand ? (note.staff === 1 ? n + `<backup><duration>4</duration></backup>` + rest(2, 2) : rest(1, 1) + `<backup><duration>4</duration></backup>` + n.replace("<voice>1</voice>", "<voice>2</voice>")) : n;
    } else {
      body = grand ? rest(1, 1) + `<backup><duration>4</duration></backup>` + rest(2, 2) : rest(1, 1);
    }
    return `<?xml version="1.0" encoding="UTF-8"?>
<score-partwise version="3.1"><part-list><score-part id="P1"><part-name print-object="no">P</part-name></score-part></part-list>
<part id="P1"><measure number="1"><attributes><divisions>1</divisions><key><fifths>0</fifths></key>
<time print-object="no"><beats>4</beats><beat-type>4</beat-type></time>${clefs}</attributes>${body}
<barline location="right"><bar-style>none</bar-style></barline></measure></part></score-partwise>`;
  }

  async function draw(note) {
    const t = token;
    // OSMD satır genişliği = kap genişliği / zoom; ölçü bu genişliğe yayılır
    $("drill-score").style.width = `${Math.round(DRAW_WIDTH * DRAW_ZOOM * zoom)}px`;
    await osmd.load(musicXML(note));
    if (t !== token) return false;
    osmd.zoom = DRAW_ZOOM * zoom;
    osmd.render();
    return true;
  }

  // --- Akış ------------------------------------------------------------------

  function clearTimers() {
    clearTimeout(timeoutTimer);
    clearTimeout(feedbackTimer);
    timeoutTimer = feedbackTimer = null;
  }

  function stopTimerBar() {
    const bar = $("drill-timer-bar");
    bar.classList.remove("run");
    bar.style.animationDuration = "";
  }

  function startTimerBar() {
    const bar = $("drill-timer-bar");
    bar.classList.remove("run");
    if (!opts.timeLimitOn) return;
    void bar.offsetWidth; // animasyonu baştan başlatmak için reflow
    bar.style.animationDuration = `${opts.timeLimit}s`;
    bar.classList.add("run");
  }

  async function nextNote() {
    clearTimers();
    stopTimerBar();
    showAnswer(null);
    const t = ++token;
    current = pick();
    phase = "loading";
    if (!(await draw(current)) || t !== token) return;
    phase = "running";
    shownAt = performance.now();
    startTimerBar();
    if (opts.timeLimitOn) timeoutTimer = setTimeout(() => { if (t === token && phase === "running") fail(null); }, opts.timeLimit * 1000);
    updateUI();
  }

  function start() {
    if (mode !== "drill") return;
    if (phase === "running" || phase === "loading" || phase === "feedback") return;
    nextNote();
  }

  /** Duraklatır; mevcut nota iptal edilir (sayılmaz), devam edince yeni nota gelir. */
  function pause() {
    if (phase === "idle" || phase === "paused") return;
    token++;
    clearTimers();
    stopTimerBar();
    showAnswer(null);
    current = null;
    phase = "paused";
    draw(null);
    updateUI();
  }

  function reset() {
    Object.assign(stats, { correct: 0, wrong: 0, timeouts: 0, streak: 0, rtSum: 0, rtCount: 0 });
    token++;
    clearTimers();
    stopTimerBar();
    showAnswer(null);
    current = null;
    phase = "idle";
    draw(null);
    updateUI();
  }

  function succeed() {
    const rt = performance.now() - shownAt;
    stats.correct++;
    stats.rtSum += rt;
    stats.rtCount++;
    stats.streak++;
    if (stats.streak > stats.best) {
      stats.best = stats.streak;
      PT.bridge.post("drillBest", { best: stats.best });
    }
    flash("ok");
    nextNote();
  }

  /** Yanlış basış (pressed = midi) ya da zaman aşımı (pressed = null). Doğruyu gösterir, sonra yeni nota. */
  function fail(pressed) {
    clearTimers();
    stopTimerBar();
    stats.wrong++;
    if (pressed === null) stats.timeouts++;
    stats.streak = 0;
    phase = "feedback";
    showAnswer(current, pressed);
    const t = token;
    feedbackTimer = setTimeout(() => { if (t === token && mode === "drill") nextNote(); }, FEEDBACK_MS);
    updateUI();
  }

  // --- Ekran klavyesi (keyboard.js'e dokunmadan, DOM üzerinden) ---------------

  const keyEls = () => document.querySelectorAll("#keyboard .key");
  const keyEl = (midi) => keyEls()[midi - KEY_LOW];

  function keyDown(midi, state) {
    const el = keyEl(midi); if (!el) return;
    el.classList.remove("ok", "bad");
    el.classList.add("down");
    if (state !== "neutral") el.classList.add(state);
  }
  function keyUp(midi) { const el = keyEl(midi); if (el) el.classList.remove("down", "ok", "bad"); }

  function showAnswer(note, pressed) {
    document.querySelectorAll("#keyboard .key.drill-answer").forEach((el) => el.classList.remove("drill-answer"));
    root.classList.toggle("wrong", !!note);
    const ans = $("drill-answer");
    if (!note) { ans.textContent = ""; return; }
    const el = keyEl(note.midi);
    const name = PT.notes.label(note);
    if (el) { el.dataset.drill = name; el.classList.add("drill-answer"); }
    ans.innerHTML = pressed == null
      ? t("drill.timeout", { name })
      : t("drill.wrong", { played: PT.notes.midiName(pressed), name });
  }

  function flash(cls) {
    root.classList.remove("flash-ok");
    void root.offsetWidth;
    root.classList.add("flash-" + cls);
    clearTimeout(flashTimer);
    flashTimer = setTimeout(() => root.classList.remove("flash-" + cls), 250);
  }

  // --- Giriş -----------------------------------------------------------------

  function noteOn(midi) {
    switch (phase) {
      case "idle":
      case "paused":
        keyDown(midi, "neutral");
        start();
        return;
      case "running":
        if (midi === current.midi) { keyDown(midi, "ok"); succeed(); }
        else { keyDown(midi, "bad"); fail(midi); }
        return;
      default: // loading / feedback: sayılmaz
        keyDown(midi, "neutral");
    }
  }

  const origMidi = PT.app.midi;
  function midi(type, note, velocity) {
    if (mode !== "drill") return origMidi(type, note, velocity);
    if (type === "on") noteOn(note); else keyUp(note);
  }

  // Ekran klavyesine fareyle basış: drill modunda main.js'e ulaşmadan yakala (capture) ve drill'e yönlendir.
  let mouseNote = null;
  $("keyboard").addEventListener("mousedown", (e) => {
    if (mode !== "drill") return;
    const i = [...keyEls()].indexOf(e.target);
    if (i < 0) return;
    e.preventDefault();
    e.stopPropagation();
    mouseNote = KEY_LOW + i;
    noteOn(mouseNote);
  }, true);
  $("keyboard").addEventListener("mouseup", (e) => { if (mode === "drill") e.stopPropagation(); }, true);
  window.addEventListener("mouseup", () => { if (mouseNote !== null) { keyUp(mouseNote); mouseNote = null; } });

  // Klavye kısayolları: drill modunda main.js'in kısayollarına (←/→/R) gitmesin diye capture'da yakala.
  window.addEventListener("keydown", (e) => {
    if (mode !== "drill" || e.metaKey || e.ctrlKey || e.altKey) return;
    switch (e.key) {
      case " ": (phase === "idle" || phase === "paused") ? start() : pause(); break;
      case "Escape": pause(); break;
      case "r": case "R": reset(); break;
      default: return;
    }
    e.preventDefault();
    e.stopPropagation();
  }, true);

  // --- UI --------------------------------------------------------------------

  function updateUI() {
    $("drill-streak-n").textContent = stats.streak;
    $("drill-best").textContent = stats.best;
    $("drill-ok").textContent = `✓ ${stats.correct}`;
    $("drill-bad").textContent = `✗ ${stats.wrong}`;
    const total = stats.correct + stats.wrong;
    $("drill-acc").textContent = total ? t("percent", { n: Math.round((stats.correct / total) * 100) }) : "";
    $("drill-rt").textContent = stats.rtCount ? t("drill.seconds", { n: (stats.rtSum / stats.rtCount / 1000).toFixed(2) }) : "–";
    const overlay = $("drill-overlay");
    const waiting = phase === "idle" || phase === "paused";
    overlay.classList.toggle("hidden", !waiting);
    overlay.innerHTML = t(phase === "paused" ? "drill.paused" : "drill.start");
    const limit = opts.timeLimitOn ? t("drill.limit", { n: opts.timeLimit }) : t("drill.noLimit");
    const acc = opts.accidentals ? t("drill.accidentals") : "";
    $("drill-hint").textContent = `${t("range." + opts.range)}${acc} · ${limit} · ${t("drill.keys")}`;
    root.querySelector(".drill-timer").classList.toggle("off", !opts.timeLimitOn);
  }

  // --- Swift API -------------------------------------------------------------

  const origSetZoom = PT.app.setZoom;

  Object.assign(PT.app, {
    midi,
    /** "practice" | "drill". Mod değişince drill duraklar. */
    setMode(m) {
      m = m === "drill" ? "drill" : "practice";
      if (m === mode) return;
      if (mode === "drill") pause();
      mode = m;
      document.body.classList.toggle("mode-drill", mode === "drill");
      root.classList.toggle("hidden", mode !== "drill");
      if (mode === "drill" && (phase === "idle" || phase === "paused")) { draw(null); updateUI(); }
    },
    /** { timeLimitOn, timeLimit (sn), range: "treble"|"bass"|"both", accidentals, best, resetBest } */
    setDrillOptions(o = {}) {
      const prev = { ...opts };
      if (typeof o.timeLimitOn === "boolean") opts.timeLimitOn = o.timeLimitOn;
      if (Number.isFinite(Number(o.timeLimit)) && o.timeLimit !== null) opts.timeLimit = Math.max(0.5, Math.min(Number(o.timeLimit), 30));
      if (RANGES_ALL.includes(o.range)) opts.range = o.range;
      if (typeof o.accidentals === "boolean") opts.accidentals = o.accidentals;
      if (o.resetBest) stats.best = stats.streak;
      if (Number.isInteger(o.best) && o.best > stats.best) stats.best = o.best;
      const changed = Object.keys(opts).some((k) => opts[k] !== prev[k]);
      if (changed && mode === "drill") {
        if (phase === "running" || phase === "loading") nextNote(); // cezasız yeni nota, yeni ayarlarla
        else if (phase !== "feedback") draw(null);
      }
      updateUI();
    },
    setZoom(z) {
      origSetZoom(z);
      zoom = Math.max(0.5, Math.min(Number(z) || 1, 4)) / 1.5; // varsayılan (%150) = 1
      if (mode === "drill") draw(phase === "running" || phase === "feedback" ? current : null);
    },
    drillStart: start,
    drillPause: pause,
    drillReset: reset,
    /** Test/hata ayıklama için drill durumu */
    drillState() {
      return { mode, phase, current: current && { midi: current.midi, name: PT.notes.label(current), staff: current.staff },
        ...stats, avgMs: stats.rtCount ? Math.round(stats.rtSum / stats.rtCount) : null, opts: { ...opts } };
    },
  });

  PT.i18n.onChange(updateUI); // gösterilen cevap metni (en fazla FEEDBACK_MS) sonraki notada yenilenir
  updateUI();
})();
