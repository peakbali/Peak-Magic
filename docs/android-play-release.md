# Releasing Peak Magic on Google Play

This is how a signed Android App Bundle (`.aab`) gets from this repo into a
Google Play closed test. GitHub builds and signs the bundle; you keep the key
and click through Play Console.

| Setting | Value | Where |
| --- | --- | --- |
| Package name (app id) | `com.peakbali.peakmagic` (permanent) | `capacitor.config.ts`, `android/app/build.gradle` |
| App name | Peak Magic | `capacitor.config.ts`, `res/values/strings.xml` |
| versionCode | 1000 + the workflow run number (always goes up) | `.github/workflows/android-release.yml` |
| versionName | `0.1.<run number>` (first two parts from `package.json`) | same |
| Target SDK | 37 (Play needs 36+ since 31 Aug 2026) | `android/variables.gradle` |
| Min SDK | 26 (Android 8) | `android/variables.gradle` |
| Icon | Adaptive icon (sky behind, star and peaks in front, themed icon on Android 13+) | `tools/art/rasterize_icons.mjs` |
| Splash | Android 12+: icon on the night sky. Older: the title castle art | same |

The test APK on the title screen (`android-latest` release, debug key) is
unchanged. The Play bundle is a separate build signed with your **upload key**.

## Two keys, in plain words

- **Upload key**: yours. You make it once (step 1). Every `.aab` you upload is
  signed with it, so Google knows it came from you.
- **App signing key**: Google's. With Play App Signing (on by default for new
  apps) Google re-signs the app with this key before it reaches phones. You
  never handle it, and Google keeps it safe.

If you ever lose the upload key, Play Console can reset it (Setup > App
signing > Request upload key reset). Losing it is a delay, not the end of the app.

## 1. Make the upload key (once)

You need `keytool`, which comes with Java. If you have Android Studio it is in
`C:\Program Files\Android\Android Studio\jbr\bin\keytool.exe`. Otherwise install
the free Temurin JDK 21 from https://adoptium.net.

Open PowerShell (Windows) or Terminal (Mac) in a folder **outside** the
Peak-Magic repo, for example your Documents folder, and run:

```
keytool -genkeypair -v -keystore upload-keystore.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000 -storetype PKCS12
```

If PowerShell says `keytool` is not found, start the line with the full path
instead, for example
`& "C:\Program Files\Android\Android Studio\jbr\bin\keytool.exe" -genkeypair ...`
(same options as above).

It asks for a password (pick a long one and write it down) and your name,
organisation and country. Any honest answers are fine. With this command the
key password is the same as the keystore password.

## 2. Keep the key safe and give it to GitHub

1. Save the password in a password manager.
2. Keep two copies of `upload-keystore.jks`: one in private cloud storage, one
   on a USB stick. Never put it in the Peak-Magic folder or send it in chat.
   (The repo ignores `*.jks` as a safety net.)
3. Turn the file into text for GitHub:
   - Windows PowerShell:
     `[Convert]::ToBase64String([IO.File]::ReadAllBytes("upload-keystore.jks")) | Set-Clipboard`
   - Mac: `base64 -i upload-keystore.jks | pbcopy`
4. Open https://github.com/peakbali/Peak-Magic/settings/secrets/actions and
   add four **repository secrets** with "New repository secret":

   | Name | Value |
   | --- | --- |
   | `PEAK_UPLOAD_KEYSTORE_BASE64` | paste the clipboard from step 3 |
   | `PEAK_UPLOAD_STORE_PASSWORD` | your keystore password |
   | `PEAK_UPLOAD_KEY_ALIAS` | `upload` |
   | `PEAK_UPLOAD_KEY_PASSWORD` | the same password again |

GitHub never shows a secret again after you save it, and it is hidden in logs.

## 3. Build the bundle

1. Open https://github.com/peakbali/Peak-Magic/actions/workflows/android-release.yml
2. Click **Run workflow**, keep branch `main`, click the green **Run workflow**.
   ("Use the real AdMob ad units" stays ticked for Play builds.)
3. When it turns green (about 5 minutes), open the run and download the
   artifact `peak-magic-0.1.N-aab` under **Artifacts**. It is a zip; unzip it
   to get `peak-magic-0.1.N.aab`.

Pushing a tag such as `v0.1.0` also starts this build.

## 4. Upload to closed testing in Play Console

1. Play Console > Peak Magic > **Test and release > Testing > Closed testing**.
   Use the ready-made "Closed testing - Alpha" track (or create one).
2. **Testers** tab: create an email list, add your testers' Google account
   emails, save. Copy the **opt-in link** for later.
3. **Create new release**. The first time it asks about app signing: choose
   **Use Google-generated key** (Play App Signing) and continue.
4. Upload the `.aab`. The release name fills in by itself (0.1.N). Add short
   release notes, then **Next** and **Save**.
5. Fix anything the summary flags. Play wants the **App content** forms done
   before the first review: privacy policy, ads ("Yes, my app contains ads"),
   content rating, target audience, data safety. The store listing is
   handled separately.
6. **Send for review** (Publishing overview). The first review can take a few days.
7. Send testers the opt-in link. They accept on the web, then install from Play.

New personal developer accounts must run a closed test with **at least 12
testers opted in for 14 days in a row** before they can apply for production.

Each new build: run step 3 again and add a new release on the same track.
The versionCode goes up by itself.

## Building on your own PC instead (optional)

Needs Node 24, JDK 21 and the Android SDK (Android Studio).

1. Create `android/keystore.properties` (ignored by git, never commit it):
   ```
   storeFile=C:/Users/you/Documents/upload-keystore.jks
   storePassword=your-password
   keyAlias=upload
   keyPassword=your-password
   ```
2. From the repo folder:
   ```
   npm ci
   VITE_ADMOB_REAL=1 npm run build      # PowerShell: $env:VITE_ADMOB_REAL=1; npm run build
   npx cap sync android
   cd android
   ./gradlew bundleRelease -PversionCode=<higher than the last upload> -PversionName=0.1.x
   ```
3. The bundle is `android/app/build/outputs/bundle/release/app-release.aab`.

## Redrawing the icon or splash

Icon: replace `tools/art/src/app_icon_fire_wizard.png` (square painting), then run
`python3 tools/art/import_app_icon.py`. It rewrites the web icons and the Android
launcher icons (all densities and adaptive layers; no themed icon).
Splash: edit the title art, then run `node tools/art/rasterize_icons.mjs`.
