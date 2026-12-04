import SwiftUI

/// Ayarlar > "Okuma egzersizi": değişiklikler anında web'e (PT.app.setDrillOptions) iletilir.
struct DrillSettingsSection: View {
    @EnvironmentObject private var model: AppModel
    @AppStorage(SettingsKeys.drillTimeLimitOn) private var timeLimitOn = true
    @AppStorage(SettingsKeys.drillTimeLimit) private var timeLimit = 3.0
    @AppStorage(SettingsKeys.drillRange) private var range = DrillRange.treble.rawValue
    @AppStorage(SettingsKeys.drillAccidentals) private var accidentals = false
    @AppStorage(SettingsKeys.drillBestStreak) private var best = 0

    var body: some View {
        Section("Okuma egzersizi") {
            Picker("Nota aralığı", selection: $range) {
                ForEach(DrillRange.allCases) { Text($0.label).tag($0.rawValue) }
            }
            Toggle("Diyez / bemol dahil", isOn: $accidentals)
            Toggle("Zaman sınırı", isOn: $timeLimitOn)
            LabeledContent("Süre") {
                HStack {
                    Slider(value: $timeLimit, in: 1...10, step: 0.5).frame(width: 200)
                    Text(String(format: "%.1f sn", timeLimit)).monospacedDigit().frame(width: 52, alignment: .trailing)
                }
            }
            .disabled(!timeLimitOn)
            LabeledContent("En iyi seri") {
                HStack {
                    Text("\(best)").monospacedDigit()
                    Button("Sıfırla") { best = 0 }.disabled(best == 0)
                }
            }
        }
        .onChange(of: timeLimitOn) { model.pushDrillOptions() }
        .onChange(of: timeLimit) { model.pushDrillOptions() }
        .onChange(of: range) { model.pushDrillOptions() }
        .onChange(of: accidentals) { model.pushDrillOptions() }
        .onChange(of: best) { if best == 0 { model.bridge.call("setDrillOptions", ["resetBest": true]) } }
    }
}
