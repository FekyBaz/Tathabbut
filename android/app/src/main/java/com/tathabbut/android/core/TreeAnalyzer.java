package com.tathabbut.android.core;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * Turns a snapshot of on-screen accessibility nodes into the rectangles that should be covered.
 *
 * <p>Pure logic, no Android imports, so it can be tested against synthetic Facebook-shaped trees on
 * a desktop JVM. The Android side only collects {@link Node}s from the node tree and draws the
 * {@link Cover}s it gets back.
 */
public final class TreeAnalyzer {

    /** Bounds of the app window: nothing outside it is worth covering. */
    public static final class Window {
        public final int left;
        public final int top;
        public final int right;
        public final int bottom;

        public Window(int left, int top, int right, int bottom) {
            this.left = left;
            this.top = top;
            this.right = right;
            this.bottom = bottom;
        }
    }

    public static final class Node {
        /** Fields that only matter to the dump, never to the decision. */
        public static final class Meta {
            public final String viewId;
            public final boolean clickable;
            public final boolean scrollable;
            public final boolean focusable;

            public Meta(String viewId, boolean clickable, boolean scrollable, boolean focusable) {
                this.viewId = viewId;
                this.clickable = clickable;
                this.scrollable = scrollable;
                this.focusable = focusable;
            }
        }

        public final String text;
        public final String description;
        public final String className;
        public final int left;
        public final int top;
        public final int right;
        public final int bottom;
        public final int depth;
        public final boolean importantForAccessibility;
        public final Meta meta;

        public Node(String text, String description, String className, int left, int top, int right,
                    int bottom, int depth, boolean importantForAccessibility) {
            this(text, description, className, left, top, right, bottom, depth,
                    importantForAccessibility, null);
        }

        public Node(String text, String description, String className, int left, int top, int right,
                    int bottom, int depth, boolean importantForAccessibility, Meta meta) {
            this.text = text;
            this.description = description;
            this.className = className;
            this.left = left;
            this.top = top;
            this.right = right;
            this.bottom = bottom;
            this.depth = depth;
            this.importantForAccessibility = importantForAccessibility;
            this.meta = meta;
        }

        public String content() {
            if (text != null && !text.trim().isEmpty()) {
                return text;
            }
            return description != null ? description : "";
        }
    }

    public static final class Cover {
        /**
         * What a tap identifies. The text alone is not enough: the same words can be on screen twice,
         * and tapping one cover must not open the other.
         */
        public String revealKey() {
            return (text == null ? "" : text) + "@" + left + "," + top + "," + right + "," + bottom;
        }

        public final int left;
        public final int top;
        public final int right;
        public final int bottom;
        public final String ruleId;
        public final String reason;
        /** The text this cover hides; the key for revealing it. */
        public final String text;

        Cover(int left, int top, int right, int bottom, String ruleId, String reason, String text) {
            this.left = left;
            this.top = top;
            this.right = right;
            this.bottom = bottom;
            this.ruleId = ruleId;
            this.reason = reason;
            this.text = text;
        }

        public int width() {
            return right - left;
        }

        public int height() {
            return bottom - top;
        }
    }

    public static final class Result {
        public final List<Cover> covers;
        public final int nodesWithText;
        public final int hiddenNodes;
        public final int suppressedLarge;

        Result(List<Cover> covers, int nodesWithText, int hiddenNodes, int suppressedLarge) {
            this.covers = covers;
            this.nodesWithText = nodesWithText;
            this.hiddenNodes = hiddenNodes;
            this.suppressedLarge = suppressedLarge;
        }
    }

    private static final int MIN_NODE_WIDTH = 16;
    private static final int MIN_NODE_HEIGHT = 8;
    private static final int MAX_COVERS = 60;
    /** A node covering most of the screen is a layout container, not one comment. */
    private static final double MAX_COVER_SCREEN_FRACTION = 0.60;

    private TreeAnalyzer() {
    }

