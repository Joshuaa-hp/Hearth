package local.hearth.budget;

import static androidx.test.espresso.web.assertion.WebViewAssertions.webMatches;
import static androidx.test.espresso.web.sugar.Web.onWebView;
import static androidx.test.espresso.web.webdriver.DriverAtoms.clearElement;
import static androidx.test.espresso.web.webdriver.DriverAtoms.findElement;
import static androidx.test.espresso.web.webdriver.DriverAtoms.getText;
import static androidx.test.espresso.web.webdriver.DriverAtoms.webClick;
import static androidx.test.espresso.web.webdriver.DriverAtoms.webKeys;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.is;
import static org.hamcrest.Matchers.not;
import static org.hamcrest.Matchers.notNullValue;
import static org.junit.Assert.assertTrue;

import android.app.Instrumentation;
import android.os.SystemClock;
import android.util.Log;
import android.util.Base64;
import android.view.KeyEvent;
import android.view.accessibility.AccessibilityNodeInfo;
import androidx.test.core.app.ActivityScenario;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import androidx.test.espresso.web.webdriver.Locator;
import androidx.test.espresso.web.model.Atoms;
import java.io.File;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.Locale;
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

    @Test
    public void phase3_parseAndSaveSyntheticPdfWithNativeWorker() {
        final String description = "NATIVE PDF WORKER SAMPLE";
        final String savedPdf = "//button[normalize-space(.)='" + description + "']";
        try (ActivityScenario<MainActivity> scenario = ActivityScenario.launch(MainActivity.class)) {
            click(TRANSACTIONS);
            click("//button[normalize-space(.)='Import file']");
            onWebView().withElement(findElement(Locator.XPATH, "//label[contains(normalize-space(.),'Account nickname')]/input"))
                .perform(clearElement()).perform(webKeys("Native PDF card"));
            onWebView().withElement(findElement(Locator.XPATH, "//label[contains(normalize-space(.),'Account type')]/select"))
                .perform(webClick());
            androidx.test.espresso.Espresso.onView(androidx.test.espresso.matcher.ViewMatchers.withText("Credit card"))
                .perform(androidx.test.espresso.action.ViewActions.click());

            String base64 = Base64.encodeToString(syntheticPdf(), Base64.NO_WRAP);
            // This instrumentation-only Atom supplies a local File. It does not
            // open Android's document picker or add a production test hook.
            String attachPdf = "function(base64) {"
                + "var OriginalWorker=window.Worker;"
                + "var probe={created:0,textRequests:0,messages:0,errors:0,local:true,module:true};"
                + "window.__hearthNativePdfProbe=probe;"
                + "function TrackedWorker(url,options){"
                + "var worker=new OriginalWorker(url,options);"
                + "if(String(url).indexOf('pdf.worker')!==-1){"
                + "probe.created++;probe.local=probe.local&&new URL(url,location.href).origin===location.origin;"
                + "probe.module=probe.module&&!!options&&options.type==='module';"
                + "worker.addEventListener('message',function(){probe.messages++;});"
                + "worker.addEventListener('error',function(){probe.errors++;});"
                + "var post=worker.postMessage.bind(worker);"
                + "worker.postMessage=function(message,transfer){"
                + "if(message&&message.action==='GetTextContent')probe.textRequests++;"
                + "return post(message,transfer);};}return worker;}"
                + "TrackedWorker.prototype=OriginalWorker.prototype;"
                + "Object.setPrototypeOf(TrackedWorker,OriginalWorker);window.Worker=TrackedWorker;"
                + "var raw=atob(base64),bytes=new Uint8Array(raw.length);"
                + "for(var i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);"
                + "var file=new File([bytes],'native-synthetic.pdf',{type:'application/pdf'});"
                + "var transfer=new DataTransfer();transfer.items.add(file);"
                + "var input=document.querySelector('input[type=file]');input.files=transfer.files;"
                + "input.dispatchEvent(new Event('change',{bubbles:true}));"
                + "return input.files.length===1&&input.files[0].type==='application/pdf';} ";
            onWebView().check(webMatches(
                Atoms.transform(Atoms.scriptWithArgs(attachPdf, Collections.<Object>singletonList(base64)), Atoms.castOrDie(Boolean.class)),
                is(true)));
            click("//button[normalize-space(.)='Review file' and not(@disabled)]");
            waitFor("//h1[normalize-space(.)='Review transactions']");
            onWebView().check(webMatches(Atoms.script(
                "function(){return document.querySelector('.review-description input').value;}", Atoms.castOrDie(String.class)),
                is(description)));
            onWebView().check(webMatches(Atoms.script(
                "function(){return document.querySelector('.review-fields input[inputmode=decimal]').value;}", Atoms.castOrDie(String.class)),
                is("42.50")));
            onWebView().check(webMatches(Atoms.script(
                "function(){var p=window.__hearthNativePdfProbe;return !!p&&p.created>0&&p.textRequests>0&&p.messages>0&&p.errors===0&&p.local&&p.module;}",
                Atoms.castOrDie(Boolean.class)), is(true)));

            // Exercise the actual native Back listener while this import is unsaved.
            sendNativeBack();
            waitFor("//dialog[@open and @aria-label='Leave unsaved changes?']");
            click("//dialog[@open]//button[normalize-space(.)='Cancel']");
            waitFor("//h1[normalize-space(.)='Review transactions']");
            onWebView().check(webMatches(Atoms.script(
                "function(){return document.querySelector('.review-description input').value;}", Atoms.castOrDie(String.class)),
                is(description)));
            click("//label[contains(normalize-space(.),'I checked the selected rows, totals, and affected months.')]/input[@type='checkbox']");
            click("//button[normalize-space(.)='Save 1 transaction' and not(@disabled)]");
            waitFor(savedPdf);
            onWebView().withElement(findElement(Locator.TAG_NAME, "body"))
                .check(webMatches(getText(), containsString("$42.50")));
            Log.i("HearthNativeSmoke", "Synthetic PDF parsed by a same-origin module worker; native Back kept the unsaved import; reviewed row saved.");
        }
        // A new Activity and WebView must load the committed row through SQLite.
        try (ActivityScenario<MainActivity> scenario = ActivityScenario.launch(MainActivity.class)) {
            click(TRANSACTIONS);
            waitFor(savedPdf);
            onWebView().withElement(findElement(Locator.TAG_NAME, "body"))
                .check(webMatches(getText(), containsString("$42.50")));
        }
    }

    private static void sendNativeBack() {
        Instrumentation instrumentation = InstrumentationRegistry.getInstrumentation();
        instrumentation.getUiAutomation().injectInputEvent(new KeyEvent(KeyEvent.ACTION_DOWN, KeyEvent.KEYCODE_BACK), true);
        instrumentation.getUiAutomation().injectInputEvent(new KeyEvent(KeyEvent.ACTION_UP, KeyEvent.KEYCODE_BACK), true);
    }

    private static byte[] syntheticPdf() {
        String[] lines = {
            "chase.com/cardhelp",
            "Opening/Closing Date 10/01/26 - 10/31/26",
            "Purchases +$42.50",
            "Payment, Credits -$0.00",
            "Cash Advances $0.00",
            "Balance Transfers $0.00",
            "Fees Charged $0.00",
            "Interest Charged $0.00",
            "10/04 NATIVE PDF WORKER SAMPLE 42.50"
        };
        StringBuilder stream = new StringBuilder("BT /F1 10 Tf 40 740 Td 13 TL\n");
        for (String line : lines) {
            String escaped = line.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)");
            stream.append('(').append(escaped).append(") Tj\nT*\n");
        }
        stream.append("ET\n");
        String[] objects = {
            "<< /Type /Catalog /Pages 2 0 R >>",
            "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
            "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
            "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
            "<< /Length " + stream.length() + " >>\nstream\n" + stream + "endstream"
        };
        StringBuilder pdf = new StringBuilder("%PDF-1.4\n");
        int[] offsets = new int[objects.length + 1];
        for (int index = 0; index < objects.length; index++) {
            offsets[index + 1] = pdf.length();
            pdf.append(index + 1).append(" 0 obj\n").append(objects[index]).append("\nendobj\n");
        }
        int xref = pdf.length();
        pdf.append("xref\n0 ").append(objects.length + 1).append("\n0000000000 65535 f \n");
        for (int index = 1; index < offsets.length; index++) {
            pdf.append(String.format(Locale.US, "%010d 00000 n \n", offsets[index]));
        }
        pdf.append("trailer\n<< /Size ").append(objects.length + 1)
            .append(" /Root 1 0 R >>\nstartxref\n").append(xref).append("\n%%EOF\n");
        return pdf.toString().getBytes(StandardCharsets.US_ASCII);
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
