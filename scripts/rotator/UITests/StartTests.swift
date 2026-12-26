import XCTest

/// Only on the branch trial/onboarding: walks the whole first start of one design with the real keyboard, as a student would, and
/// saves a still at each stop. SA_DESIGN: today, blatt or umschlag; SA_OUT: the folder for the stills; SA_SHORT=1: an iPad's
/// stops only. The shell records the screen meanwhile (scripts/trial-record.sh).
final class StartTests: XCTestCase {
  let app = XCUIApplication(bundleIdentifier: "io.github.pdotwalt.studiumautopilot")
  let environment = ProcessInfo.processInfo.environment
  lazy var out = environment["SA_OUT"] ?? "/tmp"
  lazy var design = environment["SA_DESIGN"] ?? "today"
  var n = 0

  func still(_ name: String, after seconds: TimeInterval = 0.7) {
    Thread.sleep(forTimeInterval: seconds)
    let file = String(format: "%@/%02d-%@.png", out, n, name)
    try? XCUIScreen.main.screenshot().pngRepresentation.write(to: URL(fileURLWithPath: file))
    n += 1
  }

  /// The control whose label is this, else begins with it, else holds it; the last of several is the one in front.
  func control(_ label: String, timeout: TimeInterval = 8) -> XCUIElement? {
    let end = Date().addingTimeInterval(timeout)
    let forms = ["label == %@", "label BEGINSWITH %@", "label CONTAINS %@"]
    repeat {
      for form in forms {
        let found = app.descendants(matching: .any).matching(NSPredicate(format: form, label))
        for i in 0..<min(found.count, 6) {
          let one = found.element(boundBy: i)
          if one.exists && one.isHittable { return one }
        }
      }
      Thread.sleep(forTimeInterval: 0.2)
    } while Date() < end
    return nil
  }

  func tap(_ label: String, optional: Bool = false) {
    guard let one = control(label, timeout: optional ? 2 : 8) else {
      if !optional {
        still("FEHLT-\(label.prefix(12))")
        try? app.debugDescription.write(toFile: "\(out)/tree-\(n).txt", atomically: true, encoding: .utf8)
        XCTFail("nothing to tap: \(label)")
      }
      return
    }
    mark(one)
    one.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap()
  }

  /// Notes when and where a finger lands, so the cut video can show it.
  func mark(_ one: XCUIElement) {
    let at = one.frame, whole = app.windows.firstMatch.frame
    let line = "\(Date().timeIntervalSince1970) \(at.midX / whole.width) \(at.midY / whole.height)\n"
    guard let file = FileHandle(forWritingAtPath: "\(out)/taps.txt") else { return }
    file.seekToEndOfFile()
    file.write(Data(line.utf8))
    try? file.close()
  }

  func write(_ text: String, into field: XCUIElement) {
    guard field.waitForExistence(timeout: 6) else { return XCTFail("no field for \(text)") }
    mark(field)
    field.tap()
    Thread.sleep(forTimeInterval: 0.9)
    field.typeText(text)
  }

  func swipe(_ from: CGFloat, _ to: CGFloat, _ velocity: XCUIGestureVelocity = .default) {
    let window = app.windows.firstMatch
    window.coordinate(withNormalizedOffset: CGVector(dx: 0.6, dy: from))
      .press(forDuration: 0.03, thenDragTo: window.coordinate(withNormalizedOffset: CGVector(dx: 0.6, dy: to)), withVelocity: velocity, thenHoldForDuration: 0.05)
  }

  /// Drags the list and shoots it on the way, then leads back to its top.
  func scroll(_ name: String, back: Bool = true) {
    swipe(0.75, 0.6, .slow)
    still("\(name)-1", after: 0.5)
    swipe(0.8, 0.3)
    still("\(name)-2", after: 0.6)
    swipe(0.8, 0.2, .fast)
    still("\(name)-3", after: 1)
    guard back else { return }
    // A tap on the clock leads a page back to its top.
    app.windows.firstMatch.coordinate(withNormalizedOffset: CGVector(dx: 0.12, dy: 0.02)).tap()
    Thread.sleep(forTimeInterval: 1)
    for _ in 0..<3 where !app.textFields["Studiengang suchen"].isHittable { swipe(0.3, 0.95, .fast) }
  }

