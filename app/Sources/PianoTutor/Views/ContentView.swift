import SwiftUI

struct ContentView: View {
    @ObservedObject private var loc = Localizer.shared // dil değişince yeniden çiz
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
        .alert(L("alert.error"), isPresented: Binding(get: { model.alertMessage != nil }, set: { if !$0 { model.alertMessage = nil } })) {
            Button(L("common.ok"), role: .cancel) {}
        } message: {
            Text(model.alertMessage ?? "")
        }
    }

    @ToolbarContentBuilder
    private var toolbar: some ToolbarContent {
        ToolbarItemGroup(placement: .navigation) {
            if model.mode == .practice { // okuma egzersizinde nota adımları anlamsız
                Button { model.bridge.call("prev") } label: { Label(L("toolbar.prev"), systemImage: "backward.frame") }
                    .help(L("toolbar.prev.help"))
                Button { model.bridge.call("restart") } label: { Label(L("toolbar.restart"), systemImage: "arrow.counterclockwise") }
                    .help(L("toolbar.restart.help"))
                Button { model.bridge.call("next") } label: { Label(L("toolbar.next"), systemImage: "forward.frame") }
                    .help(L("toolbar.next.help"))
            }
        }
        ToolbarItem(placement: .principal) {
            HStack {
                Picker(L("mode.picker"), selection: $model.mode) {
                    ForEach(AppMode.allCases) { Text($0.label).tag($0) }.id(loc.lang) // segment etiketleri dil değişince yenilensin (Picker'a .id verilirse pencere genişliği kısıtlanıyor)
                }
                .pickerStyle(.segmented)
                .frame(width: 160)
                .help(L("mode.help"))
                if model.mode == .practice {
                    Picker(L("hand.picker"), selection: $model.hand) {
                        ForEach(Hand.allCases) { Text($0.label).tag($0) }.id(loc.lang) // segment etiketleri dil değişince yenilensin (Picker'a .id verilirse pencere genişliği kısıtlanıyor)
                    }
                    .pickerStyle(.segmented)
                    .frame(width: 200)
                    .help(L("hand.help"))
                    FlowToolbarControls() // Bekle/Akış + tempo (PracticeSettingsSection.swift)
                }
            }
        }
        ToolbarItemGroup(placement: .primaryAction) {
            ControlGroup {
                Button { model.zoomOut() } label: { Label(L("toolbar.zoomOut"), systemImage: "minus.magnifyingglass") }
                    .disabled(!model.canZoomOut)
                    .help(L("toolbar.zoomOut.help"))
                Button { model.zoom = AppModel.defaultZoom } label: { Text(model.zoomLabel).monospacedDigit().frame(minWidth: 38) }
                    .help(L("toolbar.zoomDefault.help"))
                Button { model.zoomIn() } label: { Label(L("toolbar.zoomIn"), systemImage: "plus.magnifyingglass") }
                    .disabled(!model.canZoomIn)
                    .help(L("toolbar.zoomIn.help"))
            } label: { Label(L("toolbar.size"), systemImage: "textformat.size") }
            MIDIStatusView()
            Toggle(isOn: $model.showOriginal) { Label(L("toolbar.original"), systemImage: "photo") }
                .disabled(model.mode == .drill || model.selectedScore?.sourceURL == nil)
                .help(L("toolbar.original.help"))
            Button { model.presentImportPanel() } label: { Label(L("toolbar.import"), systemImage: "square.and.arrow.down") }
                .help(L("toolbar.import.help"))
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
    @ObservedObject private var loc = Localizer.shared // dil değişince yeniden çiz
    @EnvironmentObject private var midi: MIDIInput

    var body: some View {
        let connected = !midi.sourceNames.isEmpty
        HStack(spacing: 5) {
            Circle().fill(connected ? Color.green : Color.secondary.opacity(0.5)).frame(width: 8, height: 8)
            Text(connected ? midi.sourceNames.joined(separator: ", ") : L("midi.none"))
                .font(.callout)
                .lineLimit(1)
                .frame(maxWidth: 180)
        }
        .padding(.horizontal, 6)
        .help(midi.errorMessage ?? (connected ? L("midi.connected.help") : L("midi.none.help")))
    }
}
