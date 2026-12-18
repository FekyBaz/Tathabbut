package com.tathabbut.android;

import android.accessibilityservice.AccessibilityService;
import android.graphics.Rect;
import android.hardware.display.DisplayManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.util.DisplayMetrics;
import android.util.LruCache;
import android.view.Display;
import android.view.WindowManager;
import android.view.accessibility.AccessibilityEvent;
import android.view.accessibility.AccessibilityNodeInfo;

import com.tathabbut.android.core.Classifier;
import com.tathabbut.android.core.TreeAnalyzer;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStreamWriter;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Locale;

/**
 * Reads the Facebook window's accessibility tree, runs the extension's rules over the text it finds,
 * and asks the overlay to cover what the rules would hide.
 *
 * <p>Two gates before anything is read: the service is scoped in accessibility_service_config.xml to
 * the Facebook packages, and the in-app switch must be on. With either closed it does nothing.
 */
public final class TathabbutService extends AccessibilityService {

    private static final String TAG = "TATHABBUT_SERVICE";

    private static final String[] FACEBOOK_PACKAGES = {
            "com.facebook.katana", "com.facebook.lite", "com.facebook.orca"
    };
    private static final long DEBOUNCE_MS = 300L;
    private static final long REPLAY_HOLD_MS = 60_000L;
    private static final int MAX_NODES = 3000;
    private static final int MAX_DEPTH = 40;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable analyzeTask = new Runnable() {
        @Override
        public void run() {
            analyzeForeground();
        }
    };
    private final LruCache<String, Classifier.Decision> decisionCache = new LruCache<>(512);
    private final java.util.Map<String, Long> revealed = new java.util.HashMap<>();
    /** Which Ajr reminder each hidden comment was given, so it does not change while the feed scrolls. */
    private final java.util.Map<String, Integer> ajrAssigned = new java.util.HashMap<>();
    private final com.tathabbut.android.core.AjrRotation ajrRotation =
            new com.tathabbut.android.core.AjrRotation(
                    com.tathabbut.android.core.AjrItems.ITEMS.length, new java.util.Random());
    private static final long REVEAL_MS = 120_000L;

    private final Runnable foregroundCheck = new Runnable() {
        @Override
        public void run() {
            polling = false;
            AccessibilityNodeInfo root = getRootInActiveWindow();
            String pkg = root != null && root.getPackageName() != null
                    ? root.getPackageName().toString() : "";
            if (!isFacebook(pkg)) {
                // Facebook left the screen: take the covers away with it.
                if (overlay != null) {
                    overlay.clear();
                }
                return;
            }
            polling = true;
            handler.postDelayed(this, 700L);
        }
    };

    private OverlayController overlay;
    private Classifier classifier;
    private long replayUntil;
    private boolean polling;
    private String settingsFingerprint;

    @Override
    protected void onServiceConnected() {
        super.onServiceConnected();
        overlay = new OverlayController(this);
        overlay.setAjrSource(new OverlayController.AjrSource() {
            @Override
            public String[] itemFor(String revealKey) {
                if (!AppSettings.replaceWithAjr(TathabbutService.this)) {
                    return null;
                }
                Integer index = ajrAssigned.get(revealKey);
                if (index == null) {
                    if (ajrAssigned.size() > 400) {
                        ajrAssigned.clear();
                    }
                    index = ajrRotation.next();
                    if (index < 0) {
                        return null;
                    }
                    ajrAssigned.put(revealKey, index);
                }
                String text = com.tathabbut.android.core.AjrItems.ITEMS[index][0];
                String url = com.tathabbut.android.core.AjrItems.ITEMS[index][1];
                String label = CoverStyle.isArabic(TathabbutService.this)
                        ? com.tathabbut.android.core.AjrItems.LABEL_AR
                        : com.tathabbut.android.core.AjrItems.LABEL_EN;
                return new String[]{"«" + text + "»", label};
            }
        });
        overlay.setOnReveal(new OverlayView.OnReveal() {
            @Override
            public void reveal(String key) {
                revealed.put(key, System.currentTimeMillis() + REVEAL_MS);
                handler.removeCallbacks(analyzeTask);
                handler.post(analyzeTask);
            }
        });
        // A theme change swaps every cover's colours, and the feed re-lays itself out anyway, so
        // re-read the tree shortly after the configuration settles.
        registerComponentCallbacks(new android.content.ComponentCallbacks() {
            @Override
            public void onConfigurationChanged(android.content.res.Configuration newConfig) {
                handler.removeCallbacks(analyzeTask);
                handler.postDelayed(analyzeTask, 400);
            }

            @Override
            public void onLowMemory() {
            }
        });
        classifier = new Classifier(AppSettings.classifierSettings(this));
        android.util.Log.i(TAG, "service connected, rules=" + com.tathabbut.android.core.Rules.totalRules()
                + " compileFailures=" + com.tathabbut.android.core.Rules.compileFailures());
    }

