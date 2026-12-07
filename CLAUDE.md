# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

PianoTutor: nota görselini lokal OMR ile MusicXML'e çeviren, sonra MIDI klavyeyle adım adım pratik yaptıran macOS (14+) uygulaması. Kod yorumları ve log mesajları Türkçe; bu düzeni koru. Arayüz İngilizce + Türkçe (bkz. "Yerelleştirme"); README ve GitHub metinleri İngilizce.

## Komutlar

```bash
make setup     # omr/.venv (uv + Python 3.12, homr, onnxruntime) kurar, modelleri indirir
make app       # build/PianoTutor.app (release, ad-hoc imza); CONFIG=debug ./scripts/build-app.sh ile debug
make run       # make app + open
make dev       # swift run --package-path app — web dosyaları kaynaktan okunur, paketleme yok
make omr IMG=nota.jpg OUT=out/   # sadece OMR (Python CLI)
make clean
```

Test paketi ya da linter yok. Doğrulama araçları:

```bash
# Web katmanını offscreen WKWebView'da yükler, JS ifadelerini sırayla değerlendirip sonucu JSON basar
swift scripts/webtest.swift score.musicxml 'PT.app.midi("on",64,90)' 'PT.app.state()'
SNAPSHOT=/path/out.png swift scripts/webtest.swift score.musicxml ...   # sonunda ekran görüntüsü alır

# Açık uygulamaya sanal MIDI kaynağından nota gönderir (MIDI numaraları, sırayla)
swift scripts/fake-midi.swift 52 76 78
```

Uygulama logu: `~/Library/Logs/PianoTutor.log` (JS -> Swift mesajları dahil). Web arayüzü Safari > Develop ile incelenebilir.

## Mimari

Üç katman, iki süreç sınırı:

