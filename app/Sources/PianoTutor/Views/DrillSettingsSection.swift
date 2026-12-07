import SwiftUI

/// Ayarlar > "Okuma egzersizi": değişiklikler anında web'e (PT.app.setDrillOptions) iletilir.
struct DrillSettingsSection: View {
    @ObservedObject private var loc = Localizer.shared // dil değişince yeniden çiz
    @EnvironmentObject private var model: AppModel
    @AppStorage(SettingsKeys.drillTimeLimitOn) private var timeLimitOn = true
    @AppStorage(SettingsKeys.drillTimeLimit) private var timeLimit = 3.0
    @AppStorage(SettingsKeys.drillRange) private var range = DrillRange.treble.rawValue
    @AppStorage(SettingsKeys.drillAccidentals) private var accidentals = false
    @AppStorage(SettingsKeys.drillBestStreak) private var best = 0

    var body: some View {
        Section(L("settings.drill")) {
            Picker(L("settings.drill.range"), selection: $range) {
                ForEach(DrillRange.allCases) { Text($0.label).tag($0.rawValue) }
            }
            Toggle(L("settings.drill.accidentals"), isOn: $accidentals)
            Toggle(L("settings.drill.timeLimit"), isOn: $timeLimitOn)
            LabeledContent(L("settings.drill.duration")) {
                HStack {
                    Slider(value: $timeLimit, in: 1...10, step: 0.5).frame(width: 200)
                    Text(L("unit.seconds1", timeLimit)).monospacedDigit().frame(width: 52, alignment: .trailing)
                }
            }
            .disabled(!timeLimitOn)
            LabeledContent(L("settings.drill.best")) {
                HStack {
                    Text("\(best)").monospacedDigit()
                    Button(L("common.reset")) { best = 0 }.disabled(best == 0)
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
