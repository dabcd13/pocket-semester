package app.pocketsemester.tracker;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import androidx.webkit.WebViewAssetLoader;
import org.json.JSONObject;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Collections;

public final class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String HOME = "https://" + HOST + "/tracker/index.html";
    private static final int OPEN = 11;
    private static final int SAVE = 12;
    private WebView web;
    private String shared;
    private boolean ready;
    private ValueCallback<Uri[]> fileCallback;
    private byte[] pendingFile;

    @Override
    protected void onCreate(Bundle savedState) {
        super.onCreate(savedState);
        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(247, 245, 236));
        web.setOnApplyWindowInsetsListener((view, insets) -> {
            if (android.os.Build.VERSION.SDK_INT >= 30) {
                var bars = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.ime()
                    | WindowInsets.Type.displayCutout());
                view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
            }
            return insets;
        });
        setContentView(web);

        var settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setBlockNetworkLoads(true);

        var loader = new WebViewAssetLoader.Builder().addPathHandler("/tracker/", path -> {
            String type = switch (path) {
                case "index.html" -> "text/html";
                default -> null;
            };
            if (type == null) return denied();
            try {
                return new WebResourceResponse(type, "UTF-8", getAssets().open(path));
            } catch (IOException exception) {
                return denied();
            }
        }).build();
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (!local(uri)) return denied();
                var response = loader.shouldInterceptRequest(uri);
                return response == null ? denied() : response;
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !local(request.getUrl());
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                if (local(Uri.parse(url))) {
                    ready = true;
                    deliverSharedAlert();
                }
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback,
                FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = callback;
                Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT)
                    .addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
                try {
                    startActivityForResult(intent, OPEN);
                } catch (ActivityNotFoundException exception) {
                    fileCallback = null;
                    callback.onReceiveValue(null);
                    report("Android could not open a file picker.");
                }
                return true;
            }
        });

        web.addJavascriptInterface(new FileBridge(), "AndroidFiles");
        readShare(getIntent());
        web.loadUrl(HOME);
    }

    private static boolean local(Uri uri) {
        return "https".equals(uri.getScheme()) && HOST.equals(uri.getAuthority())
            && uri.getPath() != null && uri.getPath().startsWith("/tracker/");
    }

    private static WebResourceResponse denied() {
        return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", Collections.emptyMap(),
            new ByteArrayInputStream(new byte[0]));
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        readShare(intent);
    }

    private void readShare(Intent intent) {
        if (intent == null || !Intent.ACTION_SEND.equals(intent.getAction())
            || !"text/plain".equals(intent.getType())) return;
        try {
            CharSequence value = intent.getCharSequenceExtra(Intent.EXTRA_TEXT);
            if (value != null) shared = value.subSequence(0, Math.min(value.length(), 4000)).toString();
        } catch (RuntimeException ignored) {
            shared = null;
        } finally {
            intent.removeExtra(Intent.EXTRA_TEXT);
        }
        deliverSharedAlert();
    }

    private void deliverSharedAlert() {
        if (ready && shared != null) {
            call("receiveSharedAlert", shared);
            shared = null;
        }
    }

    private void call(String method, String argument) {
        String json = JSONObject.quote(argument).replace("\u2028", "\\u2028").replace("\u2029", "\\u2029");
        web.evaluateJavascript("window." + method + "(" + json + ")", null);
    }

    private void report(String message) {
        if (!isDestroyed()) call("reportFileSave", message);
    }

    public final class FileBridge {
        @JavascriptInterface
        public void save(String name, String mimeType, String text) {
            if (name == null || text == null || text.length() > 2_000_000) return;
            boolean backup = name.matches("pocket-semester-[0-9]{4}-[0-9]{2}-[0-9]{2}\\.json")
                && "application/json".equals(mimeType);
            boolean template = "pocket-semester-template.csv".equals(name) && "text/csv".equals(mimeType);
            if (!backup && !template) return;
            runOnUiThread(() -> {
                if (pendingFile != null) return;
                pendingFile = text.getBytes(StandardCharsets.UTF_8);
                Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                    .setType(mimeType).putExtra(Intent.EXTRA_TITLE, name);
                try {
                    startActivityForResult(intent, SAVE);
                } catch (ActivityNotFoundException exception) {
                    pendingFile = null;
                    report("Android could not open a file picker.");
                }
            });
        }
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        Uri uri = result == RESULT_OK && data != null ? data.getData() : null;
        if (request == OPEN && fileCallback != null) {
            var callback = fileCallback;
            fileCallback = null;
            callback.onReceiveValue(uri == null ? null : new Uri[]{uri});
        } else if (request == SAVE) {
            byte[] content = pendingFile;
            pendingFile = null;
            if (uri == null) { report("File save canceled."); return; }
            if (content == null) { report("File data was lost. Create the file again."); return; }
            new Thread(() -> {
                String message = "File saved.";
                try (OutputStream output = getContentResolver().openOutputStream(uri, "wt")) {
                    if (output == null) throw new IOException("File unavailable");
                    output.write(content);
                } catch (IOException | SecurityException exception) {
                    message = "Could not write the file. Try another location.";
                }
                String resultMessage = message;
                runOnUiThread(() -> report(resultMessage));
            }, "pocket-file-writer").start();
        }
    }

    @Override
    protected void onDestroy() {
        if (fileCallback != null) fileCallback.onReceiveValue(null);
        web.destroy();
        super.onDestroy();
    }
}
