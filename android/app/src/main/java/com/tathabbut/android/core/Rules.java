package com.tathabbut.android.core;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.regex.Pattern;

/**
 * Compiled form of the rule tables generated from the browser extension.
 *
 * <p>The pattern sources are not rewritten for Android: they are the extension's own regular
 * expressions, compiled with the closest Java flags. The only deliberate difference is the
 * JavaScript {@code u} flag, which has no Java equivalent and needs none: {@code \p{...}} classes
 * are already Unicode-aware in Java, while {@code \b} and {@code \w} stay ASCII in both engines,
 * which is what the extension's rules assume.
 */
public final class Rules {

    public static final class Rule {
        public final int categoryIndex;
        public final String category;
        public final String ruleId;
        public final Pattern pattern;

        Rule(int categoryIndex, String category, String ruleId, Pattern pattern) {
            this.categoryIndex = categoryIndex;
            this.category = category;
            this.ruleId = ruleId;
            this.pattern = pattern;
        }
    }

    private static final List<String> FAILURES = new ArrayList<>();
    private static final List<List<Rule>> BY_CATEGORY = compile();

    private Rules() {
    }

    private static List<List<Rule>> compile() {
        List<List<Rule>> out = new ArrayList<>();
        for (int c = 0; c < RulesData.CATEGORIES.length; c++) {
            List<Rule> rules = new ArrayList<>();
            String[] sources = RulesData.PATTERN_SOURCE[c];
            String[] flags = RulesData.PATTERN_FLAGS[c];
            String[] ids = RulesData.RULE_IDS[c];
            for (int i = 0; i < sources.length; i++) {
                int javaFlags = toJavaFlags(flags[i]);
                String id = i < ids.length ? ids[i] : RulesData.CATEGORIES[c] + "." + (i + 1);
                try {
                    rules.add(new Rule(c, RulesData.CATEGORIES[c], id, Pattern.compile(sources[i], javaFlags)));
                } catch (RuntimeException unsupported) {
                    // A rule this device's regex engine cannot compile must not take the app down.
                    // It is recorded here, skipped, and surfaces in the service log and the dump.
                    FAILURES.add(id + ": " + unsupported.getMessage());
                }
            }
            out.add(Collections.unmodifiableList(rules));
        }
        return Collections.unmodifiableList(out);
    }

    private static int toJavaFlags(String jsFlags) {
        int flags = 0;
        if (jsFlags.indexOf('i') >= 0) {
            flags |= Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE;
        }
        if (jsFlags.indexOf('m') >= 0) {
            flags |= Pattern.MULTILINE;
        }
        if (jsFlags.indexOf('s') >= 0) {
            flags |= Pattern.DOTALL;
        }
        return flags;
    }

    public static List<List<Rule>> byCategory() {
        return BY_CATEGORY;
    }

    public static int categoryCount() {
        return BY_CATEGORY.size();
    }

    public static int totalRules() {
        int n = 0;
        for (List<Rule> rules : BY_CATEGORY) {
            n += rules.size();
        }
        return n;
    }

    /** Rule IDs this device's regex engine refused, with the reason. Empty on a healthy build. */
    public static List<String> compileFailures() {
        return Collections.unmodifiableList(FAILURES);
    }

    public static boolean isContextual(String ruleId) {
        for (String id : RulesData.CONTEXTUAL_RULE_IDS) {
            if (id.equals(ruleId)) {
                return true;
            }
        }
        return false;
    }
}
