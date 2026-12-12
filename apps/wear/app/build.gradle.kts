plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
    id("org.jetbrains.kotlin.plugin.serialization")
}

android {
    namespace = "app.cadence.wear"
    compileSdk = 35

    defaultConfig {
        applicationId = "app.cadence.wear"
        minSdk = 30
        targetSdk = 34
        versionCode = 1
        versionName = "0.1.0"
        val emulator = providers.gradleProperty("cadenceFirebaseEmulators").orNull == "true"
        val projectId = if (emulator) "demo-cadence" else providers.gradleProperty("cadenceFirebaseProjectId").orNull.orEmpty()
        val appId = if (emulator) "1:1234567890:android:cadence" else providers.gradleProperty("cadenceFirebaseAppId").orNull.orEmpty()
        val apiKey = if (emulator) "demo-cadence-key" else providers.gradleProperty("cadenceFirebaseApiKey").orNull.orEmpty()
        buildConfigField("String", "FIREBASE_PROJECT_ID", "\"$projectId\"")
        buildConfigField("String", "FIREBASE_APP_ID", "\"$appId\"")
        buildConfigField("String", "FIREBASE_API_KEY", "\"$apiKey\"")
        buildConfigField("boolean", "FIREBASE_EMULATORS", emulator.toString())
        manifestPlaceholders["firebaseCleartext"] = emulator.toString()
    }

    buildTypes {
        release {
            isMinifyEnabled = false
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    buildFeatures {
        compose = true
        buildConfig = true
    }

    sourceSets["test"].resources.srcDir(rootProject.file("../../packages/shared/fixtures"))
}

kotlin {
    compilerOptions {
        jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17)
    }
}

dependencies {
    implementation(platform("androidx.compose:compose-bom:2025.06.00"))
    implementation("androidx.compose.ui:ui")
    implementation("androidx.wear.compose:compose-material:1.5.0")
    implementation("androidx.wear.compose:compose-foundation:1.5.0")
    implementation("androidx.activity:activity-compose:1.10.1")
    implementation("org.jetbrains.kotlinx:kotlinx-serialization-json:1.9.0")
    implementation(platform("com.google.firebase:firebase-bom:34.7.0"))
    implementation("com.google.firebase:firebase-auth")
    implementation("com.google.firebase:firebase-firestore")
    testImplementation("junit:junit:4.13.2")
}
