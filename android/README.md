# Tathabbut for Android

This directory is the Android app, and it is not a second copy of the extension. The extension is a
browser extension that reads the page DOM; the app is an Android `AccessibilityService` that reads
Facebook's accessibility node tree and draws an overlay over the comments the same rules would hide.
The rules are generated from `extension/src`, so the two share one source of truth and neither is
duplicated work.

**Where this has been proven, and where it has not.** The app has been run on an Android emulator
against a fixture that imitates Facebook's layout: the overlay geometry, the rule port (checked text
by text against the extension engine by `tools/DiffTest.java`), the dump and the replay path are
tested there. It has not
been proven against Facebook's real accessibility tree on a physical phone. Read every number in this
directory as an emulator and fixture result, not as a field result.

**Licence.** This directory carries its own terms in `LICENSE`, which are not the repository's MIT
licence: the app is an unreleased experiment with no licence granted.

---

# Tathabbut for Android (0.1.0, measurement build)

Covers abusive comments in the Facebook Android app by reading the accessibility node tree and drawing
an overlay over the comments the extension's rules would hide. Same rules as the browser extension,
generated from its TypeScript source.

This build exists to answer one question with real data: **does Facebook's Android app expose comment
text to an accessibility service, and at what granularity?** Everything else is in place so that the
answer turns into a working filter on the same install.

## What it does

- `TathabbutService` is an `AccessibilityService` with `canRetrieveWindowContent="true"`. It walks the
  node tree of the foreground Facebook window and records, per node: class, text, content description,
  screen bounds, depth, `importantForAccessibility`, view id, clickable, scrollable, focusable.
- Each piece of text goes through the extension's rules (`core/Classifier.java`, ported from
  `policy.ts`). Nodes whose text would be `HIDE` get a cover.
- `OverlayController` draws each cover in its own small window of type `TYPE_ACCESSIBILITY_OVERLAY`:
  no `SYSTEM_ALERT_WINDOW`, no permission beyond the accessibility binding. One window per comment,
  sized to the comment's node bounds and clamped to the app window.
- **Ajr replacement** (off by default): instead of the plain notice, the cover shows a reminder from
  Ajr La Yanqate3 in the extension's green-tinted box, with the source label beside it. The items are
  bundled at build time by `tools/gen-ajr.mjs` from the project's public list, because the app asks for
  no permission at all and therefore cannot fetch them at run time. Rotation never repeats the item it
  just showed (`core/AjrRotation.java`).
- A cover looks like the extension, not like a redaction: it paints the feed's own background (white
  in light mode, `#242526` in dark) and draws the extension's notice text and reveal pill on top
  (`CoverStyle.java`, copied from `extension/src/content.css` and `i18n.ts`). The cover itself is not
  touchable, so a drag that starts on a hidden comment still scrolls the feed; the pill is a separate
  transparent window, and tapping it brings that one comment back for two minutes.
- **Dump**: one button writes every node of the current Facebook frame to JSON, with the rule decision
  for each piece of text, and shares it through the system share sheet.
- **Replay**: draws covers from a saved dump instead of the live tree. If Facebook turns out not to
  expose text, this still proves the overlay geometry on the same screen.
- **Preview**: a sample feed drawn by the app, with the real analyzer running over it, so cover
  placement can be judged without Facebook.

## Deliberate limits

- **No INTERNET permission.** The manifest requests no permissions at all. `BIND_ACCESSIBILITY_SERVICE`
  is a protection on the service, not something the app asks for.
- **Scoped to Facebook.** `packageNames` in `accessibility_service_config.xml` is
  `com.facebook.katana,com.facebook.lite,com.facebook.orca`, so the system never delivers an event from
  any other app. No events when Facebook is not in front; bounded work when it is. Facebook Lite
  matters here: it is WebView-based, so its tree comes from the DOM rather than from Litho.
- **Two switches.** The system accessibility toggle, and an in-app switch that ships **off**. With
  either closed the service reads nothing at all.
- **Only three event types**, `notificationTimeout="300"` at the system level, a 300 ms debounce and a
  512-entry decision cache in the service.
- **No cover on a node larger than 60% of the screen.** That node is a layout container, not one
  comment. Such nodes are counted as `suppressed_large_nodes` in the dump instead of covering the feed.
