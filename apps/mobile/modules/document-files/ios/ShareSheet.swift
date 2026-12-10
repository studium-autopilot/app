import UIKit

/**
 * Several documents in one share sheet. expo-sharing hands the sheet one file, so a module's new slides would reach GoodNotes
 * one import at a time; with all of them in one sheet GoodNotes imports them together. Presented the way expo-sharing presents
 * its sheet: from the top view controller, and on an iPad (regular width) as a page sheet anchored at the bottom centre.
 * `done` gets true when the student picked a target and it finished, false when the sheet was closed or couldn't be shown; it is
 * called once, so the JavaScript promise never waits for good.
 */
func presentShareSheet(_ urls: [URL], from root: UIViewController, done: @escaping (Bool) -> Void) {
  // Present from what is on screen now: a controller that already presents another one would refuse without a word.
  var presenter = root
  while let shown = presenter.presentedViewController, !shown.isBeingDismissed {
    presenter = shown
  }
  guard presenter.viewIfLoaded?.window != nil, !presenter.isBeingDismissed, presenter.presentedViewController == nil else {
    done(false)
    return
  }
  let sheet = UIActivityViewController(activityItems: urls, applicationActivities: nil)
  var finished = false
  sheet.completionWithItemsHandler = { activity, completed, _, _ in
    guard !finished else { return }
    finished = true
    done(activity != nil && completed)
  }
  // An iPad shows the sheet as a popover in every width (Split View and Slide Over too), which needs an anchor or UIKit throws.
  if let popover = sheet.popoverPresentationController {
    let bounds = presenter.view.bounds
    popover.sourceView = presenter.view
    popover.sourceRect = CGRect(x: bounds.midX, y: bounds.maxY, width: 0, height: 0)
  }
  if presenter.traitCollection.horizontalSizeClass == .regular {
    sheet.modalPresentationStyle = .pageSheet
  }
  presenter.present(sheet, animated: true)
}
