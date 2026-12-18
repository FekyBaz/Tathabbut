package com.tathabbut.android.core;

import java.util.Random;

/**
 * Walks the bundled Ajr items in a shuffled order and never hands out the same one twice in a row,
 * which is what the extension's nextAjrItem does.
 */
public final class AjrRotation {

    private final int count;
    private final Random random;
    private int[] queue;
    private int cursor;
    private int last = -1;

    public AjrRotation(int count, Random random) {
        this.count = Math.max(0, count);
        this.random = random;
        refill();
    }

    /** The next item's index, or -1 when nothing is bundled. */
    public int next() {
        if (count == 0) {
            return -1;
        }
        if (cursor >= queue.length) {
            refill();
        }
        int index = queue[cursor++];
        last = index;
        return index;
    }

    private void refill() {
        queue = new int[count];
        for (int i = 0; i < count; i++) {
            queue[i] = i;
        }
        for (int i = count - 1; i > 0; i--) {
            int j = random.nextInt(i + 1);
            int swap = queue[i];
            queue[i] = queue[j];
            queue[j] = swap;
        }
        cursor = 0;
        if (count > 1 && queue[0] == last) {
            queue[0] = queue[1];
            queue[1] = last;
        }
    }
}
