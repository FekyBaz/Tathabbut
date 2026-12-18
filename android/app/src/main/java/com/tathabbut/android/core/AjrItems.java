package com.tathabbut.android.core;

/**
 * Reminders shown in place of a hidden comment, generated from
 * https://ajr-layanqate3.vercel.app/api/public/submissions?limit=50&sort=random
 * on 2026-12-16 by tools/gen-ajr.mjs. Do not edit by hand.
 *
 * <p>Bundled on purpose: the app asks for no permission at all, so it cannot fetch these at run
 * time. Rotate locally with {@link AjrRotation}.
 *
 * <p>Only items of 60 characters or fewer are kept, shortest first: the box has to fit
 * inside one comment row, and a reminder cut off mid-sentence is worse than none.
 */
public final class AjrItems {

    public static final String GENERATED_AT = "2026-12-16";
    public static final String SOURCE = "https://ajr-layanqate3.vercel.app/api/public/submissions?limit=50&sort=random";
    public static final String FALLBACK_URL = "https://ajr-layanqate3.vercel.app";
    public static final String LABEL_AR = "أجر لا ينقطع";
    public static final String LABEL_EN = "Ajr Layanqate3";

    /** {text, url} pairs. */
    public static final String[][] ITEMS = {
            {"سبحان الله", "https://ajr-layanqate3.vercel.app/community.html?type=dhikr"},
            {"وقال ربكم ادعوني استجب لكم", "https://ajr-layanqate3.vercel.app/community.html?type=ayah"},
            {"لا تحزن ان الله معنا\nالتوبة (٤٠)", "https://ajr-layanqate3.vercel.app/community.html?type=ayah"},
            {"سبحان الله وبحمده سبحان الله العظيم", "https://ajr-layanqate3.vercel.app/community.html?type=dhikr"},
            {"اللهم انك عفو كريم تحب العفو فاعفو عنا", "https://ajr-layanqate3.vercel.app/community.html?type=dua"},
            {"ربنا لا تزغ قلوبنا بعد إذ هديتنا وهب لنا من لدنك رحمة", "https://ajr-layanqate3.vercel.app/community.html?type=ayah"},
            {"سبحان الله وبحمده، سبحان الله العظيم", "https://ajr-layanqate3.vercel.app"},
            {"لا إله إلا الله وحده لا شريك له، له الملك وله الحمد وهو على كل شيء قدير", "https://ajr-layanqate3.vercel.app"},
            {"اللهم صلِّ وسلم على نبينا محمد", "https://ajr-layanqate3.vercel.app"},
            {"أستغفر الله العظيم وأتوب إليه", "https://ajr-layanqate3.vercel.app"},
            {"ربنا آتنا في الدنيا حسنة وفي الآخرة حسنة وقنا عذاب النار", "https://ajr-layanqate3.vercel.app"},
    };

    private AjrItems() {
    }
}
