import com.tathabbut.android.core.CoverTheme;

/** Checks the cover's colours and words against the extension's own values, both languages, both themes. */
public final class CoverThemeTest {

    private static int failures = 0;

    public static void main(String[] args) {
        CoverTheme light = CoverTheme.of(false, false);
        CoverTheme dark = CoverTheme.of(true, false);
        CoverTheme lightAr = CoverTheme.of(false, true);
        CoverTheme darkAr = CoverTheme.of(true, true);

        check("light background", light.background == 0xFFFFFFFF);
        check("light pill border", light.pillBorder == 0xFFD0D5DD);
        check("light pill background", light.pillBackground == 0xFFF8F9FA);
        check("light pill text", light.pillText == 0xFF344054);
        check("dark background", dark.background == 0xFF242526);
        check("dark pill border", dark.pillBorder == 0xFF3E4042);
        check("dark pill background", dark.pillBackground == 0xFF242526);
        check("dark pill text", dark.pillText == 0xFFE4E6EB);

        check("english notice", light.notice.equals(
                "This content was hidden by Tathabbut. You can reveal it again."));
        check("english label", light.revealLabel.equals("Reveal content"));
        check("arabic notice", lightAr.notice.equals(
                "تم إخفاء هذا المحتوى بواسطة تثبّت. يمكنك إظهار المحتوى مرة أخرى."));
        check("arabic label", lightAr.revealLabel.equals("إظهار المحتوى"));
        check("arabic reads right to left", lightAr.rtl && darkAr.rtl);
        check("english reads left to right", !light.rtl && !dark.rtl);

        check("light ajr background is the green tint over white", light.ajrBackground == 0xFFECF9F5);
        check("light ajr border", light.ajrBorder == 0xFF10B981);
        check("dark ajr background", dark.ajrBackground == 0xFF12231B);
        check("dark ajr border", dark.ajrBorder == 0xFF2EA06B);
        check("dark ajr text", dark.ajrText == 0xFFE6F4EC);
        check("dark ajr source", dark.ajrSource == 0xFF8FD1B0);
        check("ajr text follows the language", lightAr.ajrText == light.ajrText
                && darkAr.ajrText == dark.ajrText);

        check("language and theme are independent", lightAr.background == 0xFFFFFFFF
                && darkAr.background == 0xFF242526
                && lightAr.notice.equals(darkAr.notice));

        if (failures > 0) {
            System.err.println("FAIL " + failures + " cover theme checks failed");
            System.exit(1);
        }
        System.out.println("ok   cover theme: colours and words match the extension in both languages and themes");
    }

    private static void check(String name, boolean condition) {
        if (!condition) {
            failures++;
            System.err.println("FAIL " + name);
        }
    }
}
