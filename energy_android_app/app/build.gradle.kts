plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("com.google.dagger.hilt.android")
    id("com.google.devtools.ksp")
    id("org.jetbrains.kotlin.plugin.serialization")
    // Keeping kapt for compatibility if any legacy annotation processor is added later
    id("kotlin-kapt")
    id("org.jetbrains.kotlin.plugin.compose")
}

android {
    namespace = "com.energyapp"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.energyapp"
        minSdk = 24
        targetSdk = 35
        versionCode = 3
        versionName = "4.0.0"  // Updated from "1.0" to match request

        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
        vectorDrawables {
            useSupportLibrary = true
        }

        // Centralized Supabase & M-Pesa Gateway config (overrideable via gradle/env properties)
        val supabaseBaseUrl = (project.findProperty("ENERGY_SUPABASE_URL") as? String)
            ?: "https://modpjabqnuhdlykmqmwk.supabase.co"
        val supabaseAnonKey = (project.findProperty("ENERGY_SUPABASE_ANON_KEY") as? String)
            ?: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1vZHBqYWJxbnVoZGx5a21xbXdrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTIxMTM1MTEsImV4cCI6MjEwNzY4OTUxMX0.1Cj8MxkmJKSLqeR9qot6K4w68goZkzv-25rGn8_0F28"
        val c2bBaseUrl = (project.findProperty("ENERGY_C2B_SUPABASE_URL") as? String)
            ?: "https://pxcdaivlvltmdifxietb.supabase.co/rest/v1/"
        val c2bAnonKey = (project.findProperty("ENERGY_C2B_SUPABASE_ANON_KEY") as? String)
            ?: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InB4Y2RhaXZsdmx0bWRpZnhpZXRiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjU3NDI3NDIsImV4cCI6MjA4MTMxODc0Mn0.s6nv24s6M83gAcW_nSKCBfcXcqJ_7owwqdObPDT7Ky0"
        val webhookBaseUrl = (project.findProperty("ENERGY_WEBHOOK_SUPABASE_URL") as? String)
            ?: "https://zaaaeoxfjhwsqeowbdrx.supabase.co/rest/v1/"
        val webhookAnonKey = (project.findProperty("ENERGY_WEBHOOK_SUPABASE_ANON_KEY") as? String)
            ?: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InphYWFlb3hmamh3c3Flb3diZHJ4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjU2MTQ5MDMsImV4cCI6MjA4MTE5MDkwM30.iGrWzFOM2x7zfJzsf3SMlxV-ucIyH1EgfNMizHp35Hc"

        buildConfigField("String", "SUPABASE_URL", "\"$supabaseBaseUrl\"")
        buildConfigField("String", "SUPABASE_ANON_KEY", "\"$supabaseAnonKey\"")
        buildConfigField("String", "C2B_SUPABASE_URL", "\"$c2bBaseUrl\"")
        buildConfigField("String", "C2B_SUPABASE_ANON_KEY", "\"$c2bAnonKey\"")
        buildConfigField("String", "MPESA_WEBHOOK_URL", "\"$webhookBaseUrl\"")
        buildConfigField("String", "MPESA_WEBHOOK_ANON_KEY", "\"$webhookAnonKey\"")
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }

    flavorDimensions += "appType"
    productFlavors {
        create("client") {
            dimension = "appType"
            buildConfigField("boolean", "IS_CLIENT_APP", "true")
            applicationIdSuffix = ".client"
            manifestPlaceholders["appName"] = "Alpha Energy"
        }
        create("admin") {
            dimension = "appType"
            buildConfigField("boolean", "IS_CLIENT_APP", "false")
            applicationIdSuffix = ".admin"
            manifestPlaceholders["appName"] = "Alpha Admin"
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_21
        targetCompatibility = JavaVersion.VERSION_21
    }

    buildFeatures {
        compose = true
        buildConfig = true
    }

    packaging {
        resources {
            excludes += "/META-INF/{AL2.0,LGPL2.1}"
            excludes += "/META-INF/DEPENDENCIES"
            excludes += "/META-INF/NOTICE"
            excludes += "/META-INF/LICENSE"
            excludes += "/META-INF/LICENSE.txt"
            excludes += "/META-INF/NOTICE.txt"
        }
    }
}