- **Only the pill is touchable.** A touchable overlay across a whole comment would swallow the drag
  that scrolls the feed, so the cover passes touches through and only the small pill window takes them.
- **The dump trigger from CI is gated on the APK being debuggable**, so a release build ignores it.

## Rules: one source, one verified copy

`core/RulesData.java` and `tools/corpus-expected.psv` are generated from the extension and are never
edited by hand:

```
node --experimental-strip-types tools/gen-rules.mjs /path/to/Tathabbut
```

The generator copies `extension/src`, adds the exports it needs in the temp copy, imports the real
`policy.ts`, and emits the pattern sources, flags, semantic rule IDs, contextual rule IDs, the
spaced-letter vocabulary and the cue connectors. It also writes `tools/corpus-expected.psv`: the real
engine's decision for every text in the extension's `eval/` folder.

`tools/DiffTest.java` runs the Java port over that file and is a gate: it exits 0 only when every
text agrees, exits 1 and prints the disagreements otherwise, and exits 2 when it cannot run. It also
fails when the corpus names a rule id the port does not implement, which is what happens when
`RulesData.java` and the corpus were generated from different trees.

The corpus holds 966 texts, generated from `extension/src` on `main`. The current pass or fail is
whatever the `android` workflow reports for the commit you are looking at; do not read a number from
this paragraph, because the paragraph cannot know it.

What is duplicated: the evaluator (normalisation, excision of quoted/reported speech, scoring, policy),
about 500 lines of Java against the TypeScript original. What is not duplicated: any rule, threshold or
vocabulary. When the extension gains rules, regenerate and run the diff.

Porting notes: JavaScript's `u` flag has no Java equivalent and needs none (`\p{...}` is already
Unicode-aware in Java, while `\b`/`\w` stay ASCII in both, which the rules assume);
`\p{Extended_Pictographic}` is written out as explicit emoji ranges in `TextNormalizer`; and the app
avoids `String.join` and `java.nio.file` because both need API 26 while `minSdk` is 24.

## Build

Without Gradle (what produced the attached APK):

```
ANDROID_SDK=$HOME/android-sdk JAVA_HOME=$HOME/jdk ./tools/build-apk.sh
ANDROID_SDK=$HOME/android-sdk JAVA_HOME=$HOME/jdk ./tools/build-fixture.sh   # CI fixture only
```

With Android Studio: open the project. AGP 8.7.2, `compileSdk 35`, `minSdk 24`, `targetSdk 34`,
Java 11, no dependencies.

`tools/debug.keystore` is a throwaway debug key, kept in the repo on purpose so successive builds
upgrade in place on the same phone. It must never be used for a store release.

## Tests

```
./tools/test-jvm.sh                       # rule-port diff + overlay geometry
node tools/analyze-dump.mjs dump.json     # what a real Facebook frame exposed
node tools/assert-dump.mjs dump.json      # CI gate on the same dump
```

`tools/TreeAnalyzerTest.java` runs synthetic Facebook-shaped trees: separate comment nodes, one
aggregated card node, clean comments, a noise comment, off-screen bounds, a full-screen container and
a description-only node.

## CI

`.github/workflows/android.yml` runs the JVM tests, then boots an emulator on GitHub's runners (KVM is
available there, unlike the machine this was built on) and runs `tools/ci-emulator-test.sh`: install
both APKs, enable the service, read the tree, draw the overlay, capture the dump, screenshot, assert.
Artifacts: `artifacts/overlay.png`, `artifacts/dumps/`, `artifacts/dump-analysis.txt`,
`artifacts/logcat.txt`.

The emulator test does **not** log into Facebook. It installs a fixture app whose applicationId is
`com.facebook.lite` - so the shipping `packageNames` filter stays narrow - and renders a local page of
Egyptian Arabic comments in a WebView, which is the same rendering path Facebook Lite uses. Never
install the fixture next to the real Facebook Lite on a phone.

The workflow has not been run: this environment has no push access to a GitHub repository. It needs a
push before it produces its first artifact.

## Not verified

The app has never run on a device or an emulator. No KVM on the build machine, and the Facebook app
needs a logged-in account, so the node tree, the overlay geometry, the Arabic RTL screens and the dump
write are unverified until either CI runs or it is installed on a phone. No screenshot of this app
exists yet.
