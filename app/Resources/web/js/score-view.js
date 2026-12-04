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
    this.decorations = new Map(); // adım -> { cls, staves:Set }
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

  async load(content) {
    this.loaded = false;
    this.decorations.clear();
    await this.osmd.load(content);
    this.loaded = true;
    this.render(0);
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
    this.goTo(index);
  }

  /** Tüm adımları gez: kutuları önbelleğe al, kayıtlı renkleri uygula. */
  _scan() {
    this.cursor.reset();
    this.stepRects = [];
    this.stepStaves = [];
    let i = 0;
    while (!this.cursor.Iterator.EndReached) {
      this.stepRects.push(this._cursorRect());
      this.stepStaves.push(new Set(this._rawTargets().map((t) => t.staff)));
      const deco = this.decorations.get(i);
      if (deco) this._colorTargets(this._rawTargets().filter((t) => deco.staves.has(t.staff)), deco.cls);
      this.cursor.next();
      i++;
    }
    this.total = i;
    this.cursor.reset();
    this.index = 0;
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
      out.push({ midi, staff, g, name: PT.notes.spelled(midi, n.Pitch.FundamentalNote) });
    }
    return out;
  }

  targets() { return this.loaded && !this.endReached ? this._rawTargets() : []; }

  _colorTargets(targets, cls) {
    for (const t of targets) {
      const el = t.g.getSVGGElement && t.g.getSVGGElement();
      if (!el) continue;
      el.classList.remove("pt-hit", "pt-done", "pt-mistake", "pt-wrong");
      if (cls) el.classList.add(cls);
    }
  }

  color(targets, cls) { this._colorTargets(targets, cls); }

  /** Mevcut adımı kalıcı olarak işaretle (yeniden çizimde de korunur). */
  decorate(targets, cls) {
    this.decorations.set(this.index, { cls, staves: new Set(targets.map((t) => t.staff)) });
    this._colorTargets(targets, cls);
  }

  clearDecorations() {
    for (const el of this.container.querySelectorAll(".pt-hit,.pt-done,.pt-mistake,.pt-wrong")) {
      el.classList.remove("pt-hit", "pt-done", "pt-mistake", "pt-wrong");
    }
    this.decorations.clear();
  }

  forgetFrom(index) {
    for (const k of [...this.decorations.keys()]) if (k >= index) this.decorations.delete(k);
  }

  // --- Hayalet nota (yanlış basılan notayı mevcut adımın sağında gösterir) ---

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
   * Yanlış basılan notayı mevcut adımın hemen sağına çizer: nota başı, gerekirse ek çizgiler ve arıza,
   * kırmızı olarak. `allowStaff(staff)` hangi portelere çizilebileceğini söyler (el filtresi);
   * uygun olanlardan notanın en rahat oturduğu (orta çizgiye en yakın) porte seçilir.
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

    // Cursor kutusunun sağ kenarı (ekran) -> SVG koordinatı
    const r = cur.getBoundingClientRect();
    const inv = svg.getScreenCTM().inverse();
    const pt = svg.createSVGPoint();
    pt.x = r.right; pt.y = r.top;
    let x = pt.matrixTransform(inv).x + sp * 2.2;
    // Aynı anda basılı birden fazla yanlış nota: çakışmasın diye sağa diz
    while ([...this.ghosts.values()].some((g) => g.stave === stave && g.x === x && Math.abs(g.pos - p.pos) < 2)) x += sp * 2.2;

    this.hideGhost(midi, 0);
    const NS = "http://www.w3.org/2000/svg";
    const mk = (tag, attrs) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
    const g = mk("g", { class: "pt-ghost" });
    const top = stave.getYForLine(0);
    // Ek çizgiler: portenin üstü (pos <= -2) ve altı (pos >= 10)
    for (let q = -2; q >= p.pos; q -= 2) g.appendChild(mk("line", { x1: x - sp * 1.1, x2: x + sp * 1.1, y1: top + (q * sp) / 2, y2: top + (q * sp) / 2, class: "pt-ghost-ledger" }));
    for (let q = 10; q <= p.pos; q += 2) g.appendChild(mk("line", { x1: x - sp * 1.1, x2: x + sp * 1.1, y1: top + (q * sp) / 2, y2: top + (q * sp) / 2, class: "pt-ghost-ledger" }));
    g.appendChild(mk("ellipse", { cx: x, cy: y, rx: sp * 0.66, ry: sp * 0.48, transform: `rotate(-20 ${x} ${y})`, class: "pt-ghost-head" }));
    if (p.acc) {
      const t = mk("text", { x: x - sp * 1.05, y: y + sp * 0.5, "font-size": sp * 1.9, "text-anchor": "end", class: "pt-ghost-acc" });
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
