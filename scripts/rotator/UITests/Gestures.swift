import XCTest

/// The gestures of the screenshot runs on the open Studium Autopilot, shared by DriverTests (one session for a whole run) and
/// the one-gesture tests. Each returns nil when it worked, else what went wrong, so the driver can report it and go on.
enum Gestures {
  static let app = XCUIApplication(bundleIdentifier: "io.github.pdotwalt.studiumautopilot")

  /// Turns the simulated device; the orientation stays after the test ends, so the simctl screenshots that follow show it.
  /// simctl can't rotate a simulator, and iPadOS ignores an app's own request in Split View-capable apps.
  static func turn(_ orientation: String) -> String? {
    let target: UIDeviceOrientation = orientation == "portrait" ? .portrait : .landscapeLeft
    XCUIDevice.shared.orientation = target
    Thread.sleep(forTimeInterval: 1)
    return XCUIDevice.shared.orientation == target ? nil : "the device did not turn to \(orientation)"
  }

  /// Taps the controls in turn, e.g. "Seiten" for ≡. A label names a button exactly, else a tab (React Native gives that role
  /// no trait, so it is no button here; its label may go on, "Eingang, 3 neu"), else the first button
  /// whose label contains it (a row reads all its texts, a symbol's name too). "swipe-back" among them is the finger's way back.
  static func tap(_ labels: [String]) -> String? {
    app.activate()
    for label in labels {
      if label == "swipe-back" {
        swipeBack()
        continue
      }
      if label == "scroll-down" || label == "scroll-up" {
        if label == "scroll-down" { app.swipeUp(velocity: .slow) } else { app.swipeDown(velocity: .slow) }
        Thread.sleep(forTimeInterval: 1)
        continue
      }
      if label == "dump" {
        dump()
        continue
      }
      if label.hasPrefix("swipe-"), let at = label.firstIndex(of: "@"), let y = Double(label[label.index(after: at)...]) {
        swipeAside(String(label[..<at]), y: y)
        continue
      }
      var control = app.buttons[label].firstMatch
      if !control.waitForExistence(timeout: 5) {
        let named = NSPredicate(format: "label == %@ OR label BEGINSWITH %@", label, label + ",")
        control = app.otherElements.matching(named).firstMatch
      }
      if !control.exists {
        control = app.buttons.matching(NSPredicate(format: "label CONTAINS %@", label)).firstMatch
      }
      guard control.waitForExistence(timeout: 5) else { return "no button labelled \(label)" }
      control.tap()
      Thread.sleep(forTimeInterval: 1)
    }
    Thread.sleep(forTimeInterval: 0.5)
    return nil
  }

  /// Drags from the screen's left edge across it, which leads to the page before.
  static func swipeBack() {
    let window = app.windows.firstMatch
    let edge = window.coordinate(withNormalizedOffset: CGVector(dx: 0, dy: 0.5))
    let across = window.coordinate(withNormalizedOffset: CGVector(dx: 0.85, dy: 0.5))
    edge.press(forDuration: 0.05, thenDragTo: across, withVelocity: .fast, thenHoldForDuration: 0)
    Thread.sleep(forTimeInterval: 1.5)
  }

  /// A finger's sideways swipe at the height `y` (0 to 1): "swipe-left", "swipe-right", "swipe-twice" (two to the left without a
  /// pause), "swipe-half" (a fifth of the way to the left, held, let go: the page has to come back).
  static func swipeAside(_ how: String, y: Double) {
    let window = app.windows.firstMatch
    let at = { (x: Double) in window.coordinate(withNormalizedOffset: CGVector(dx: x, dy: y)) }
    if how == "swipe-half" {
      at(0.55).press(forDuration: 0.05, thenDragTo: at(0.35), withVelocity: .slow, thenHoldForDuration: 0.5)
    } else {
      let (from, to) = how == "swipe-right" ? (0.12, 0.62) : (0.62, 0.12)
      for _ in 0..<(how == "swipe-twice" ? 2 : 1) {
        at(from).press(forDuration: 0.02, thenDragTo: at(to), withVelocity: .fast, thenHoldForDuration: 0)
      }
    }
    Thread.sleep(forTimeInterval: 1.5)
  }

  /// What the accessibility tree holds now, which is what VoiceOver reads, into /tmp/sa-dumps on the Mac.
  static func dump() {
    let dir = "/tmp/sa-dumps"
    try? FileManager.default.createDirectory(atPath: dir, withIntermediateDirectories: true)
    let name = "\(Int(Date().timeIntervalSince1970)).txt"
    try? app.debugDescription.write(toFile: "\(dir)/\(name)", atomically: true, encoding: .utf8)
  }

  /// Types into the page's search field and presses Return, which closes the keyboard so the shot shows the results. The pages
  /// draw their search field themselves, a text field labelled "… suchen" (they have no native bar to hold one).
  static func type(_ text: String) -> String? {
    app.activate()
    var field = app.searchFields.firstMatch
    if !field.waitForExistence(timeout: 2) {
      field = app.textFields.matching(NSPredicate(format: "label CONTAINS[c] 'suchen' OR placeholderValue CONTAINS[c] 'suchen'")).firstMatch
    }
    guard field.waitForExistence(timeout: 10) else { return "no search field" }
    field.tap()
    field.typeText(text + "\n")
    Thread.sleep(forTimeInterval: 1.5)
    return nil
  }

  /// Scrolls like a finger: up, back down, a pull past the top as for refreshing, then to the end of the page. The shot after it
  /// shows whether a screen kept its shape while scrolling (Heute's week card changed height, 09.11.2026) and how a long list
  /// ends: its last rows clear of ≡.
  static func scroll() -> String? {
    app.activate()
    Thread.sleep(forTimeInterval: 1)
    let window = app.windows.firstMatch
    window.swipeUp()
    Thread.sleep(forTimeInterval: 1)
    window.swipeDown()
    Thread.sleep(forTimeInterval: 1)
    let top = window.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.3))
    let below = window.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.75))
    top.press(forDuration: 0.1, thenDragTo: below)
    Thread.sleep(forTimeInterval: 3)
    for _ in 0..<6 {
      window.swipeUp(velocity: .fast)
    }
    Thread.sleep(forTimeInterval: 2)
    return nil
  }

  /// Pulls the open sheet up from the middle of the screen toward the status bar and lets go: the shot after it shows where the
  /// sheet settled.
  static func pullUp() -> String? {
    app.activate()
    Thread.sleep(forTimeInterval: 1)
    let window = app.windows.firstMatch
    let middle = window.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.55))
    let top = window.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.05))
    middle.press(forDuration: 0.1, thenDragTo: top, withVelocity: .slow, thenHoldForDuration: 0.3)
    Thread.sleep(forTimeInterval: 2)
    return nil
  }
}
