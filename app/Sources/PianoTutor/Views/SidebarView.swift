import SwiftUI

struct SidebarView: View {
    @ObservedObject private var loc = Localizer.shared // dil değişince yeniden çiz
    @EnvironmentObject private var model: AppModel
    @EnvironmentObject private var library: ScoreLibrary
    @State private var renaming: Score?
    @State private var newTitle = ""

    var body: some View {
        List(selection: $model.selection) {
            Section(L("sidebar.scores")) {
                ForEach(library.scores) { score in
                    VStack(alignment: .leading, spacing: 2) {
                        Text(score.title).lineLimit(1)
                        HStack(spacing: 4) {
                            Text(score.createdAt, format: .dateTime.day().month().year())
                            if let engine = score.engine { Text("· OMR (\(engine))") }
                        }
                        .font(.caption)
                        .foregroundStyle(.secondary)
                    }
                    .tag(score.id)
                    .contextMenu {
                        Button(L("sidebar.rename")) { newTitle = score.title; renaming = score }
                        Button(L("sidebar.reveal")) { model.revealInFinder(score) }
                        Divider()
                        Button(L("sidebar.delete"), role: .destructive) { model.delete(score) }
                    }
                }
            }
        }
        .overlay {
            if library.scores.isEmpty {
                VStack(spacing: 8) {
                    Image(systemName: "music.note.list").font(.largeTitle).foregroundStyle(.secondary)
                    Text(L("sidebar.empty.title")).font(.headline)
                    Text(L("sidebar.empty.sub"))
                        .font(.caption).foregroundStyle(.secondary).multilineTextAlignment(.center)
                }
                .padding()
            }
        }
        .safeAreaInset(edge: .bottom) {
            Button { model.presentImportPanel() } label: {
                Label(L("menu.import"), systemImage: "plus").frame(maxWidth: .infinity)
            }
            .buttonStyle(.borderless)
            .padding(10)
        }
        .alert(L("sidebar.rename.title"), isPresented: Binding(get: { renaming != nil }, set: { if !$0 { renaming = nil } })) {
            TextField(L("sidebar.rename.field"), text: $newTitle)
            Button(L("common.save")) { if let s = renaming { library.rename(s, to: newTitle) } }
            Button(L("common.cancel"), role: .cancel) {}
        }
    }
}
