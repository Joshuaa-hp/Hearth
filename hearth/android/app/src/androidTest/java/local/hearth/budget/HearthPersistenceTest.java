package local.hearth.budget;

import static androidx.test.espresso.web.assertion.WebViewAssertions.webMatches;
import static androidx.test.espresso.web.sugar.Web.onWebView;
import static androidx.test.espresso.web.webdriver.DriverAtoms.clearElement;
import static androidx.test.espresso.web.webdriver.DriverAtoms.findElement;
import static androidx.test.espresso.web.webdriver.DriverAtoms.getText;
import static androidx.test.espresso.web.webdriver.DriverAtoms.webClick;
import static androidx.test.espresso.web.webdriver.DriverAtoms.webKeys;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.hamcrest.Matchers.notNullValue;
import static org.junit.Assert.assertTrue;

import android.app.Instrumentation;
import android.os.SystemClock;
import android.util.Log;
import android.view.KeyEvent;
import android.view.accessibility.AccessibilityNodeInfo;
import androidx.test.core.app.ActivityScenario;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import androidx.test.espresso.web.webdriver.Locator;
import java.io.File;
import org.junit.Test;
import org.junit.runner.RunWith;

/** Run phase 1 on a fresh dedicated emulator, force-stop externally, then run phase 2. */
@RunWith(AndroidJUnit4.class)
public class HearthPersistenceTest {
    private static final String SAMPLE = "Native restart sample";
    private static final String TRANSACTIONS = "//button[normalize-space(.)='Transactions']";
    private static final String SAVED = "//button[normalize-space(.)='" + SAMPLE + "']";

    @Test
    public void phase1_createBudgetAndSaveSyntheticTransaction() {
        try (ActivityScenario<MainActivity> scenario = ActivityScenario.launch(MainActivity.class)) {
            click("//button[contains(normalize-space(.),'Start my budget')]");
            click(TRANSACTIONS);
            click("//button[normalize-space(.)='Add transaction']");
            enter("description", SAMPLE);
            enter("amount", "12.34");
            enter("account", "Synthetic checking");
            click("//button[normalize-space(.)='Save transaction']");
            waitFor(SAVED);
            onWebView().withElement(findElement(Locator.XPATH, SAVED))
                .check(webMatches(getText(), containsString(SAMPLE)));

            // Use the real crypto.subtle + Filesystem + native Share path.
            click("//button[normalize-space(.)='Settings']");
            click("//button[normalize-space(.)='Export backup']");
            enterPassword("Backup password", "Synthetic test password 2026!");
            enterPassword("Repeat password", "Synthetic test password 2026!");
            click("//form//button[normalize-space(.)='Export backup']");
            waitForNativeShare();
            Instrumentation instrumentation = InstrumentationRegistry.getInstrumentation();
            instrumentation.getUiAutomation().injectInputEvent(new KeyEvent(KeyEvent.ACTION_DOWN, KeyEvent.KEYCODE_BACK), true);
            instrumentation.getUiAutomation().injectInputEvent(new KeyEvent(KeyEvent.ACTION_UP, KeyEvent.KEYCODE_BACK), true);
            waitFor("//form//button[normalize-space(.)='Export backup' and not(@disabled)]");
            File cache = new File(instrumentation.getTargetContext().getCacheDir(), "hearth-exports");
            File[] directories = cache.listFiles(File::isDirectory);
            if (directories == null || directories.length == 0) {
                Log.i("HearthNativeSmoke", "Share cancellation confirmed; temporary export removed.");
            } else {
                // The official Android plugin can return an empty receiver after
                // a stopped activity. Keep the receiver-safe bounded cache copy.
                onWebView().withElement(findElement(Locator.TAG_NAME, "body"))
                    .check(webMatches(getText(), containsString("The share result could not be confirmed.")));
                assertTrue("Only this synthetic export can remain", directories.length == 1);
                for (File directory : directories) {
                    assertTrue(directory.getName().matches("[0-9]{13}-[a-f0-9-]{36}"));
                    long expiry = 0;
                    File[] markers = directory.listFiles((parent, name) -> name.matches("\\.expires-[0-9]{13}"));
                    if (markers != null) for (File marker : markers) expiry = Math.max(expiry, Long.parseLong(marker.getName().substring(9)));
                    long now = System.currentTimeMillis();
                    assertTrue("The unconfirmed share must have a bounded private-cache expiry", expiry > now && expiry <= now + 5 * 60_000);
                }
                Log.i("HearthNativeSmoke", "Share result unconfirmed; bounded private-cache expiry verified.");
            }
            click("//button[normalize-space(.)='Cancel']");
            onWebView().withElement(findElement(Locator.TAG_NAME, "body"))
                .check(webMatches(getText(), not(containsString("Last backup requested:"))));
            click(TRANSACTIONS);
            waitFor(SAVED);
        }
    }

    @Test
    public void phase2_verifySavedTransactionAfterProcessRestart() {
        try (ActivityScenario<MainActivity> scenario = ActivityScenario.launch(MainActivity.class)) {
            click(TRANSACTIONS);
            waitFor(SAVED);
            onWebView().withElement(findElement(Locator.XPATH, SAVED))
                .check(webMatches(getText(), containsString(SAMPLE)));
            onWebView().withElement(findElement(Locator.TAG_NAME, "body"))
                .check(webMatches(getText(), containsString("$12.34")));
        }
    }

    private static void enter(String name, String value) {
        onWebView().withElement(findElement(Locator.CSS_SELECTOR, "input[name='" + name + "']"))
            .perform(clearElement()).perform(webKeys(value));
    }

    private static void enterPassword(String label, String value) {
        onWebView().withElement(findElement(Locator.XPATH, "//label[contains(normalize-space(.),'" + label + "')]/input"))
            .perform(clearElement()).perform(webKeys(value));
    }

    private static void click(String xpath) {
        waitFor(xpath);
        onWebView().withElement(findElement(Locator.XPATH, xpath)).perform(webClick());
    }

    private static void waitFor(String xpath) {
        long deadline = SystemClock.uptimeMillis() + 30000;
        Throwable last = null;
        do {
            try {
                onWebView().withElement(findElement(Locator.XPATH, xpath))
                    .check(webMatches(getText(), notNullValue(String.class)));
                return;
            } catch (RuntimeException | AssertionError error) {
                last = error;
                SystemClock.sleep(200);
            }
        } while (SystemClock.uptimeMillis() < deadline);
        throw new AssertionError("The expected native web control did not appear: " + xpath, last);
    }

    private static void waitForNativeShare() {
        long deadline = SystemClock.uptimeMillis() + 30000;
        do {
            AccessibilityNodeInfo root = InstrumentationRegistry.getInstrumentation().getUiAutomation().getRootInActiveWindow();
            if (root != null) {
                String owner = String.valueOf(root.getPackageName());
                if (owner.contains("intentresolver") || owner.contains("chooser")) return;
            }
            SystemClock.sleep(200);
        } while (SystemClock.uptimeMillis() < deadline);
        throw new AssertionError("Encrypted backup did not open the native Android share chooser");
    }
}