1. **OMR (Python, `omr/`)** — Swift, `omr/omr_convert.py`'yi alt süreç olarak çalıştırır (`OMR/OMRService.swift`, `PythonOMRConverter`). Sözleşme: ilerleme satırları **stderr**'e (UI'da canlı gösterilir), sonuç stdout'un **son satırına** tek JSON olarak: `{"ok":true,"musicxml":...,"engine":...}` ya da `{"ok":false,"error":...}`. stdout'a başka bir şey yazmak bu ayrıştırmayı bozabilir. Yeni motor: `engines/base.Engine` alt sınıfı yaz, `engines/__init__.py` içindeki `ENGINES`'e kaydet; Swift tarafı motoru `omrEngine` UserDefaults anahtarıyla `--engine` olarak geçirir.

2. **Swift uygulaması (`app/`, SwiftPM, tek executable target)** — `AppModel` merkezi durum (seçili nota, el seçimi, içe aktarma işi); `ScoreLibrary` klasör tabanlı kütüphane (`~/Library/Application Support/PianoTutor/Scores/<UUID>/` içinde `meta.json` + `score.musicxml|mxl` + kaynak görsel). `reload()` nota dosyası eksik klasörleri sessizce atlar. `MIDIInput` tüm CoreMIDI kaynaklarını dinler (hot-plug).

3. **Web nota görünümü (`app/Resources/web/`)** — tek bir `WKWebView`; OpenSheetMusicDisplay 3.0 `vendor/` altında minified olarak gömülü (düzenleme). JS dosyaları global `window.PT` ad alanını kullanır, build adımı/modül sistemi yok; yükleme sırası `index.html`'deki `<script>` sırasıdır.
   - `score-view.js`: OSMD sarmalayıcı; cursor adımları (`index`, `total`, `stepStaves`), hedef notalar, renklendirme, yeniden çizimde korunan "decoration"lar.
   - `practice.js`: saf eşleştirme mantığı (OSMD/DOM bilmez) — `noteOn` → `hit|complete|repeat|ignored|wrong`.
   - `main.js`: denetleyici; el filtresi (staff 0 = sağ el, diğerleri sol), boş/başka ele ait adımları atlama, Swift'e açılan `PT.app.*` API'si. İlerleme modu: `wait` (doğru basılana kadar bekler) ya da `flow` (tempoya göre akar); A–B ölçü döngüsü (`[` `]` `L`, Shift+tık).
   - `flow.js`: akış zamanlayıcısı (saf, DOM bilmez); `main.js`'den önce yüklenir.
   - `drill.js`: "Okuma" modu (tek nota, ipucusuz, seri + süre limiti). `main.js`'den sonra yüklenir; `PT.app`'e `Object.assign` ile ekleme yapar ve `PT.app.midi`/`setZoom`'u sarmalar. Bu yüzden `PT.app` yeniden atanmamalı.

### Swift <-> JS köprüsü

- Swift -> JS: `WebBridge.call("fn", args...)` → `PT.app.fn(...)`; argümanlar JSON'a kodlanır. Sayfa `ready` göndermeden yapılan çağrılar kuyruğa alınır. API: `loadScore({data: base64})`, `midi("on"|"off", note, vel)`, `setHand`, `setZoom`, `restart`, `next`, `prev`, `state()`; akış: `setPracticeOptions({mode, bpm, metronome, autoTempo})`, `setLoop`, `toggleFlow`; okuma: `setMode("practice"|"drill")`, `setDrillOptions(...)`, `drillState()`.
- JS -> Swift: `webkit.messageHandlers.pt.postMessage({type, ...})` (`js/bridge.js` üzerinden `PT.bridge.post`); tipler `ready`, `loaded`, `finished`, `error`, `tempo` (otomatik tempo artışı), `lap`, `loop`, `drillBest`.
- `PT.app`'e yeni fonksiyon eklerken `scripts/webtest.swift` ile doğrudan çağırıp test edilebilir.

### Yerelleştirme (en / tr)

- Dil: Ayarlar'daki `appLanguage` (`system` | `en` | `tr`); `system` iken macOS dili Türkçe ise Türkçe, değilse İngilizce (`Support/L10n.swift`, `Localizer`). Elle seçilen dil uygulamanın `AppleLanguages`'ına da yazılır; macOS'un kendi menü öğeleri sonraki açılışta değişir.
- Swift metinleri: `L("anahtar", args...)`; çeviriler `app/Resources/Localization/{en,tr}.lproj/Localizable.strings` (iki dosyada aynı anahtarlar). Metin gösteren görünümler `@ObservedObject private var loc = Localizer.shared` ile dili izler. Toolbar segmentli seçicilerde `.id(loc.lang)` `ForEach`'e verilir (Picker'a verilirse pencere genişliği kısıtlanıyor).
- Web metinleri: `js/i18n.js` (`PT.i18n.t`, `data-i18n`); Swift `PT.app.setLanguage(lang)` çağırır. Nota adları dile göre (C4 / Do4): hedefler `fund` taşır, ad `PT.notes.label(t)` ile o anki dilde üretilir.
- OMR alt süreci `PT_LANG` ortam değişkeniyle dili alır (`engines/base.msg`).

### Yol çözümleme (önemli)

`.app` Python ortamını paketlemez; OMR her zaman repo içindeki `omr/.venv`'den çalışır. Repo kökü `Support/Paths.swift`'te şu sırayla bulunur: Ayarlar'daki `repoPath` > `PIANO_REPO` env > derleme anındaki `#filePath`. Yani repo taşınırsa derlenmiş uygulama Ayarlar'dan düzeltilmeden OMR'ı bulamaz.

Web kökü: `.app` içinde `Contents/Resources/web` varsa o, yoksa repo kaynağı. `make dev` ile web değişiklikleri yeniden derleme gerektirmez; `make app` ise web klasörünü pakete kopyalar, değişiklik sonrası yeniden paketlenmeli.

## Notlar

- `.gitignore` tüm `*.jpg/*.jpeg/*.png` dosyalarını dışlar (örnek nota görselleri telifli olabilir); örnek görselleri commit'leme.
