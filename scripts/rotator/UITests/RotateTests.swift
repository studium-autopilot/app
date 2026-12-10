import XCTest

/// Turns the simulated device to landscape, or back with SA_ORIENTATION=portrait in the test environment (one-gesture form of
/// DriverTests' turn, for scripts that start a UI test per gesture).
final class RotateTests: XCTestCase {
  func testTurn() throws {
    let portrait = ProcessInfo.processInfo.environment["SA_ORIENTATION"] == "portrait"
    XCTAssertNil(Gestures.turn(portrait ? "portrait" : "landscape"))
  }
}
