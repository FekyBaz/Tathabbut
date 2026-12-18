plugins {
    id("com.android.application")
}

android {
    namespace = "com.tathabbut.android"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.tathabbut.android"
        minSdk = 24
        targetSdk = 34
        versionCode = 1
        versionName = "0.1.0"
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_11
        targetCompatibility = JavaVersion.VERSION_11
    }

    // No dependencies on purpose: no support library, no Compose, no network stack.
}

