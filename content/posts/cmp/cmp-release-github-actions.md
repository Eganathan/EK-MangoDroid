---
date: '2026-12-18T10:00:00+05:30'
draft: false
title: 'Compose Multiplatform Release with GitHub Actions: Android, iOS and Desktop From One Tag'
description: 'A Compose Multiplatform (KMP) release pipeline on GitHub Actions: how I made one tag build Dhanika for Android, iPhone, Mac, Windows and Linux on GitHub, kept the Android key out of a public repo, and what broke on the first run.'
tags: ["Kotlin", "Compose Multiplatform", "KMP", "GitHub Actions", "Android", "iOS", "Release"]
categories: ["Compose Multiplatform"]
---

Dhanika is a budget app written once in Compose Multiplatform. It runs on Android, iPhone, Mac, Windows, Linux and in the browser. The browser version is a website, so it was easy to share. The others were not: the stores haven't approved the app yet, and building six installers by hand on my own machine for every version is not something I'd keep doing.

So I wanted this:

```bash
git tag v1.0.0 && git push origin v1.0.0
```

and, about 25 minutes later, one GitHub release with every file on it. No builds on my laptop. This is a live learning: I update it as the app goes through its first real releases and on to the stores. It covers how that works, what I had to think about because the repo is public, and what broke on the first run. The full workflow file is at the end. The steps for a whole Compose Multiplatform app, from a new project to a release, are in the [Compose Multiplatform](https://qref.eknath.dev/skills/compose-multiplatform/) skill on QuickRef.

## What one tag gives

| File | For | Signed? |
|---|---|---|
| `Dhanika-android.apk` (7 MB) | Installing on an Android phone | Yes |
| `Dhanika-google-play.aab` (9 MB) | Uploading to Google Play | Yes |
| `Dhanika-iphone-unsigned.ipa` (14 MB) | A jailbroken iPhone, or signing it yourself | No |
| `Dhanika-mac.dmg` (73 MB) | Mac | No |
| `Dhanika-windows.msi` (73 MB) | Windows | No |
| `Dhanika-linux.deb` (67 MB) | Ubuntu and Debian | No |
| `SHA256SUMS.txt` | Checking a download is the file that was built | |

The file names carry no version on purpose: the release title has it. So a link such as `https://github.com/Eganathan/Dhanika-CMP/releases/latest/download/Dhanika-mac.dmg` always reaches the newest file, and the app can link to it from its settings without changing every release.

The desktop installers are large because each carries its own Java runtime, so nobody has to install Java. Signing the Apple and Windows files needs paid developer accounts, which I don't have yet. The release notes say what warning people will see and what to press.

## The shape of the workflow

Six jobs, each on the machine it needs:

| Job | Runs on | Does |
|---|---|---|
| check | Ubuntu | The tag matches the version in `version.properties`, and the tests pass |
| android | Ubuntu | Builds the signed APK and the Play bundle |
| ios | macOS | Builds the shared code for the iPhone, then the app with `xcodebuild` and signing turned off, and zips it into an `.ipa` |
| desktop | macOS, Windows and Ubuntu, side by side | One installer each |
| google-play | Ubuntu, tags only | Sends the bundle to Google Play's internal testing track (see [On to Google Play](#on-to-google-play)) |
| release | Ubuntu, tags only | Collects every file and runs `gh release create` |

The version lives in one file, `version.properties`, which Android, desktop and Xcode all read. The `check` job refuses a tag that doesn't match it, so I can't release `v1.0.1` with `1.0.0` inside the app.

An unsigned IPA turned out to be simple. Build for a real iPhone with signing switched off, then put the `.app` in a folder named `Payload` and zip it:

```bash
xcodebuild -project iosApp/iosApp.xcodeproj -scheme iosApp -configuration Release -sdk iphoneos \
  -destination 'generic/platform=iOS' -derivedDataPath build/ios \
  CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO CODE_SIGN_IDENTITY="" build
mkdir Payload && cp -R build/ios/Build/Products/Release-iphoneos/*.app Payload/
zip -qry Dhanika-iphone-unsigned.ipa Payload
```

## A signing key in a public repo

The question I asked first was: the repo is public, so where does the Android key go?

Never in the code. The key and its passwords are GitHub **secrets**, which are encrypted, can't be read back (not even by me), and are hidden in logs. Gradle reads them from environment variables and builds unsigned when they're missing:

```kotlin
val releaseKey = providers.environmentVariable("ANDROID_KEYSTORE_FILE").orNull
signingConfigs {
    if (releaseKey != null) create("release") {
        storeFile = file(releaseKey)
        storePassword = providers.environmentVariable("ANDROID_KEYSTORE_PASSWORD").get()
        keyAlias = providers.environmentVariable("ANDROID_KEY_ALIAS").get()
        keyPassword = providers.environmentVariable("ANDROID_KEY_PASSWORD").get()
    }
}
```

The workflow writes the key to a temporary file, builds, and deletes it.

Two more locks:

- **Pull requests from forks never get secrets.** Nobody can open a PR that prints my key.
- **The secrets sit in a GitHub environment called `release`, which only tags starting with `v` may use.** A workflow running from any branch can't reach them, and only I can push tags.

## Make the key once, and never lose it

This is the part to get right before anything else. An Android app can only be updated by an app signed with the same key. Lose the key, and your users can't get the next version: you can only publish a new app under a new name, and everyone has to find it and install it again. In an offline-first app like Dhanika, that also means uninstalling the old one, and with it the data on the phone unless they made a backup.

There are two keys to know about:

| Key | Who keeps it | If it's lost |
|---|---|---|
| **Upload key** | You. It signs what you upload to Google Play. | With Play App Signing, Google can reset it: you ask in Play Console and register a new one. |
| **App signing key** | Google, with Play App Signing. It signs what people download from Play. | Google keeps it, so it can't be lost by you. |

Without Play App Signing there is only one key, and Android's own documentation says it plainly: "if you lose your app's signing key, you lose the ability to update your app" ([App signing](https://developer.android.com/studio/publish/app-signing)). So I use Play App Signing, and my key is only the upload key.

**The APK on GitHub is the exception.** Nobody re-signs it, so for those users my upload key *is* the signing key. If I lost it, GitHub users could not update; Play users would be fine. The APK from GitHub and the app from Play also can't update each other, as they are signed by different keys, so once the app is on Play, Android users should get it there.

How I made and keep the key:

1. **Make it in Android Studio:** **Build → Generate Signed App Bundle or APK → Create new.** Give it at least 25 years: Google Play needs a key valid until after 22 October 2033.
2. **Save it outside the project.** The `.gitignore` also blocks `*.jks` and `*.keystore`, in case a copy ever lands inside.
3. **Keep two copies with the passwords**, in two places that don't fail together: a password manager and an offline copy. A key without its password is as lost as no key.
4. **Write down its fingerprints** with `keytool -list -v -keystore dhanika.jks`. You need them for the next point.

**Google Sign-In and Firebase check the key too.** They know your app by the SHA-1 fingerprint of the key that signed it. With Play App Signing, the app people download from Play is signed by Google's key, not yours. If you register only your own key's SHA-1, sign-in works in your builds and fails for everyone who installed from Play. Register the SHA-1 of both: yours, and the app signing key, shown on the **App integrity** page in Play Console ([Authenticating your client](https://developers.google.com/android/guides/client-auth)). Dhanika has no sign-in, but it's a common way to lose a day.

## Trying it before merging

A tag with a `-` in it, such as `v1.0.0-rc.1`, makes a **pre-release**: GitHub marks it as a test and doesn't show it as the latest version. Since the workflow starts on any tag, I could try the whole thing from my feature branch before merging anything.

That was a good idea, because the first try failed.

## What broke on the first run

**The workflow didn't start at all.** It failed in 0 seconds with "This run likely failed because of a workflow file issue." I had written:

```yaml
with: { name: desktop-${{ matrix.from }}, path: out/* }
```

The `{` of `${{` inside a one-line `{ … }` map is invalid YAML. Writing the map over several lines fixed it. Since then I run [actionlint](https://github.com/rhysd/actionlint) before pushing any workflow; it found this in a second.

**Android and Linux failed with `429 Too Many Requests`.** Five jobs started at the same moment and all asked Maven Central for the same Compose Gradle plugin. Maven Central refused some of them. Nothing was wrong with the code, and rerunning only the failed jobs (`gh run rerun <id> --failed`) passed. For next time, every Gradle call goes through a small retry:

```bash
gradle_retry() {
  for attempt in 1 2 3; do
    ./gradlew "$@" --console=plain && return 0
    [ "$attempt" = 3 ] && return 1
    echo "::warning::Gradle failed (attempt $attempt). Trying again in a minute."
    sleep 60
  done
}
```

A normal release loses no time, and a busy moment costs a minute instead of the release. I thought about simply delaying the jobs by a few minutes, but that slows every release and still fails when the server is busy for other reasons.

**A 57 MB file went into the repo.** When I made the key, Android Studio also built a signed APK into `androidApp/release/`, next to a 57 MB `mapping.txt`. A commit that staged everything pushed both to the public branch. Nothing secret was in them (an APK holds only the public certificate), but now they sit in the branch history. They're removed, `.gitignore` now blocks `*.apk`, `*.aab`, `*.jks` and that folder, and a squash merge keeps them out of the main branch. Lesson: stage files by name.

**The button I didn't press.** Rereading the workflow afterwards, I noticed that running it by hand from a branch would fail the Android job, because the `release` environment only lets tags in. The fix gives the job the environment only for a tag:

```yaml
environment: ${{ github.ref_type == 'tag' && 'release' || '' }}
```

Run by hand, it now builds everything without the key and leaves the APK out.

## How long it takes

On GitHub's machines, the first time, with nothing cached:

| Job | Time |
|---|---|
| Tests | 2½ minutes |
| Windows | 5 minutes |
| Mac | 8 minutes |
| iPhone | 20 minutes |

The jobs run side by side, so the release is about as slow as the iPhone build. Compiling the shared Kotlin to native iPhone code in release mode is the slow part. For a public repository the minutes are free; for a private one, macOS minutes count ten times against the free allowance.

## On to Google Play

The bundle on the GitHub release is the file Google Play wants, so the next step was to stop uploading it by hand. One more job takes it from the Android job and sends it to Play's **internal testing** track, with its release notes. From there I promote it to closed testing and production myself, in the Play Console.

**What it needs from you, once.** Nobody can do these for you, because each one creates a key or grants access. It took me a few rounds of "and now what?", so here is every click.

**1. Upload the first bundle by hand.** Google's API can't create an app, so the very first `.aab` goes through the Play Console: **Testing → Internal testing → Create new release**, upload `Dhanika-google-play.aab` from the GitHub release, and save. That also turns on Play App Signing. Every bundle after it can come from CI.

**2. Turn on the API.** In the [Google Cloud console](https://console.cloud.google.com/), pick a project or create one (any name; mine is just for this), then **APIs & Services → Library**, search for **Google Play Android Developer API**, and press **Enable**.

**3. Make a service account,** the robot user that CI signs in as. In the same project:

1. **APIs & Services → Credentials → + Create credentials → Service account.** Not *API key* and not *OAuth client ID*: those are for other things, and Play won't accept them.
2. **Name** it, for example `app-playstore-api`, and press **Create and continue**.
3. **Permissions:** leave it empty. It needs no Cloud roles; its rights come from the Play Console in step 5. Press **Continue**, then **Done**.
4. Copy its **email**, which looks like `app-playstore-api@your-project.iam.gserviceaccount.com`. You need it in step 5.

**4. Download its key.** Click the service account in the list, open the **Keys** tab, then **Add key → Create new key → JSON → Create**. A `.json` file lands in Downloads. It's a password for your Play account: don't commit it, don't paste it into a chat, and don't leave it lying around. If Google says key creation is disabled by an organisation policy, you're in a Google Workspace organisation and its admin has to allow it; a personal account doesn't have this.

**5. Give it rights in Play.** Play Console → **Users and permissions → Invite new users** → paste the service account's email → **App permissions → Add app** → your app → tick **Release to testing tracks** (and **Release apps to production** only if CI should ever do that) → **Invite user**. Google can take up to a day before it accepts the key, so do this step early.

**6. Give the key to GitHub, then delete the file.** Put it in the same `release` environment as the signing key, so only tags can use it. The file goes straight from disk to GitHub, without being shown or typed anywhere:

```bash
gh secret set PLAY_SERVICE_ACCOUNT_JSON --env release -R owner/repo < ~/Downloads/your-project-1234abcd.json \
  && rm ~/Downloads/your-project-1234abcd.json
gh secret list --env release -R owner/repo   # the name is there; the value can never be read back
```

GitHub now keeps the only copy. If it's ever lost or leaks, make a new key for the same service account (step 4), set the secret again, and delete the old key in the Keys tab. More about `gh secret` and environments is in the [GitHub CLI](https://qref.eknath.dev/tools/github-cli/) cheatsheet.

**The job.** It runs only for a tag, and only warns when the secret isn't there, so a fork or a fresh clone still releases everything else:

```yaml
google-play:
  needs: [check, android]
  if: github.ref_type == 'tag'
  runs-on: ubuntu-latest
  environment: release
  env:
    HAS_PLAY: ${{ secrets.PLAY_SERVICE_ACCOUNT_JSON != '' }}
  steps:
    - if: env.HAS_PLAY != 'true'
      run: echo "::warning::No PLAY_SERVICE_ACCOUNT_JSON in the secrets, so nothing was sent to Google Play"
    - if: env.HAS_PLAY == 'true'
      uses: actions/checkout@v4
    - if: env.HAS_PLAY == 'true'
      uses: actions/download-artifact@v4
      with: { name: android, path: out }
    - if: env.HAS_PLAY == 'true'
      uses: r0adkll/upload-google-play@e738b9dd8f2476ea806d921b64aacd24f34515a5 # v1.1.5
      with:
        serviceAccountJsonPlainText: ${{ secrets.PLAY_SERVICE_ACCOUNT_JSON }}
        packageName: dev.eknath.dhanika
        releaseFiles: out/${{ env.APP }}-google-play.aab
        tracks: internal
        status: ${{ vars.PLAY_RELEASE_STATUS || 'draft' }}
        whatsNewDirectory: distribution/whatsnew
```

The action is someone else's code that sees the Play key, so it's pinned to a commit, not to a tag that could move.

Three things made it work without surprises:

- **The version code goes up by itself.** Play refuses a version code it has already seen, and the one in `version.properties` only changed when I remembered. Now Gradle takes the run number when CI passes it, and the file otherwise:

```kotlin
versionCode = (providers.gradleProperty("versionCode").orNull
    ?: appVersion.getProperty("CURRENT_PROJECT_VERSION")).toInt()
```

```bash
./gradlew :androidApp:bundleRelease -PversionCode=${{ github.run_number }}
```

- **Release notes live in the repository.** `distribution/whatsnew/whatsnew-en-US` holds what's new, 500 characters at most, one file per language. The upload sends it to Play, and the GitHub release shows the same text at the top and attaches it as `Dhanika-whats-new.txt`, with the language tags Play asks for when I paste it by hand.
- **Drafts first.** Google only accepts a release as a `draft` until the app has passed its first review, so that's the default. A draft also means nothing reaches testers until I press **Roll out**.

**The debug-symbols warning, and why I left it.** The first bundle I uploaded got: "This App Bundle contains native code, and you've not uploaded debug symbols." Dhanika has no C code of its own, but two libraries bring some: SQLite, which the database library bundles (about 1.2 MB per phone type), and a 10 KB piece of Compose. With the symbols, a crash inside SQLite would show function names in Play's crash reports instead of bare addresses.

Asking for them is one line, `ndk.debugSymbolLevel = "SYMBOL_TABLE"` in the release build type. Getting them is not. The build needs the Android NDK to extract them, and not just any NDK: the exact version that this version of the Android Gradle plugin expects. Without it, the build doesn't fail. It prints this and carries on:

```text
Unable to strip the following libraries, packaging them as they are: libandroidx.graphics.path.so, libsqliteJni.so.
```

I had assumed GitHub's Ubuntu machines would have it. They have NDKs, but not that version. Because I had added a check that the bundle really contains the symbols, the release stopped there instead of shipping a bundle that only looked fixed:

```bash
unzip -l "out/$APP-google-play.aab" | grep -q 'BUNDLE-METADATA/com.android.tools.build.debugsymbols/' \
  || { echo "::error::The bundle has no native debug symbols."; exit 1; }
```

The fix would be to name an NDK version in the build (`ndkVersion`) and install exactly that one in the workflow. But the warning is only a recommendation, native crashes in SQLite are rare, and it would add a large download to every release. So for 1.0.0 I left the symbols out, and I'll come back to it when crash reports need it. The lesson stays: when a build step can quietly do nothing, check its output.

**What surprised me in the Play Console,** outside the pipeline:

- **The phone's own screenshots were too tall.** A 1080 × 2400 screenshot is longer than the 2:1 Play allows. I put each one in a 1080 × 1920 frame with a caption, with a short script, instead of cropping the app.
- **A privacy policy is required even when you collect nothing,** and for Data safety, Google counts data as "collected" as soon as it leaves the device, even to the user's own Google Sheet.
- **Bank SMS are off limits.** Reading them needs the SMS permission, which Play only allows to the phone's default SMS app, and getting the same data another way, such as from notifications, is not allowed either.
- **New personal developer accounts need a closed test** with at least 12 testers for 14 days in a row before production.

**Status:** it works. The first bundle went to Play by hand on 19 December 2026. The same day, the `v1.0.0` tag built every file, made the GitHub release, and sent the bundle to internal testing as a draft with version code 5, in about 25 minutes and without my touching the Play Console. The action warned that `track` is being replaced by `tracks`, so the job uses `tracks`.

## Updates

What changed since the first run, newest first.

- **19 December 2026: the first upload from CI worked.** `v1.0.0` went to Play's internal testing by itself.
- **19 December 2026: on to Google Play.** A job sends the bundle to Play's internal testing track, the version code comes from the run number, release notes live in the repository. The native debug symbols Play asks for are left out for now: they need an exact NDK version. See [On to Google Play](#on-to-google-play).
- **18 December 2026: a section on the key.** How to make it once and never lose it: the upload key and the app signing key, where to keep them, and the SHA-1 that Google Sign-In and Firebase need from both.
- **18 December 2026: no version in the file names.** The files were `Dhanika-1.0.0-mac.dmg`; now they are `Dhanika-mac.dmg`. GitHub's `releases/latest/download/` address only works when a file has the same name in every release, and I wanted the app to offer download buttons that never go out of date. A pre-release (a tag with `-`) is not "latest", so these links start working from the first full release, `v1.0.0`.

## Use it for your app

1. Copy the two files below into `.github/`, and change the names under `env` (and `:shared:` if your iPhone framework module is called something else).
2. Read the version from one `version.properties` file in Android, desktop and Xcode.
3. Make a key, and put the four secrets in a `release` environment that only `v*` tags may use.
4. Write a `RELEASES.md`, which becomes the release text.
5. Run `actionlint`, push, and push a `v1.0.0-rc.1` tag.
6. For Google Play: upload the first bundle by hand, then add the service account's key as `PLAY_SERVICE_ACCOUNT_JSON` ([On to Google Play](#on-to-google-play)).

The [Compose Multiplatform](https://qref.eknath.dev/skills/compose-multiplatform/) skill goes through these with a check at each step.

`.github/gradle-retry.sh`:

```bash
# Runs Gradle, and again after a minute when it fails, up to three times. For downloads that a busy server refused.
gradle_retry() {
  for attempt in 1 2 3; do
    ./gradlew "$@" --console=plain && return 0
    [ "$attempt" = 3 ] && return 1
    echo "::warning::Gradle failed (attempt $attempt). Trying again in a minute."
    sleep 60
  done
}
```

`.github/workflows/release.yml`, as it passed on 18 December 2026:

```yaml
# .github/workflows/release.yml
# Push a tag such as v1.0.0 (must match MARKETING_VERSION in version.properties) to build every app and release it.
# A tag with a "-" in it, such as v1.0.0-rc.1, makes a pre-release. Change the names under "env" for your project.
# Secrets, in the environment "release" that only v* tags may use:
#   ANDROID_KEYSTORE_BASE64, ANDROID_KEYSTORE_PASSWORD, ANDROID_KEY_ALIAS, ANDROID_KEY_PASSWORD
#   PLAY_SERVICE_ACCOUNT_JSON (optional): sends the bundle to Google Play's internal testing track
# The Android version code is the run number. Release notes for the stores: distribution/whatsnew/whatsnew-<language>.
name: Release

on:
  push:
    tags: ["v*"]
  workflow_dispatch: # builds everything without releasing it, to try the workflow

permissions:
  contents: read

env:
  APP: YourApp
  ANDROID_MODULE: androidApp
  DESKTOP_MODULE: desktopApp
  IOS_PROJECT: iosApp/iosApp.xcodeproj
  IOS_SCHEME: iosApp

# Maven Central sometimes answers jobs that start together with "429 Too Many Requests". gradle_retry tries again
# after a minute, up to three times, so a busy moment costs a minute and not a release.
defaults:
  run:
    shell: bash

jobs:
  check:
    runs-on: ubuntu-latest
    outputs:
      version: ${{ steps.version.outputs.version }}
    steps:
      - uses: actions/checkout@v4
      - id: version
        name: The tag and version.properties agree
        run: |
          version=$(grep '^MARKETING_VERSION=' version.properties | cut -d= -f2)
          echo "version=$version" >> "$GITHUB_OUTPUT"
          if [ "$GITHUB_REF_TYPE" = tag ] && [ "$GITHUB_REF_NAME" != "v$version" ] && [[ "$GITHUB_REF_NAME" != "v$version-"* ]]; then
            echo "::error::The tag is $GITHUB_REF_NAME but version.properties says $version"; exit 1
          fi
      - uses: actions/setup-java@v4
        with: { distribution: zulu, java-version: 21 }
      - uses: gradle/actions/setup-gradle@v4
      - run: source .github/gradle-retry.sh && gradle_retry desktopTest

  android:
    needs: check
    runs-on: ubuntu-latest
    # Only a tag gets the key. Run by hand from a branch, the job runs without it and leaves the APK out.
    environment: ${{ github.ref_type == 'tag' && 'release' || '' }}
    timeout-minutes: 45
    env:
      HAS_KEY: ${{ secrets.ANDROID_KEYSTORE_BASE64 != '' }}
    steps:
      - uses: actions/checkout@v4
      - if: env.HAS_KEY != 'true'
        run: echo "::warning::No Android key in the secrets, so there is no APK in this release"
      - if: env.HAS_KEY == 'true'
        uses: actions/setup-java@v4
        with: { distribution: zulu, java-version: 21 }
      - if: env.HAS_KEY == 'true'
        uses: gradle/actions/setup-gradle@v4
      - if: env.HAS_KEY == 'true'
        name: APK to download, and the bundle for Google Play
        env:
          ANDROID_KEYSTORE_BASE64: ${{ secrets.ANDROID_KEYSTORE_BASE64 }}
          ANDROID_KEYSTORE_PASSWORD: ${{ secrets.ANDROID_KEYSTORE_PASSWORD }}
          ANDROID_KEY_ALIAS: ${{ secrets.ANDROID_KEY_ALIAS }}
          ANDROID_KEY_PASSWORD: ${{ secrets.ANDROID_KEY_PASSWORD }}
        run: |
          export ANDROID_KEYSTORE_FILE="$RUNNER_TEMP/release.jks"
          echo "$ANDROID_KEYSTORE_BASE64" | base64 -d > "$ANDROID_KEYSTORE_FILE"
          source .github/gradle-retry.sh && gradle_retry :$ANDROID_MODULE:assembleRelease :$ANDROID_MODULE:bundleRelease -PversionCode=${{ github.run_number }}
          rm "$ANDROID_KEYSTORE_FILE"
          mkdir out
          cp $ANDROID_MODULE/build/outputs/apk/release/*-release.apk "out/$APP-android.apk"
          cp $ANDROID_MODULE/build/outputs/bundle/release/*-release.aab "out/$APP-google-play.aab"
      - if: env.HAS_KEY == 'true'
        uses: actions/upload-artifact@v4
        with: { name: android, path: out/* }

  # Google's API can't create an app: upload the first bundle by hand in the Play Console, then this sends every one after.
  google-play:
    needs: [check, android]
    if: github.ref_type == 'tag'
    runs-on: ubuntu-latest
    environment: release
    timeout-minutes: 15
    env:
      HAS_PLAY: ${{ secrets.PLAY_SERVICE_ACCOUNT_JSON != '' }}
    steps:
      - if: env.HAS_PLAY != 'true'
        run: echo "::warning::No PLAY_SERVICE_ACCOUNT_JSON in the secrets, so nothing was sent to Google Play"
      - if: env.HAS_PLAY == 'true'
        uses: actions/checkout@v4
      - if: env.HAS_PLAY == 'true'
        uses: actions/download-artifact@v4
        with: { name: android, path: out }
      - if: env.HAS_PLAY == 'true'
        uses: r0adkll/upload-google-play@e738b9dd8f2476ea806d921b64aacd24f34515a5 # v1.1.5
        with:
          serviceAccountJsonPlainText: ${{ secrets.PLAY_SERVICE_ACCOUNT_JSON }}
          packageName: com.example.yourapp
          releaseFiles: out/${{ env.APP }}-google-play.aab
          releaseName: ${{ needs.check.outputs.version }} (${{ github.run_number }})
          tracks: internal
          status: ${{ vars.PLAY_RELEASE_STATUS || 'draft' }}
          whatsNewDirectory: distribution/whatsnew

  ios:
    needs: check
    runs-on: macos-latest
    timeout-minutes: 60
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-java@v4
        with: { distribution: zulu, java-version: 21 }
      - uses: gradle/actions/setup-gradle@v4
      - name: The shared code for the iPhone, which Xcode then finds built
        run: source .github/gradle-retry.sh && gradle_retry :shared:linkReleaseFrameworkIosArm64
      - name: Unsigned IPA, for a jailbroken iPhone or to sign yourself
        run: |
          xcodebuild -project "$IOS_PROJECT" -scheme "$IOS_SCHEME" -configuration Release -sdk iphoneos -destination 'generic/platform=iOS' \
            -derivedDataPath build/ios CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO CODE_SIGN_IDENTITY="" build
          mkdir -p Payload out
          cp -R build/ios/Build/Products/Release-iphoneos/*.app Payload/
          zip -qry "out/$APP-iphone-unsigned.ipa" Payload
      - uses: actions/upload-artifact@v4
        with: { name: ios, path: out/* }

  desktop:
    needs: check
    strategy:
      fail-fast: false
      matrix:
        include:
          - { os: macos-latest, task: packageDmg, from: dmg, name: mac.dmg }
          - { os: windows-latest, task: packageMsi, from: msi, name: windows.msi }
          - { os: ubuntu-latest, task: packageDeb, from: deb, name: linux.deb }
    runs-on: ${{ matrix.os }}
    timeout-minutes: 45
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-java@v4
        with: { distribution: zulu, java-version: 21 }
      - uses: gradle/actions/setup-gradle@v4
      - run: source .github/gradle-retry.sh && gradle_retry :${{ env.DESKTOP_MODULE }}:${{ matrix.task }}
      - shell: bash
        run: |
          mkdir out
          cp ${{ env.DESKTOP_MODULE }}/build/compose/binaries/main/${{ matrix.from }}/*.${{ matrix.from }} "out/$APP-${{ matrix.name }}"
      - uses: actions/upload-artifact@v4
        with:
          name: desktop-${{ matrix.from }}
          path: out/*

  release:
    if: github.ref_type == 'tag'
    needs: [check, android, ios, desktop]
    runs-on: ubuntu-latest
    permissions:
      contents: write
    steps:
      - uses: actions/checkout@v4
      - uses: actions/download-artifact@v4
        with: { path: out, merge-multiple: true }
      - name: One release with every file, what's new, and the notes from RELEASES.md
        env:
          GH_TOKEN: ${{ github.token }}
        run: |
          for file in distribution/whatsnew/whatsnew-*; do
            lang=${file##*whatsnew-}
            printf '<%s>\n%s\n</%s>\n' "$lang" "$(cat "$file")" "$lang"
          done > "out/$APP-whats-new.txt"
          { echo "## What's new"; echo; cat distribution/whatsnew/whatsnew-en-US; echo; cat RELEASES.md; } > notes.md
          ls -l out
          (cd out && sha256sum * > SHA256SUMS.txt)
          gh release create "$GITHUB_REF_NAME" out/* --title "$APP ${{ needs.check.outputs.version }}" --notes-file notes.md --verify-tag $([[ "$GITHUB_REF_NAME" == *-* ]] && echo --prerelease)
```

Every release from now on is one command: the files on GitHub for everyone, and the bundle on Google Play's internal testing track, waiting for me to roll it out.
