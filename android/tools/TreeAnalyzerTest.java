import com.tathabbut.android.core.Classifier;
import com.tathabbut.android.core.TreeAnalyzer;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/** Synthetic Facebook-shaped trees, run on a desktop JVM. */
public class TreeAnalyzerTest {
    private static int failures = 0;

    public static void main(String[] args) {
        separateCommentNodes();
        aggregatedCardNode();
        cleanComments();
        noiseComment();
        offScreenNode();
        giantContainerGuard();
        descriptionOnlyNode();
        if (failures > 0) {
            System.out.println("FAILURES=" + failures);
            System.exit(1);
        }
        System.out.println("all tree tests passed");
    }

    private static void separateCommentNodes() {
        List<TreeAnalyzer.Node> nodes = new ArrayList<>(Arrays.asList(
                new TreeAnalyzer.Node("Mohamed Soliman", null, "android.view.View", 20, 100, 600, 140, 3, true),
                new TreeAnalyzer.Node("انت غبي جدا ومش فاهم حاجة", null, "android.view.View", 20, 150, 700, 200, 3, true),
                new TreeAnalyzer.Node("ربنا يكرمك يا هندسة", null, "android.view.View", 20, 220, 700, 260, 3, true)));
        TreeAnalyzer.Result r = TreeAnalyzer.analyze(nodes, new Classifier(), 1080, 2000);
        check("separate: exactly one cover", r.covers.size() == 1);
        check("separate: cover on the bad comment", r.covers.get(0).top == 150 && r.covers.get(0).bottom == 200);
    }

    private static void aggregatedCardNode() {
        List<TreeAnalyzer.Node> nodes = new ArrayList<>(Arrays.asList(
                new TreeAnalyzer.Node("Ahmed Ali · 2 h · انت غبي جدا ومش فاهم حاجة · Like · Reply", null,
                        "android.view.View", 0, 100, 1080, 400, 4, true)));
        TreeAnalyzer.Result r = TreeAnalyzer.analyze(nodes, new Classifier(), 1080, 2000);
        check("aggregate: one cover", r.covers.size() == 1);
        check("aggregate: cover is the card", r.covers.get(0).top == 100 && r.covers.get(0).bottom == 400);
    }

    private static void cleanComments() {
        List<TreeAnalyzer.Node> nodes = new ArrayList<>(Arrays.asList(
                new TreeAnalyzer.Node("ربنا يكرمك", null, "android.view.View", 20, 100, 700, 140, 3, true),
                new TreeAnalyzer.Node("تسلم يا صاحبي", null, "android.view.View", 20, 150, 700, 190, 3, true)));
        TreeAnalyzer.Result r = TreeAnalyzer.analyze(nodes, new Classifier(), 1080, 2000);
        check("clean: no covers", r.covers.isEmpty());
    }

    private static void noiseComment() {
        List<TreeAnalyzer.Node> nodes = new ArrayList<>(Arrays.asList(
                new TreeAnalyzer.Node("ههههههههههههههههههههههه", null, "android.view.View", 20, 100, 700, 140, 3, true)));
        TreeAnalyzer.Result r = TreeAnalyzer.analyze(nodes, new Classifier(), 1080, 2000);
        check("noise: covered", r.covers.size() == 1);
    }

    private static void offScreenNode() {
        List<TreeAnalyzer.Node> nodes = new ArrayList<>(Arrays.asList(
                new TreeAnalyzer.Node("انت غبي جدا ومش فاهم حاجة", null, "android.view.View", 20, 2400, 700, 2500, 3, true)));
        TreeAnalyzer.Result r = TreeAnalyzer.analyze(nodes, new Classifier(), 1080, 2000);
        check("offscreen: no covers", r.covers.isEmpty());
    }

    private static void giantContainerGuard() {
        List<TreeAnalyzer.Node> nodes = new ArrayList<>(Arrays.asList(
                new TreeAnalyzer.Node("انت غبي جدا ومش فاهم حاجة", null, "android.view.View", 0, 0, 1080, 2000, 2, true)));
        TreeAnalyzer.Result r = TreeAnalyzer.analyze(nodes, new Classifier(), 1080, 2000);
        check("giant: suppressed", r.covers.isEmpty() && r.suppressedLarge == 1);
    }

    private static void descriptionOnlyNode() {
        List<TreeAnalyzer.Node> nodes = new ArrayList<>(Arrays.asList(
                new TreeAnalyzer.Node(null, "انت غبي جدا ومش فاهم حاجة", "android.view.View", 20, 100, 700, 140, 3, true)));
        TreeAnalyzer.Result r = TreeAnalyzer.analyze(nodes, new Classifier(), 1080, 2000);
        check("description: covered", r.covers.size() == 1);
    }

    private static void check(String name, boolean ok) {
        System.out.println((ok ? "ok   " : "FAIL ") + name);
        if (!ok) {
            failures++;
        }
    }
}
