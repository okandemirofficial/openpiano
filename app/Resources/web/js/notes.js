// Nota adları (solfej, Do4 = orta Do = MIDI 60)
window.PT = window.PT || {};
PT.notes = (() => {
  const CHROMATIC = ["Do", "Do♯", "Re", "Re♯", "Mi", "Fa", "Fa♯", "Sol", "Sol♯", "La", "La♯", "Si"];
  const STEP_NAMES = { 0: "Do", 2: "Re", 4: "Mi", 5: "Fa", 7: "Sol", 9: "La", 11: "Si" };
  const BLACK = new Set([1, 3, 6, 8, 10]);

  const octaveOf = (midi) => Math.floor(midi / 12) - 1;

  return {
    isBlack: (midi) => BLACK.has(midi % 12),
    /** Yazımı bilinmeyen (MIDI'den gelen) nota: diyez ile */
    midiName: (midi) => CHROMATIC[midi % 12] + octaveOf(midi),
    /** Partisyondaki yazımıyla: fundamental 0..11 (C=0), alter yarım ton */
    spelled(midi, fundamental) {
      const name = STEP_NAMES[fundamental];
      if (name === undefined) return this.midiName(midi);
      // Si♯ / Do♭ gibi durumlarda oktav doğru çıksın diye alter'i en yakın değere indir
      let alter = ((midi - fundamental) % 12 + 12) % 12;
      if (alter > 6) alter -= 12;
      const acc = alter > 0 ? "♯".repeat(alter) : "♭".repeat(-alter);
      return name + acc + octaveOf(midi - alter);
    },
  };
})();
