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
import android.graphics.Bitmap;
import android.graphics.Rect;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.util.Log;
import android.util.Base64;
import android.view.KeyEvent;
import android.view.KeyCharacterMap;
import android.view.InputDevice;
import android.view.MotionEvent;
import android.view.accessibility.AccessibilityNodeInfo;
import android.webkit.WebView;
import androidx.test.core.app.ActivityScenario;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import androidx.test.espresso.web.webdriver.Locator;
import androidx.test.espresso.web.model.Atoms;
import java.io.File;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.Arrays;
import java.util.Locale;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import java.util.function.Consumer;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;
import org.junit.runner.RunWith;

/** Run phase 1 on a fresh dedicated emulator, force-stop externally, then run phase 2. */
@RunWith(AndroidJUnit4.class)
public class HearthPersistenceTest {
    private static final String SAMPLE = "Native restart sample";
    private static final String TRANSACTIONS = "//button[normalize-space(.)='Transactions']";
    private static final String SAVED = "//button[normalize-space(.)='" + SAMPLE + "']";
    private static WebView testWebView;

    @Test
    public void phase1_createBudgetAndSaveSyntheticTransaction() {
        withScenario("phase1", scenario -> {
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
        });
    }

    @Test
    public void phase4_verifyEncryptedBackupCancellation() {
        withScenario("phase4", scenario -> {
            // Use the real crypto.subtle + Filesystem + native Share path.
            waitFor(TRANSACTIONS);
            click("//button[normalize-space(.)='Settings']");
            click("//button[normalize-space(.)='Export backup']");
            installBackupProbe();
            enterNative("//label[contains(normalize-space(.),'Backup password')]/input", "Synthetic test password 2026!");
            enterNative("//label[contains(normalize-space(.),'Repeat password')]/input", "Synthetic test password 2026!");
            onWebView().check(webMatches(Atoms.script(
                "function(){var form=document.querySelector('dialog[open] form');return !!form&&form.checkValidity();}",
                Atoms.castOrDie(Boolean.class)), is(true)));
            click("//form//button[normalize-space(.)='Export backup' and not(@disabled)]");
            waitForNativeShare();
            Instrumentation instrumentation = InstrumentationRegistry.getInstrumentation();
            sendNativeBack();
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
        });
    }

    @Test
    public void phase2_verifySavedTransactionAfterProcessRestart() {
        withScenario("phase2", scenario -> {
            click(TRANSACTIONS);
            waitFor(SAVED);
            onWebView().withElement(findElement(Locator.XPATH, SAVED))
                .check(webMatches(getText(), containsString(SAMPLE)));
            onWebView().withElement(findElement(Locator.TAG_NAME, "body"))
                .check(webMatches(getText(), containsString("$12.34")));
        });
    }

    @Test
    public void phase3_parseAndSaveSyntheticPdfWithNativeWorker() {
        final String description = "NATIVE PDF WORKER SAMPLE";
        final String savedPdf = "//button[normalize-space(.)='" + description + "']";
        withScenario("phase3-import", scenario -> {
            click(TRANSACTIONS);
            click("//button[normalize-space(.)='Import file']");
            enterNative("//label[contains(normalize-space(.),'Account nickname')]/input", "Native PDF card");
            nativeTapWeb("//label[contains(normalize-space(.),'Account type')]/select");
            nativeTapText("Credit card");
            waitForBoolean("function(){return document.querySelector('.import-setup select').value==='card';}",
                "The real native option tap must select Credit card.");
            waitForBoolean("function(){return document.querySelector('.import-setup input').value==='Native PDF card';}",
                "The controlled account name must remain after the option change rerenders the form.");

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
            click("//button[normalize-space(.)='Preview save']");
            click("//dialog//label[contains(normalize-space(.),'transactions without a category')]/input[@type='checkbox']");
            click("//button[normalize-space(.)='Save 1 transaction' and not(@disabled)]");
            waitFor(savedPdf);
            onWebView().withElement(findElement(Locator.TAG_NAME, "body"))
                .check(webMatches(getText(), containsString("$42.50")));
            Log.i("HearthNativeSmoke", "Synthetic PDF parsed by a same-origin module worker; native Back kept the unsaved import; reviewed row saved.");
        });
        // A new Activity and WebView must load the committed row through SQLite.
        withScenario("phase3-reopen", scenario -> {
            click(TRANSACTIONS);
            waitFor(savedPdf);
            onWebView().withElement(findElement(Locator.TAG_NAME, "body"))
                .check(webMatches(getText(), containsString("$42.50")));
        });
    }