    @Override
    public void onAccessibilityEvent(AccessibilityEvent event) {
        try {
            handleEvent(event);
        } catch (Throwable failure) {
            // A bug in one frame must never take the service down and lose the session.
            android.util.Log.e(TAG, "event handling failed", failure);
        }
    }

    private void handleEvent(AccessibilityEvent event) {
        if (event == null || event.getPackageName() == null) {
            return;
        }
        String pkg = event.getPackageName().toString();
        android.util.Log.i(TAG, "event type=" + event.getEventType() + " pkg=" + pkg
                + " enabled=" + AppSettings.isEnabled(this) + " armed=" + DumpRequest.isArmed());
        if (!isFacebook(pkg)) {
            return;
        }
        if (!AppSettings.isEnabled(this)) {
            if (overlay != null) {
                overlay.clear();
            }
            return;
        }
        if (DumpRequest.isArmed()) {
            handler.removeCallbacks(analyzeTask);
            captureDump(pkg);
            return;
        }
        File replay = DumpRequest.takeReplay();
        if (replay != null) {
            handler.removeCallbacks(analyzeTask);
            replayCovers(replay);
            return;
        }
        handler.removeCallbacks(analyzeTask);
        handler.postDelayed(analyzeTask, DEBOUNCE_MS);
    }

    @Override
    public void onInterrupt() {
        handler.removeCallbacks(analyzeTask);
        if (overlay != null) {
            overlay.clear();
        }
    }

    @Override
    public void onDestroy() {
        handler.removeCallbacks(analyzeTask);
        handler.removeCallbacks(foregroundCheck);
        if (overlay != null) {
            overlay.release();
        }
        super.onDestroy();
    }

    private static boolean isFacebook(String pkg) {
        for (String candidate : FACEBOOK_PACKAGES) {
            if (candidate.equals(pkg)) {
                return true;
            }
        }
        return false;
    }

    /**
     * The classifier is rebuilt whenever the settings change. Without this the service keeps the
     * snapshot it took at bind time, so turning the filter on afterwards leaves every decision
     * reading "filter-disabled" - which is exactly what the first CI run that reached a real tree
     * showed.
     */
    private Classifier classifier() {
        Classifier.Settings current = AppSettings.classifierSettings(this);
        String fingerprint = current.enabled + "|" + current.threshold + "|" + current.hideNoise
                + "|" + current.enabledCategories;
        if (classifier == null || !fingerprint.equals(settingsFingerprint)) {
            classifier = new Classifier(current);
            decisionCache.evictAll();
            settingsFingerprint = fingerprint;
        }
        return classifier;
    }

    /** Cached wrapper: the same comment text appears many times per frame. */
    private Classifier.Decision decide(String text) {
        Classifier.Decision cached = decisionCache.get(text);
        if (cached != null) {
            return cached;
        }
        Classifier.Decision decision = classifier().decide(text);
        decisionCache.put(text, decision);
        return decision;
    }

