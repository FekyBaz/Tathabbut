package com.tathabbut.android;

import android.content.Context;
import android.content.res.Configuration;

import com.tathabbut.android.core.CoverTheme;

import java.util.Locale;

/**
 * A cover's look plus the screen's densities. The colours and words come from {@link CoverTheme},
 * which is the extension's content.css and i18n.ts in one place.
 *
 * <p>The language follows the app's own setting first (the extension picks its strings from
 * settings.language too), then the device locale, so an Arabic phone gets Arabic and an English one
 * gets English.
 */
public final class CoverStyle {

    public final int background;
    public final int text;
    public final int pillBorder;
    public final int pillBackground;
    public final int pillText;
    public final String notice;
    public final String revealLabel;
    public final String revealAria;
    public final boolean rtl;
    public final int ajrBackground;
    public final int ajrBorder;
    public final int ajrText;
    public final int ajrSource;
    public final float density;
    public final float scaledDensity;

    private CoverStyle(CoverTheme theme, float density, float scaledDensity) {
        this.background = theme.background;
        this.text = theme.text;
        this.pillBorder = theme.pillBorder;
        this.pillBackground = theme.pillBackground;
        this.pillText = theme.pillText;
        this.notice = theme.notice;
        this.revealLabel = theme.revealLabel;
        this.revealAria = theme.revealAria;
        this.rtl = theme.rtl;
        this.ajrBackground = theme.ajrBackground;
        this.ajrBorder = theme.ajrBorder;
        this.ajrText = theme.ajrText;
        this.ajrSource = theme.ajrSource;
        this.density = density;
        this.scaledDensity = scaledDensity;
    }

    public static CoverStyle forContext(Context context) {
        Configuration configuration = context.getResources().getConfiguration();
        boolean dark = (configuration.uiMode & Configuration.UI_MODE_NIGHT_MASK)
                == Configuration.UI_MODE_NIGHT_YES;
        return new CoverStyle(CoverTheme.of(dark, isArabic(context)),
                context.getResources().getDisplayMetrics().density,
                context.getResources().getDisplayMetrics().scaledDensity);
    }

    static boolean isArabic(Context context) {
        String language = AppSettings.language(context);
        if ("ar".equals(language)) {
            return true;
        }
        if ("en".equals(language)) {
            return false;
        }
        Locale locale = context.getResources().getConfiguration().getLocales().get(0);
        return locale != null && "ar".equals(locale.getLanguage());
    }
}
