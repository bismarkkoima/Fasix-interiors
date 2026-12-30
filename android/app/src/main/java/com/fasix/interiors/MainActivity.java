package com.fasix.interiors;

import android.app.Activity;
import android.app.DownloadManager;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Typeface;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputMethodManager;
import android.webkit.CookieManager;
import android.webkit.URLUtil;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

/** Shows the website and its dashboard, and adds what a web view lacks: photo picking, downloads and outside links. */
public class MainActivity extends Activity {
    static final String DASHBOARD = "com.fasix.interiors.DASHBOARD", SETTINGS = "com.fasix.interiors.SETTINGS";
    private static final int PICK_PHOTOS = 1;

    private SharedPreferences prefs;
    private FrameLayout root;
    private WebView web;
    private ProgressBar progress;
    private View panel;
    private boolean failed;
    private ValueCallback<Uri[]> photos;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        prefs = getSharedPreferences("app", MODE_PRIVATE);
        root = new FrameLayout(this);
        root.setOnApplyWindowInsetsListener((v, in) -> {
            if (Build.VERSION.SDK_INT >= 30) {
                android.graphics.Insets i = in.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(i.left, i.top, i.right, i.bottom);
                return WindowInsets.CONSUMED;
            }
            v.setPadding(in.getSystemWindowInsetLeft(), in.getSystemWindowInsetTop(), in.getSystemWindowInsetRight(), in.getSystemWindowInsetBottom());
            return in.consumeSystemWindowInsets();
        });
        setContentView(root);
        makeWeb();
        if (state != null && !SETTINGS.equals(getIntent().getAction()) && web.restoreState(state) != null) return;
        open(getIntent());
    }

    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        if (!Intent.ACTION_MAIN.equals(intent.getAction())) open(intent);
    }

    private void open(Intent intent) {
        String site = site(), action = intent.getAction();
        if (site == null || SETTINGS.equals(action)) { showSetup(); return; }
        load(site, DASHBOARD.equals(action) || prefs.getBoolean("dashboard", false));
    }

    private void load(String site, boolean dashboard) {
        hidePanel();
        web.loadUrl(site + (dashboard ? "/admin" : "/"));
    }

    String site() {
        String saved = SiteAddress.clean(prefs.getString("site", ""));
        return saved != null ? saved : SiteAddress.clean(BuildConfig.SITE_URL);
    }

    @android.annotation.SuppressLint("SetJavaScriptEnabled") // the website's menu and glass effect need it
    private void makeWeb() {
        web = new WebView(this);
        web.setBackgroundColor(getColor(R.color.deep));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        root.addView(web, 0, new FrameLayout.LayoutParams(-1, -1));
        progress = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        progress.setVisibility(View.GONE);
        root.addView(progress, new FrameLayout.LayoutParams(-1, dp(4), Gravity.TOP));

        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                if (!r.isForMainFrame() || SiteAddress.sameSite(site(), r.getUrl().toString())) return false;
                openOutside(r.getUrl());
                return true;
            }
            @Override public void onPageStarted(WebView v, String url, android.graphics.Bitmap icon) { failed = false; }
            @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
                if (r.isForMainFrame()) { failed = true; showOffline(); }
            }
            @Override public void onPageFinished(WebView v, String url) { if (!failed) CookieManager.getInstance().flush(); }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onProgressChanged(WebView v, int p) {
                progress.setProgress(p);
                progress.setVisibility(p < 100 ? View.VISIBLE : View.GONE);
            }
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> done, FileChooserParams params) {
                if (photos != null) photos.onReceiveValue(null);
                photos = done;
                Intent pick = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("image/*")
                        .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
                try {
                    startActivityForResult(pick, PICK_PHOTOS);
                } catch (ActivityNotFoundException e) {
                    photos = null;
                    toast(getString(R.string.no_app));
                    return false;
                }
                return true;
            }
        });
        web.setDownloadListener((url, agent, disposition, type, size) -> download(url, agent, disposition, type));
    }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        if (request != PICK_PHOTOS || photos == null) return;
        photos.onReceiveValue(result == RESULT_OK ? picked(data) : null);
        photos = null;
    }

    static Uri[] picked(Intent data) {
        if (data == null) return null;
        ClipData many = data.getClipData();
        if (many != null && many.getItemCount() > 0) {
            Uri[] all = new Uri[many.getItemCount()];
            for (int i = 0; i < all.length; i++) all[i] = many.getItemAt(i).getUri();
            return all;
        }
        return data.getData() == null ? null : new Uri[] {data.getData()};
    }

    private void openOutside(Uri uri) {
        String scheme = String.valueOf(uri.getScheme()).toLowerCase(java.util.Locale.ROOT);
        if (!java.util.Arrays.asList("https", "http", "tel", "mailto").contains(scheme)) return;
        try {
            startActivity(new Intent(scheme.equals("tel") ? Intent.ACTION_DIAL : Intent.ACTION_VIEW, uri));
        } catch (ActivityNotFoundException e) {
            toast(getString(R.string.no_app));
        }
    }

    private void download(String url, String agent, String disposition, String type) {
        // The sign-in cookie goes only to the website itself.
        if (!SiteAddress.sameSite(site(), url)) return;
        String name = URLUtil.guessFileName(url, disposition, type), cookie = CookieManager.getInstance().getCookie(url);
        DownloadManager.Request r = new DownloadManager.Request(Uri.parse(url)).setMimeType(type).setTitle(name)
                .addRequestHeader("User-Agent", agent)
                .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
        if (cookie != null) r.addRequestHeader("Cookie", cookie);
        // Before Android 10 the shared folder needs a storage permission, so use the app's own.
        if (Build.VERSION.SDK_INT >= 29) r.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, name);
        else r.setDestinationInExternalFilesDir(this, Environment.DIRECTORY_DOWNLOADS, name);
        getSystemService(DownloadManager.class).enqueue(r);
        toast(getString(R.string.downloading, name));
    }

    private void showSetup() {
        LinearLayout box = showPanel(R.string.setup_title, R.string.setup_text);
        TextView label = text(getString(R.string.address), 16, R.color.ink);
        EditText address = new EditText(this);
        address.setId(R.id.address);
        label.setLabelFor(R.id.address);
        address.setSingleLine();
        address.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        address.setImeOptions(EditorInfo.IME_ACTION_GO);
        address.setHint(R.string.address_hint);
        address.setHintTextColor(getColor(R.color.soft));
        address.setTextColor(getColor(R.color.ink));
        address.setBackgroundResource(R.drawable.field);
        address.setPadding(dp(16), dp(14), dp(16), dp(14));
        String now = site();
        if (now != null) address.setText(now);
        CheckBox start = new CheckBox(this);
        start.setId(R.id.start_dashboard);
        start.setText(R.string.start_dashboard);
        start.setTextColor(getColor(R.color.ink));
        start.setTextSize(16);
        start.setMinHeight(dp(48));
        start.setChecked(prefs.getBoolean("dashboard", false));
        TextView error = text("", 16, R.color.error);
        error.setVisibility(View.GONE);
        error.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        Button go = button(R.string.open);
        go.setOnClickListener(v -> {
            String site = SiteAddress.clean(address.getText().toString());
            if (site == null) {
                error.setText(R.string.address_bad);
                error.setVisibility(View.VISIBLE);
                return;
            }
            prefs.edit().putString("site", site).putBoolean("dashboard", start.isChecked()).apply();
            getSystemService(InputMethodManager.class).hideSoftInputFromWindow(address.getWindowToken(), 0);
            load(site, start.isChecked());
        });
        address.setOnEditorActionListener((v, id, e) -> go.performClick());
        add(box, label, 20);
        add(box, address, 6);
        add(box, error, 8);
        add(box, start, 12);
        add(box, go, 16);
    }

    private void showOffline() {
        LinearLayout box = showPanel(R.string.offline_title, R.string.offline_text);
        Button retry = button(R.string.retry), change = button(R.string.settings);
        change.setBackgroundResource(R.drawable.field);
        change.setTextColor(getColor(R.color.ink));
        retry.setOnClickListener(v -> { hidePanel(); web.reload(); });
        change.setOnClickListener(v -> showSetup());
        add(box, retry, 20);
        add(box, change, 12);
    }

    private LinearLayout showPanel(int title, int body) {
        hidePanel();
        web.setVisibility(View.INVISIBLE);
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setBackgroundResource(R.drawable.glass);
        box.setPadding(dp(24), dp(28), dp(24), dp(24));
        TextView h = text(getString(title), 32, R.color.ink);
        h.setTypeface(Typeface.SERIF);
        if (Build.VERSION.SDK_INT >= 28) h.setAccessibilityHeading(true);
        box.addView(h);
        add(box, text(getString(body), 17, R.color.soft), 10);
        FrameLayout centre = new FrameLayout(this);
        int width = Math.min(getResources().getDisplayMetrics().widthPixels - dp(32), dp(480));
        FrameLayout.LayoutParams at = new FrameLayout.LayoutParams(width, -2, Gravity.CENTER);
        at.setMargins(0, dp(16), 0, dp(16));
        centre.addView(box, at);
        ScrollView scroll = new ScrollView(this);
        scroll.setFillViewport(true);
        scroll.addView(centre);
        root.addView(panel = scroll, new FrameLayout.LayoutParams(-1, -1));
        return box;
    }

    private void hidePanel() {
        if (panel != null) root.removeView(panel);
        panel = null;
        web.setVisibility(View.VISIBLE);
    }

    private TextView text(String s, int size, int colour) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(size);
        t.setTextColor(getColor(colour));
        return t;
    }

    private Button button(int label) {
        Button b = new Button(this);
        b.setText(label);
        b.setAllCaps(false);
        b.setTextSize(17);
        b.setTextColor(getColor(R.color.on_coral));
        b.setBackgroundResource(R.drawable.button);
        b.setStateListAnimator(null);
        b.setMinHeight(dp(54));
        return b;
    }

    private void add(LinearLayout box, View v, int top) {
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        p.topMargin = dp(top);
        box.addView(v, p);
    }

    private int dp(int n) { return Math.round(n * getResources().getDisplayMetrics().density); }
    private void toast(String s) { Toast.makeText(this, s, Toast.LENGTH_LONG).show(); }

    @Override public void onBackPressed() {
        // Leaving settings returns to the page underneath; from an error or the first page, back closes the app.
        if (panel != null && !failed && web.getUrl() != null) hidePanel();
        else if (panel == null && web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    @Override protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        if (panel == null) web.saveState(out);
    }
    @Override protected void onPause() { super.onPause(); CookieManager.getInstance().flush(); }
    @Override protected void onDestroy() { root.removeView(web); web.destroy(); super.onDestroy(); }
}
