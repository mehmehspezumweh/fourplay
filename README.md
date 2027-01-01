# FourPlay — Open-Source Channel 4 Client for Android TV

**FourPlay** (`org.fourplay.android`) is a lightweight (<100 KB), zero-bloat, open-source **Android TV / Google TV** client for **Channel 4** (UK), built with a TiviMate-inspired Live TV experience.

While Channel 4 launched an official Google TV app for Chromecast and Google TV Streamer, devices like the **NVIDIA Shield TV** and many other Android TV boxes remain excluded from the Google Play Store — and even on supported devices, Channel 4's Live TV tab lacks a real multi-channel programme guide. **FourPlay** hosts Channel 4's genuine **10-foot Big Screen TV interface** inside a Widevine-enabled Android TV wrapper, upgraded with a broadcast-grade **5-channel Live TV EPG with Picture-in-Picture preview**, **Now & Next channel zapping**, and full TV remote support.

---

## Features

- **5-Channel Live TV EPG Grid with Top-Right Live PiP:** Replaces Channel 4's basic Live TV cards with a smooth horizontal timeline Electronic Programme Guide (**Channel 4, E4, Film4, More4, 4seven**) featuring genuine official SVG channel logos. Press **Back** while watching a live channel and the stream stays playing in a clean, borderless **Picture-in-Picture mini-player** in the top-right corner of the guide while you browse — select the same channel to snap straight back to fullscreen with zero rebuffering, or pick another channel to switch seamlessly.
- **Upcoming Programme Reminders & Auto-Switch:** Press **OK** on any future programme in the EPG to set an in-app **Reminder** (`🔔`, pops up 1 minute before start) or **Auto-Switch at Start** (`⚡ AUTO`, 5-second countdown before tuning automatically).
- **TiviMate-Style Now & Next Channel-Zap Banner:** Zapping with `CH+`/`CH-` or number keys (`1`–`5`) shows a sleek 4-second bottom banner with channel number, live progress bar, current programme, and what's up next — without leaving fullscreen video.
- **Numeric Remote Channel Shortcuts (`1`–`5`):** Jump straight to **1** (Channel 4), **2** (E4), **3** (Film4), **4** (More4), or **5** (4seven) on TV and HDMI-CEC remotes.
- **Unified Player OSD & Time Slider:** Clean single-line transport bar on D-Pad/OK (auto-hides after 4.5 seconds) with **Skip Back (`−10s`)**, **Play/Pause**, **Skip Forward (`+10s`)**, interactive **Time Slider** (press **Up** to scrub with **Left/Right**), Live TV **Restart**, **● LIVE** timeshift controls, and **CC** subtitles toggle.
- **Subtitle Preference Memory:** Remembers your preferred CC (subtitles) on/off state across sessions.
- **Native-Matched Settings, App Information & In-App Updater:** **FourPlay Options** and **App Information** are styled to match Channel 4's native TV Settings menu (*Live TV Guide Style*, *Startup Screen*, *Streaming Endpoint*, *Reload*, *Clear Cache & Sign Out*, plus bounded in-memory diagnostics with QR pre-filled GitHub issue reporting). When a new release is available, a left-menu **Update** entry opens a full-screen Update & Changelog page with an in-app download progress bar and 1-click APK installer.
- **True 10-Foot Big Screen TV Interface & QR Sign-In:** Loads Channel 4's dedicated Google TV Big Screen app (`1920x1080` / `1280x720` Leanback UI) with QR-code / 4-digit PIN login at `channel4.com/code`.
- **Hardware Widevine DRM & 1080p / 4K Scaling:** Automatically grants HTML5 EME (`RESOURCE_PROTECTED_MEDIA_ID`) to the system Chromium `WebView` and normalizes Android TV DPI scaling for edge-to-edge playback.
- **Featherweight Footprint:** Pure Android framework Java with zero third-party SDKs or trackers (~73 KB APK, fast cold launch, native 16:9 Leanback banner).

---

## Screenshots

| 5-Channel Live TV EPG with Top-Right Live PiP | 10-Foot Big Screen Home |
| :---: | :---: |
| ![FourPlay Live EPG with PiP](docs/screenshots/epg-pip.png) | ![FourPlay 10-Foot Home](docs/screenshots/home.png) |