    private static void withScenario(String phase, Consumer<ActivityScenario<MainActivity>> body) {
        try (ActivityScenario<MainActivity> scenario = ActivityScenario.launch(MainActivity.class)) {
            final WebView[] view = new WebView[1];
            scenario.onActivity(activity -> { view[0] = activity.getBridge().getWebView(); testWebView = view[0]; });
            try {
                body.accept(scenario);
            } catch (RuntimeException | AssertionError failure) {
                // Capture while the real app and any chooser are still open.
                // ActivityScenario.close() would otherwise replace them with Home.
                captureFailure(phase, failure, view[0]);
                throw failure;
            } finally {
                testWebView = null;
            }
        }
    }

    private static void installBackupProbe() {
        String source = "function(){"
            + "var p={startedAt:Date.now(),submitted:false,passwordInputEvents:0,untrustedPasswordEvents:0,events:[],errors:[]};window.__hearthBackupProbe=p;"
            + "function event(kind,name,state,extra){if(p.events.length<64)p.events.push({kind:kind,name:name,state:state,at:Date.now(),extra:extra||null});}"
            + "function errorInfo(e){return {name:String(e&&e.name||'Error').slice(0,80),code:String(e&&e.code||'').slice(0,80)};}"
            + "document.addEventListener('submit',function(){p.submitted=true;},true);"
            + "document.addEventListener('input',function(e){if(e.target.type==='password'){p.passwordInputEvents++;if(!e.isTrusted)p.untrustedPasswordEvents++;}},true);"
            + "window.addEventListener('error',function(e){if(p.errors.length<16)p.errors.push(errorInfo(e.error));});"
            + "window.addEventListener('unhandledrejection',function(e){if(p.errors.length<16)p.errors.push(errorInfo(e.reason));});"
            + "['importKey','deriveKey','encrypt'].forEach(function(name){"
            + "var original=crypto.subtle[name].bind(crypto.subtle);crypto.subtle[name]=function(){"
            + "event('crypto',name,'started');return original.apply(null,arguments).then(function(result){"
            + "event('crypto',name,'resolved');return result;},function(error){event('crypto',name,'rejected',errorInfo(error));throw error;});};});"
            + "var cap=window.Capacitor,original=cap.nativePromise;"
            + "cap.nativePromise=function(plugin,method,options){"
            + "if(plugin!=='Filesystem'&&plugin!=='Share')return original.apply(this,arguments);"
            + "event('plugin',plugin+'.'+method,'started');return original.apply(this,arguments).then(function(result){"
            + "var extra=plugin==='Share'&&method==='canShare'?{canShare:!!(result&&result.value)}:"
            + "plugin==='Filesystem'&&method==='writeFile'?{hasUri:!!(result&&result.uri)}:null;"
            + "event('plugin',plugin+'.'+method,'resolved',extra);return result;},function(error){"
            + "event('plugin',plugin+'.'+method,'rejected',errorInfo(error));throw error;});};return true;}";
        onWebView().check(webMatches(Atoms.script(source, Atoms.castOrDie(Boolean.class)), is(true)));
    }

