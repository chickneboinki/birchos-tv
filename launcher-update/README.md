# Launcher compatibility update

`apply-tv-sync.py` belongs at `launcher/native-android/apply-tv-sync.py` in the storage repository. Its existing `build.sh` invokes it before compiling.

The patch adds snapshot synchronization to the existing native watch bridge, preserves other apps' history, refreshes the home row on return, uses the real WebView user agent, and disables redundant website scraping on BirchOS TV. It fails explicitly if the expected launcher source changes.

The repository's existing GitHub workflow builds and signs updates using its existing signing secrets. Do not replace the key: installed APKs only accept updates signed by the same certificate. Real-device playback and installation remain device verification steps.