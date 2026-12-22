plugins { id("com.android.application") }
android {
    namespace = "com.oanarinaldi.afterlight"
    compileSdk = 36
    defaultConfig {
        applicationId = "com.oanarinaldi.afterlight"
        minSdk = 29
        targetSdk = 36
        versionCode = 4
        versionName = "2.0.0"
    }
    sourceSets { getByName("debug") { assets.srcDir("../game/src/main/assets") } }
    assetPacks += setOf(":game")
    buildFeatures { buildConfig = true }
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
    signingConfigs {
        providers.environmentVariable("AFTERLIGHT_KEYSTORE").orNull?.let { path ->
            create("upload") {
                storeFile = file(path)
                storePassword = providers.environmentVariable("AFTERLIGHT_STORE_PASSWORD").get()
                keyAlias = providers.environmentVariable("AFTERLIGHT_KEY_ALIAS").getOrElse("upload")
                keyPassword = providers.environmentVariable("AFTERLIGHT_KEY_PASSWORD").get()
            }
        }
    }
    buildTypes {
        release {
            signingConfig = signingConfigs.findByName("upload")
            isMinifyEnabled = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
        }
    }
    androidResources { noCompress += listOf("bin", "hdr", "glb", "webp", "m4a", "wav") }
}
dependencies {
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.mockito:mockito-core:5.20.0")
    testImplementation("org.json:json:20250517")
    implementation("com.android.billingclient:billing:9.1.0")
    implementation("androidx.activity:activity:1.13.0")
    implementation("androidx.webkit:webkit:1.15.0")
}
