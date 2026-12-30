# Fasix Interiors for Android

The finished app is [`apk/fasix-interiors.apk`](apk/fasix-interiors.apk). It runs on Android 8 and newer.

It opens the website and the dashboard, so the website must be running on a server the phone can reach. It adds photo picking for project uploads, the enquiries download, and links that open the phone, WhatsApp and email apps.

## Install

1. Copy the APK to the phone and open it. Android asks for permission to install from that source.
2. Enter the website address. A public site needs `https://`. For a test server on the same Wi-Fi, use the computer's address, such as `192.168.1.20:3000`.
3. Owners can tick "Open the dashboard when the app starts".

Press and hold the app icon for **Dashboard** and **App settings**, where the address can be changed.

## Build

Needs JDK 17 or newer and the Android SDK (`ANDROID_HOME`).

```
./gradlew testReleaseUnitTest       # tests
./gradlew apk                       # writes apk/fasix-interiors.apk
./gradlew apk -PsiteUrl=https://example.com   # skips the address question
```

## Before giving it to customers

The included APK is signed with a test key. Create your own key, keep it safe, and build again:

```
keytool -genkeypair -v -keystore release.jks -alias fasix -keyalg RSA -keysize 2048 -validity 10000
```

Then add `keystore.properties` in this folder (git ignores both files):

```
storeFile=release.jks
storePassword=...
keyAlias=fasix
keyPassword=...
```

Raise `versionCode` in `app/build.gradle` for each update. A phone with the test version must uninstall it before installing one signed with your key.
