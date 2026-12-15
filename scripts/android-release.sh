#!/usr/bin/env bash
# The Android release build of an exported commit, for Google Play: run by `scripts/release.sh build --platform android`, which
# exported and installed the commit, checked its fingerprint, certificate and runtime order and gave it its versionCode.
#
#   scripts/android-release.sh <export folder> <versionCode> <update url> <output folder> <name>
#
# Prebuilds android/ with the release env (no EXPO_PUBLIC_SA_DEBUG, EXPO_NO_DOTENV, so updates on and asking <update url>),
# gives it the versionCode and the upload-key signing (scripts/android-release.mjs gradle), builds the AAB for Play and a universal
# APK for emulator runs in one Gradle run, which also writes <export folder>/android-libraries.json (the Maven modules it resolved,
# for the licence list), checks both and that list (scripts/android-release.mjs check) and only then copies them to
# <output folder>/<name>.aab and .apk. The universal APK comes from assembleRelease rather than bundletool's universal mode: the
# same Gradle run, merged manifest and libraries as the AAB, signed by the same signing config, and no further tool to fetch.
#
# Needs the Android env sourced (`. /d/android/env.sh`: JDK 17, SDK, CMake 3.31.6, and ccache as SA_CCACHE where there is one;
# docs/device-setup.md › Android) and the upload key in SA_ANDROID_KEY_DIR,
# default %USERPROFILE%\.studium-autopilot\android (upload-key.p12 and upload-key.password; docs/device-setup.md › Android).
# Gradle reads the password from that file itself and runs without a daemon, so it stays in no long-lived process.
set -euo pipefail
[ $# -eq 5 ] || { awk 'NR > 1 && !/^#/ { exit } NR > 1' "$0"; exit 2; }
work=$1 code=$2 url=$3 out=$4 name=$5
scripts=$(cd "$(dirname "$0")" && pwd)
key=${SA_ANDROID_KEY_DIR:-$(cygpath -u "$USERPROFILE")/.studium-autopilot/android}
[ -n "${ANDROID_HOME:-}" ] && [ -n "${JAVA_HOME:-}" ] || { echo "ANDROID_HOME or JAVA_HOME is unset: source /d/android/env.sh first" >&2; exit 1; }
cmake="$ANDROID_HOME/cmake/3.31.6"
[ -d "$cmake" ] || { echo "no CMake 3.31.6 in $ANDROID_HOME/cmake: its ninja takes the long paths the native build reaches" >&2; exit 1; }
for file in upload-key.p12 upload-key.password; do
  [ -f "$key/$file" ] || { echo "no $key/$file: the upload key (docs/device-setup.md › Android)" >&2; exit 1; }
done

cd "$work/apps/mobile"
unset EXPO_PUBLIC_SA_DEBUG
export EXPO_NO_DOTENV=1 EXPO_NO_TELEMETRY=1
npx expo prebuild --platform android --clean --no-install
cd android
sed -i 's/^org.gradle.jvmargs=.*/org.gradle.jvmargs=-Xmx3g -XX:MaxMetaspaceSize=1g/' gradle.properties
printf 'sdk.dir=%s\ncmake.dir=%s\n' "$(cygpath -m "$ANDROID_HOME")" "$(cygpath -m "$cmake")" > local.properties
node "$scripts/android-release.mjs" gradle app/build.gradle "$code"
# The same run reports the Maven modules it resolved for the release (scripts/android-libraries.gradle, read by this run only).
libraries=$(cygpath -w "$work/android-libraries.json")
# Compiling C++ is most of this build (the libraries' and the app's, for four ABIs, one after another), and it is the same from
# one release to the next. ccache, when the Android env names one (SA_CCACHE), gives back the objects of an identical compile;
# CMake takes it as every native build's compiler launcher from the environment, so no library's build files change. Paths are
# hashed relative to the export, so a new export hits the last one's objects. More Gradle workers don't help: the native builds
# wait on each other (measured 15.12.: 8 workers took as long as 2 and left 0.5 GB of RAM free).
if [ -n "${SA_CCACHE:-}" ]; then
  [ -x "$SA_CCACHE" ] || { echo "SA_CCACHE names $SA_CCACHE, which isn't there" >&2; exit 1; }
  export CMAKE_C_COMPILER_LAUNCHER=$SA_CCACHE CMAKE_CXX_COMPILER_LAUNCHER=$SA_CCACHE CCACHE_BASEDIR=$(cygpath -m "$work") CCACHE_NOHASHDIR=1
  "$SA_CCACHE" --zero-stats > /dev/null
fi
SA_ANDROID_KEY_DIR=$(cygpath -w "$key") ./gradlew --no-daemon --max-workers=2 --init-script "$(cygpath -w "$scripts/android-libraries.gradle")" \
  bundleRelease assembleRelease :app:saLibraries "-PsaLibraries=$libraries"
apk=app/build/outputs/apk/release/app-release.apk
aab=app/build/outputs/bundle/release/app-release.aab
node "$scripts/android-release.mjs" check "$apk" "$aab" "$code" "$url" "$libraries" "$(cygpath -w "$work")"
mkdir -p "$out"
cp "$aab" "$out/$name.aab"
cp "$apk" "$out/$name.apk"
echo "built $out/$name.aab and $name.apk"
# Only a report: the binaries are copied, and a failure here must not keep release.sh from recording them.
[ -z "${SA_CCACHE:-}" ] || "$SA_CCACHE" --print-stats | grep -E '^(direct_cache_hit|preprocessed_cache_hit|cache_miss)\s' | tr '\t' ' ' | tr '\n' ' ' | sed 's/^/ccache: /; s/$/\n/' || true
