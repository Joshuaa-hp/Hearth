import XCTest
import CoreGraphics

/// Run on a fresh simulator install. This test uses synthetic entries only.
final class HearthPersistenceTests: XCTestCase {
    private var app: XCUIApplication!

    override func setUpWithError() throws {
        continueAfterFailure = false
        app = XCUIApplication()
        app.launch()
    }

    override func tearDownWithError() throws {
        if testRun?.hasSucceeded == false {
            let screenshot = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
            screenshot.name = "Native smoke failure screen"
            screenshot.lifetime = .keepAlways
            add(screenshot)
            let details: String
            if let currentApp = app, currentApp.state != .notRunning {
                details = currentApp.debugDescription
            } else {
                details = "Hearth was not running at failure teardown."
            }
            let hierarchy = XCTAttachment(string: details)
            hierarchy.name = "Native smoke failure hierarchy"
            hierarchy.lifetime = .keepAlways
            add(hierarchy)
        }
        app?.terminate()
        try super.tearDownWithError()
    }

    func testFreshBudgetAndTransactionSurviveRelaunch() throws {
        let start = app.buttons.matching(identifier: "Start my budget").firstMatch
        XCTAssertTrue(start.waitForExistence(timeout: 30), "A fresh native launch must show the welcome screen.")
        start.tap()

        let transactions = app.buttons.matching(identifier: "Transactions").firstMatch
        XCTAssertTrue(transactions.waitForExistence(timeout: 20))
        transactions.tap()
        let add = app.buttons.matching(identifier: "Add transaction").firstMatch
        XCTAssertTrue(add.waitForExistence(timeout: 10))
        add.tap()

        let description = field(label: "Description", placeholder: "What was it for?")
        enter("Native persistence sample", into: description)
        enter("12.34", into: field(label: "Amount ($)", placeholder: "0.00"))
        enter("Synthetic checking", into: field(label: "Account nickname", placeholder: "For example, Checking"))

        let save = app.buttons.matching(identifier: "Save transaction").firstMatch
        reveal(save)
        save.tap()
        let saved = app.buttons.matching(identifier: "Native persistence sample").firstMatch
        XCTAssertTrue(saved.waitForExistence(timeout: 20), "The native SQLite save must finish before the app closes.")
        XCTAssertTrue(app.staticTexts.matching(identifier: "$12.34").firstMatch.exists)

        app.terminate()
        app.launch()
        XCTAssertTrue(transactions.waitForExistence(timeout: 30), "The native budget must reopen without the welcome screen.")
        XCTAssertFalse(start.exists)
        transactions.tap()
        XCTAssertTrue(saved.waitForExistence(timeout: 20), "The synthetic transaction must remain after a native process restart.")
        XCTAssertTrue(app.staticTexts.matching(identifier: "$12.34").firstMatch.exists)

        // The real encrypted-backup path requires WebCrypto on the native
        // capacitor://localhost origin before Filesystem and Share can run.
        let settings = app.buttons.matching(identifier: "Settings").firstMatch
        settings.tap()
        let exportBackup = app.buttons.matching(identifier: "Export backup").firstMatch
        XCTAssertTrue(exportBackup.waitForExistence(timeout: 10))
        exportBackup.tap()
        let password = app.secureTextFields.matching(identifier: "Backup password").firstMatch
        let repeatedPassword = app.secureTextFields.matching(identifier: "Repeat password").firstMatch
        enter("Synthetic test password 2026!", into: password)
        enter("Synthetic test password 2026!", into: repeatedPassword)
        let makeBackup = app.buttons.matching(NSPredicate(format: "label == %@ AND enabled == true", "Export backup")).firstMatch
        reveal(makeBackup)
        makeBackup.tap()

        let shareSheet = app.otherElements.matching(identifier: "ActivityListView").firstMatch
        XCTAssertTrue(shareSheet.waitForExistence(timeout: 30), "Encrypted backup generation must open the native share sheet.")
        let caption = app.otherElements.matching(identifier: "LP.CaptionBar.TopCaption").firstMatch
        XCTAssertTrue(caption.waitForExistence(timeout: 5))
        XCTAssertTrue(caption.label.hasPrefix("hearth-backup-") && caption.label.hasSuffix("-encrypted"),
            "The native sheet must show the encrypted backup file.")
        let dismissRegion = app.otherElements.matching(identifier: "PopoverDismissRegion").firstMatch
        XCTAssertTrue(dismissRegion.waitForExistence(timeout: 5), "The native share popover must expose its outside dismissal region.")
        let popover = app.popovers.firstMatch
        XCTAssertTrue(popover.exists)
        let outsideY = (app.frame.minY + popover.frame.minY) / 2
        XCTAssertGreaterThan(outsideY, app.frame.minY + 20)
        XCTAssertLessThan(outsideY, popover.frame.minY)
        app.coordinate(withNormalizedOffset: .zero)
            .withOffset(CGVector(dx: app.frame.width / 2, dy: outsideY - app.frame.minY)).tap()
        let sheetGone = XCTNSPredicateExpectation(predicate: NSPredicate(format: "exists == false"), object: shareSheet)
        XCTAssertEqual(XCTWaiter.wait(for: [sheetGone], timeout: 15), .completed, "An outside native tap must cancel the share popover.")
        let cancelBackup = app.buttons.matching(identifier: "Cancel").firstMatch
        XCTAssertTrue(cancelBackup.waitForExistence(timeout: 15), "Canceling the share must leave the backup dialog open.")
        let formReady = XCTNSPredicateExpectation(predicate: NSPredicate(format: "enabled == true"), object: cancelBackup)
        XCTAssertEqual(XCTWaiter.wait(for: [formReady], timeout: 10), .completed, "The canceled export must release the backup form.")
        XCTAssertFalse(app.staticTexts["Backup file is ready. Keep it in a safe place."].exists)
        cancelBackup.tap()
        let reminder = app.staticTexts.matching(NSPredicate(format: "label CONTAINS %@", "You have not requested a backup")).firstMatch
        XCTAssertTrue(reminder.waitForExistence(timeout: 10), "A canceled native share must not mark the backup complete.")
    }

