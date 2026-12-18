package com.tathabbut.android.core;

import java.util.List;

/** Small helpers that avoid API-level surprises: String.join needs API 26 and this app supports 24. */
public final class Texts {

    private Texts() {
    }

    public static String join(String separator, List<String> parts) {
        StringBuilder builder = new StringBuilder();
        for (int i = 0; i < parts.size(); i++) {
            if (i > 0) {
                builder.append(separator);
            }
            builder.append(parts.get(i));
        }
        return builder.toString();
    }

    public static String join(String separator, String[] parts) {
        StringBuilder builder = new StringBuilder();
        for (int i = 0; i < parts.length; i++) {
            if (i > 0) {
                builder.append(separator);
            }
            builder.append(parts[i]);
        }
        return builder.toString();
    }
}
