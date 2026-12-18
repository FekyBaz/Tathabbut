package com.tathabbut.android;

import android.accessibilityservice.AccessibilityService;
import android.graphics.PixelFormat;
import android.graphics.Rect;
import android.os.Build;
import android.util.Log;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;

import com.tathabbut.android.core.TreeAnalyzer;

import java.util.ArrayList;
import java.util.List;

/**
 * Two windows per hidden comment: the painted cover, and a transparent window on its reveal pill.
 *
 * <p>Window type is TYPE_ACCESSIBILITY_OVERLAY, which needs nothing beyond the accessibility binding -
 * it is not SYSTEM_ALERT_WINDOW and no extra permission is requested. Small windows rather than one
 * full-screen layer: a full-screen touchable layer would eat the drag that scrolls the feed. The cover
 * window itself is not touchable for the same reason; only the pill is.
 */
public final class OverlayController {

    private static final String TAG = "TATHABBUT_OVERLAY";
    private static final int MAX_WINDOWS = 80;

    private final AccessibilityService service;
    private final WindowManager windowManager;
    private final List<View> attached = new ArrayList<>();
    private OverlayView.OnReveal onReveal;
    private AjrSource ajrSource;

    /** Hands out the Ajr reminder for one hidden comment, or null when the option is off. */
    public interface AjrSource {
        String[] itemFor(String revealKey);
    }

    public OverlayController(AccessibilityService service) {
        this.service = service;
        this.windowManager = (WindowManager) service.getSystemService(AccessibilityService.WINDOW_SERVICE);
    }

    public void setOnReveal(OverlayView.OnReveal reveal) {
        this.onReveal = reveal;
    }

    public void setAjrSource(AjrSource source) {
        this.ajrSource = source;
    }

    public void setCovers(List<TreeAnalyzer.Cover> covers) {
        clear();
        if (covers == null || covers.isEmpty()) {
            return;
        }
        CoverStyle style = CoverStyle.forContext(service);
        int count = 0;
        StringBuilder rects = new StringBuilder();
        StringBuilder pills = new StringBuilder();
        for (TreeAnalyzer.Cover cover : covers) {
            if (attached.size() + 2 > MAX_WINDOWS) {
                break;
            }
            int width = cover.width();
            int height = cover.height();
            if (width <= 0 || height <= 0) {
                continue;
            }
            String[] ajr = ajrSource == null ? null : ajrSource.itemFor(cover.revealKey());
            OverlayView view = new OverlayView(service, style,
                    ajr == null ? null : ajr[0], ajr == null ? null : ajr[1]);
            WindowManager.LayoutParams params = windowParams(width, height, cover.left, cover.top,
                    WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                            | WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL
                            | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN
                            | WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE);
            try {
                windowManager.addView(view, params);
                attached.add(view);
            } catch (RuntimeException e) {
                Log.e(TAG, "could not add a cover window", e);
                continue;
            }
            count++;
            if (rects.length() > 0) {
                rects.append(';');
            }
            rects.append(cover.left).append(',').append(cover.top).append(',')
                    .append(cover.right).append(',').append(cover.bottom);

            Rect pill = view.pillRect(width, height);
            if (pill.width() > 0 && pill.height() > 0) {
                PillTouchView touch = new PillTouchView(service, cover.revealKey(),
                        style.revealAria, onReveal);
                // On a row too tight for the notice only the pill is drawn, and a pill on its own can
                // be a thin target. Let that one touch window grow vertically into the row gap, up to
                // a comfortable 40dp, never over a neighbouring comment.
                int pillTop = cover.top + pill.top;
                int pillHeight = pill.height();
                if (!view.showsNotice(width, height)) {
                    float target = 40f * style.density;
                    if (target > pillHeight) {
                        int extra = Math.round((target - pillHeight) / 2f);
                        int up = Math.min(extra, gapAbove(cover, covers));
                        int down = Math.min(extra, gapBelow(cover, covers));
                        pillTop -= up;
                        pillHeight += up + down;
                    }
                }
                WindowManager.LayoutParams pillParams = windowParams(pill.width(), pillHeight,
                        cover.left + pill.left, pillTop,
                        WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                                | WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL
                                | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN);
                try {
                    windowManager.addView(touch, pillParams);
                    attached.add(touch);
                } catch (RuntimeException e) {
                    Log.e(TAG, "could not add a pill window", e);
                }
                if (pills.length() > 0) {
                    pills.append(';');
                }
                pills.append(cover.left + pill.left).append(',').append(cover.top + pill.top).append(',')
                        .append(cover.left + pill.right).append(',').append(cover.top + pill.bottom);
            }
        }
        Log.i(TAG, "overlay attached windows=" + attached.size() + " covers=" + count);
        Log.i(TAG, "covers " + rects);
        Log.i(TAG, "pills " + pills);
    }

    /** Free space above a cover before the nearest comment that overlaps it horizontally. */
    private static int gapAbove(TreeAnalyzer.Cover cover, List<TreeAnalyzer.Cover> covers) {
        int gap = cover.top;
        for (TreeAnalyzer.Cover other : covers) {
            if (other == cover || other.right <= cover.left || other.left >= cover.right) {
                continue;
            }
            if (other.bottom <= cover.top) {
                gap = Math.min(gap, cover.top - other.bottom);
            }
        }
        return Math.max(0, gap);
    }

    /** Free space below a cover before the nearest comment that overlaps it horizontally. */
    private static int gapBelow(TreeAnalyzer.Cover cover, List<TreeAnalyzer.Cover> covers) {
        int gap = Integer.MAX_VALUE / 4;
        for (TreeAnalyzer.Cover other : covers) {
            if (other == cover || other.right <= cover.left || other.left >= cover.right) {
                continue;
            }
            if (other.top >= cover.bottom) {
                gap = Math.min(gap, other.top - cover.bottom);
            }
        }
        return Math.max(0, gap);
    }

    private WindowManager.LayoutParams windowParams(int width, int height, int x, int y, int flags) {
        WindowManager.LayoutParams params = new WindowManager.LayoutParams(
                width, height,
                WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
                flags,
                PixelFormat.TRANSLUCENT);
        params.gravity = Gravity.TOP | Gravity.START;
        params.x = x;
        params.y = y;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            params.setFitInsetsTypes(0);
            params.layoutInDisplayCutoutMode =
                    WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS;
        }
        return params;
    }

    public int coverCount() {
        return attached.size();
    }

    public void clear() {
        for (View view : attached) {
            try {
                windowManager.removeView(view);
            } catch (RuntimeException ignored) {
                // Already gone: the service may be tearing down.
            }
        }
        if (!attached.isEmpty()) {
            Log.i(TAG, "overlay detached");
        }
        attached.clear();
    }

    public void release() {
        clear();
    }
}
