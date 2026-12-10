import XCTest

/// Scrolls the open Studium Autopilot like a finger (one-gesture form of DriverTests' scroll).
final class ScrollTests: XCTestCase {
  func testScrollOpenApp() throws {
    XCTAssertNil(Gestures.scroll())
  }
}
