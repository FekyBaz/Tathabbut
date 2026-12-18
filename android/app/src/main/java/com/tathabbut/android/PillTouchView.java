package com.tathabbut.android;

import android.content.Context;
import android.util.Log;
import android.view.MotionEvent;
import android.view.View;

/**
 * The tap target: a transparent window sitting exactly on the reveal pill.
 *
 * <p>Only the pill is touchable, as in the extension, where revealing is a button you press rather
 * than a region you touch. Everything else in the hidden comment's rectangle stays pass-through so a
 * drag that starts there still scrolls the feed.
 */
public final class PillTouchView extends View {

    private static final String TAG = "TATHABBUT_OVERLAY";

    private final String key;
    private final OverlayView.OnReveal onReveal;

    public PillTouchView(Context context, String key, String label, OverlayView.OnReveal onReveal) {
        super(context);
        this.key = key;
        this.onReveal = onReveal;
        setContentDescription(label);
        setSoundEffectsEnabled(true);
    }

    @Override
    public boolean onTouchEvent(MotionEvent event) {
        if (event.getAction() == MotionEvent.ACTION_UP) {
            performClick();
            return true;
        }
        return true;
    }

    @Override
    public boolean performClick() {
        super.performClick();
        Log.i(TAG, "pill tapped " + key);
        if (onReveal != null) {
            onReveal.reveal(key);
        }
        return true;
    }
}
