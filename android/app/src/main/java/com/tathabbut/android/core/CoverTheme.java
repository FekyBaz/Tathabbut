package com.tathabbut.android.core;

/**
 * How a hidden comment looks and reads, with no Android dependency so it can be tested on a desktop
 * JVM. The numbers and words are the extension's: content.css and i18n.ts.
 */
public final class CoverTheme {

    /** Light mode. */
    public static final int LIGHT_BACKGROUND = 0xFFFFFFFF;
    public static final int LIGHT_TEXT = 0xFF1C1E21;
    public static final int LIGHT_PILL_BORDER = 0xFFD0D5DD;
    public static final int LIGHT_PILL_BACKGROUND = 0xFFF8F9FA;
    public static final int LIGHT_PILL_TEXT = 0xFF344054;

    /** Dark mode, the values the extension's dark block uses. */
    public static final int DARK_BACKGROUND = 0xFF242526;
    public static final int DARK_TEXT = 0xFFE4E6EB;
    public static final int DARK_PILL_BORDER = 0xFF3E4042;
    public static final int DARK_PILL_BACKGROUND = 0xFF242526;
    public static final int DARK_PILL_TEXT = 0xFFE4E6EB;

    /** The Ajr replacement notice: a green-tinted box with the reminder and a link to its source. */
    public static final int LIGHT_AJR_BORDER = 0xFF10B981;
    public static final int DARK_AJR_BACKGROUND = 0xFF12231B;
    public static final int DARK_AJR_BORDER = 0xFF2EA06B;
    public static final int DARK_AJR_TEXT = 0xFFE6F4EC;
    public static final int DARK_AJR_SOURCE = 0xFF8FD1B0;
    /** rgba(16, 185, 129, 0.08) over the feed's own background. */
    public static final double AJR_TINT_ALPHA = 0.08;

    public static final String AR_NOTICE =
            "تم إخفاء هذا المحتوى بواسطة تثبّت. يمكنك إظهار المحتوى مرة أخرى.";
    public static final String AR_REVEAL = "إظهار المحتوى";
    public static final String AR_REVEAL_ARIA = "إظهار المحتوى المخفي بواسطة تثبّت";
    public static final String EN_NOTICE =
            "This content was hidden by Tathabbut. You can reveal it again.";
    public static final String EN_REVEAL = "Reveal content";
    public static final String EN_REVEAL_ARIA = "Reveal content hidden by Tathabbut";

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

    private CoverTheme(int background, int text, int pillBorder, int pillBackground, int pillText,
                       String notice, String revealLabel, String revealAria, boolean rtl,
                       int ajrBackground, int ajrBorder, int ajrText, int ajrSource) {
        this.background = background;
        this.text = text;
        this.pillBorder = pillBorder;
        this.pillBackground = pillBackground;
        this.pillText = pillText;
        this.notice = notice;
        this.revealLabel = revealLabel;
        this.revealAria = revealAria;
        this.rtl = rtl;
        this.ajrBackground = ajrBackground;
        this.ajrBorder = ajrBorder;
        this.ajrText = ajrText;
        this.ajrSource = ajrSource;
    }

    /** Alpha-blends a tint over a base colour, the way the extension's rgba() background lands. */
    static int tint(int base, int colour, double alpha) {
        int r = (int) Math.round(((base >> 16) & 0xFF) * (1 - alpha) + ((colour >> 16) & 0xFF) * alpha);
        int g = (int) Math.round(((base >> 8) & 0xFF) * (1 - alpha) + ((colour >> 8) & 0xFF) * alpha);
        int b = (int) Math.round((base & 0xFF) * (1 - alpha) + (colour & 0xFF) * alpha);
        return 0xFF000000 | (r << 16) | (g << 8) | b;
    }

    public static CoverTheme of(boolean dark, boolean arabic) {
        return new CoverTheme(
                dark ? DARK_BACKGROUND : LIGHT_BACKGROUND,
                dark ? DARK_TEXT : LIGHT_TEXT,
                dark ? DARK_PILL_BORDER : LIGHT_PILL_BORDER,
                dark ? DARK_PILL_BACKGROUND : LIGHT_PILL_BACKGROUND,
                dark ? DARK_PILL_TEXT : LIGHT_PILL_TEXT,
                arabic ? AR_NOTICE : EN_NOTICE,
                arabic ? AR_REVEAL : EN_REVEAL,
                arabic ? AR_REVEAL_ARIA : EN_REVEAL_ARIA,
                arabic,
                dark ? DARK_AJR_BACKGROUND : tint(LIGHT_BACKGROUND, LIGHT_AJR_BORDER, AJR_TINT_ALPHA),
                dark ? DARK_AJR_BORDER : LIGHT_AJR_BORDER,
                dark ? DARK_AJR_TEXT : LIGHT_TEXT,
                dark ? DARK_AJR_SOURCE : LIGHT_TEXT);
    }
}
