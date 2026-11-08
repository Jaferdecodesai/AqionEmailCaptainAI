# Open EmailCaptain in Android Studio

The archive `emailcaptain-android-studio-lean.tgz` contains the generated `android/` project and the Gradle wrapper. It does not contain `.gradle`, `build`, `.cxx`, `node_modules`, `local.properties`, or the APK.

1. Unpack the archive.
2. Install Android SDK 36 and NDK 27.1.12297006.
3. Create `android/local.properties` with `sdk.dir` set to that SDK. Do not commit this file.
4. Open the `android` directory in Android Studio and let Gradle sync.
5. Application id: `ai.aqionlabs.emailcaptain`.
6. A debug APK that already built on the cloud VM is arm64 plus the other ABIs and is about 225 MB. It is not inside this archive. Build again with `./gradlew assembleDebug` from `android/` if you need a new APK.

This project is not the JobCaptain app.
