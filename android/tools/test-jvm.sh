#!/usr/bin/env bash
# The two desktop-JVM checks: rule port fidelity and overlay geometry.
set -euo pipefail
JAVA_HOME="${JAVA_HOME:-$HOME/jdk}"
OUT="build/jvm-tests"
rm -rf "$OUT" && mkdir -p "$OUT"
"$JAVA_HOME/bin/javac" -encoding UTF-8 -d "$OUT" \
  app/src/main/java/com/tathabbut/android/core/*.java tools/DiffTest.java tools/TreeAnalyzerTest.java \
  tools/CoverThemeTest.java tools/AjrRotationTest.java
"$JAVA_HOME/bin/java" -Dfile.encoding=UTF-8 -cp "$OUT" DiffTest tools/corpus-expected.psv
"$JAVA_HOME/bin/java" -Dfile.encoding=UTF-8 -cp "$OUT" TreeAnalyzerTest
"$JAVA_HOME/bin/java" -Dfile.encoding=UTF-8 -cp "$OUT" CoverThemeTest
"$JAVA_HOME/bin/java" -Dfile.encoding=UTF-8 -cp "$OUT" AjrRotationTest
