// Nota adları: Türkçede solfej (Do4), İngilizcede harf (C4); orta Do = MIDI 60. Dil: PT.i18n.lang
window.PT = window.PT || {};
PT.notes = (() => {
  const CHROMATIC = {
    tr: ["Do", "Do♯", "Re", "Re♯", "Mi", "Fa", "Fa♯", "Sol", "Sol♯", "La", "La♯", "Si"],
    en: ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"],
  };
  const STEP_NAMES = {
    tr: { 0: "Do", 2: "Re", 4: "Mi", 5: "Fa", 7: "Sol", 9: "La", 11: "Si" },
    en: { 0: "C", 2: "D", 4: "E", 5: "F", 7: "G", 9: "A", 11: "B" },
  };
  const lang = () => (PT.i18n && PT.i18n.lang === "tr" ? "tr" : "en");
  const BLACK = new Set([1, 3, 6, 8, 10]);

  const octaveOf = (midi) => Math.floor(midi / 12) - 1;

  return {
    isBlack: (midi) => BLACK.has(midi % 12),
    /** Yazımı bilinmeyen (MIDI'den gelen) nota: diyez ile */
    midiName: (midi) => CHROMATIC[lang()][midi % 12] + octaveOf(midi),
    /** Partisyondaki yazımıyla: fundamental 0..11 (C=0), alter yarım ton */
    spelled(midi, fundamental) {
      const name = STEP_NAMES[lang()][fundamental];
      if (name === undefined) return this.midiName(midi);
      // Si♯ / Do♭ gibi durumlarda oktav doğru çıksın diye alter'i en yakın değere indir
      let alter = ((midi - fundamental) % 12 + 12) % 12;
      if (alter > 6) alter -= 12;
      const acc = alter > 0 ? "♯".repeat(alter) : "♭".repeat(-alter);
      return name + acc + octaveOf(midi - alter);
    },
    /** Hedef nota nesnesinin ({midi, fund}) etkin dildeki adı; dil değişse de güncel kalır. */
    label(t) { return t.fund === undefined ? this.midiName(t.midi) : this.spelled(t.midi, t.fund); },
  };
})();
