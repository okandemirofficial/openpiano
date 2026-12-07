// Adım eşleştirme mantığı. Saf JS; OSMD/DOM bilmez.
window.PT = window.PT || {};
PT.Practice = class {
  constructor() { this.resetStats(); this.setTargets([], new Set()); }

  resetStats() { this.correct = 0; this.wrong = 0; this.missed = 0; }

  /** İstatistik anlık görüntüsü (döngü turu farkı hesabı için). */
  snapshot() { return { correct: this.correct, wrong: this.wrong, missed: this.missed }; }

  /** Akış modu: adım süresi doldu; basılmamış hedefleri kaçırıldı say ve döndür. */
  expire() {
    const missed = this.pending;
    this.missed += missed.length;
    return missed;
  }

  /** Akış modu erken basma: hedefi (varsa) önceden isabetli işaretle. */
  preHit(midi) {
    const t = this.targets.get(midi);
    if (!t || t.hit) return false;
    t.hit = true;
    this.correct++;
    return true;
  }

  /** targets: [{midi, staff, fund, ...}], ignore: diğer elin notaları (yanlış sayılmaz) */
  setTargets(targets, ignore) {
    this.targets = new Map();
    for (const t of targets) if (!this.targets.has(t.midi)) this.targets.set(t.midi, { ...t, hit: false });
    this.ignore = ignore;
    this.mistakesHere = 0;
  }

  /** Yeniden çizimden sonra: aynı adımın hedeflerini isabet bilgisini koruyarak yenile. */
  refreshTargets(targets, ignore) {
    const hits = new Set([...this.targets.values()].filter((t) => t.hit).map((t) => t.midi));
    const mistakes = this.mistakesHere;
    this.setTargets(targets, ignore);
    for (const m of hits) if (this.targets.has(m)) this.targets.get(m).hit = true;
    this.mistakesHere = mistakes;
  }

  get isEmpty() { return this.targets.size === 0; }
  get pending() { return [...this.targets.values()].filter((t) => !t.hit); }
  get hits() { return [...this.targets.values()].filter((t) => t.hit); }

  /** @returns {"hit"|"complete"|"repeat"|"ignored"|"wrong"} */
  noteOn(midi) {
    const t = this.targets.get(midi);
    if (t) {
      if (t.hit) return "repeat";
      t.hit = true;
      this.correct++;
      return this.pending.length === 0 ? "complete" : "hit";
    }
    if (this.ignore.has(midi)) return "ignored";
    this.wrong++;
    this.mistakesHere++;
    return "wrong";
  }
};