| Native-Matched FourPlay Options | Native-Matched App Information |
| :---: | :---: |
| ![FourPlay Options](docs/screenshots/options.png) | ![FourPlay App Information](docs/screenshots/app-info.png) |

---

## Requirements

- **Android TV / Google TV / Fire TV** running **Android 8.0+ (API 26+)** with an up-to-date **Android System WebView** and **Widevine DRM** support (great for NVIDIA Shield TV, Android TV boxes, Google TV, and Fire TV).
- **UK IP Address** and a free Channel 4 account to stream.

---

## Installation

### Option 1: Downloader App (Easiest on Fire TV / Android TV / Shield)
1. Open the **Downloader by AFTVnews** app on your TV.
2. Enter code **`9849175`** (or `aftv.news/9849175`) — this always downloads the latest release APK (`FourPlay-latest.apk`).
3. Follow the prompt to install.

### Option 2: Direct APK or ADB
Download the latest `FourPlay-v*.apk` from the **Releases** page, then install it using a TV file manager or via ADB:

```bash
adb connect <your-tv-ip>:5555
adb install --no-incremental -r FourPlay-v1.3.1.apk
```

FourPlay registers both `LEANBACK_LAUNCHER` and `LAUNCHER` intent filters, so it appears automatically on the Android TV / Google TV home screen and third-party TV launchers. Future releases can be installed directly from inside the app via **Update** in the left menu or **Settings → App Information → Check for Updates**.

---

## Building from Source

### Option A: Fast Standalone CLI Build (No Gradle Daemon Required)
Requires **JDK 17+** (`javac`, `keytool`), **Python 3** (to generate the PNG icons/banner), and **Android SDK** (`platforms;android-34` and `build-tools;34.0.0`):

```bash
export JAVA_HOME=/path/to/jdk-17
export ANDROID_SDK_ROOT=/path/to/android-sdk
./scripts/build_apk_cli.sh
```

Output: `app/build/outputs/apk/release/FourPlay-v1.3.1.apk` (4-byte `zipalign`ed and v2+v3 signed).

### Option B: Android Studio / Gradle
1. Run `python3 scripts/generate_assets.py` once to generate `tv_banner.png` and `ic_launcher.png`.
2. Open the repository root in **Android Studio** (Ladybug or newer) and run the `app` configuration, or build via Gradle (`gradle assembleRelease`).

---

## Project Structure

```text
fourplay/
├── .github/workflows/build.yml      # Automated GitHub Actions APK build & release workflow
├── app/
│   ├── build.gradle.kts             # Standard Android Gradle Plugin configuration
│   └── src/main/
│       ├── AndroidManifest.xml      # Leanback TV banner, fullscreen activity & hardware acceleration
│       ├── assets/
│       │   └── fourplay_inject.js   # 5-channel EPG Grid, Live PiP, Now & Next zap banner & Player OSD
│       ├── java/org/fourplay/android/
│       │   ├── MainActivity.java            # TV viewport scaling, remote key translation, update check & settings bridge
│       │   ├── EpgDataFetcher.java          # Same-origin /__fourplay/epg.json 24-hour UK schedule proxy
│       │   ├── FourPlayChromeClient.java    # Widevine EME permission grant & window.close() handler
│       │   └── FourPlayWebViewClient.java   # Asset JS injection, EPG proxy & network error recovery
│       └── res/                     # TV banner, launcher icons, strings & fullscreen dark theme
└── scripts/
    ├── generate_assets.py           # Pure-Python anti-aliased PNG asset generator
    └── build_apk_cli.sh             # Zero-daemon SDK build & APK signing script
```

---

## Contributing

Bug reports, device compatibility notes, and pull requests are welcome! If you're testing on a specific Android TV / Google TV / Fire TV model, feel free to open an issue or PR with improvements.

## Disclaimer

FourPlay is an independent, unofficial open-source web wrapper project and is **not affiliated with, endorsed by, or sponsored by Channel Four Television Corporation**. All Channel 4 trademarks, logos, and streaming content remain the property of Channel Four Television Corporation and its licensors.

## License

Released under the [MIT License](./LICENSE).
