import XCTest

/// Taps the controls labelled in SA_TAP ("Seiten", or "Seiten|Studium" for two taps in turn), then types SA_TYPE into the page's
/// search field; either may be missing (one-gesture form of DriverTests' tap and type).
final class TapTests: XCTestCase {
  func testTap() throws {
    let environment = ProcessInfo.processInfo.environment
    if let labels = environment["SA_TAP"], !labels.isEmpty {
      XCTAssertNil(Gestures.tap(labels.components(separatedBy: "|")))
    }
    if let text = environment["SA_TYPE"], !text.isEmpty {
      XCTAssertNil(Gestures.type(text))
    }
  }
}
