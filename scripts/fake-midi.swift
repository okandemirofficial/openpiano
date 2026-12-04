// Sanal MIDI kaynağı: uygulamayı klavye olmadan test etmek için.
// Kullanım: swift scripts/fake-midi.swift 52 76 78 ...   (MIDI nota numaraları, sırayla çalınır)
import CoreMIDI
import Foundation

var client = MIDIClientRef(), source = MIDIEndpointRef()
MIDIClientCreateWithBlock("FakeMIDI" as CFString, &client, nil)
MIDISourceCreateWithProtocol(client, "Fake Keyboard" as CFString, ._1_0, &source)
Thread.sleep(forTimeInterval: 1.5) // uygulamanın kaynağı fark etmesi için

func send(_ status: UInt8, _ note: UInt8, _ vel: UInt8) {
    var list = MIDIEventList()
    let pkt = MIDIEventListInit(&list, ._1_0)
    let word: UInt32 = 0x2000_0000 | UInt32(status) << 16 | UInt32(note) << 8 | UInt32(vel)
    var w = word
    MIDIEventListAdd(&list, MemoryLayout<MIDIEventList>.size, pkt, 0, 1, &w)
    MIDIReceivedEventList(source, &list)
}
for arg in CommandLine.arguments.dropFirst() {
    guard let n = UInt8(arg) else { continue }
    send(0x90, n, 90); Thread.sleep(forTimeInterval: 0.15)
    send(0x80, n, 0); Thread.sleep(forTimeInterval: 0.1)
}
Thread.sleep(forTimeInterval: 0.5)