    private func field(label: String, placeholder: String) -> XCUIElement {
        let predicate = NSPredicate(format: "label == %@ OR placeholderValue == %@", label, placeholder)
        return app.textFields.matching(predicate).firstMatch
    }

    private func enter(_ text: String, into element: XCUIElement) {
        XCTAssertTrue(element.waitForExistence(timeout: 10))
        reveal(element)
        element.tap()
        let keyboardVisible = app.keyboards.firstMatch.waitForExistence(timeout: 10)
        if !keyboardVisible {
            let screenshot = XCTAttachment(screenshot: app.screenshot())
            screenshot.name = "Keyboard missing after field tap"
            screenshot.lifetime = .keepAlways
            add(screenshot)
            let hierarchy = XCTAttachment(string: app.debugDescription)
            hierarchy.name = "Native focus hierarchy"
            hierarchy.lifetime = .keepAlways
            add(hierarchy)
        }
        XCTAssertTrue(keyboardVisible, "A real tap must show the software keyboard before typing. Run the dedicated simulator with its hardware keyboard disconnected.")
        waitForSettledGeometry(element)
        element.typeText(text)
        if element.elementType != .secureTextField {
            let value = XCTNSPredicateExpectation(predicate: NSPredicate(format: "value == %@", text), object: element)
            XCTAssertEqual(XCTWaiter.wait(for: [value], timeout: 5), .completed, "Typing must change the intended field.")
        }
    }

