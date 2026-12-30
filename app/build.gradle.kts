plugins {
    id("com.android.application")
}

android {
    namespace = "org.fourplay.android"
    compileSdk = 34

    defaultConfig {
        applicationId = "org.fourplay.android"
        minSdk = 26
        targetSdk = 34
        versionCode = 4
        versionName = "1.3.0"
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
            // Uses debug signing config by default for hassle-free open-source sideload builds
            // unless custom release keystore env vars are supplied in CI.
            signingConfig = signingConfigs.getByName("debug")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_11
        targetCompatibility = JavaVersion.VERSION_11
    }
}

dependencies {
    // Zero external runtime dependencies — pure Android framework + system WebView (<100 KB APK)
}
