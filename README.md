# PianoTutor

Nota görselini lokal OMR ile MusicXML'e çeviren, sonra MIDI klavyeyle adım adım pratik yaptıran macOS uygulaması.

## Hızlı başlangıç

```bash
make setup   # omr/.venv (Python 3.12 + homr + onnxruntime), modelleri indirir
make run     # build/PianoTutor.app derler ve açar
```

Görseli pencereye sürükle (ya da ⌘O / `open -a build/PianoTutor.app nota.jpg`). OMR yaklaşık 30 sn sürer, sonra nota kütüphaneye eklenir ve açılır.

## Pratik

- Cursor'ın altındaki notalar bekleniyor; ekran klavyesinde mavi görünürler.
- Doğru nota → yeşil, akor tamamlanınca ilerler. Yanlış nota → kırmızı yanıp söner, **ilerlemez**.
- O adımda hata yaptıysan nota turuncu kalır.
- Bağın devamı olan (basılı tutulan) notalar ve sadece es olan adımlar atlanır.
- El seçimi: İki el / Sağ (üst porte) / Sol (alt porte). Diğer elin notalarına basmak yanlış sayılmaz.
- Kısayollar: `→` adımı atla, `←` geri, `R` baştan. Notaya tıklayınca cursor oraya gider.
- MIDI yoksa ekran klavyesine fareyle de basılabilir.

## Yapı

```
omr/                      Görsel -> MusicXML (Python)
  omr_convert.py          CLI: stdout'a JSON sonuç, stderr'e ilerleme
  engines/                Motorlar: base.Engine alt sınıfı + ENGINES kaydı
    homr_engine.py        https://github.com/liebharc/homr (ONNX, lokal)
app/                      SwiftPM, macOS 14+
  Sources/PianoTutor/
    App/                  AppModel (durum), PianoTutorApp (sahne/menüler)
    Library/              Klasör tabanlı kütüphane (~/Library/Application Support/PianoTutor/Scores)
    OMR/                  OMRConverter protokolü + PythonOMRConverter (alt süreç)
    MIDI/                 CoreMIDI girişi (tüm kaynaklar, hot-plug)
    Web/                  WKWebView + Swift<->JS köprüsü
    Views/                SwiftUI
  Resources/web/          Nota görünümü (OpenSheetMusicDisplay 3.0)
    js/score-view.js      OSMD sarmalayıcı: render, cursor, renklendirme, tıklayarak konumlama
    js/practice.js        Eşleştirme mantığı (saf JS, OSMD bilmez)
    js/keyboard.js        Ekran klavyesi
    js/main.js            Denetleyici + Swift API'si (PT.app.*)
scripts/
  build-app.sh            .app paketleme (ad-hoc imza)
  webtest.swift           Web katmanını offscreen WKWebView'da test eder
  fake-midi.swift         Sanal MIDI kaynağı (klavyesiz test)
```

Swift -> JS: `PT.app.loadScore({data: base64})`, `midi("on"|"off", note, vel)`, `setHand`, `restart`, `next`, `prev`, `state()`.
JS -> Swift: `webkit.messageHandlers.pt` üzerinden `ready`, `loaded`, `finished`, `error`. Hepsi `~/Library/Logs/PianoTutor.log`'a yazılır.

## Geliştirme

```bash
make dev                                   # paketlemeden çalıştır (web dosyaları kaynaktan)
swift scripts/webtest.swift score.musicxml 'PT.app.midi("on",64,90)' 'PT.app.state()'
swift scripts/fake-midi.swift 52 76 78     # açık uygulamaya nota gönder
make omr IMG=nota.jpg OUT=out/             # sadece OMR
```

Web arayüzü Safari > Develop menüsünden incelenebilir (`isInspectable`).
