// OpenSheetMusicDisplay sarmalayıcısı: render, cursor adımları, nota renklendirme, tıklayarak konumlama.
// Practice mantığı OSMD'yi bilmez; sadece bu sınıfın verdiği "target" listesini kullanır.
window.PT = window.PT || {};
PT.ScoreView = class {
  constructor(container, scrollEl) {
    this.container = container;
    this.scrollEl = scrollEl;
    this.osmd = new opensheetmusicdisplay.OpenSheetMusicDisplay(container, {
      backend: "svg",
      autoResize: false,          // resize'ı kendimiz yönetiyoruz (renkleri/konumu korumak için)
      drawTitle: true,
      drawPartNames: false,
      drawPartAbbreviations: false,
      followCursor: false,
      disableCursor: false,
      cursorsOptions: [{ type: 0, color: "#2f7cf6", alpha: 0.28, follow: false }],
    });
    this.index = 0;          // cursor adım indeksi
    this.total = 0;          // toplam adım
    this.stepStaves = [];    // her adımda çalınacak notası olan porteler
    this.stepRects = [];     // her adımın cursor kutusu (scrollEl koordinatlarında)
    this.stepTimes = [];     // her adımın başlangıç zamanı (whole-note; OSMD enrolled timestamp)
    this.stepMeasures = [];  // her adımın ölçü indeksi (0 tabanlı)
    this.stepNotes = [];     // her adımın hedefleri {midi, staff, fund} (cursor'u oynatmadan erişim için)
    this.endTime = 0;        // parçanın bitiş zamanı (whole-note)
    this.decorations = new Map(); // adım -> { staves:Set, notes: Map<midi, cls>, els:[] }
    this.loopRange = null;   // vurgulanan ölçü aralığı {a, b} (0 tabanlı, dahil)
    this.loaded = false;
    this.zoom = 1;
    this._rowY = null;       // en son hizalanan satırın (system) üstü
    this.ghosts = new Map(); // midi -> { el, timer } — yanlış basılan notaların geçici çizimi
  }

  /** Nota boyutu; bir sonraki render'da uygulanır. OSMD satırları yeni boyuta göre yeniden dizer
   *  (büyüdükçe satır başına daha az ölçü). Kağıdın max-width'i de --zoom ile ölçeklenir. */
  setZoom(z) {
    this.zoom = z;
    document.documentElement.style.setProperty("--zoom", z);
  }

  get cursor() { return this.osmd.cursor; }
  get measureCount() { return this.osmd.Sheet ? this.osmd.Sheet.SourceMeasures.length : 0; }
  get currentMeasure() { return this.loaded ? this.cursor.Iterator.CurrentMeasureIndex + 1 : 0; }
  get endReached() { return this.cursor.Iterator.EndReached; }

  /**
   * Notayı yükler. Üst üste gelen çağrılar sıraya alınır: iki osmd.load aynı anda çalışırsa biri
   * diğerinin cursor'unu yarım bırakır. Bu arada daha yeni bir yükleme istendiyse eskisi atlanır
   * ve `false` döner (çağıran sonrasını yapmamalı).
   */
  load(content) {
    const seq = (this._loadSeq = (this._loadSeq || 0) + 1);
    const run = async () => {
      if (seq !== this._loadSeq) return false;
      this.loaded = false;
      this.decorations.clear();
      await this.osmd.load(content);
      if (seq !== this._loadSeq) return false;
      this.loaded = true;
      this.render(0);
      return true;
    };
    this._loading = (this._loading || Promise.resolve()).catch(() => {}).then(run);
    return this._loading;
  }

  get title() {
    const t = this.osmd.Sheet && this.osmd.Sheet.TitleString;
    return t || "";
  }

  /** Yeniden çizer ve cursor'u `index`'e geri götürür. */
  render(index = this.index) {
    if (!this.loaded) return;
    this.clearGhosts();
    this.osmd.zoom = this.zoom;
    this.osmd.render();
    if (!this.osmd.cursor) this.osmd.enableOrDisableCursors(true);
    this.cursor.show();
    this._scan();
    this._drawLoop();
    this.goTo(index);
  }

  /** Tüm adımları gez: kutuları önbelleğe al, kayıtlı renkleri uygula. */
  _scan() {
    this.cursor.reset();
    this.stepRects = [];
    this.stepStaves = [];
    this.stepTimes = [];
    this.stepMeasures = [];
    this.stepNotes = [];
    let i = 0;
    while (!this.cursor.Iterator.EndReached) {
      const raw = this._rawTargets();
      this.stepRects.push(this._cursorRect());
      this.stepStaves.push(new Set(raw.map((t) => t.staff)));
      this.stepTimes.push(this._now());
      this.stepMeasures.push(this.cursor.Iterator.CurrentMeasureIndex);
      this.stepNotes.push(raw.map(({ midi, staff, fund }) => ({ midi, staff, fund })));
      const deco = this.decorations.get(i);
      if (deco) this._applyDeco(deco, raw);
      this.cursor.next();
      i++;
    }
    this.total = i;
    // Bitiş: iterator sonunda zaman damgası son notanın bitişini verir; yoksa son ölçünün sonu
    const ms = this.osmd.Sheet.SourceMeasures;
    const last = ms[ms.length - 1];
    const fallback = last ? last.AbsoluteTimestamp.RealValue + last.Duration.RealValue : 0;
    this.endTime = Math.max(this._now() || 0, fallback, i ? this.stepTimes[i - 1] : 0);
    this.cursor.reset();
    this.index = 0;
  }

  _now() {
    const t = this.cursor.Iterator.CurrentEnrolledTimestamp;
    return t ? t.RealValue : 0;
  }

  /** Ölçünün tartımı (ör. 3/4 -> {num:3, den:4}). */
  timeSignature(measureIdx) {
    const m = this.osmd.Sheet && this.osmd.Sheet.SourceMeasures[measureIdx];
    const ts = m && m.ActiveTimeSignature;
    return ts ? { num: ts.Numerator, den: ts.Denominator } : { num: 4, den: 4 };
  }

  /** Ölçü aralığının (0 tabanlı, dahil) adım aralığı; adımı yoksa null. */
  stepsOfMeasures(a, b) {
    let from = -1, to = -1;
    this.stepMeasures.forEach((m, i) => { if (m >= a && m <= b) { if (from < 0) from = i; to = i; } });
    return from < 0 ? null : { from, to };
  }

  _cursorRect() {
    const el = this.cursor.cursorElement;
    const r = el.getBoundingClientRect();
    const s = this.scrollEl.getBoundingClientRect();
    return { x: r.left - s.left + this.scrollEl.scrollLeft, y: r.top - s.top + this.scrollEl.scrollTop, w: r.width, h: r.height };
  }

  goTo(index) {
    index = Math.max(0, Math.min(index, this.total));
    this.cursor.reset();
    for (let k = 0; k < index; k++) this.cursor.next();
    this.index = index;
    this._rowY = null; // atlamadan sonra satırı her zaman yeniden hizala
    this.scrollToCursor(false);
  }

  next() {
    if (this.endReached) return;
    this.cursor.next();
    this.index++;
    this.scrollToCursor(true);
  }

  /**
   * Cursor'un satırını görünümde hizalar: yeni satıra geçince (ya da cursor görünüm dışına
   * çıkınca) satırın üstünü ekranın üst kısmına taşır. Satır ekrandan geniş/yüksekse
   * (büyük zoom) yatayda da cursor'u takip eder.
   */
  scrollToCursor(smooth) {
    const r = this.stepRects[this.index];
    if (!r) return;
    const el = this.scrollEl;
    const top = el.scrollTop, h = el.clientHeight, left = el.scrollLeft, w = el.clientWidth;
    let newTop = top, newLeft = left;

    const rowChanged = this._rowY === null || Math.abs(r.y - this._rowY) > 4;
    const outV = r.y < top + 8 || r.y + Math.min(r.h, h) > top + h - 8;
    if (rowChanged || outV) {
      // Küçük satırda üstte biraz önceki satır görünsün (%25), büyük satırda üste yasla.
      const margin = Math.max(12, Math.min(h * 0.25, (h - r.h) * 0.3));
      newTop = Math.max(0, r.y - margin);
    }
    this._rowY = r.y;

    const m = Math.min(80, w * 0.15);
    if (el.scrollWidth > w + 1 && (r.x < left + m || r.x + r.w > left + w - m)) {
      newLeft = Math.max(0, r.x - w * 0.3);
    }
    if (Math.abs(newTop - top) > 2 || Math.abs(newLeft - left) > 2) {
      el.scrollTo({ top: newTop, left: newLeft, behavior: smooth ? "smooth" : "auto" });
    }
  }

  /** Tıklanan noktaya (client koordinatı) en yakın adım. */
  stepAt(clientX, clientY) {
    const s = this.scrollEl.getBoundingClientRect();
    const x = clientX - s.left + this.scrollEl.scrollLeft;
    const y = clientY - s.top + this.scrollEl.scrollTop;
    let best = -1, bestD = Infinity;
    this.stepRects.forEach((r, i) => {
      const inRow = y >= r.y - 10 && y <= r.y + r.h + 10;
      const dx = Math.abs(x - (r.x + r.w / 2));
      const dy = inRow ? 0 : Math.min(Math.abs(y - r.y), Math.abs(y - r.y - r.h));
      const d = dx + dy * 10;
      if (d < bestD) { bestD = d; best = i; }
    });
    return best;
  }

  /** Cursor altında yeni başlayan (çalınması gereken) notalar. */
  _rawTargets() {
    const out = [];
    for (const g of this.cursor.GNotesUnderCursor()) {
      const n = g.sourceNote;
      if (!n || n.isRest() || !n.Pitch || n.IsGraceNote) continue;
      const tie = n.NoteTie;
      if (tie && tie.StartNote && tie.StartNote !== n) continue; // bağın devamı: basılı tutuluyor
      const midi = n.halfTone + 12;
      const staff = n.ParentStaff ? n.ParentStaff.idInMusicSheet : 0;
      out.push({ midi, staff, g, fund: n.Pitch.FundamentalNote }); // ad: PT.notes.label(t) (dile göre)
    }
    return out;
  }

  targets() { return this.loaded && !this.endReached ? this._rawTargets() : []; }

  _colorTargets(targets, cls) {
    for (const t of targets) {
      const el = t.g.getSVGGElement && t.g.getSVGGElement();
      if (!el) continue;
      el.classList.remove(...PT.ScoreView.CLASSES);
      if (cls) el.classList.add(cls);
    }
  }

  color(targets, cls) { this._colorTargets(targets, cls); }

  /**
   * Mevcut adımı kalıcı olarak işaretle (yeniden çizimde de korunur). Aynı adıma farklı
   * sınıflarla birden çok kez çağrılabilir (ör. akışta isabet + kaçırılan notalar).
   * Hedef notalar midi ile eşlenir; aynı midi'nin tüm verilen portelerdeki kopyaları boyanır.
   */
  decorate(targets, cls) {
    if (!targets.length) return;
    let deco = this.decorations.get(this.index);
    if (!deco) { deco = { staves: new Set(), notes: new Map(), els: [] }; this.decorations.set(this.index, deco); }
    for (const t of targets) { deco.staves.add(t.staff); deco.notes.set(t.midi, cls); }
    this._applyDeco(deco, this.targets());
  }

  _applyDeco(deco, raw) {
    deco.els = [];
    for (const t of raw) {
      if (!deco.staves.has(t.staff) || !deco.notes.has(t.midi)) continue;
      this._colorTargets([t], deco.notes.get(t.midi));
      const el = t.g.getSVGGElement && t.g.getSVGGElement();
      if (el) deco.els.push(el);
    }
  }

  clearDecorations() {
    const sel = PT.ScoreView.CLASSES.map((c) => "." + c).join(",");
    for (const el of this.container.querySelectorAll(sel)) el.classList.remove(...PT.ScoreView.CLASSES);
    this.decorations.clear();
  }

  /** [from, to] adımlarının işaretlerini sil (döngüde her turda temiz başlamak için). */
  clearDecorationsRange(from, to) {
    for (const [k, deco] of [...this.decorations]) {
      if (k < from || k > to) continue;
      for (const el of deco.els) el.classList.remove(...PT.ScoreView.CLASSES);
      this.decorations.delete(k);
    }
  }

  forgetFrom(index) {
    for (const k of [...this.decorations.keys()]) if (k >= index) this.decorations.delete(k);
  }

  // --- Döngü vurgusu (seçili ölçülerin arkasında hafif dikdörtgenler) -------

  setLoopHighlight(range) {
    this.loopRange = range;
    this._drawLoop();
  }

  _drawLoop() {
    for (const el of this.container.querySelectorAll(".pt-loop")) el.remove();
    const svg = this.container.querySelector("svg");
    const gs = this.osmd.GraphicSheet;
    if (!this.loaded || !this.loopRange || !svg || !gs) return;
    const NS = "http://www.w3.org/2000/svg";
    for (let mi = this.loopRange.a; mi <= this.loopRange.b; mi++) {
      const row = (gs.MeasureList[mi] || []).filter((gm) => gm && gm.stave);
      if (!row.length) continue;
      const st = row.map((gm) => gm.stave);
      const sp = st[0].getSpacingBetweenLines ? st[0].getSpacingBetweenLines() : 10;
      const x = Math.min(...st.map((s) => s.getNoteStartX ? Math.min(s.getX(), s.getNoteStartX()) : s.getX()));
      const x2 = Math.max(...st.map((s) => s.getX() + s.getWidth()));
      const y = Math.min(...st.map((s) => s.getYForLine(0))) - sp * 1.5;
      const y2 = Math.max(...st.map((s) => s.getYForLine(4))) + sp * 1.5;
      const r = document.createElementNS(NS, "rect");
      r.setAttribute("class", "pt-loop" + (mi === this.loopRange.a ? " pt-loop-a" : "") + (mi === this.loopRange.b ? " pt-loop-b" : ""));
      Object.entries({ x, y, width: x2 - x, height: y2 - y }).forEach(([k, v]) => r.setAttribute(k, v));
      svg.insertBefore(r, svg.firstChild);
    }
  }

  // --- Hayalet nota (yanlış basılan notayı mevcut adımın sütununda kırmızı halka olarak gösterir) ---

  /** Ölçüdeki etkin donanım (diyez +, bemol -). Nota başından geriye doğru son KeyInstruction. */
  _keyAt(measureIdx, staff) {
    const ms = this.osmd.Sheet.SourceMeasures;
    for (let m = Math.min(measureIdx, ms.length - 1); m >= 0; m--) {
      const e = ms[m].FirstInstructionsStaffEntries[staff] || ms[m].FirstInstructionsStaffEntries[0];
      const k = e && e.Instructions.find((i) => "keyType" in i);
      if (k) return k.Key;
    }
    return 0;
  }

  /** Porte (graphical measure), anahtar ve dizek konumu hesabı için mevcut ölçünün portelerini döner. */
  _ghostStaves() {
    const mi = this.cursor.Iterator.CurrentMeasureIndex;
    const row = this.osmd.GraphicSheet && this.osmd.GraphicSheet.MeasureList[mi];
    if (!row) return [];
    return row.filter((gm) => gm && gm.stave && gm.InitiallyActiveClef).map((gm) => ({
      gm, staff: gm.ParentStaff ? gm.ParentStaff.idInMusicSheet : 0, clef: gm.InitiallyActiveClef, mi,
    }));
  }

  /** Notayı (midi) verilen porte için yaz: diyatonik konum (üst çizgiden aşağı yarım aralık) + arıza. */
  _placeOn(midi, st) {
    const key = this._keyAt(st.mi, st.staff);
    const useFlats = key < 0;
    const pc = midi % 12;
    // Do Re Mi Fa Sol La Si = 0..6 ; siyah tuşlar donanıma göre diyez ya da bemol yazılır
    const SHARP = [[0,0],[0,1],[1,0],[1,1],[2,0],[3,0],[3,1],[4,0],[4,1],[5,0],[5,1],[6,0]];
    const FLAT  = [[0,0],[1,-1],[1,0],[2,-1],[2,0],[3,0],[4,-1],[4,0],[5,-1],[5,0],[6,-1],[6,0]];
    const [step, alter] = (useFlats ? FLAT : SHARP)[pc];
    const octave = Math.floor((midi - alter) / 12) - 1;
    const clef = st.clef;
    const ref = clef.ClefType === 1 ? 3 * 7 + 3 : clef.ClefType === 2 ? 4 * 7 : 4 * 7 + 4; // Fa3 / Do4 / Sol4
    const written = octave * 7 + step - (clef.OctaveOffset || 0) * 7;
    const pos = (5 - (clef.Line || 2)) * 2 - (written - ref);
    // Donanımın bu basamağa verdiği değişiklik
    const SH = [3, 0, 4, 1, 5, 2, 6], FL = [6, 2, 5, 1, 4, 0, 3];
    const keyAlter = key > 0 ? (SH.slice(0, key).includes(step) ? 1 : 0) : key < 0 ? (FL.slice(0, -key).includes(step) ? -1 : 0) : 0;
    const acc = alter === keyAlter ? "" : alter > 0 ? "♯" : alter < 0 ? "♭" : "♮";
    return { pos, acc };
  }

  /**
   * Yanlış basılan notayı mevcut adımın sütununa (beklenen notayla aynı hizaya) kırmızı halka olarak çizer;
   * gerekirse ek çizgiler ve arıza da eklenir. `allowStaff(staff)` hangi portelere çizilebileceğini söyler
   * (el filtresi); uygun olanlardan notanın en rahat oturduğu (orta çizgiye en yakın) porte seçilir.
   * Halka adım değişene kadar (clearGhosts) kalır.
   */
  showGhost(midi, allowStaff = () => true) {
    if (!this.loaded || this.endReached) return;
    const svg = this.container.querySelector("svg");
    const cur = this.cursor.cursorElement;
    if (!svg || !cur) return;
    let staves = this._ghostStaves();
    const allowed = staves.filter((s) => allowStaff(s.staff));
    if (allowed.length) staves = allowed;
    if (!staves.length) return;
    let best = null;
    for (const st of staves) {
      const p = this._placeOn(midi, st);
      const d = Math.abs(p.pos - 4);
      if (!best || d < best.d) best = { st, p, d };
    }
    const { st, p } = best;
    const stave = st.gm.stave;
    const sp = stave.getSpacingBetweenLines ? stave.getSpacingBetweenLines() : 10;
    const y = stave.getYForLine(0) + (p.pos * sp) / 2;

    // Cursor kutusunun ortası (ekran) -> SVG koordinatı
    const r = cur.getBoundingClientRect();
    const inv = svg.getScreenCTM().inverse();
    const pt = svg.createSVGPoint();
    pt.x = r.left + r.width / 2; pt.y = r.top;
    let x = pt.matrixTransform(inv).x;
    // Aynı konumda birden fazla yanlış nota (ör. Fa ve Fa#): çakışmasın diye sağa diz
    while ([...this.ghosts.values()].some((g) => g.stave === stave && g.x === x && Math.abs(g.pos - p.pos) < 2)) x += sp * 2.6;

    this.hideGhost(midi, 0);
    const NS = "http://www.w3.org/2000/svg";
    const mk = (tag, attrs) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
    const g = mk("g", { class: "pt-ghost" });
    const top = stave.getYForLine(0);
    // Ek çizgiler: portenin üstü (pos <= -2) ve altı (pos >= 10)
    for (let q = -2; q >= p.pos; q -= 2) g.appendChild(mk("line", { x1: x - sp * 1.4, x2: x + sp * 1.4, y1: top + (q * sp) / 2, y2: top + (q * sp) / 2, class: "pt-ghost-ledger" }));
    for (let q = 10; q <= p.pos; q += 2) g.appendChild(mk("line", { x1: x - sp * 1.4, x2: x + sp * 1.4, y1: top + (q * sp) / 2, y2: top + (q * sp) / 2, class: "pt-ghost-ledger" }));
    g.appendChild(mk("circle", { cx: x, cy: y, r: sp * 0.72, "stroke-width": sp * 0.22, class: "pt-ghost-ring" }));
    if (p.acc) {
      const t = mk("text", { x: x - sp * 1.1, y: y + sp * 0.5, "font-size": sp * 1.9, "text-anchor": "end", class: "pt-ghost-acc" });
      t.textContent = p.acc;
      g.appendChild(t);
    }
    svg.appendChild(g);
    this.ghosts.set(midi, { el: g, stave, pos: p.pos, x, shown: performance.now() });
  }

  /** Hayalet notayı sil; en az `minMs` görünür kalsın ki hızlı basışlar da fark edilsin. */
  hideGhost(midi, minMs = 700) {
    const g = this.ghosts.get(midi);
    if (!g) return;
    const wait = Math.max(0, minMs - (performance.now() - g.shown));
    this.ghosts.delete(midi);
    if (!minMs) { g.el.remove(); return; }
    setTimeout(() => { g.el.classList.add("out"); setTimeout(() => g.el.remove(), 250); }, wait);
  }

  clearGhosts() {
    for (const el of this.container.querySelectorAll(".pt-ghost")) el.remove(); // sönmekte olanlar dahil
    this.ghosts.clear();
  }
};
PT.ScoreView.CLASSES = ["pt-hit", "pt-done", "pt-mistake", "pt-wrong", "pt-miss"];
