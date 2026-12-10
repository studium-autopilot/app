import ExpoModulesCore
import ExpoWidgets
import SwiftUI
import UIKit

/**
 * Debug only (the native debug route): draws a widget inside the app the way the widget extension does. It reads the layout and
 * the timeline the app stored in the App Group, picks the entry WidgetKit would show now, evaluates the layout in the
 * extension's JavaScriptCore runtime and renders the result with the same SwiftUI renderer. The simulator offers no way to add a
 * widget to the home screen from the command line, so this is how widget screenshots are taken.
 */
public final class WidgetPreviewModule: Module {
  public func definition() -> ModuleDefinition {
    Name("WidgetPreview")

    View(WidgetPreviewView.self) {
      Prop("name") { (view: WidgetPreviewView, name: String) in
        view.name = name
      }
      Prop("family") { (view: WidgetPreviewView, family: String) in
        view.family = family
      }
      Prop("scheme") { (view: WidgetPreviewView, scheme: String) in
        view.scheme = scheme
      }
      Prop("revision") { (view: WidgetPreviewView, _: Int) in
        // Bumped by the screen after it wrote a new snapshot, so the view reads the timeline again.
      }
      OnViewDidUpdateProps { (view: WidgetPreviewView) in
        view.render()
      }
    }
  }
}

final class WidgetPreviewView: ExpoView {
  var name = ""
  var family = "systemSmall"
  var scheme = "light"
  private let host = UIHostingController(rootView: AnyView(EmptyView()))

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    clipsToBounds = true
    host.view.backgroundColor = .clear
    addSubview(host.view)
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    host.view.frame = bounds
  }

  func render() {
    guard !name.isEmpty, let layout = WidgetsLayoutRegistry.layout(for: name) else {
      host.rootView = AnyView(Text("Kein Layout für \(name)").font(.footnote))
      return
    }
    let now = Date().timeIntervalSince1970 * 1000
    let entries = (WidgetsStorage.getArray(forKey: "__expo_widgets_\(name)_timeline") as? [[String: Any]]) ?? []
    // WidgetKit shows the last entry whose date has come.
    let entry = entries.last { (($0["timestamp"] as? Double) ?? .infinity) <= now } ?? entries.first
    // Lock-screen (accessory) widgets have no content margins and are drawn in one colour; the screen shows them in dark.
    let accessory = family.hasPrefix("accessory")
    let environment: [String: Any] = [
      "widgetFamily": family,
      "colorScheme": scheme,
      "timestamp": Int((entry?["timestamp"] as? Double) ?? now),
      "showsContainerBackground": !accessory,
      "widgetRenderingMode": accessory ? "vibrant" : "fullColor",
      "isLuminanceReduced": false,
      "showsWidgetLabel": false,
    ]
    let node = evaluateLayout(layout: layout, props: entry?["props"] as? [String: Any], environment: environment)
    host.rootView = AnyView(
      WidgetsDynamicView(name: name, kind: .widget, node: node)
        .padding(accessory ? 0 : 16)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .environment(\.colorScheme, scheme == "dark" ? .dark : .light)
    )
  }
}