    private func reveal(_ element: XCUIElement) {
        XCTAssertTrue(element.waitForExistence(timeout: 10))
        var observations: [String] = []
        for _ in 0..<8 {
            waitForSettledGeometry(element)
            let webView = app.webViews.firstMatch
            let visible = webView.frame.intersection(app.windows.firstMatch.frame)
            let keyboard = app.keyboards.firstMatch
            let keyboardPresent = keyboard.exists
            var bottom = keyboardPresent ? min(visible.maxY, keyboard.frame.minY) : visible.maxY
            var accessoryFrames: [CGRect] = []
            if keyboardPresent {
                // WKWebView's input accessory can be a separate Toolbar above
                // the Keyboard element. It must not become a tap or drag target.
                for toolbar in app.toolbars.allElementsBoundByIndex {
                    let frame = toolbar.frame
                    if frame.intersects(visible) && frame.maxY <= keyboard.frame.minY + 16
                        && frame.maxY >= keyboard.frame.minY - 96 {
                        accessoryFrames.append(frame)
                        bottom = min(bottom, frame.minY)
                    }
                }
            }
            // A page pan can move the dialog partly outside the WebView.
            // Start the drag inside its remaining visible bounds so the
            // dialog receives the gesture instead of the outer page.
            let dialog = app.otherElements.matching(NSPredicate(format: "label ENDSWITH %@", ", web dialog")).firstMatch
            let uncovered = CGRect(x: visible.minX, y: visible.minY, width: visible.width, height: max(0, bottom - visible.minY))
            let scrollArea = dialog.exists ? uncovered.intersection(dialog.frame) : uncovered
            XCTAssertFalse(scrollArea.isNull || scrollArea.isEmpty, "The dialog must have a visible area for a real scroll gesture.")
            let target = element.frame
            let aboveKeyboard = (!keyboardPresent || !keyboard.frame.intersects(target))
                && !accessoryFrames.contains(where: { $0.intersects(target) })
            let horizontallyInside = target.minX >= scrollArea.minX && target.maxX <= scrollArea.maxX
            let insideVisibleArea = horizontallyInside && target.minY >= scrollArea.minY + 12
                && target.maxY <= scrollArea.maxY - 12
            if element.isHittable && aboveKeyboard && insideVisibleArea { return }

            XCTAssertTrue(horizontallyInside, "The field must fit the visible WebView width before a vertical scroll can reveal it.")
            let availableHeight = scrollArea.height
            XCTAssertGreaterThan(availableHeight, 120, "There must be room above the keyboard for a real scroll gesture.")
            let lowerY = scrollArea.maxY - min(44, availableHeight * 0.15)
            let upperY = scrollArea.minY + min(90, availableHeight * 0.25)
            let targetAbove = target.minY < scrollArea.minY + 12
            let startY = targetAbove ? upperY : lowerY
            let endY = targetAbove ? lowerY : upperY
            let appFrame = app.frame
            let origin = app.coordinate(withNormalizedOffset: .zero)
            observations.append("WebView=\(visible) dialog=\(dialog.exists ? dialog.frame : .null) keyboard=\(keyboardPresent ? keyboard.frame : .null) toolbars=\(accessoryFrames) target=\(target) gestureArea=\(scrollArea) drag=\(startY)->\(endY)")
            let start = origin.withOffset(CGVector(dx: scrollArea.midX - appFrame.minX, dy: startY - appFrame.minY))
            let end = origin.withOffset(CGVector(dx: scrollArea.midX - appFrame.minX, dy: endY - appFrame.minY))
            start.press(forDuration: 0.05, thenDragTo: end)
        }
        let geometry = XCTAttachment(string: observations.joined(separator: "\n"))
        geometry.name = "Bounded dialog gesture geometry"
        geometry.lifetime = .keepAlways
        add(geometry)
        XCTFail("The requested control must become fully visible above the keyboard after bounded real scroll gestures.")
    }

    private func waitForSettledGeometry(_ element: XCUIElement) {
        var previous: [CGRect] = []
        var unchangedSince = Date()
        let settled = XCTNSPredicateExpectation(predicate: NSPredicate { [self] _, _ in
            let keyboard = app.keyboards.firstMatch
            let current = [app.webViews.firstMatch.frame, element.frame, keyboard.exists ? keyboard.frame : .null]
            if current != previous {
                previous = current
                unchangedSince = Date()
                return false
            }
            // The native plugin applies its resize after the keyboard animation.
            return Date().timeIntervalSince(unchangedSince) >= 0.75
        }, object: nil)
        XCTAssertEqual(XCTWaiter.wait(for: [settled], timeout: 8), .completed,
            "The WebView, target, and keyboard frames must settle before a real tap or drag.")
    }
}
