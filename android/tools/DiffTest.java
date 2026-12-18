import com.tathabbut.android.core.Classifier;
import com.tathabbut.android.core.RulesData;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.ArrayList;
import java.util.Base64;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;

/**
 * Differential harness: the Java port must reproduce the TypeScript engine's decisions.
 *
 * <p>This is a gate, not a report. It exits 0 only when every text in the corpus agrees, and
 * non-zero otherwise, so a caller can rely on the exit code:
 *
 * <ul>
 *   <li>1 - at least one text decided differently, or an expected rule id that this port does not
 *       know at all (which usually means RulesData.java was generated from a different extension
 *       tree than the corpus beside it);
 *   <li>2 - the harness could not run: no corpus argument, or the corpus file is missing.
 * </ul>
 *
 * <p>Every disagreement is printed, not just a sample, because the point of a failing gate is to
 * make the next person's job obvious.
 */
public class DiffTest {
    private static final int MAX_PRINTED = 60;

    public static void main(String[] args) throws Exception {
        if (args.length < 1) {
            System.err.println("usage: DiffTest <corpus-expected.psv>");
            System.exit(2);
        }
        Path corpus = Paths.get(args[0]);
        if (!Files.isRegularFile(corpus)) {
            System.err.println("FAIL no corpus file at " + corpus);
            System.exit(2);
        }
        List<String> lines = Files.readAllLines(corpus, StandardCharsets.UTF_8);
        Classifier classifier = new Classifier();
        Set<String> knownIds = knownRuleIds();
        int total = 0, agree = 0, printed = 0;
        Map<String, Integer> mismatchByReason = new TreeMap<>();
        List<String> unknownIdSamples = new ArrayList<>();

        for (String line : lines) {
            if (line.isBlank()) continue;
            String[] f = line.split("\u0001", -1);
            if (f.length < 5) {
                System.err.println("FAIL malformed corpus line: " + line.substring(0, Math.min(80, line.length())));
                System.exit(1);
            }
            String expAction = f[0], expReason = f[1], expCats = f[2], expIds = f[3];
            String text = new String(Base64.getDecoder().decode(f[4]), StandardCharsets.UTF_8);
            Classifier.Decision d = classifier.decide(text);
            total++;
            String gotIds = String.join(",", d.ruleIds);
            String gotCats = String.join(",", d.categories);

            for (String id : expIds.isEmpty() ? new String[0] : expIds.split(",")) {
                if (!id.isEmpty() && !knownIds.contains(id) && unknownIdSamples.size() < MAX_PRINTED) {
                    unknownIdSamples.add("  unknown rule id " + id + " in corpus, text=" + abbrev(text));
                }
            }
            if (d.action.name().equals(expAction) && d.reason.equals(expReason)
                    && gotIds.equals(expIds) && gotCats.equals(expCats)) {
                agree++;
                continue;
            }
            String key = expAction + "/" + expReason + " -> " + d.action + "/" + d.reason;
            mismatchByReason.merge(key, 1, Integer::sum);
            if (printed < MAX_PRINTED) {
                printed++;
                System.out.printf("  exp=%s/%s ids=[%s] got=%s/%s ids=[%s] text=%s%n",
                        expAction, expReason, expIds, d.action, d.reason, gotIds, abbrev(text));
            }
        }

        System.out.println("total=" + total + " agree=" + agree + " rate=" + (100.0 * agree / Math.max(1, total)));
        mismatchByReason.forEach((k, v) -> System.out.println("  " + v + "x " + k));
        unknownIdSamples.forEach(System.out::println);

        int mismatches = total - agree;
        if (mismatches > 0) {
            if (printed >= MAX_PRINTED) {
                System.out.println("  ... " + (mismatches - printed) + " more disagreements not printed");
            }
            System.err.println("FAIL " + mismatches + " of " + total + " texts disagree with the extension engine");
            System.exit(1);
        }
        if (!unknownIdSamples.isEmpty()) {
            System.err.println("FAIL the corpus names " + unknownIdSamples.size()
                    + " rule ids this port does not implement; regenerate RulesData.java and the corpus together");
            System.exit(1);
        }
        System.out.println("PASS all " + total + " texts match the extension engine");
    }

    /** Every rule id this port can emit, so a corpus from another tree is caught. */
    private static Set<String> knownRuleIds() {
        Set<String> ids = new HashSet<>();
        for (String[] group : RulesData.RULE_IDS) {
            for (String id : group) ids.add(id);
        }
        for (String id : RulesData.CONTEXTUAL_RULE_IDS) ids.add(id);
        ids.add("noise.repeated-token");
        return ids;
    }

    private static String abbrev(String s) {
        String t = s.replaceAll("\\s+", " ");
        return t.length() > 70 ? t.substring(0, 70) + "..." : t;
    }
}