    private void analyzeForeground() {
        if (System.currentTimeMillis() < replayUntil) {
            return;
        }
        AccessibilityNodeInfo root = getRootInActiveWindow();
        if (root == null) {
            if (overlay != null) {
                overlay.clear();
            }
            return;
        }
        int[] size = screenSize();
        List<TreeAnalyzer.Node> nodes = collectNodes(root);
        TreeAnalyzer.Result result = TreeAnalyzer.analyze(nodes, this::decide, size[0], size[1],
                windowOf(root));
        showCovers(withoutRevealed(result.covers));
    }

    /** The app window, so a cover never lands on the navigation bar or outside the visible frame. */
    private TreeAnalyzer.Window windowOf(AccessibilityNodeInfo root) {
        Rect bounds = new Rect();
        root.getBoundsInScreen(bounds);
        if (bounds.width() <= 0 || bounds.height() <= 0) {
            return null;
        }
        return new TreeAnalyzer.Window(bounds.left, bounds.top, bounds.right, bounds.bottom);
    }

    /** A comment the user tapped to reveal stays revealed for a while, even as the frame updates. */
    private List<TreeAnalyzer.Cover> withoutRevealed(List<TreeAnalyzer.Cover> covers) {
        long now = System.currentTimeMillis();
        revealed.entrySet().removeIf(entry -> entry.getValue() < now);
        List<TreeAnalyzer.Cover> out = new ArrayList<>();
        for (TreeAnalyzer.Cover cover : covers) {
            if (revealed.containsKey(cover.revealKey())) {
                continue;
            }
            out.add(cover);
        }
        return out;
    }

    /** Draws covers from a saved dump, so overlay placement can be judged without a live tree. */
    private void replayCovers(File file) {
        try {
            String json = readFile(file);
            JSONObject dump = new JSONObject(json);
            JSONArray array = dump.optJSONArray("nodes");
            if (array == null) {
                return;
            }
            List<TreeAnalyzer.Node> nodes = new ArrayList<>();
            for (int i = 0; i < array.length(); i++) {
                JSONObject entry = array.getJSONObject(i);
                JSONArray bounds = entry.optJSONArray("bounds");
                if (bounds == null || bounds.length() < 4) {
                    continue;
                }
                nodes.add(new TreeAnalyzer.Node(
                        entry.isNull("text") ? null : entry.optString("text"),
                        entry.isNull("desc") ? null : entry.optString("desc"),
                        entry.optString("cls"),
                        bounds.optInt(0), bounds.optInt(1), bounds.optInt(2), bounds.optInt(3),
                        entry.optInt("depth"), entry.optBoolean("important")));
            }
            int[] size = screenSize();
            TreeAnalyzer.Result result = TreeAnalyzer.analyze(nodes, this::decide, size[0], size[1]);
            showCovers(result.covers);
            replayUntil = System.currentTimeMillis() + REPLAY_HOLD_MS;
        } catch (IOException | JSONException e) {
            // A dump that cannot be read simply leaves the screen alone.
        }
    }

    /**
     * Covers are drawn for the Facebook window only, and the service cannot hear other apps'
     * windows, so a light poll runs while covers are visible and clears them once Facebook is gone.
     */
    private void showCovers(List<TreeAnalyzer.Cover> covers) {
        if (overlay != null) {
            overlay.setCovers(covers);
        }
        handler.removeCallbacks(foregroundCheck);
        if (!covers.isEmpty() && !polling) {
            polling = true;
            handler.postDelayed(foregroundCheck, 700L);
        }
    }

    /** FileInputStream rather than java.nio.file: this app supports API 24, and Files needs 26. */
    private static String readFile(File file) throws IOException {
        try (java.io.FileInputStream stream = new java.io.FileInputStream(file);
             java.io.ByteArrayOutputStream buffer = new java.io.ByteArrayOutputStream()) {
            byte[] chunk = new byte[8192];
            int read;
            while ((read = stream.read(chunk)) > 0) {
                buffer.write(chunk, 0, read);
            }
            return new String(buffer.toByteArray(), StandardCharsets.UTF_8);
        }
    }

