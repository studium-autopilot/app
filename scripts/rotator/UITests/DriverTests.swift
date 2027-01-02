import XCTest

/// One UI test session for a whole screenshot run (scripts/mac-shoot-unit.sh): starting a UI test costs 20–30 s, a gesture in a
/// running one about a second. Reads numbered commands from the folder in SA_DRIVE_DIR, "<n>.cmd" with the operation on its
/// first line and the argument on its second, runs them in order and answers each with "<n>.done": "ok" or "error: <what>".
/// Operations: turn portrait|landscape, tap <labels separated by |>, type <text>, scroll, drag, quit. Ends after quit or half
/// an hour without a command (a run that died).
final class DriverTests: XCTestCase {
  func testDrive() throws {
    continueAfterFailure = true
    let dir = try XCTUnwrap(ProcessInfo.processInfo.environment["SA_DRIVE_DIR"], "no SA_DRIVE_DIR")
    FileManager.default.createFile(atPath: "\(dir)/started", contents: nil)
    var n = 1
    var last = Date()
    while Date().timeIntervalSince(last) < 1800 {
      guard let text = try? String(contentsOfFile: "\(dir)/\(n).cmd", encoding: .utf8) else {
        Thread.sleep(forTimeInterval: 0.1)
        continue
      }
      let lines = text.components(separatedBy: "\n")
      let argument = lines.count > 1 ? lines[1] : ""
      let problem: String?
      if lines[0] != "quit", lines[0] != "turn", !Gestures.app.wait(for: .runningForeground, timeout: 40) {
        let state = Gestures.app.state.rawValue
        try "error: the app is not in front, state \(state)".write(toFile: "\(dir)/\(n).done", atomically: true, encoding: .utf8)
        n += 1
        last = Date()
        continue
      }
      switch lines[0] {
      case "quit":
        problem = nil
      case "turn":
        problem = Gestures.turn(argument)
      case "tap":
        problem = Gestures.tap(argument.components(separatedBy: "|"))
      case "type":
        problem = Gestures.type(argument)
      case "scroll":
        problem = Gestures.scroll()
      case "drag":
        problem = Gestures.pullUp()
      default:
        problem = "unknown operation \(lines[0])"
      }
      try (problem.map { "error: \($0)" } ?? "ok").write(toFile: "\(dir)/\(n).done", atomically: true, encoding: .utf8)
      if lines[0] == "quit" { return }
      n += 1
      last = Date()
    }
  }
}
