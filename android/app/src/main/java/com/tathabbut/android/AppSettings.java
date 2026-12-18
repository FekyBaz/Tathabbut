package com.tathabbut.android;

import android.content.Context;
import android.content.SharedPreferences;

import com.tathabbut.android.core.Classifier;
import com.tathabbut.android.core.RulesData;

/** User-facing knobs. Kept to three, all of which change what gets covered. */
public final class AppSettings {

    private static final String FILE = "tathabbut";
    private static final String KEY_THRESHOLD = "threshold";
    private static final String KEY_HIDE_NOISE = "hide_noise";
    private static final String KEY_ENABLED = "enabled";
    private static final String KEY_LANGUAGE = "language";
    private static final String KEY_REPLACE_WITH_AJR = "replace_with_ajr";

    private AppSettings() {
    }

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(FILE, Context.MODE_PRIVATE);
    }

    public static Classifier.Settings classifierSettings(Context context) {
        Classifier.Settings settings = new Classifier.Settings();
        SharedPreferences prefs = prefs(context);
        settings.threshold = prefs.getFloat(KEY_THRESHOLD, (float) RulesData.DEFAULT_THRESHOLD);
        settings.hideNoise = prefs.getBoolean(KEY_HIDE_NOISE, RulesData.DEFAULT_HIDE_NOISE);
        settings.enabled = prefs.getBoolean(KEY_ENABLED, false);
        return settings;
    }

    public static void setThreshold(Context context, float threshold) {
        prefs(context).edit().putFloat(KEY_THRESHOLD, threshold).apply();
    }

    public static void setHideNoise(Context context, boolean hideNoise) {
        prefs(context).edit().putBoolean(KEY_HIDE_NOISE, hideNoise).apply();
    }

    /** Off by default, like the extension's own option: the plain notice unless the user asks for Ajr. */
    public static boolean replaceWithAjr(Context context) {
        return prefs(context).getBoolean(KEY_REPLACE_WITH_AJR, false);
    }

    public static void setReplaceWithAjr(Context context, boolean replace) {
        prefs(context).edit().putBoolean(KEY_REPLACE_WITH_AJR, replace).apply();
    }

    /** "auto" follows the device, otherwise "ar" or "en" - the same choice the extension offers. */
    public static String language(Context context) {
        return prefs(context).getString(KEY_LANGUAGE, "auto");
    }

    public static void setLanguage(Context context, String language) {
        prefs(context).edit().putString(KEY_LANGUAGE, language).apply();
    }

    /** Off until the user turns it on here, on top of the system accessibility toggle. */
    public static boolean isEnabled(Context context) {
        return prefs(context).getBoolean(KEY_ENABLED, false);
    }

    public static void setEnabled(Context context, boolean enabled) {
        prefs(context).edit().putBoolean(KEY_ENABLED, enabled).apply();
    }

}
