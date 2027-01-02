import XCTest

/// Taps on notifications (test build, demo student). The host script answers "<name>.req" files: push (route on line 2), clock.
final class NotificationTapTests: XCTestCase {
  let app = XCUIApplication(bundleIdentifier: "io.github.pdotwalt.studiumautopilot")
  let board = XCUIApplication(bundleIdentifier: "com.apple.springboard")
  let dir = ProcessInfo.processInfo.environment["SA_DIR"]!
  let exam = "/termine/own%3Ademo-exam-b290"
  let examTitle = "B290 Global Strategy"
  var results: [String] = []

  /// A label, whatever soft hyphens the app put into its words.
  func like(_ words: String, start: Bool = true) -> NSPredicate {
    let soft = words.map { NSRegularExpression.escapedPattern(for: String($0)) }.joined(separator: "\u{AD}?")
    return NSPredicate(format: "label MATCHES %@", "(?s)" + (start ? "" : ".*") + soft + ".*")
  }
  func button(_ words: String) -> XCUIElement { app.buttons.matching(like(words)).firstMatch }
  func field(_ words: String) -> XCUIElement { app.textFields.matching(like(words)).firstMatch }
  func note(_ line: String) {
    results.append(line)
    print("RESULT \(line)")
    try? (results.joined(separator: "\n") + "\n").write(toFile: "\(dir)/results.txt", atomically: true, encoding: .utf8)
  }
  func check(_ name: String, _ ok: Bool) {
    note("\(ok ? "ok  " : "FAIL") \(name)")
    shot(name)
    if !ok { try? app.debugDescription.write(toFile: "\(dir)/tree-\(results.count).txt", atomically: true, encoding: .utf8) }
  }
  func shot(_ name: String) {
    let slug = name.replacingOccurrences(of: "[^A-Za-z0-9]+", with: "-", options: .regularExpression)
    let n = String(format: "%02d", results.count)
    try? XCUIScreen.main.screenshot().pngRepresentation.write(to: URL(fileURLWithPath: "\(dir)/\(n)-\(slug).png"))
  }
  func ask(_ what: String, _ argument: String = "") {
    try? FileManager.default.removeItem(atPath: "\(dir)/done")
    try? "\(what)\n\(argument)\n".write(toFile: "\(dir)/req.tmp", atomically: true, encoding: .utf8)
    try? FileManager.default.moveItem(atPath: "\(dir)/req.tmp", toPath: "\(dir)/req")
    let until = Date().addingTimeInterval(60)
    while !FileManager.default.fileExists(atPath: "\(dir)/done"), Date() < until { Thread.sleep(forTimeInterval: 0.2) }
  }
  func launch(_ route: String?) {
    app.terminate()
    app.launchArguments = ["-saDemo", "1"] + (route.map { ["-saRoute", $0] } ?? [])
    app.launch()
  }
  func text(_ label: String) -> XCUIElement {
    app.staticTexts.matching(like(label, start: false)).firstMatch
  }
  /// Visible to a finger. Asked about an element that is still animating in, without a place on the screen, XCTest ends the test.
  func hit(_ element: XCUIElement) -> Bool {
    guard element.exists else { return false }
    let frame = element.frame
    return frame.width > 1 && frame.height > 1 && element.isHittable
  }
  /// Heute's greeting, which isn't a plain text to XCTest.
  func greeting() -> Bool {
    hit(app.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH 'Guten ' OR label BEGINSWITH 'Gute Nacht'")).firstMatch)
  }
  /// On the screen and not under another card.
  func onTop(_ element: XCUIElement, _ seconds: TimeInterval = 60) -> Bool {
    let until = Date().addingTimeInterval(seconds)
    while Date() < until {
      if element.exists {
        Thread.sleep(forTimeInterval: 1.5)
        if hit(element) { return true }
      }
      Thread.sleep(forTimeInterval: 0.5)
    }
    return false
  }
  /// The exam's own page: only there stands "Löschen" beside its title.
  func examPage(_ seconds: TimeInterval = 60) -> Bool { onTop(button("Löschen"), seconds) && (text(examTitle).exists || app.buttons.matching(like(examTitle, start: false)).firstMatch.exists) }
  func tapBanner(_ words: String, _ seconds: TimeInterval = 40) -> Bool {
    let banner = board.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@", words)).firstMatch
    guard banner.waitForExistence(timeout: seconds) else {
      try? board.debugDescription.write(toFile: "\(dir)/board-\(results.count).txt", atomically: true, encoding: .utf8)
      return false
    }
    // At once and by its place: a banner leaves after a few seconds, and a picture first came too late on a slow runner.
    let frame = banner.frame
    board.coordinate(withNormalizedOffset: .zero).withOffset(CGVector(dx: frame.midX, dy: frame.midY)).tap()
    return true
  }
  func push(_ route: String) -> Bool {
    for round in 1...3 {
      ask("push", route)
      if tapBanner("Abgabe 3 in B110") { return true }
      note("info no banner at push \(round)")
    }
    return false
  }
  /// The finger's way back to what lies under a card: the card pulled down from its top.
  func pullDown() {
    let window = app.windows.firstMatch
    window.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.08))
      .press(forDuration: 0.1, thenDragTo: window.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.95)), withVelocity: .fast, thenHoldForDuration: 0)
    Thread.sleep(forTimeInterval: 2)
  }
  /// The back swipe. A made one is sometimes too weak, and the page springs back: up to three times.
  func swipeBack(_ there: () -> Bool) -> Bool {
    let window = app.windows.firstMatch
    for round in 1...3 {
      window.coordinate(withNormalizedOffset: CGVector(dx: 0, dy: 0.5))
        .press(forDuration: 0.05, thenDragTo: window.coordinate(withNormalizedOffset: CGVector(dx: 0.98, dy: 0.5)), withVelocity: 1800, thenHoldForDuration: 0)
      Thread.sleep(forTimeInterval: 2)
      if there() { return true }
      note("info back swipe \(round) sprang back")
    }
    return false
  }
  /// Every word on the screen, to tell whether it is the same as before.
  func words() -> String { app.staticTexts.allElementsBoundByIndex.map(\.label).joined(separator: "|") }

  func allow() -> Bool {
    // Permission, through the app's own switch. The first launch signs in and refreshes, which a slow runner needs minutes for.
    launch("/einstellungen/mitteilungen")
    let toggle = app.switches.matching(like("Mitteilungen erlauben")).firstMatch
    // Right after a device's start iOS can leave the app's question for the permission open for minutes ("Wird geprüft").
    let asked = Date()
    for round in 1...8 where !toggle.waitForExistence(timeout: 75) {
      note("info no answer about the permission after \(Int(Date().timeIntervalSince(asked))) s, launch \(round)")
      launch("/einstellungen/mitteilungen")
    }
    guard toggle.exists else { check("the switch for notifications", false); return false }
    note("info the permission's state was there after \(Int(Date().timeIntervalSince(asked))) s")
    Thread.sleep(forTimeInterval: 5)
    if (toggle.value as? String) == "1" { return true }
    toggle.tap()
    let allow = board.buttons["Erlauben"].firstMatch
    if allow.waitForExistence(timeout: 30) { allow.tap() }
    Thread.sleep(forTimeInterval: 15)
    check("notifications allowed", (toggle.value as? String) == "1")
    return true
  }

  func testTaps() {
    continueAfterFailure = true
    guard allow() else { return }
    ask("planned")

    // Open, on Heute.
    launch(nil)
    _ = button("Seiten").waitForExistence(timeout: 90)
    Thread.sleep(forTimeInterval: 8)
    var tapped = push(exam)
    check("open: the exam's page", tapped && examPage())
    check("open: back on Heute", swipeBack { greeting() })

    // In the background.
    XCUIDevice.shared.press(.home)
    Thread.sleep(forTimeInterval: 3)
    tapped = push("/aenderungen")
    check("background: Änderungen", tapped && onTop(text("Änderungen")))

    // Closed.
    app.terminate()
    Thread.sleep(forTimeInterval: 3)
    tapped = push(exam)
    check("closed: the exam's page", tapped && examPage(120))
    Thread.sleep(forTimeInterval: 3)
    check("closed: back leads to Termine", swipeBack { hit(text("Termine")) && !hit(button("Löschen")) })

    // A half-written mail.
    launch("/mail-neu")
    let subject = field("Betreff")
    if subject.waitForExistence(timeout: 90) {
      subject.tap()
      subject.typeText("Frage zur Klausur")
    }
    Thread.sleep(forTimeInterval: 3)
    let written = (subject.value as? String) ?? "?"
    tapped = push(exam)
    check("mail: the exam's page over it", tapped && examPage())
    // The page's own way back, which has to be in sight although the page opens further down.
    let back = app.buttons.matching(like("Zurück")).firstMatch
    check("mail: the exam's page shows its title and its way back", hit(back) && hit(text("Prüfungen")))
    if hit(back) { back.tap() }
    Thread.sleep(forTimeInterval: 3)
    check("mail: still there with its subject (\(written))", hit(subject) && written.contains("Klausur") && (subject.value as? String) == written)

    // A learning round with an answer shown.
    launch("/lernsitzung")
    let reveal = button("Antwort zeigen")
    if reveal.waitForExistence(timeout: 90) { reveal.tap() }
    Thread.sleep(forTimeInterval: 2)
    let good = app.buttons.matching(like("Gut")).firstMatch
    if good.waitForExistence(timeout: 10) { good.tap() }
    Thread.sleep(forTimeInterval: 2)
    if reveal.waitForExistence(timeout: 20) { reveal.tap() }
    Thread.sleep(forTimeInterval: 2)
    let progress = app.staticTexts.matching(NSPredicate(format: "label MATCHES %@", ".*\\d+ (von|/) \\d+.*")).firstMatch
    let before = progress.exists ? progress.label : "?"
    let card = words()
    tapped = push("/unterlagen/neu")
    check("learning: new documents over it", tapped && onTop(text("Neue Unterlagen")))
    pullDown()
    check("learning: same card, answer shown (\(before) / \(progress.exists ? progress.label : "?"))", hit(good) && progress.exists && words() == card)

    // A page's own sheet.
    launch("/mensa")
    let filter = button("Filter und Preise")
    if filter.waitForExistence(timeout: 90) { filter.tap() }
    Thread.sleep(forTimeInterval: 3)
    tapped = push(exam)
    Thread.sleep(forTimeInterval: 4)
    note("info own sheet: the page is \(tapped && examPage(5) ? "on top at once" : "under it until it closes")")
    let done = button("Fertig")
    if hit(done) { done.tap() }
    Thread.sleep(forTimeInterval: 2)
    check("own sheet: page after closing it", examPage(5))
  }

  /// A reminder the app planned itself: the clock goes to just before the evening before an exam, the app plans anew and is closed.
  /// An exam, because the demo's hand-ins move along with the day.
  func testTapsPlanned() {
    continueAfterFailure = true
    results = (try? String(contentsOfFile: "\(dir)/results.txt", encoding: .utf8))?.split(separator: "\n").map(String.init) ?? []
    guard allow() else { return }
    // The app stays open until its first refresh is through and the reminders are planned.
    launch(nil)
    let opened = Date()
    var count = 0
    while count == 0, Date().timeIntervalSince(opened) < 300 {
      Thread.sleep(forTimeInterval: 10)
      ask("planned")
      count = Int((try? String(contentsOfFile: "\(dir)/count.txt", encoding: .utf8))?.trimmingCharacters(in: .whitespacesAndNewlines) ?? "") ?? 0
    }
    note("info \(count) reminders planned \(Int(Date().timeIntervalSince(opened))) s after the start")
    ask("clock")
    launch(nil)
    Thread.sleep(forTimeInterval: 70)
    ask("planned")
    app.terminate()
    let tapped = tapBanner("Prüfung morgen", 240)
    Thread.sleep(forTimeInterval: 20)
    // The exam's row, unfolded: its own buttons show, and no other row's.
    check("a planned reminder, closed: its page", tapped && onTop(button("Quelle öffnen"), 60) && text("Zwischentest").exists && !greeting())
    note("info the exam's title is \(hit(text("Zwischentest")) ? "in full view" : "cut by the status bar")")
    try? app.debugDescription.write(toFile: "\(dir)/tree-planned.txt", atomically: true, encoding: .utf8)
  }
}
