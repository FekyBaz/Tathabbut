import com.tathabbut.android.core.AjrItems;
import com.tathabbut.android.core.AjrRotation;

import java.util.HashSet;
import java.util.Random;
import java.util.Set;

/** The Ajr rotation must not repeat the item it just showed, and must not lose any item. */
public final class AjrRotationTest {

    private static int failures = 0;

    public static void main(String[] args) {
        check("items are bundled", AjrItems.ITEMS.length >= 5);
        check("every item has text and a url", allItemsComplete());

        AjrRotation rotation = new AjrRotation(5, new Random(7));
        int previous = -1;
        Set<Integer> seen = new HashSet<>();
        boolean repeated = false;
        for (int i = 0; i < 50; i++) {
            int index = rotation.next();
            if (index < 0 || index >= 5) {
                failures++;
                System.err.println("FAIL index out of range: " + index);
                break;
            }
            if (index == previous) {
                repeated = true;
            }
            seen.add(index);
            previous = index;
        }
        check("never repeats the item just shown", !repeated);
        check("walks every item", seen.size() == 5);

        AjrRotation empty = new AjrRotation(0, new Random(1));
        check("empty pool yields nothing", empty.next() == -1);

        AjrRotation one = new AjrRotation(1, new Random(1));
        check("a single item still works", one.next() == 0 && one.next() == 0);

        if (failures > 0) {
            System.err.println("FAIL " + failures + " ajr rotation checks failed");
            System.exit(1);
        }
        System.out.println("ok   ajr rotation: " + AjrItems.ITEMS.length
                + " bundled items, no immediate repeat, every item used");
    }

    private static boolean allItemsComplete() {
        for (String[] item : AjrItems.ITEMS) {
            if (item.length != 2 || item[0].trim().isEmpty() || !item[1].startsWith("https://")) {
                return false;
            }
        }
        return true;
    }

    private static void check(String name, boolean condition) {
        if (!condition) {
            failures++;
            System.err.println("FAIL " + name);
        }
    }
}