    private static void captureFailure(String phase, Throwable failure, WebView view) {
        Instrumentation instrumentation = InstrumentationRegistry.getInstrumentation();
        File folder = new File(instrumentation.getTargetContext().getFilesDir(), "native-smoke/" + phase);
        if (!folder.mkdirs() && !folder.isDirectory()) {
            Log.e("HearthNativeSmoke", "Could not create the private diagnostic folder.");
            return;
        }
        try {
            Bitmap image = instrumentation.getUiAutomation().takeScreenshot();
            if (image != null) {
                try (FileOutputStream output = new FileOutputStream(new File(folder, "screen.png"))) {
                    image.compress(Bitmap.CompressFormat.PNG, 100, output);
                } finally { image.recycle(); }
            }
        } catch (Exception error) { recordCaptureError(folder, "screen", error); }
        try {
            AccessibilityNodeInfo root = instrumentation.getUiAutomation().getRootInActiveWindow();
            JSONObject tree = new JSONObject();
            tree.put("activePackage", root == null ? JSONObject.NULL : root.getPackageName());
            tree.put("tree", root == null ? JSONObject.NULL : nodeSnapshot(root, new int[] { 0 }, 0));
            writeDiagnostic(folder, "active-window.json", tree.toString(2));
        } catch (Exception error) { recordCaptureError(folder, "active-window", error); }
        try {
            AtomicReference<String> snapshot = new AtomicReference<>("{\"captureError\":\"WebView callback timed out\"}");
            CountDownLatch finished = new CountDownLatch(1);
            String source = "(function(){try{var form=document.querySelector('dialog[open] form');"
                + "var passwords=Array.from(document.querySelectorAll('dialog[open] input[type=password]'));"
                + "return JSON.stringify({origin:location.origin,userAgent:navigator.userAgent,secureContext:isSecureContext,"
                + "crypto:{subtle:!!crypto.subtle,importKey:typeof crypto.subtle?.importKey,deriveKey:typeof crypto.subtle?.deriveKey,encrypt:typeof crypto.subtle?.encrypt},"
                + "plugins:{filesystem:!!window.Capacitor?.isPluginAvailable('Filesystem'),share:!!window.Capacitor?.isPluginAvailable('Share')},"
                + "bodyText:document.body.innerText.slice(0,20000),alerts:Array.from(document.querySelectorAll('[role=alert]')).map(e=>e.innerText.slice(0,2000)),"
                + "passwordLengths:passwords.map(e=>e.value.length),passwordsMatch:passwords.length===2&&passwords[0].value===passwords[1].value,"
                + "formValid:form?Array.from(form.elements).every(e=>!e.validity||e.validity.valid):null,"
                + "controls:form?Array.from(form.elements).map(e=>({tag:e.tagName,type:e.type,disabled:e.matches(':disabled'),valid:e.validity?.valid,validation:e.validationMessage||'',valueLength:typeof e.value==='string'?e.value.length:null,label:Array.from(e.labels||[]).map(l=>l.innerText).join(' ').slice(0,200),text:e.tagName==='BUTTON'?e.innerText:''})):[],"
                + "probe:window.__hearthBackupProbe||null});}catch(e){return JSON.stringify({captureError:String(e.name)});}})()";
            new Handler(Looper.getMainLooper()).post(() -> {
                try {
                    if (view == null) throw new IllegalStateException("No test WebView");
                    view.evaluateJavascript(source, value -> {
                        try {
                            Object decoded = new org.json.JSONTokener(value).nextValue();
                            snapshot.set(decoded instanceof String ? (String) decoded : "{\"captureError\":\"Empty WebView result\"}");
                        } catch (Exception error) {
                            snapshot.set("{\"captureError\":\"Invalid WebView result\"}");
                        } finally { finished.countDown(); }
                    });
                } catch (Exception error) { finished.countDown(); }
            });
            finished.await(10, TimeUnit.SECONDS);
            writeDiagnostic(folder, "dom.json", snapshot.get());
            File cache = new File(instrumentation.getTargetContext().getCacheDir(), "hearth-exports");
            File[] exports = cache.listFiles(File::isDirectory);
            JSONObject status = new JSONObject();
            status.put("exportFolderCount", exports == null ? 0 : exports.length);
            status.put("failureType", failure.getClass().getName());
            writeDiagnostic(folder, "status.json", status.toString(2));
        } catch (Exception error) { recordCaptureError(folder, "dom", error); }
        Log.i("HearthNativeSmoke", "Failure captured before Activity close in files/native-smoke/" + phase);
    }

    private static JSONObject nodeSnapshot(AccessibilityNodeInfo node, int[] count, int depth) throws Exception {
        JSONObject value = new JSONObject();
        if (++count[0] > 500 || depth > 30) return value.put("truncated", true);
        Rect bounds = new Rect();
        node.getBoundsInScreen(bounds);
        value.put("class", node.getClassName());
        value.put("package", node.getPackageName());
        value.put("viewId", node.getViewIdResourceName());
        value.put("bounds", bounds.toShortString());
        value.put("focused", node.isFocused());
        value.put("enabled", node.isEnabled());
        value.put("text", node.isPassword() || node.isEditable() ? "<editable text omitted>" : node.getText());
        value.put("description", node.isPassword() ? "<password description omitted>" : node.getContentDescription());
        JSONArray children = new JSONArray();
        for (int index = 0; index < node.getChildCount() && count[0] < 500; index++) {
            AccessibilityNodeInfo child = node.getChild(index);
            if (child != null) children.put(nodeSnapshot(child, count, depth + 1));
        }
        return value.put("children", children);
    }

    private static void writeDiagnostic(File folder, String name, String value) throws Exception {
        try (FileOutputStream output = new FileOutputStream(new File(folder, name))) {
            output.write(value.getBytes(StandardCharsets.UTF_8));
        }
    }

