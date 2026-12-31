# LearnHarness Android shell

The Android app is a thin WebView shell for the LearnHarness server running on
the learner's computer. It does not contain a second chat database: sessions,
messages and transcription credentials stay on the computer.

## Requirements

- JDK 17
- Android SDK platform 35 and Build-Tools 35.0.0
- Gradle 8.11.1 (or the committed wrapper)
- A `keystore.properties` beside this README for a signed release build:

  ```properties
  storeFile=keystore/release.jks
  storePassword=...
  keyAlias=learnharness
  keyPassword=...
  ```

Both `keystore.properties` and `keystore/` are ignored by Git. Keep them in a
backup: Android only accepts updates signed by the same key.

## Build

```powershell
$env:JAVA_HOME = 'D:\learnharness\tools\jdk\jdk-17'
$env:ANDROID_HOME = 'D:\learnharness\tools\android-sdk'
$env:Path = "$env:JAVA_HOME\bin;D:\learnharness\tools\gradle\gradle-8.11.1\bin;$env:Path"
gradle.bat assembleRelease --no-daemon
.\gradlew.bat assembleRelease --no-daemon
```

Either Gradle command produces the same APK at
`app/build/outputs/apk/release/app-release.apk`. On this machine the wrapper's
first download can fail behind the local TLS proxy (JDK trust store does not
contain that proxy CA), so the already extracted Gradle 8.11.1 is the reliable
choice. The wrapper remains committed for machines with normal TLS access.

## Runtime behavior

- Pairing goes through `/api/lan/pair`. The HttpOnly `lh_lan_session` cookie is
  stored by the WebView cookie store; no DeepSeek key is stored on the phone.
- Cleartext HTTP is accepted only after `LanClient` resolves the host to a
  loopback, private, carrier-grade-NAT or link-local address. Other hosts
  require HTTPS.
- On a LAN HTTP page `getUserMedia` is not a secure browser context. The page
  uses the `LearnHarnessNative` JavaScript bridge instead; `NativeAudioBridge`
  records 16 kHz mono signed PCM with `AudioRecord` and forwards chunks to the
  same web dictation state machine used by the desktop microphone.
- The custom user-agent token `LearnHarnessAndroid` enables narrow-screen
  sidebar and settings navigation overlays in the web app.
