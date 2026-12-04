// Akış modu zamanlayıcısı. Saf JS; OSMD/DOM bilmez.
// Konum "vuruş" cinsindendir (çeyrek nota = 1 vuruş); adım başlangıçları whole-note zaman damgalarından (x4) gelir.
// Dışarıdan düzenli aralıklarla tick(now) çağrılır; dönen olay listesini denetleyici (main.js) işler:
//   {type:"count", n}        geri sayım vuruşu (n = kalan vuruş, ör. 4,3,2,1)
//   {type:"go"}              geri sayım bitti, akış başladı
//   {type:"beat", down}      akış sırasında vuruş (metronom için; down = ölçü başı)
//   {type:"step", index, prev, wrap}  yeni adım etkin (prev = süresi dolan adım; wrap = döngü başa döndü, tur bitti)
//   {type:"end", prev}       parça (ya da aralık) bitti
window.PT = window.PT || {};
PT.Flow = class {
  constructor() {
    this.bpm = 60;
    this.state = "idle";      // idle | countin | playing | paused
    this.beats = [];          // adım başlangıçları (vuruş)
    this.endBeat = 0;
    this.downbeats = new Set(); // ölçü başı vuruşları (metronom vurgusu)
    this.range = null;        // döngü aralığı {from, to} (adım indeksleri, dahil)
    this.index = 0;
    this.pos = 0;
    this.last = 0;
  }

  /** stepTimes/endTime: whole-note; measureStarts: ölçü başlarının whole-note zamanları. */
  setTimeline(stepTimes, endTime, measureStarts = []) {
    this.beats = stepTimes.map((t) => t * 4);
    this.endBeat = endTime * 4;
    this.downbeats = new Set(measureStarts.map((t) => Math.round(t * 4 * 1000)));
    this.stop();
  }

  setRange(range) { this.range = range; }

  get active() { return this.state === "countin" || this.state === "playing"; }
  get from() { return this.range ? this.range.from : 0; }
  get to() { return this.range ? this.range.to : this.beats.length - 1; }
  stepEnd(i) { return i + 1 < this.beats.length ? this.beats[i + 1] : this.endBeat; }

  /** index adımından başlat; önce countBeats vuruşluk geri sayım. */
  start(index, countBeats, now) {
    if (!this.beats.length) return;
    this.index = Math.max(0, Math.min(index, this.beats.length - 1));
    this.pos = this.beats[this.index] - countBeats;
    this.last = now;
    this.state = countBeats > 0 ? "countin" : "playing";
    this._counted = Math.ceil(countBeats) + 1;
  }

  pause() { if (this.active) this.state = "paused"; }
  stop() { this.state = "idle"; }

  /** Şimdiki adımın bitmesine (bir sonraki adımın başlamasına) kalan süre, ms. */
  msToNext(now) {
    if (this.state !== "playing") return Infinity;
    const pos = this.pos + this._beatsFor(now - this.last);
    return ((this.stepEnd(this.index) - pos) * 60000) / this.bpm;
  }

  /** Geri sayımda: ilk adımın başlamasına kalan süre, ms. */
  msToStart(now) {
    if (this.state !== "countin") return Infinity;
    const pos = this.pos + this._beatsFor(now - this.last);
    return ((this.beats[this.index] - pos) * 60000) / this.bpm;
  }

  _beatsFor(ms) { return (ms / 1000) * (this.bpm / 60); }

  tick(now) {
    const ev = [];
    if (!this.active) { this.last = now; return ev; }
    const prev = this.pos;
    this.pos += this._beatsFor(Math.max(0, now - this.last));
    this.last = now;
    const start = this.beats[this.index];

    if (this.state === "countin") {
      // Kalan vuruş sayısı değiştikçe bir "count" olayı (ilk vuruş başlatma anında)
      const left = Math.ceil(start - this.pos - 1e-9);
      if (left > 0 && left < this._counted) { this._counted = left; ev.push({ type: "count", n: left }); }
      if (this.pos < start) return ev;
      this.state = "playing";
      ev.push({ type: "go" });
      if (this._isDown(start)) ev.push({ type: "beat", down: true });
      return ev;
    }

    // Vuruş geçişleri (metronom)
    for (let b = Math.floor(prev) + 1; b <= this.pos; b++) ev.push({ type: "beat", down: this._isDown(b) });

    for (let guard = 0; guard < 10000; guard++) {
      const end = this.stepEnd(this.to);
      if (this.pos >= end && this.index >= this.to) {
        if (this.range) {
          const over = this.pos - end;
          const p = this.index;
          this.index = this.from;
          this.pos = this.beats[this.from] + Math.min(over, this.stepEnd(this.from) - this.beats[this.from]);
          ev.push({ type: "step", index: this.index, prev: p, wrap: true });
          continue;
        }
        ev.push({ type: "end", prev: this.index });
        this.state = "idle";
        break;
      }
      const next = this.index + 1;
      if (next <= this.to && this.pos >= this.beats[next]) {
        ev.push({ type: "step", index: next, prev: this.index, wrap: false });
        this.index = next;
        continue;
      }
      break;
    }
    return ev;
  }

  _isDown(b) { return this.downbeats.has(Math.round(b * 1000)); }
};
