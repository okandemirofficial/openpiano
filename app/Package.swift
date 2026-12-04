// swift-tools-version: 5.10
import PackageDescription

let package = Package(
    name: "PianoTutor",
    platforms: [.macOS(.v14)],
    targets: [
        .executableTarget(
            name: "PianoTutor",
            path: "Sources/PianoTutor"
        ),
    ]
)
