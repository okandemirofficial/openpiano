// 88 tuşlu ekran klavyesi: beklenen / basılan (doğru-yanlış) tuşları gösterir.
window.PT = window.PT || {};
PT.Keyboard = class {
  constructor(root, { low = 21, high = 108, onPress } = {}) {
    this.low = low; this.high = high;
    this.keys = new Map();
    const wrap = document.createElement("div");
    wrap.className = "keys";
    root.appendChild(wrap);

    const whiteCount = [...this.range()].filter((m) => !PT.notes.isBlack(m)).length;
    const ww = 100 / whiteCount;
    let wi = 0;
    for (const m of this.range()) {
      const el = document.createElement("div");
      const black = PT.notes.isBlack(m);
      el.className = "key " + (black ? "black" : "white");
      el.dataset.name = PT.notes.midiName(m);
      if (m % 12 === 0) { el.classList.add("c-label"); el.dataset.label = el.dataset.name; }
      if (black) {
        el.style.left = `calc(${wi * ww}% - ${ww * 0.3}%)`;
        el.style.width = `${ww * 0.6}%`;
      } else {
        el.style.left = `${wi * ww}%`;
        el.style.width = `${ww}%`;
        wi++;
      }
      if (onPress) {
        el.addEventListener("mousedown", (e) => { e.preventDefault(); onPress(m, true); });
        el.addEventListener("mouseup", () => onPress(m, false));
        el.addEventListener("mouseleave", (e) => { if (e.buttons) onPress(m, false); });
      }
      wrap.appendChild(el);
      this.keys.set(m, el);
    }
  }
  *range() { for (let m = this.low; m <= this.high; m++) yield m; }

  /** Dil değişince tuş etiketlerini (Do/C) yeniler. */
  relabel() {
    for (const [m, el] of this.keys) {
      if (!el.classList.contains("expected")) el.dataset.name = PT.notes.midiName(m);
      if (m % 12 === 0) el.dataset.label = PT.notes.midiName(m);
    }
  }
  /** expected: Map<midi, label> */
  setExpected(expected) {
    for (const [m, el] of this.keys) {
      const label = expected.get(m);
      el.classList.toggle("expected", label !== undefined);
      el.dataset.name = label ?? PT.notes.midiName(m);
    }
  }
  /** state: "ok" | "bad" | "neutral" */
  down(midi, state) {
    const el = this.keys.get(midi); if (!el) return;
    el.classList.remove("ok", "bad");
    el.classList.add("down");
    if (state !== "neutral") el.classList.add(state);
  }
  up(midi) {
    const el = this.keys.get(midi); if (!el) return;
    el.classList.remove("down", "ok", "bad");
  }
};
