package com.tathabbut.android.core;

/** What the tree analyzer needs from a classifier: one text in, one decision out. */
public interface Decider {
    Classifier.Decision decide(String text);
}
