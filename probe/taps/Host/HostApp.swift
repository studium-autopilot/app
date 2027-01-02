import SwiftUI

/// Target app of the rotator's UI test; it does nothing itself.
@main
struct HostApp: App {
  var body: some Scene {
    WindowGroup { Text("Rotator") }
  }
}