dependencies {
    // ==================== CORE ANDROID ====================
    implementation("androidx.core:core-ktx:1.12.0")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.6.2")
    implementation("androidx.activity:activity-compose:1.8.2")
    implementation("androidx.appcompat:appcompat:1.6.1")
    implementation("com.google.android.material:material:1.9.0")

    // ==================== COMPOSE BOM & LIBRARIES ====================
    implementation(platform("androidx.compose:compose-bom:2024.11.00"))
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.ui:ui-graphics")
    implementation("androidx.compose.ui:ui-tooling-preview")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.material:material-icons-extended")

    // Navigation Compose
    implementation("androidx.navigation:navigation-compose:2.7.6")

    // Lifecycle + ViewModel Compose
    implementation("androidx.lifecycle:lifecycle-viewmodel-compose:2.7.0")
    implementation("androidx.lifecycle:lifecycle-runtime-compose:2.7.0")

    // ==================== HILT DEPENDENCY INJECTION ====================
    implementation("com.google.dagger:hilt-android:2.52")
    ksp("com.google.dagger:hilt-compiler:2.52")
    implementation("androidx.hilt:hilt-navigation-compose:1.1.0")

    // ==================== NETWORKING ====================
    implementation("com.squareup.retrofit2:retrofit:2.11.0")
    implementation("com.squareup.retrofit2:converter-gson:2.11.0")
    implementation("com.squareup.okhttp3:okhttp:4.12.0")
    implementation("com.squareup.okhttp3:logging-interceptor:4.12.0")

    // ==================== JSON & SERIALIZATION ====================
    implementation("com.google.code.gson:gson:2.10.1")
    implementation("org.jetbrains.kotlinx:kotlinx-serialization-json:1.6.2")

    // ==================== COROUTINES ====================
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-core:1.7.3")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.7.3")

    // ==================== DATA STORAGE ====================
    implementation("androidx.datastore:datastore-preferences:1.0.0")
    implementation("androidx.security:security-crypto:1.1.0-alpha06")

    // ==================== ROOM DATABASE ====================
    val roomVersion = "2.6.1"
    implementation("androidx.room:room-runtime:$roomVersion")
    implementation("androidx.room:room-ktx:$roomVersion")
    ksp("androidx.room:room-compiler:$roomVersion")

    // ==================== IMAGE LOADING ====================
    implementation("io.coil-kt:coil-compose:2.7.0")

    // ==================== CHARTS (Vico) ====================
    implementation("com.patrykandpatrick.vico:compose-m3:2.0.0-alpha.28")

    // ==================== SECURITY ====================
    implementation("org.mindrot:jbcrypt:0.4")

    // ==================== LOGGING ====================
    implementation("com.jakewharton.timber:timber:5.0.1")

    // ==================== FIREBASE CLOUD MESSAGING ====================
    implementation(platform("com.google.firebase:firebase-bom:33.7.0"))
    implementation("com.google.firebase:firebase-messaging-ktx")
    implementation("com.google.firebase:firebase-common-ktx")

    // ==================== TESTING ====================
    testImplementation("junit:junit:4.13.2")
    androidTestImplementation("androidx.test.ext:junit:1.1.5")
    androidTestImplementation("androidx.test.espresso:espresso-core:3.5.1")
    androidTestImplementation(platform("androidx.compose:compose-bom:2024.11.00"))
    androidTestImplementation("androidx.compose.ui:ui-test-junit4")

    debugImplementation("androidx.compose.ui:ui-tooling")
    debugImplementation("androidx.compose.ui:ui-test-manifest")
}

// ==================== KSP & KAPT CONFIGURATION ====================
ksp {
    arg("room.schemaLocation", "$projectDir/schemas")
}

kapt {
    correctErrorTypes = true
}

// Ensure consistent JVM target across Kotlin compile tasks (Kotlin 2.0 DSL)
kotlin {
    compilerOptions {
        jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_21)
    }
}

// Automatically enable google-services plugin whenever app/google-services.json is present
if (file("google-services.json").exists()) {
    apply(plugin = "com.google.gms.google-services")
}




