import SwiftUI

struct ImportSheet: View {
    @ObservedObject private var loc = Localizer.shared // dil değişince yeniden çiz
    @EnvironmentObject private var model: AppModel
    @ObservedObject var job: ImportJob

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(spacing: 10) {
                switch job.state {
                case .running:
                    ProgressView().controlSize(.small)
                    Text(L("import.running", job.fileName)).font(.headline)
                case .failed:
                    Image(systemName: "exclamationmark.triangle.fill").foregroundStyle(.red)
                    Text(L("import.failed")).font(.headline)
                }
            }
            if case .failed(let message) = job.state {
                Text(message).foregroundStyle(.red).textSelection(.enabled)
            }
            ScrollViewReader { proxy in
                ScrollView {
                    VStack(alignment: .leading, spacing: 1) {
                        ForEach(Array(job.log.enumerated()), id: \.offset) { i, line in
                            Text(line).id(i)
                        }
                    }
                    .font(.system(size: 11, design: .monospaced))
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .textSelection(.enabled)
                    .padding(8)
                }
                .background(Color(nsColor: .textBackgroundColor))
                .clipShape(RoundedRectangle(cornerRadius: 6))
                .onChange(of: job.log.count) { _, n in proxy.scrollTo(n - 1, anchor: .bottom) }
            }
            HStack {
                Text(L("import.note"))
                    .font(.caption).foregroundStyle(.secondary)
                Spacer()
                if case .running = job.state {
                    Button(L("common.cancel"), role: .cancel) { model.cancelImport() }
                } else {
                    Button(L("common.close")) { model.cancelImport() }.keyboardShortcut(.defaultAction)
                }
            }
        }
        .padding(18)
        .frame(width: 560, height: 360)
    }
}