    private static void recordCaptureError(File folder, String part, Exception error) {
        try { writeDiagnostic(folder, part + "-capture-error.txt", error.getClass().getName()); }
        catch (Exception ignored) { Log.e("HearthNativeSmoke", "A private diagnostic could not be written."); }
    }

    private static void sendNativeBack() {
        Instrumentation instrumentation = InstrumentationRegistry.getInstrumentation();
        // UiAutomation does not repair the zero timestamps from the short
        // KeyEvent constructor. Android drops those events as stale.
        long downTime = SystemClock.uptimeMillis();
        KeyEvent down = new KeyEvent(downTime, downTime, KeyEvent.ACTION_DOWN, KeyEvent.KEYCODE_BACK,
            0, 0, KeyCharacterMap.VIRTUAL_KEYBOARD, 0, KeyEvent.FLAG_FROM_SYSTEM, InputDevice.SOURCE_KEYBOARD);
        assertTrue("Android must accept the current native Back down event",
            instrumentation.getUiAutomation().injectInputEvent(down, true));
        KeyEvent up = new KeyEvent(downTime, SystemClock.uptimeMillis(), KeyEvent.ACTION_UP, KeyEvent.KEYCODE_BACK,
            0, 0, KeyCharacterMap.VIRTUAL_KEYBOARD, 0, KeyEvent.FLAG_FROM_SYSTEM, InputDevice.SOURCE_KEYBOARD);
        assertTrue("Android must accept the current native Back up event",
            instrumentation.getUiAutomation().injectInputEvent(up, true));
        Log.i("HearthNativeSmoke", "Native Back down/up accepted with current uptime and keyboard source.");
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

    private static void enterNative(String xpath, String value) {
        nativeTapWeb(xpath);
        waitForNativeInputValue(xpath, "");
        // Send real Android key events. webKeys can change a password's DOM
        // value without notifying React's controlled input state.
        InstrumentationRegistry.getInstrumentation().sendStringSync(value);
        waitForNativeInputValue(xpath, value);
    }

    private static void waitForNativeInputValue(String xpath, String value) {
        String check = "function(xpath,expected){var node=document.evaluate(xpath,document,null,XPathResult.FIRST_ORDERED_NODE_TYPE,null).singleNodeValue;"
            + "return !!node&&document.activeElement===node&&node.value===expected;}";
        long deadline = SystemClock.uptimeMillis() + 5000;
        do {
            Boolean matches = onWebView().perform(Atoms.transform(
                Atoms.scriptWithArgs(check, Arrays.<Object>asList(xpath, value)), Atoms.castOrDie(Boolean.class))).get();
            if (Boolean.TRUE.equals(matches)) return;
            SystemClock.sleep(200);
        } while (SystemClock.uptimeMillis() < deadline);
        throw new AssertionError("Native typing must update the intended synthetic input.");
    }

    private static void nativeTapWeb(String xpath) {
        String read = "function(xpath){var node=document.evaluate(xpath,document,null,XPathResult.FIRST_ORDERED_NODE_TYPE,null).singleNodeValue;"
            + "if(!node)throw new Error('Test control absent');var r=node.getBoundingClientRect(),v=window.visualViewport;"
            + "var modal=document.querySelector('dialog[open]'),m=modal?modal.getBoundingClientRect():null;"
            + "return JSON.stringify({left:r.left,top:r.top,width:r.width,height:r.height,viewportWidth:innerWidth,"
            + "offsetX:v?.offsetLeft||0,offsetY:v?.offsetTop||0,disabled:node.matches(':disabled'),"
            + "modal:m?{left:m.left,top:m.top,width:m.width,height:m.height}:null});}";
        for (int attempt = 0; attempt < 8; attempt++) {
            try {
                String json = onWebView().perform(Atoms.transform(
                    Atoms.scriptWithArgs(read, Collections.<Object>singletonList(xpath)), Atoms.castOrDie(String.class))).get();
                JSONObject geometry = new JSONObject(json);
                assertTrue("The native tap target must be enabled", !geometry.getBoolean("disabled"));
                Rect frame = new Rect(), visible = new Rect();
                InstrumentationRegistry.getInstrumentation().runOnMainSync(() -> {
                    int[] location = new int[2];
                    testWebView.getLocationOnScreen(location);
                    frame.set(location[0], location[1], location[0] + testWebView.getWidth(), location[1] + testWebView.getHeight());
                    testWebView.getGlobalVisibleRect(visible);
                    Rect window = new Rect();
                    testWebView.getWindowVisibleDisplayFrame(window);
                    assertTrue("The native WebView must intersect the keyboard-free window", visible.intersect(window));
                });
                double scale = frame.width() / geometry.getDouble("viewportWidth");
                double offsetX = geometry.getDouble("offsetX"), offsetY = geometry.getDouble("offsetY");
                float x = (float) (frame.left + (geometry.getDouble("left") - offsetX) * scale);
                float y = (float) (frame.top + (geometry.getDouble("top") - offsetY) * scale);
                float width = (float) (geometry.getDouble("width") * scale);
                float height = (float) (geometry.getDouble("height") * scale);
                if (!geometry.isNull("modal")) {
                    JSONObject modal = geometry.getJSONObject("modal");
                    int left = (int) (frame.left + (modal.getDouble("left") - offsetX) * scale);
                    int top = (int) (frame.top + (modal.getDouble("top") - offsetY) * scale);
                    Rect modalFrame = new Rect(left, top, left + (int) (modal.getDouble("width") * scale), top + (int) (modal.getDouble("height") * scale));
                    assertTrue("The modal must intersect the visible native WebView", visible.intersect(modalFrame));
                }
                if (x >= visible.left && x + width <= visible.right && y >= visible.top + 4 && y + height <= visible.bottom - 4) {
                    nativePointer(x + width / 2, y + height / 2, x + width / 2, y + height / 2, false);
                    return;
                }
                assertTrue("There must be room for a native scroll inside the visible control container", visible.height() > 120);
                float upper = visible.top + visible.height() * 0.2f;
                float lower = visible.top + visible.height() * 0.8f;
                boolean above = y < visible.top + 4;
                nativePointer(visible.exactCenterX(), above ? upper : lower,
                    visible.exactCenterX(), above ? lower : upper, true);
                SystemClock.sleep(250);
            } catch (org.json.JSONException error) {
                throw new AssertionError("The read-only native tap geometry must be valid.", error);
            }
        }
        throw new AssertionError("The requested web control must become visible after bounded native gestures.");
    }

    private static void nativePointer(float fromX, float fromY, float toX, float toY, boolean drag) {
        Instrumentation instrumentation = InstrumentationRegistry.getInstrumentation();
        long down = SystemClock.uptimeMillis();
        int steps = drag ? 10 : 1;
        for (int step = 0; step <= steps + 1; step++) {
            int action = step == 0 ? MotionEvent.ACTION_DOWN : step == steps + 1 ? MotionEvent.ACTION_UP : MotionEvent.ACTION_MOVE;
            float fraction = Math.min(1f, (float) step / steps);
            MotionEvent event = MotionEvent.obtain(down, SystemClock.uptimeMillis(), action,
                fromX + (toX - fromX) * fraction, fromY + (toY - fromY) * fraction, 0);
            event.setSource(InputDevice.SOURCE_TOUCHSCREEN);
            try { assertTrue("Android must accept the real pointer event", instrumentation.getUiAutomation().injectInputEvent(event, true)); }
            finally { event.recycle(); }
            if (drag) SystemClock.sleep(30);
        }
        instrumentation.waitForIdleSync();
    }

    private static void nativeTapText(String text) {
        long deadline = SystemClock.uptimeMillis() + 5000;
        do {
            AccessibilityNodeInfo root = InstrumentationRegistry.getInstrumentation().getUiAutomation().getRootInActiveWindow();
            if (root != null) for (AccessibilityNodeInfo node : root.findAccessibilityNodeInfosByText(text)) {
                if (node.isVisibleToUser() && text.contentEquals(node.getText() == null ? "" : node.getText())) {
                    Rect bounds = new Rect();
                    node.getBoundsInScreen(bounds);
                    if (!bounds.isEmpty()) {
                        nativePointer(bounds.exactCenterX(), bounds.exactCenterY(), bounds.exactCenterX(), bounds.exactCenterY(), false);
                        return;
                    }
                }
            }
            SystemClock.sleep(200);
        } while (SystemClock.uptimeMillis() < deadline);
        throw new AssertionError("The native option must appear before selection: " + text);
    }

    private static void waitForBoolean(String script, String message) {
        long deadline = SystemClock.uptimeMillis() + 5000;
        do {
            Boolean value = onWebView().perform(Atoms.script(script, Atoms.castOrDie(Boolean.class))).get();
            if (Boolean.TRUE.equals(value)) return;
            SystemClock.sleep(200);
        } while (SystemClock.uptimeMillis() < deadline);
        throw new AssertionError(message);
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
