import com.tathabbut.android.core.Classifier;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;

/** Differential harness: the Java port must reproduce the TypeScript engine's decisions. */
public class DiffTest {
    public static void main(String[] args) throws Exception {
        List<String> lines = Files.readAllLines(Paths.get(args[0]), StandardCharsets.UTF_8);
        Classifier classifier = new Classifier();
        int total = 0, agree = 0;
        Map<String, Integer> mismatchByReason = new TreeMap<>();
        List<String> samples = new ArrayList<>();
        for (String line : lines) {
            if (line.isBlank()) continue;
            String[] f = line.split("\u0001", -1);
            String expAction = f[0], expReason = f[1], expCats = f[2], expIds = f[3];
            String text = new String(Base64.getDecoder().decode(f[4]), StandardCharsets.UTF_8);
            Classifier.Decision d = classifier.decide(text);
            total++;
            String gotIds = String.join(",", d.ruleIds);
            String gotCats = String.join(",", d.categories);
            if (d.action.name().equals(expAction) && d.reason.equals(expReason)
                    && gotIds.equals(expIds) && gotCats.equals(expCats)) {
                agree++;
            } else {
                String key = expAction + "/" + expReason + " -> " + d.action + "/" + d.reason;
                mismatchByReason.merge(key, 1, Integer::sum);
                if (samples.size() < 12) {
                    samples.add(String.format("  exp=%s/%s ids=[%s] got=%s/%s ids=[%s] text=%s",
                            expAction, expReason, expIds, d.action, d.reason, gotIds, abbrev(text)));
                }
            }
        }
        System.out.println("total=" + total + " agree=" + agree + " rate=" + (100.0 * agree / Math.max(1, total)));
        mismatchByReason.forEach((k, v) -> System.out.println("  " + v + "x " + k));
        samples.forEach(System.out::println);
    }

    private static String abbrev(String s) {
        String t = s.replaceAll("\\s+", " ");
        return t.length() > 70 ? t.substring(0, 70) + "..." : t;
    }
}
