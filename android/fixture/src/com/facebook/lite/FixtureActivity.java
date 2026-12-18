package com.facebook.lite;

import android.app.Activity;
import android.content.res.Configuration;
import android.os.Bundle;
import android.view.ViewGroup;
import android.webkit.WebSettings;
import android.webkit.WebView;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import android.widget.LinearLayout;
import android.widget.TextView;

/**
 * CI fixture: the same Arabic comments twice, once in a WebView (how Facebook Lite renders) and once
 * as native TextViews.
 *
 * <p>The native half exists because a WebView only builds its accessibility layer under conditions
 * the fixture cannot guarantee on every emulator image, and the point of the CI run is to prove the
 * filter end to end. Having both in one window also makes the dump answer a real question: which of
 * the two rendering paths exposes comment text to an accessibility service.
 */
public final class FixtureActivity extends Activity {

    private static final String[] COMMENTS = {
            "ربنا يكرمك يا هندسة، شغل نضيف",
            "انت غبي جدا ومش فاهم حاجة",
            "تسلم ايدك، استمر",
            "هههههههههههههههههههههههه",
            "معلش المرة الجاية هتكون أحسن",
            "You are an idiot",
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        boolean dark = (getResources().getConfiguration().uiMode
                & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
        int card = dark ? 0xFF242526 : 0xFFFFFFFF;
        int page = dark ? 0xFF18191A : 0xFFE5E7EB;
        int ink = dark ? 0xFFE4E6EB : 0xFF1F2937;

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(page);

        WebView web = new WebView(this);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(false);
        settings.setAllowFileAccess(true);
        web.setImportantForAccessibility(WebView.IMPORTANT_FOR_ACCESSIBILITY_YES);
        // The page carries tokens instead of colours, so it is themed the same way the native half is:
        // a WebView does not reliably honour prefers-color-scheme, and a white card under a dark cover
        // is the black slab again.
        web.setBackgroundColor(card);
        web.loadDataWithBaseURL(null, themedPage(card, page, ink), "text/html", "utf-8", null);
        root.addView(web, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));

        LinearLayout nativeComments = new LinearLayout(this);
        nativeComments.setOrientation(LinearLayout.VERTICAL);
        // One card behind every native comment, the way a post is one surface: a cover painted in the
        // card colour disappears into it, which is the whole point.
        nativeComments.setBackgroundColor(card);
        nativeComments.setImportantForAccessibility(LinearLayout.IMPORTANT_FOR_ACCESSIBILITY_YES);
        for (int i = 0; i < COMMENTS.length; i++) {
            String comment = COMMENTS[i];
            TextView view = new TextView(this);
            view.setText(comment);
            view.setTextSize(18f);
            view.setTextColor(ink);
            // Alternating row heights: a roomy comment and a tight one, so one frame shows a cover
            // with the notice and a cover where only the pill fits.
            boolean roomy = i % 2 == 1;
            view.setPadding(24, roomy ? 50 : 16, 24, roomy ? 50 : 16);
            // wrap_content so a native comment node is as wide as its text, the way a real comment
            // row is; a match_parent TextView would make every cover a full-width bar.
            view.setLayoutParams(new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));
            nativeComments.addView(view);
        }
        root.addView(nativeComments, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        setContentView(root);
    }

    private String themedPage(int card, int page, int ink) {
        String html = readAsset("comments.html");
        int muted = 0xFF6B7280;
        return html.replace("__PAGE__", hex(page))
                .replace("__CARD__", hex(card))
                .replace("__INK__", hex(ink))
                .replace("__MUTED__", hex(muted));
    }

    private String readAsset(String name) {
        try (InputStream in = getAssets().open(name)) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buffer = new byte[8192];
            int read;
            while ((read = in.read(buffer)) > 0) {
                out.write(buffer, 0, read);
            }
            return out.toString("UTF-8");
        } catch (IOException e) {
            throw new IllegalStateException("fixture asset missing: " + name, e);
        }
    }

    private static String hex(int colour) {
        return String.format("#%06x", colour & 0xFFFFFF);
    }
}
