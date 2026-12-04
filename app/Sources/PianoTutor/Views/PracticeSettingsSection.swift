import SwiftUI

/// Ayarlar > "Pratik": ilerleme modu, tempo, metronom, temiz turda tempo artışı.
/// Değerler UserDefaults'ta; AppModel+Flow değişiklikleri izleyip web'e (PT.app.setPracticeOptions) iletir.
struct PracticeSettingsSection: View {
    @AppStorage(SettingsKeys.progressMode) private var progress = ProgressMode.wait.rawValue
    @AppStorage(SettingsKeys.flowTempo) private var tempo = 60
    @AppStorage(SettingsKeys.flowMetronome) private var metronome = false
    @AppStorage(SettingsKeys.flowAutoTempo) private var autoTempo = false

    var body: some View {
        Section {
            Picker("İlerleme", selection: $progress) {
                ForEach(ProgressMode.allCases) { Text($0.label).tag($0.rawValue) }
            }
            .pickerStyle(.segmented)
            LabeledContent("Tempo (♩/dk)") {
                HStack {
                    Slider(value: Binding(get: { Double(tempo) }, set: { tempo = Int($0.rounded()) }),
                           in: Double(AppModel.tempoRange.lowerBound)...Double(AppModel.tempoRange.upperBound), step: 1)
                        .frame(width: 200)
                    Stepper(value: $tempo, in: AppModel.tempoRange) { Text("\(tempo)").monospacedDigit().frame(width: 32, alignment: .trailing) }
                }
            }
            Toggle("Metronom sesi", isOn: $metronome)
            Toggle("Temiz turda tempoyu artır (%5)", isOn: $autoTempo)
        } header: {
            Text("Pratik")
        } footer: {
            Text("Bekle: imleç doğru notalar basılana kadar bekler. Akış: imleç tempoya göre akar; Boşluk ile başlat/duraklat. Döngü: [ başı, ] sonu, L aç/kapa, Shift+tık ölçü aralığı.")
                .font(.caption).foregroundStyle(.secondary)
        }
    }
}

/// Toolbar: Bekle/Akış hızlı geçişi ve tempo (akışta) ±5.
struct FlowToolbarControls: View {
    @EnvironmentObject private var model: AppModel
    @AppStorage(SettingsKeys.progressMode) private var progress = ProgressMode.wait.rawValue
    @AppStorage(SettingsKeys.flowTempo) private var tempo = 60

    var body: some View {
        HStack(spacing: 6) {
            Picker("İlerleme", selection: $progress) {
                ForEach(ProgressMode.allCases) { Text($0.label).tag($0.rawValue) }
            }
            .pickerStyle(.segmented)
            .frame(width: 120)
            .help("Bekle: doğru notaları bekler · Akış: tempoya göre akar (Boşluk: başlat/duraklat)")
            if progress == ProgressMode.flow.rawValue {
                ControlGroup {
                    Button { model.nudgeTempo(-5) } label: { Label("Yavaş", systemImage: "minus") }
                        .disabled(tempo <= AppModel.tempoRange.lowerBound)
                        .help("Tempo -5")
                    Button { model.bridge.call("toggleFlow"); model.bridge.focus() } label: {
                        Text("♩=\(tempo)").monospacedDigit().frame(minWidth: 48)
                    }
                    .help("Akışı başlat / duraklat (Boşluk)")
                    Button { model.nudgeTempo(5) } label: { Label("Hızlı", systemImage: "plus") }
                        .disabled(tempo >= AppModel.tempoRange.upperBound)
                        .help("Tempo +5")
                } label: { Label("Tempo", systemImage: "metronome") }
            }
        }
    }
}