    public static Result analyze(List<Node> nodes, Decider decider, int screenWidth, int screenHeight) {
        return analyze(nodes, decider, screenWidth, screenHeight, null);
    }

    public static Result analyze(List<Node> nodes, Decider decider, int screenWidth, int screenHeight,
                                 Window window) {
        List<Cover> candidates = new ArrayList<>();
        int withText = 0;
        int hidden = 0;
        int suppressed = 0;
        long screenArea = Math.max(1L, (long) screenWidth * (long) screenHeight);
        Set<String> seen = new HashSet<>();
        for (Node node : nodes) {
            String content = node.content();
            if (content.trim().isEmpty()) {
                continue;
            }
            withText++;
            int left = Math.max(0, node.left);
            int top = Math.max(0, node.top);
            int right = Math.min(screenWidth, node.right);
            int bottom = Math.min(screenHeight, node.bottom);
            if (window != null) {
                left = Math.max(left, window.left);
                top = Math.max(top, window.top);
                right = Math.min(right, window.right);
                bottom = Math.min(bottom, window.bottom);
            }
            if (right - left < MIN_NODE_WIDTH || bottom - top < MIN_NODE_HEIGHT) {
                continue;
            }
            Classifier.Decision decision = decider.decide(content);
            if (decision.action != Classifier.Action.HIDE) {
                continue;
            }
            hidden++;
            long area = (long) (right - left) * (long) (bottom - top);
            if (area > screenArea * MAX_COVER_SCREEN_FRACTION) {
                suppressed++;
                continue;
            }
            // No width fitting on purpose. A node's bounds are the only reliable statement about
            // where its text is; guessing where the glyphs sit inside a full-width node put a cover
            // beside a right-aligned Latin comment instead of on it, leaving the words readable.
            // When the node is tight to its text - the normal case - the cover is tight as well.
            String key = left + ":" + top + ":" + right + ":" + bottom;
            if (!seen.add(key)) {
                continue;
            }
            candidates.add(new Cover(left, top, right, bottom, firstRuleId(decision),
                    decision.reason, content));
        }
        List<Cover> covers = dropContained(candidates);
        if (covers.size() > MAX_COVERS) {
            covers = new ArrayList<>(covers.subList(0, MAX_COVERS));
        }
        return new Result(Collections.unmodifiableList(covers), withText, hidden, suppressed);
    }

    /** True when the first strong character is Arabic or Hebrew. */
    private static boolean startsRightToLeft(String text) {
        for (int index = 0; index < text.length(); index++) {
            char c = text.charAt(index);
            if (Character.isLetter(c)) {
                Character.UnicodeBlock block = Character.UnicodeBlock.of(c);
                return block == Character.UnicodeBlock.ARABIC
                        || block == Character.UnicodeBlock.HEBREW
                        || block == Character.UnicodeBlock.ARABIC_PRESENTATION_FORMS_A
                        || block == Character.UnicodeBlock.ARABIC_PRESENTATION_FORMS_B;
            }
        }
        return false;
    }

    private static String firstRuleId(Classifier.Decision decision) {
        return decision.ruleIds.isEmpty() ? "" : decision.ruleIds.get(0);
    }

    /** A cover that fully contains another makes the inner one redundant. */
    private static List<Cover> dropContained(List<Cover> covers) {
        List<Cover> out = new ArrayList<>();
        for (Cover candidate : covers) {
            boolean contained = false;
            for (Cover other : covers) {
                if (other == candidate) {
                    continue;
                }
                if (contains(other, candidate) && !same(other, candidate)) {
                    contained = true;
                    break;
                }
            }
            if (!contained) {
                out.add(candidate);
            }
        }
        return out;
    }

    private static boolean contains(Cover outer, Cover inner) {
        return outer.left <= inner.left && outer.top <= inner.top
                && outer.right >= inner.right && outer.bottom >= inner.bottom;
    }

    private static boolean same(Cover a, Cover b) {
        return a.left == b.left && a.top == b.top && a.right == b.right && a.bottom == b.bottom;
    }
}