    private List<TreeAnalyzer.Node> collectNodes(AccessibilityNodeInfo root) {
        List<TreeAnalyzer.Node> out = new ArrayList<>();
        ArrayDeque<Object[]> queue = new ArrayDeque<>();
        queue.add(new Object[]{root, 0});
        while (!queue.isEmpty() && out.size() < MAX_NODES) {
            Object[] entry = queue.poll();
            AccessibilityNodeInfo node = (AccessibilityNodeInfo) entry[0];
            int depth = (Integer) entry[1];
            if (node == null) {
                continue;
            }
            Rect bounds = new Rect();
            node.getBoundsInScreen(bounds);
            CharSequence text = node.getText();
            CharSequence description = node.getContentDescription();
            TreeAnalyzer.Node.Meta meta = new TreeAnalyzer.Node.Meta(
                    node.getViewIdResourceName(), node.isClickable(), node.isScrollable(), node.isFocusable());
            out.add(new TreeAnalyzer.Node(
                    text != null ? text.toString() : null,
                    description != null ? description.toString() : null,
                    node.getClassName() != null ? node.getClassName().toString() : null,
                    bounds.left, bounds.top, bounds.right, bounds.bottom, depth,
                    node.isImportantForAccessibility(), meta));
            if (depth >= MAX_DEPTH) {
                continue;
            }
            int children = node.getChildCount();
            for (int i = 0; i < children && out.size() + queue.size() < MAX_NODES; i++) {
                AccessibilityNodeInfo child = node.getChild(i);
                if (child != null) {
                    queue.add(new Object[]{child, depth + 1});
                }
            }
        }
        return out;
    }

    /**
     * Display metrics without assuming the service is attached to a display: getDisplay() can return
     * null for an accessibility service, which is how the first CI run crashed the process here.
     */
    private int[] screenSize() {
        DisplayMetrics metrics = new DisplayMetrics();
        try {
            DisplayManager manager = (DisplayManager) getSystemService(DISPLAY_SERVICE);
            Display display = manager != null ? manager.getDisplay(Display.DEFAULT_DISPLAY) : null;
            if (display == null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                display = getDisplay();
            }
            if (display != null) {
                display.getRealMetrics(metrics);
            }
        } catch (RuntimeException ignored) {
            metrics = new DisplayMetrics();
        }
        if (metrics.widthPixels <= 0 || metrics.heightPixels <= 0) {
            DisplayMetrics fallback = getResources().getDisplayMetrics();
            metrics.widthPixels = fallback.widthPixels;
            metrics.heightPixels = fallback.heightPixels;
            metrics.densityDpi = fallback.densityDpi;
        }
        return new int[]{metrics.widthPixels, metrics.heightPixels};
    }

    /**
     * Writes every node of the current Facebook frame, with the rule decision for each piece of text.
     * This is the measurement that answers whether Facebook exposes comment text to an accessibility
     * service, and at what granularity.
     */
    private void captureDump(String pkg) {
        try {
            captureDumpInner(pkg);
        } catch (Throwable failure) {
            android.util.Log.e(TAG, "dump capture failed", failure);
            JSONObject error = new JSONObject();
            try {
                error.put("error", "dump capture threw: " + failure);
                error.put("package", pkg);
            } catch (JSONException ignored) {
                // Nothing more can be reported.
            }
            writeDumpFile(error, 0, 0, 0);
        }
    }

