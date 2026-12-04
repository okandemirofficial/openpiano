import SwiftUI

struct SidebarView: View {
    @EnvironmentObject private var model: AppModel
    @EnvironmentObject private var library: ScoreLibrary
    @State private var renaming: Score?
    @State private var newTitle = ""

    var body: some View {
        List(selection: $model.selection) {
            Section("Notalar") {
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
                        Button("Yeniden Adlandır…") { newTitle = score.title; renaming = score }
                        Button("Finder'da Göster") { model.revealInFinder(score) }
                        Divider()
                        Button("Sil", role: .destructive) { model.delete(score) }
                    }
                }
            }
        }
        .overlay {
            if library.scores.isEmpty {
                VStack(spacing: 8) {
                    Image(systemName: "music.note.list").font(.largeTitle).foregroundStyle(.secondary)
                    Text("Henüz nota yok").font(.headline)
                    Text("Nota görselini ya da MusicXML'i pencereye sürükle.")
                        .font(.caption).foregroundStyle(.secondary).multilineTextAlignment(.center)
                }
                .padding()
            }
        }
        .safeAreaInset(edge: .bottom) {
            Button { model.presentImportPanel() } label: {
                Label("İçe Aktar…", systemImage: "plus").frame(maxWidth: .infinity)
            }
            .buttonStyle(.borderless)
            .padding(10)
        }
        .alert("Yeniden adlandır", isPresented: Binding(get: { renaming != nil }, set: { if !$0 { renaming = nil } })) {
            TextField("Başlık", text: $newTitle)
            Button("Kaydet") { if let s = renaming { library.rename(s, to: newTitle) } }
            Button("Vazgeç", role: .cancel) {}
        }
    }
}
