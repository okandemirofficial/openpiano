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
    this.scrollToCursor(false);
  }

  next() {
    if (this.endReached) return;
    this.cursor.next();
    this.index++;
    this.scrollToCursor(true);
  }

  scrollToCursor(smooth) {
    const r = this.stepRects[this.index];
    if (!r) return;
    const top = this.scrollEl.scrollTop, h = this.scrollEl.clientHeight, m = 40;
    if (r.y < top + m || r.y + r.h > top + h - m) {
      this.scrollEl.scrollTo({ top: Math.max(0, r.y - h * 0.25), behavior: smooth ? "smooth" : "auto" });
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
};
