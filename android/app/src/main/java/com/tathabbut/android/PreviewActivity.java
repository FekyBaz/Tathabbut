package com.tathabbut.android;

import android.app.Activity;
import android.os.Bundle;
import android.widget.ScrollView;

/** Sample feed, so the overlay geometry can be judged without Facebook in the loop. */
public final class PreviewActivity extends Activity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        PreviewView view = new PreviewView(this);
        ScrollView scroll = new ScrollView(this);
        scroll.addView(view);
        setContentView(scroll);
        setTitle(R.string.preview_title);
    }
}
