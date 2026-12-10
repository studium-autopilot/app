import XCTest

/// Pulls the open sheet up and lets go (one-gesture form of DriverTests' drag).
final class DragTests: XCTestCase {
  func testPullUp() throws {
    XCTAssertNil(Gestures.pullUp())
  }
}