    private void captureDumpInner(String pkg) {
        AccessibilityNodeInfo root = getRootInActiveWindow();
        int[] size = screenSize();
        JSONObject dump = new JSONObject();
        try {
            dump.put("captured_at", new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ssZ", Locale.US).format(new Date()));
            dump.put("package", pkg);
            JSONObject screen = new JSONObject();
            screen.put("width", size[0]);
            screen.put("height", size[1]);
            dump.put("screen", screen);
            if (root == null) {
                dump.put("error", "getRootInActiveWindow() returned null: the window did not expose a tree");
                writeDumpFile(dump, 0, 0, 0);
                return;
            }
            List<TreeAnalyzer.Node> nodes = collectNodes(root);
            TreeAnalyzer.Result result = TreeAnalyzer.analyze(nodes, this::decide, size[0], size[1],
                    windowOf(root));
            JSONArray array = new JSONArray();
            int textNodes = 0;
            for (int i = 0; i < nodes.size(); i++) {
                TreeAnalyzer.Node node = nodes.get(i);
                JSONObject entry = new JSONObject();
                entry.put("i", i);
                entry.put("depth", node.depth);
                entry.put("cls", node.className);
                entry.put("text", node.text);
                entry.put("desc", node.description);
                JSONArray bounds = new JSONArray();
                bounds.put(node.left);
                bounds.put(node.top);
                bounds.put(node.right);
                bounds.put(node.bottom);
                entry.put("bounds", bounds);
                entry.put("important", node.importantForAccessibility);
                if (node.meta != null) {
                    entry.put("viewId", node.meta.viewId);
                    entry.put("clickable", node.meta.clickable);
                    entry.put("scrollable", node.meta.scrollable);
                    entry.put("focusable", node.meta.focusable);
                }
                String content = node.content();
                if (!content.trim().isEmpty()) {
                    textNodes++;
                    Classifier.Decision decision = decide(content);
                    entry.put("action", decision.action.name());
                    entry.put("reason", decision.reason);
                    entry.put("rules", new JSONArray(decision.ruleIds));
                }
                array.put(entry);
            }
            dump.put("node_count", nodes.size());
            dump.put("text_nodes", textNodes);
            dump.put("cover_count", result.covers.size());
            dump.put("hidden_nodes", result.hiddenNodes);
            dump.put("suppressed_large_nodes", result.suppressedLarge);
            JSONArray covers = new JSONArray();
            for (TreeAnalyzer.Cover cover : result.covers) {
                JSONArray rect = new JSONArray();
                rect.put(cover.left);
                rect.put(cover.top);
                rect.put(cover.right);
                rect.put(cover.bottom);
                JSONObject item = new JSONObject();
                item.put("bounds", rect);
                item.put("rule", cover.ruleId);
                item.put("reason", cover.reason);
                covers.put(item);
            }
            dump.put("covers", covers);
            dump.put("nodes", array);
            writeDumpFile(dump, nodes.size(), textNodes, result.covers.size());
        } catch (JSONException e) {
            try {
                dump.put("error", "could not build the dump: " + e.getMessage());
            } catch (JSONException ignored) {
                // Nothing further can be reported about a dump that cannot hold its own error.
            }
            writeDumpFile(dump, 0, 0, 0);
        }
    }

    private void writeDumpFile(JSONObject dump, int nodeCount, int textNodes, int covers) {
        File dir = dumpDir(this);
        android.util.Log.i(TAG, "writing dump nodes=" + nodeCount + " text=" + textNodes
                + " covers=" + covers + " to " + (dir != null ? dir.getAbsolutePath() : "null"));
        if (dir == null) {
            return;
        }
        String name = "dump-" + new SimpleDateFormat("yyyyMMdd-HHmmss", Locale.US).format(new Date()) + ".json";
        File file = new File(dir, name);
        try (FileOutputStream stream = new FileOutputStream(file);
             OutputStreamWriter writer = new OutputStreamWriter(stream, StandardCharsets.UTF_8)) {
            writer.write(dump.toString(2));
        } catch (IOException | JSONException e) {
            return;
        }
        DumpRequest.complete(file, nodeCount, textNodes, covers);
    }

    /** Internal storage: readable with run-as on any Android version, and not visible to other apps. */
    static File dumpDir(android.content.Context context) {
        File dir = new File(context.getFilesDir(), "dumps");
        if (!dir.exists() && !dir.mkdirs()) {
            return null;
        }
        return dir;
    }
}
