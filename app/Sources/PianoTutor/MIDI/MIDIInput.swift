import CoreMIDI
import Foundation

struct MIDINoteEvent {
    enum Kind { case on, off }
    let kind: Kind
    let note: UInt8
    let velocity: UInt8
}

/// Tüm MIDI kaynaklarını dinler; cihaz takılıp çıkarıldığında otomatik yeniden bağlanır.
@MainActor
final class MIDIInput: ObservableObject {
    @Published private(set) var sourceNames: [String] = []
    @Published private(set) var errorMessage: String?
    @Published private(set) var lastNote: UInt8?

    /// Ana thread'de çağrılır.
    var onNote: ((MIDINoteEvent) -> Void)?

    private var client = MIDIClientRef()
    private var port = MIDIPortRef()
    private var connected = Set<MIDIEndpointRef>()

    init() { start() }

    private func start() {
        var status = MIDIClientCreateWithBlock("PianoTutor" as CFString, &client) { [weak self] notification in
            guard notification.pointee.messageID == .msgSetupChanged else { return }
            DispatchQueue.main.async { self?.connectAll() }
        }
        guard status == noErr else { errorMessage = "MIDI istemcisi açılamadı (\(status))"; return }

        status = MIDIInputPortCreateWithProtocol(client, "PianoTutor Input" as CFString, ._1_0, &port) { [weak self] list, _ in
            let events = MIDIInput.parse(list)
            guard !events.isEmpty else { return }
            DispatchQueue.main.async {
                guard let self else { return }
                for e in events {
                    if e.kind == .on { self.lastNote = e.note }
                    self.onNote?(e)
                }
            }
        }
        guard status == noErr else { errorMessage = "MIDI portu açılamadı (\(status))"; return }
        connectAll()
    }

    func connectAll() {
        var current = Set<MIDIEndpointRef>()
        var names: [String] = []
        for i in 0..<MIDIGetNumberOfSources() {
            let src = MIDIGetSource(i)
            guard src != 0 else { continue }
            current.insert(src)
            if !connected.contains(src) { MIDIPortConnectSource(port, src, nil) }
            names.append(Self.displayName(src))
        }
        for gone in connected.subtracting(current) { MIDIPortDisconnectSource(port, gone) }
        connected = current
        sourceNames = names
    }

    private static func displayName(_ obj: MIDIObjectRef) -> String {
        var name: Unmanaged<CFString>?
        if MIDIObjectGetStringProperty(obj, kMIDIPropertyDisplayName, &name) == noErr, let n = name {
            return n.takeRetainedValue() as String
        }
        return "MIDI"
    }

    /// UMP (MIDI 1.0 protokolü) içinden Note On/Off mesajlarını çıkarır.
    nonisolated private static func parse(_ list: UnsafePointer<MIDIEventList>) -> [MIDINoteEvent] {
        var events: [MIDINoteEvent] = []
        for packet in list.unsafeSequence() {
            let count = Int(packet.pointee.wordCount)
            withUnsafeBytes(of: packet.pointee.words) { raw in
                let words = raw.bindMemory(to: UInt32.self)
                var i = 0
                while i < count && i < words.count {
                    let w = words[i]
                    let type = w >> 28
                    if type == 0x2 { // MIDI 1.0 channel voice
                        let status = UInt8((w >> 16) & 0xF0)
                        let note = UInt8((w >> 8) & 0x7F)
                        let vel = UInt8(w & 0x7F)
                        if status == 0x90 { events.append(.init(kind: vel > 0 ? .on : .off, note: note, velocity: vel)) }
                        else if status == 0x80 { events.append(.init(kind: .off, note: note, velocity: vel)) }
                    }
                    i += umpWords(type)
                }
            }
        }
        return events
    }

    nonisolated private static func umpWords(_ type: UInt32) -> Int {
        switch type {
        case 0x0, 0x1, 0x2, 0x6, 0x7: return 1
        case 0x3, 0x4, 0x8, 0x9, 0xA: return 2
        case 0xB, 0xC: return 3
        default: return 4
        }
    }
}
