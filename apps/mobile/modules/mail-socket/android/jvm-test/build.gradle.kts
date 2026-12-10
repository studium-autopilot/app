import org.jetbrains.kotlin.gradle.dsl.JvmTarget

// React Native 0.88's Kotlin (node_modules/react-native/gradle/libs.versions.toml), so the core compiles here as in the app.
plugins {
  kotlin("jvm") version "2.2.0"
}

kotlin {
  compilerOptions {
    jvmTarget.set(JvmTarget.JVM_17)
  }
}

java {
  sourceCompatibility = JavaVersion.VERSION_17
  targetCompatibility = JavaVersion.VERSION_17
}

// The core's sources exactly where the Expo module's Android build compiles them; only the tests live here. The Expo wrapper
// needs Expo's Android library, so it is tested on the emulator (`src/androidTest`) instead.
sourceSets {
  main {
    kotlin.srcDir("../src/main/java")
    kotlin.exclude("**/MailSocketModule.kt")
  }
}

dependencies {
  testImplementation(platform("org.junit:junit-bom:5.13.4"))
  testImplementation("org.junit.jupiter:junit-jupiter")
  testRuntimeOnly("org.junit.platform:junit-platform-launcher")
}

tasks.test {
  useJUnitPlatform()
  testLogging {
    events("passed", "failed", "skipped")
    exceptionFormat = org.gradle.api.tasks.testing.logging.TestExceptionFormat.FULL
  }
}
