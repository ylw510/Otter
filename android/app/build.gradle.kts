plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}

android {
    namespace = "io.github.ylw510.otter"
    compileSdk = 35
    defaultConfig {
        applicationId = "io.github.ylw510.otter"
        minSdk = 26
        targetSdk = 35
        versionCode = 5
        versionName = "0.3.1"
    }
    sourceSets["main"].assets.srcDir("../../shared/prompts")
    sourceSets["main"].assets.srcDir(layout.buildDirectory.dir("generated/learning"))
    buildFeatures { compose = true }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    testOptions.unitTests.isIncludeAndroidResources = true
}

kotlin { jvmToolchain(17) }

dependencies {
    implementation(platform("androidx.compose:compose-bom:2025.04.01"))
    implementation("androidx.compose.material:material-icons-core")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.activity:activity-compose:1.10.1")
    implementation("androidx.lifecycle:lifecycle-viewmodel-ktx:2.8.7")
    testImplementation("androidx.compose.ui:ui-test-junit4")
    debugImplementation("androidx.compose.ui:ui-test-manifest")
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.robolectric:robolectric:4.14.1")
}

val buildLearning by tasks.registering(Exec::class) {
    workingDir("../../extension")
    commandLine(if (System.getProperty("os.name").startsWith("Windows")) "npm.cmd" else "npm", "run", "build:mobile")
    inputs.files(fileTree("../../extension") {
        include("src/**", "mobile/**", "scripts/**", "public/**", "icons/**", "*.json", "vite.mobile.ts")
        exclude("public/phonetics/**")
    }, fileTree("../../shared/prompts"))
    outputs.dir(layout.buildDirectory.dir("generated/learning"))
}
tasks.named("preBuild") { dependsOn(buildLearning) }
