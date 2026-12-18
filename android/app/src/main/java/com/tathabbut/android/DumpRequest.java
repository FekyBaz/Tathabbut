package com.tathabbut.android;

import java.io.File;

/**
 * One-shot handshake between the app screen and the running service: the screen arms it, the
 * service writes the next Facebook frame it sees to a file.
 */
public final class DumpRequest {

    public interface Listener {
        void onDumpReady(File file, int nodeCount, int textNodes, int covers);
    }

    private static volatile boolean armed;
    private static volatile File replayFile;
    private static volatile long armedAt;
    private static volatile Listener listener;

    private DumpRequest() {
    }

    public static void arm() {
        armed = true;
        armedAt = System.currentTimeMillis();
    }

    public static void disarm() {
        armed = false;
    }

    public static boolean isArmed() {
        if (armed && System.currentTimeMillis() - armedAt > 120_000L) {
            armed = false;
        }
        return armed;
    }

    /** Draw covers from a saved dump instead of the live tree: proves the overlay geometry alone. */
    public static void armReplay(File file) {
        replayFile = file;
    }

    public static File takeReplay() {
        File file = replayFile;
        replayFile = null;
        return file;
    }

    public static void setListener(Listener newListener) {
        listener = newListener;
    }

    static void complete(File file, int nodeCount, int textNodes, int covers) {
        armed = false;
        Listener current = listener;
        if (current != null) {
            current.onDumpReady(file, nodeCount, textNodes, covers);
        }
    }
}
