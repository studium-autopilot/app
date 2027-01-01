import ExpoModulesCore
import Network

/// What the network the device uses now costs the student: "saving" in Low Data Mode, "metered" on mobile data or a personal
/// hotspot, else "free". The monitor only listens; it sends nothing.
public final class DataUseModule: Module {
  private let monitor = NWPathMonitor()

  public func definition() -> ModuleDefinition {
    Name("DataUse")

    OnCreate {
      self.monitor.start(queue: DispatchQueue(label: "io.github.pdotwalt.studiumautopilot.data-use", qos: .utility))
    }

    /// The path as of now, also when it changed since the last call.
    Function("now") { () -> String in
      let path = self.monitor.currentPath
      if path.isConstrained { return "saving" }
      return path.isExpensive ? "metered" : "free"
    }

    OnDestroy {
      self.monitor.cancel()
    }
  }
}