  func testStart() throws {
    continueAfterFailure = false
    app.launchArguments = ["-saDesign", design]
    app.launch()
    let short = environment["SA_SHORT"] == "1"
    // Only so far: soft hyphens stand in the longer words.
    let programme = "B.Sc. Economics and Business"
    let search = app.textFields["Studiengang suchen"]
    XCTAssertNotNil(control("Los geht", timeout: 60))
    FileManager.default.createFile(atPath: "\(out)/started", contents: nil)
    FileManager.default.createFile(atPath: "\(out)/taps.txt", contents: nil)
    still("welcome", after: 1.5)
    tap("Los geht")
    still("programme", after: 1)
    if design == "blatt" {
      tap("Bachelor")
      still("programme-open")
    }
    scroll("programme-scroll")
    // Typed at once letters went missing while the long list left: the dark walks measure that, the light ones wait for the first.
    if environment["SA_FAST"] == "1" {
      write("econom", into: search)
      Thread.sleep(forTimeInterval: 0.6)
      let got = search.value as? String ?? ""
      try? got.write(toFile: "\(out)/typed-fast.txt", atomically: true, encoding: .utf8)
      if got != "econom" {
        tap("Suche leeren")
        search.typeText("e")
        Thread.sleep(forTimeInterval: 0.6)
        search.typeText("conom")
      }
    } else {
      write("e", into: search)
      Thread.sleep(forTimeInterval: 0.3)
      search.typeText("conom")
    }
    still("programme-keyboard", after: 0.8)
    if short && design == "umschlag" { still("programme-search") }
    // Under the keyboard the row may lie hidden: the keyboard goes first, as a student would swipe it away or type on.
    search.typeText("ics and b")
    Thread.sleep(forTimeInterval: 0.5)
    tap(programme)
    if design != "umschlag" {
      still("programme-picked", after: 1)
      tap("Weiter")
    }
    still("start", after: 1.2)
    tap("WS 2025/26")
    if design == "today" {
      still("start-picked")
      tap("Weiter")
    }
    still(design == "blatt" ? "study" : "track", after: 1.2)
    tap("Economics")
    if design != "umschlag" {
      still("track-picked", after: 0.8)
      tap("Weiter")
    }
    still("about", after: 1.2)
    let name = app.textFields["Vorname, optional"]
    write("Kim", into: name)
    still("about-keyboard", after: 0.6)
    if design == "today" {
      name.typeText("\n")
      Thread.sleep(forTimeInterval: 0.8)
      if app.keyboards.count > 0 { tap("Über dich", optional: true) }
      tap("Weiter")
      still("interests", after: 1.2)
      scroll("interests-scroll", back: false)
    } else {
      name.typeText("\n")
      still("about-filled", after: 0.8)
      if design == "blatt" {
        tap("Initiative")
        still("about-open", after: 0.8)
      }
      swipe(0.75, 0.35)
      still("about-scroll", after: 0.8)
    }
    tap("Weiter")
    still("login", after: 1.2)
    write("demo", into: app.textFields["Benutzername"])
    still("login-keyboard-user", after: 0.6)
    write("demo", into: app.secureTextFields["Passwort"])
    still("login-keyboard-password", after: 0.8)
    if short { return }
    tap("Verbinden")
    // The words stand 2.4 s; the first still may come before the page has drawn, the others catch the leaving.
    for i in 1...9 { still("arrival-\(i)", after: 0.25) }
    for label in ["Nicht jetzt", "Jetzt nicht", "Not Now"] {
      let springboard = XCUIApplication(bundleIdentifier: "com.apple.springboard")
      if springboard.buttons[label].exists { springboard.buttons[label].tap() }
      if app.buttons[label].exists { app.buttons[label].tap() }
    }
    still("heute", after: 3)
  }
}
