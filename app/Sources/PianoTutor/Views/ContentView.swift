import SwiftUI

struct ContentView: View {
    @EnvironmentObject private var model: AppModel
    @EnvironmentObject private var midi: MIDIInput
    @State private var dropTargeted = false

    var body: some View {
        NavigationSplitView {
            SidebarView()
                .navigationSplitViewColumnWidth(min: 200, ideal: 240)
        } detail: {
            DetailView()
        }
        .navigationTitle(model.selectedScore?.title ?? "PianoTutor")
        .toolbar { toolbar }
        .dropDestination(for: URL.self) { urls, _ in
            model.importFiles(urls)
            return !urls.isEmpty
        } isTargeted: { dropTargeted = $0 }
        .overlay {
            if dropTargeted {
                RoundedRectangle(cornerRadius: 12)
                    .strokeBorder(Color.accentColor, style: StrokeStyle(lineWidth: 3, dash: [8]))
                    .padding(8)
                    .allowsHitTesting(false)
            }
        }
        .sheet(item: $model.importJob) { job in
            ImportSheet(job: job)
        }
        .alert("Hata", isPresented: Binding(get: { model.alertMessage != nil }, set: { if !$0 { model.alertMessage = nil } })) {
            Button("Tamam", role: .cancel) {}
        } message: {
            Text(model.alertMessage ?? "")
        }
    }

    @ToolbarContentBuilder
    private var toolbar: some ToolbarContent {
        ToolbarItemGroup(placement: .navigation) {
            if model.mode == .practice { // okuma egzersizinde nota adımları anlamsız
                Button { model.bridge.call("prev") } label: { Label("Önceki", systemImage: "backward.frame") }
                    .help("Önceki adım (←)")
                Button { model.bridge.call("restart") } label: { Label("Baştan", systemImage: "arrow.counterclockwise") }
                    .help("Baştan başla (R)")
                Button { model.bridge.call("next") } label: { Label("Sonraki", systemImage: "forward.frame") }
                    .help("Adımı atla (→)")
            }
        }
        ToolbarItem(placement: .principal) {
            HStack {
                Picker("Mod", selection: $model.mode) {
                    ForEach(AppMode.allCases) { Text($0.label).tag($0) }
                }
                .pickerStyle(.segmented)
                .frame(width: 140)
                .help("Pratik: seçili nota üzerinde çalış · Okuma: tek notalık nota okuma egzersizi")
                if model.mode == .practice {
                    Picker("El", selection: $model.hand) {
                        ForEach(Hand.allCases) { Text($0.label).tag($0) }
                    }
                    .pickerStyle(.segmented)
                    .frame(width: 200)
                    .help("Hangi elin notaları bekleniyor")
                    FlowToolbarControls() // Bekle/Akış + tempo (PracticeSettingsSection.swift)
                }
            }
        }
        ToolbarItemGroup(placement: .primaryAction) {
            ControlGroup {
                Button { model.zoomOut() } label: { Label("Küçült", systemImage: "minus.magnifyingglass") }
                    .disabled(!model.canZoomOut)
                    .help("Notayı küçült (⌘-)")
                Button { model.zoom = AppModel.defaultZoom } label: { Text(model.zoomLabel).monospacedDigit().frame(minWidth: 38) }
                    .help("Varsayılan boyut (⌘0)")
                Button { model.zoomIn() } label: { Label("Büyüt", systemImage: "plus.magnifyingglass") }
                    .disabled(!model.canZoomIn)
                    .help("Notayı büyüt (⌘+)")
            } label: { Label("Boyut", systemImage: "textformat.size") }
            MIDIStatusView()
            Toggle(isOn: $model.showOriginal) { Label("Orijinal", systemImage: "photo") }
                .disabled(model.mode == .drill || model.selectedScore?.sourceURL == nil)
                .help("OMR'a verilen orijinal görseli yanda göster")
            Button { model.presentImportPanel() } label: { Label("İçe Aktar", systemImage: "square.and.arrow.down") }
                .help("Görsel (OMR) ya da MusicXML içe aktar (⌘O)")
        }
    }
}

struct DetailView: View {
    @EnvironmentObject private var model: AppModel

    var body: some View {
        HSplitView {
            ScoreWebView(bridge: model.bridge)
                .frame(minWidth: 500, maxWidth: .infinity, maxHeight: .infinity)
            if model.showOriginal, let url = model.selectedScore?.sourceURL, let image = NSImage(contentsOf: url) {
                ScrollView {
                    Image(nsImage: image).resizable().scaledToFit()
                }
                .frame(minWidth: 250, idealWidth: 420, maxWidth: .infinity, maxHeight: .infinity)
                .background(Color(nsColor: .textBackgroundColor))
            }
        }
    }
}

struct MIDIStatusView: View {
    @EnvironmentObject private var midi: MIDIInput

    var body: some View {
        let connected = !midi.sourceNames.isEmpty
        HStack(spacing: 5) {
            Circle().fill(connected ? Color.green : Color.secondary.opacity(0.5)).frame(width: 8, height: 8)
            Text(connected ? midi.sourceNames.joined(separator: ", ") : "MIDI yok")
                .font(.callout)
                .lineLimit(1)
                .frame(maxWidth: 180)
        }
        .padding(.horizontal, 6)
        .help(midi.errorMessage ?? (connected ? "Bağlı MIDI kaynakları" : "MIDI cihazı bulunamadı. Klavyeyi bağla; otomatik algılanır."))
    }
}
