import XCTest

/// Run on a fresh simulator install. This test uses synthetic entries only.
final class HearthPersistenceTests: XCTestCase {
    private var app: XCUIApplication!

    override func setUpWithError() throws {
        continueAfterFailure = false
        app = XCUIApplication()
        app.launch()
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

        let closeShare = app.buttons.matching(identifier: "Close").firstMatch
        XCTAssertTrue(closeShare.waitForExistence(timeout: 30), "Encrypted backup generation must open the native share sheet.")
        closeShare.tap()
        let cancelBackup = app.buttons.matching(identifier: "Cancel").firstMatch
        XCTAssertTrue(cancelBackup.waitForExistence(timeout: 15), "Canceling the share must leave the backup dialog open.")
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
        element.typeText(text)
    }

    private func reveal(_ element: XCUIElement) {
        XCTAssertTrue(element.waitForExistence(timeout: 10))
        for _ in 0..<6 {
            if element.isHittable { return }
            app.webViews.firstMatch.swipeUp()
        }
        XCTAssertTrue(element.isHittable, "The requested control must be reachable in the native web view.")
    }
}
