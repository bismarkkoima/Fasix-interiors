package com.fasix.interiors;

import static org.junit.Assert.*;
import static org.robolectric.Shadows.shadowOf;

import android.app.Activity;
import android.app.DownloadManager;
import android.content.ClipData;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.net.Uri;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.EditText;
import java.io.File;
import java.io.FileOutputStream;
import java.util.Map;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.annotation.Config;
import org.robolectric.annotation.GraphicsMode;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 34, qualifiers = "w390dp-h844dp-xhdpi")
@GraphicsMode(GraphicsMode.Mode.NATIVE)
public class MainActivityTest {
    private static MainActivity start(String action) {
        return Robolectric.buildActivity(MainActivity.class, new Intent(action)).setup().get();
    }
    private static void save(String site) {
        RuntimeEnvironment.getApplication().getSharedPreferences("app", Context.MODE_PRIVATE).edit().putString("site", site).commit();
    }
    private static <T extends View> T find(View v, Class<T> type) {
        if (type.isInstance(v)) return type.cast(v);
        if (v instanceof ViewGroup) for (int i = 0; i < ((ViewGroup) v).getChildCount(); i++) {
            T t = find(((ViewGroup) v).getChildAt(i), type);
            if (t != null) return t;
        }
        return null;
    }
    private static WebView web(Activity a) { return find(a.getWindow().getDecorView(), WebView.class); }
    private static WebResourceRequest to(String url) {
        return new WebResourceRequest() {
            public Uri getUrl() { return Uri.parse(url); }
            public boolean isForMainFrame() { return true; }
            public boolean isRedirect() { return false; }
            public boolean hasGesture() { return true; }
            public String getMethod() { return "GET"; }
            public Map<String, String> getRequestHeaders() { return Map.of(); }
        };
    }

    @Test public void firstStartAsksForTheAddress() throws Exception {
        MainActivity a = start(Intent.ACTION_MAIN);
        View all = a.getWindow().getDecorView();
        EditText address = a.findViewById(R.id.address);
        Button open = null;
        for (View v : all.getTouchables()) if (v instanceof Button && !(v instanceof CheckBox)) open = (Button) v;
        Bitmap b = Bitmap.createBitmap(all.getWidth(), all.getHeight(), Bitmap.Config.ARGB_8888);
        all.draw(new Canvas(b));
        File out = new File("build/setup.png");
        try (FileOutputStream f = new FileOutputStream(out)) { b.compress(Bitmap.CompressFormat.PNG, 100, f); }

        address.setText("http://example.com");
        open.performClick();
        assertNull("plain http is refused", a.site());
        address.setText("example.com");
        ((CheckBox) a.findViewById(R.id.start_dashboard)).setChecked(true);
        open.performClick();
        assertNull("form closes", a.findViewById(R.id.address));
        assertEquals("https://example.com/admin", shadowOf(web(a)).getLastLoadedUrl());
    }
    @Test public void shortcutsOpenDashboardAndSettings() {
        save("https://example.com");
        assertEquals("https://example.com/", shadowOf(web(start(Intent.ACTION_MAIN))).getLastLoadedUrl());
        assertEquals("https://example.com/admin", shadowOf(web(start(MainActivity.DASHBOARD))).getLastLoadedUrl());
        assertNotNull(start(MainActivity.SETTINGS).findViewById(R.id.address));
    }
    @Test public void linksStayInOrLeaveTheApp() {
        save("https://example.com");
        MainActivity a = start(Intent.ACTION_MAIN);
        WebView w = web(a);
        assertFalse(shadowOf(w).getWebViewClient().shouldOverrideUrlLoading(w, to("https://example.com/projects")));
        assertNull(shadowOf(a).getNextStartedActivity());
        assertTrue(shadowOf(w).getWebViewClient().shouldOverrideUrlLoading(w, to("tel:+254700000555")));
        assertEquals(Intent.ACTION_DIAL, shadowOf(a).getNextStartedActivity().getAction());
        assertTrue(shadowOf(w).getWebViewClient().shouldOverrideUrlLoading(w, to("https://wa.me/254700000555")));
        assertEquals("wa.me", shadowOf(a).getNextStartedActivity().getData().getHost());
        assertTrue(shadowOf(w).getWebViewClient().shouldOverrideUrlLoading(w, to("intent://x#Intent;end")));
        assertNull(shadowOf(a).getNextStartedActivity());
    }
    @Test public void downloadsOnlyFromTheSite() {
        save("https://example.com");
        MainActivity a = start(Intent.ACTION_MAIN);
        DownloadManager m = a.getSystemService(DownloadManager.class);
        shadowOf(web(a)).getDownloadListener().onDownloadStart("https://evil.com/a.csv", "x", null, "text/csv", 1);
        assertEquals(0, shadowOf(m).getRequestCount());
        shadowOf(web(a)).getDownloadListener().onDownloadStart("https://example.com/admin/enquiries.csv", "x", "attachment; filename=\"enquiries.csv\"", "text/csv", 1);
        assertEquals(1, shadowOf(m).getRequestCount());
    }
    @Test public void readsOneOrManyPhotos() {
        Uri x = Uri.parse("content://p/1"), y = Uri.parse("content://p/2");
        assertArrayEquals(new Uri[] {x}, MainActivity.picked(new Intent().setData(x)));
        ClipData c = ClipData.newRawUri("", x);
        c.addItem(new ClipData.Item(y));
        Intent many = new Intent();
        many.setClipData(c);
        assertArrayEquals(new Uri[] {x, y}, MainActivity.picked(many));
        assertNull(MainActivity.picked(null));
    }
}
