import ExpoModulesCore
import UIKit

/// Tells JavaScript the keys of a connected keyboard it wants to take; which key does what is JavaScript's
/// (`src/runtime/pageKeys.ts`). They are key commands of the app's root view controller, which iOS finds from every page and sheet.
/// A text field gets what is typed before them, and iOS keeps every key nobody takes.
public final class HardwareKeysModule: Module {
  fileprivate static weak var current: HardwareKeysModule?
  private var commands: [UIKeyCommand] = []
  private weak var holder: UIViewController?
  private var last: (input: String, at: TimeInterval) = ("", 0)

  public func definition() -> ModuleDefinition {
    Name("HardwareKeys")
    Events("onKey")

    OnCreate {
      HardwareKeysModule.current = self
    }

    Function("take") { (keys: [String]) in
      DispatchQueue.main.async { self.take(keys) }
    }

    OnDestroy {
      DispatchQueue.main.async { self.take([]) }
    }
  }

  private func take(_ keys: [String]) {
    commands.forEach { holder?.removeKeyCommand($0) }
    holder = Self.window()?.rootViewController
    commands = keys.flatMap(Self.commands)
    commands.forEach { holder?.addKeyCommand($0) }
  }

  private static let inputs = [
    "Escape": UIKeyCommand.inputEscape, "ArrowLeft": UIKeyCommand.inputLeftArrow, "Delete": UIKeyCommand.inputDelete, "Enter": "\r",
  ]

  /// "Ctrl+k" as its key commands: ⌘ is the iPad's Ctrl, so each comes with both.
  private static func commands(for chord: String) -> [UIKeyCommand] {
    let parts = chord.split(separator: "+").map(String.init)
    guard let key = parts.last else { return [] }
    let option: UIKeyModifierFlags = parts.contains("Alt") ? .alternate : []
    let held: [UIKeyModifierFlags] = parts.contains("Ctrl") ? [.control, .command] : [[]]
    return held.map { flag in
      let command = UIKeyCommand(input: inputs[key] ?? key, modifierFlags: flag.union(option), action: #selector(UIApplication.hardwareKey(_:)))
      // In a field iOS has uses of its own for these (Ctrl + K cuts the line, Option + Left goes back a word): only Ctrl's are ours.
      command.wantsPriorityOverSystemBehavior = parts.contains("Ctrl")
      if #available(iOS 26.0, *) { command.repeatBehavior = .nonRepeatable }
      return command
    }
  }

  fileprivate func hear(_ command: UIKeyCommand) {
    guard let input = command.input else { return }
    // Before iOS 26 a held key comes again and again: closer together than anyone presses it.
    let now = ProcessInfo.processInfo.systemUptime
    let again = input == last.input && now - last.at < 0.15
    last = (input, now)
    let field = Self.window()?.focusedField
    // Ctrl + Enter also opens iPadOS's menu for the text, right before this: that one is no dialog in the way of sending.
    let onTop = input == Self.inputs["Enter"] && Self.presented?.contains("Menu") == true ? nil : Self.presented
    sendEvent("onKey", [
      "key": Self.inputs.first { $0.value == input }?.key ?? input,
      "ctrlKey": !command.modifierFlags.isDisjoint(with: [.control, .command]),
      "metaKey": false,
      "altKey": command.modifierFlags.contains(.alternate),
      "shiftKey": false,
      "repeat": again,
      "editing": field != nil,
      "typed": field?.hasText ?? false,
      "dialog": onTop.map { !$0.hasPrefix("RNS") && !$0.contains("ModalHost") } ?? false,
      "modal": onTop?.contains("ModalHost") ?? false,
    ])
  }

  private static func window() -> UIWindow? {
    UIApplication.shared.connectedScenes.compactMap { ($0 as? UIWindowScene)?.keyWindow }.first
  }

  /// The class of what lies over the app's root: a page or sheet of the router's (RNS…), a `Modal` of the app's own, or something
  /// of the system's, such as an alert, a menu, a date picker or a file.
  private static var presented: String? {
    let root = window()?.rootViewController
    var top = root
    while let next = top?.presentedViewController, !next.isBeingDismissed { top = next }
    return top === root ? nil : top.map { NSStringFromClass(type(of: $0)) }
  }
}

extension UIApplication {
  @objc fileprivate func hardwareKey(_ command: UIKeyCommand) { HardwareKeysModule.current?.hear(command) }
}

private extension UIView {
  /// The text field being typed in.
  var focusedField: (UIView & UIKeyInput)? {
    if isFirstResponder { return self as? (UIView & UIKeyInput) }
    for view in subviews { if let field = view.focusedField { return field } }
    return nil
  }
}
