# Open Piano

A macOS app for learning piano pieces with a MIDI keyboard. Take a photo or scan of sheet music, turn it into a playable score **locally** (no cloud service) with optical music recognition (OMR), then practice it step by step: the app waits for the right notes, colours what you played and shows where you went wrong.

> The app is still an early, personal project. The user interface is available in **English and Turkish**: it follows your macOS language (Turkish if macOS is set to Turkish, English otherwise), and you can change it under **Settings → Language**. Note names follow the language too: letter names in English (C4, D4…), solfège in Turkish (Do4, Re4…).

![Practice mode with a MIDI keyboard connected: correct notes are green, the wrong note is circled in red and the status bar shows what was played instead](docs/screenshots/practice.png)

## Features

- **Sheet music from a picture (local OMR).** Drop a PNG/JPEG/HEIC/TIFF of a score on the window. [homr](https://github.com/liebharc/homr) (ONNX models running on your Mac) converts it to MusicXML, and the result goes into your library. You can show the original image next to the score to check the recognition.
- **MusicXML import.** `.musicxml`, `.xml` and compressed `.mxl` files open directly, without OMR.
- **Practice mode.** The cursor waits under the next notes and the on-screen keyboard shows them in blue. Correct notes turn green; a chord moves on once every note in it is played. A wrong note does **not** advance and stays marked in red at the expected note's position until the step changes. Tied continuation notes and rest-only steps are skipped.
- **Hand selection.** Both hands, right hand only (upper staff) or left hand only (lower staff). Notes of the other hand are not counted as mistakes.
- **Flow mode.** Instead of waiting, the cursor moves at a set tempo (20–200 BPM) with an optional metronome and count-in. Notes you miss are counted separately. Optionally the tempo rises by 5% after each clean pass.
- **A–B loop.** Repeat a range of measures: `[` sets the start, `]` sets the end, `L` toggles the loop, or Shift+click a measure.
- **Reading exercise.** Sight-reading drill: one random note at a time with no hints. Pick treble, bass or grand staff, include sharps/flats, and set a time limit (1–10 s). It tracks your streak, best streak, accuracy and average reaction time.
- **Zoom.** Score size from 75% to 300% (⌘+ / ⌘− / ⌘0). The setting is kept between launches.
- **English and Turkish UI.** Switch the language in Settings at any time; the whole interface, including note names, updates immediately.
- **No keyboard? No problem.** The on-screen keyboard can be played with the mouse. MIDI devices are detected automatically when you plug them in (hot-plug).

| Flow mode with an A–B loop over measures 1–4 | Reading exercise |
| --- | --- |
| ![Flow mode at 80 BPM with a loop over measures 1–4](docs/screenshots/flow.png) | ![Reading exercise: one note on the grand staff with a 5-second timer](docs/screenshots/drill.png) |

## Requirements

| | |
| --- | --- |
| macOS | 14 Sonoma or later. Tested on macOS 26 with Apple Silicon. Intel Macs are untested. |
| Build tools | Xcode 15.3 or later (Swift 5.10+). Tested with Xcode / Swift 6.3. |
| OMR | [`uv`](https://docs.astral.sh/uv/) (`brew install uv`). It fetches Python 3.12 by itself. |
| Disk / network | About 450 MB for the Python environment and OMR models, downloaded once during setup. |
| Piano | A USB or Bluetooth MIDI keyboard is recommended. Without one, use the mouse on the on-screen keyboard. |

You only need `uv` and the setup step if you want to import **images**. MusicXML import and all practice modes work without it.

## Installation

There is **no prebuilt release** yet. Build the app from source; it takes about a minute.

1. Clone the repository:
   ```bash
   git clone https://github.com/okandemirofficial/openpiano.git
   cd openpiano
   ```
2. Install the OMR environment (creates `omr/.venv` and downloads the models, about 40 s on a fast connection):
   ```bash
   make setup
   ```
3. Build and open the app (creates `build/PianoTutor.app`):
   ```bash
   make run
   ```

The app bundle is called **PianoTutor.app**. You can drag it to `/Applications`, but keep the cloned repository where it is: the app runs OMR from `omr/.venv` inside the repository. If you move the repository, set the new location under **PianoTutor → Settings… → OMR → Repository path**.

**Gatekeeper:** the build script signs the app ad hoc. An app you build yourself opens normally. If you copy the built app to another Mac, macOS will block it the first time: right-click the app → **Open**, or run `xattr -dr com.apple.quarantine PianoTutor.app`.

## Usage

### 1. Add a score

- **Try it right away:** drag [`examples/ode-to-joy.musicxml`](examples/ode-to-joy.musicxml) onto the window.
- **From a picture:** drag a photo or scan of a score onto the window, or use ⌘O (**Import…**). A progress sheet shows the OMR log. The first run may take longer; after that a page takes a few seconds to about 30 s. You can also run `open -a build/PianoTutor.app score.jpg`.
- Scores appear in the sidebar under **Scores**. Right-click a score to rename, show in Finder or delete it.

Clean, straight, high-contrast images give the best results. OMR is not perfect: use the **Original** toolbar button (the photo icon) to show the source image next to the recognised score and compare.

![A score imported from an image: the recognised score on the left, the original image on the right (Original button)](docs/screenshots/omr.png)

*The score above was imported from an image of [`examples/ode-to-joy.musicxml`](examples/ode-to-joy.musicxml) and recognised correctly: 8 measures, both staves.*

### 2. Practise

1. Connect your MIDI keyboard. The toolbar shows its name with a green dot, or **No MIDI**.
2. Choose **Practice** and a hand: **Both**, **Right** or **Left**.
3. Choose how the cursor moves: **Wait** (wait for the correct notes) or **Flow** (move at a tempo; press Space to start/pause, −/+ to change the tempo).
4. Play the blue notes. Green = correct, red = wrong. The status bar at the bottom shows the measure, the expected notes and your score.
5. Click any note in the score to move the cursor there.

### 3. Reading exercise

Switch the mode to **Reading** in the toolbar and press Space. Play each note before the bar runs out. Options are under **Settings → Reading exercise** (range, sharps/flats, time limit).

### Keyboard shortcuts

| Key | Action |
| --- | --- |
| ⌘O | Import an image or MusicXML file |
| → / ← | Skip to the next / previous step (also ⌘→ / ⌘←) |
| R | Restart from the beginning (also ⇧⌘R) |
| Space | Flow mode: start / pause. Reading exercise: start / pause |
| `[` / `]` / `L` | Loop start / loop end / loop on or off |
| Shift+click | Loop from the loop start (or the current measure) to the clicked measure |
| ⌘+ / ⌘− / ⌘0 | Zoom in / out / default size |

### Settings (⌘,)

| Section | What you can change |
| --- | --- |
| OMR | Repository path, OMR engine, setup status |
| Language | System language, English or Türkçe |
| Library | Opens the score folder: `~/Library/Application Support/PianoTutor/Scores` |
| MIDI | Rescan devices |
| Practice | Wait/flow, tempo, metronome, automatic tempo increase |
| Reading exercise | Note range, sharps/flats, time limit, reset best streak |

## Project structure

```
omr/                      Image -> MusicXML (Python, runs as a subprocess)
  omr_convert.py          CLI: progress on stderr, one JSON result line on stdout
  engines/                OMR engines (subclass base.Engine, register in ENGINES)
    homr_engine.py        homr (ONNX, local)
  setup.sh                Creates omr/.venv with uv and downloads the models
app/                      Swift package (SwiftPM), macOS 14+
  Sources/PianoTutor/
    App/                  AppModel (state), app scene and menus, flow and reading-exercise glue
    Library/              Folder-based score library
    OMR/                  OMRConverter protocol + Python subprocess runner
    MIDI/                 CoreMIDI input (all sources, hot-plug)
    Web/                  WKWebView + Swift <-> JS bridge
    Views/                SwiftUI views
  Resources/Localization/ UI strings: en.lproj / tr.lproj Localizable.strings
  Resources/web/          Score view (OpenSheetMusicDisplay 3.0, vendored)
    js/i18n.js            Web-layer UI strings (English / Turkish)
    js/score-view.js      OSMD wrapper: rendering, cursor, colouring
    js/practice.js        Note matching logic (pure JS)
    js/flow.js            Tempo/flow timer (pure JS)
    js/main.js            Controller and the PT.app.* API used by Swift
    js/drill.js           Reading exercise
    js/keyboard.js        On-screen keyboard
examples/                 Public-domain example score
scripts/
  build-app.sh            Builds and packages build/PianoTutor.app (ad-hoc signature)
  webtest.swift           Loads the web layer in an offscreen WKWebView and evaluates JS
  fake-midi.swift         Virtual MIDI source for testing without a keyboard
  make-icon.swift         Generates the app icon
```

## Development

```bash
make dev                                   # run without packaging; web files are read from the source tree
make app                                   # release build; CONFIG=debug ./scripts/build-app.sh for debug
make omr IMG=score.jpg OUT=out/            # OMR only, from the command line
make clean                                 # remove build/ and app/.build

swift scripts/webtest.swift examples/ode-to-joy.musicxml 'PT.app.midi("on",64,90)' 'PT.app.state()'
SNAPSHOT=out.png swift scripts/webtest.swift examples/ode-to-joy.musicxml   # render to a PNG
swift scripts/fake-midi.swift 64 64 65 67  # send MIDI notes to the running app
```

- App log: `~/Library/Logs/PianoTutor.log` (includes messages from the web layer).
- The web UI can be inspected with Safari → Develop.
- [`CLAUDE.md`](CLAUDE.md) describes the architecture and the Swift ↔ JS bridge in more detail (in Turkish).

## Contributing

Issues and pull requests are welcome. Please keep to the existing conventions:

- Code comments and log messages are written in Turkish.
- UI text is localized: add every new string in both languages. Native strings live in `app/Resources/Localization/{en,tr}.lproj/Localizable.strings` (use `L("key")` in Swift); web-layer strings live in `app/Resources/web/js/i18n.js` (use `PT.i18n.t("key")`).
- There is no test suite or linter. Check changes with `scripts/webtest.swift` and `scripts/fake-midi.swift`, and by running the app.
- Do not commit sheet-music images: they may be copyrighted. `.gitignore` excludes `*.png`/`*.jpg` everywhere except `docs/screenshots/`.

## License

**This repository has no license file yet**, so by default no permission is granted to reuse the code. Adding a license is an open task.

Third-party components keep their own licenses:

- [OpenSheetMusicDisplay](https://github.com/opensheetmusicdisplay/opensheetmusicdisplay) (vendored in `app/Resources/web/vendor/`): BSD 3-Clause, see `OSMD-LICENSE`.
- [homr](https://github.com/liebharc/homr) and its models: installed from PyPI by `make setup`, under their own license.
- `examples/ode-to-joy.musicxml`: Beethoven's melody is in the public domain; this simple arrangement is released under CC0.

## Known limitations

- No prebuilt, notarised download.
- The app depends on the cloned repository for OMR.
- OMR accuracy depends on image quality; complex scores may need manual correction in a notation program.
