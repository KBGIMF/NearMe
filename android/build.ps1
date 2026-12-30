param([switch]$DebugWebView)
# Run after npm run build:offline. Local test signing only.
$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')
$tools = Join-Path $env:ANDROID_HOME 'build-tools/36.0.0'
$jar = Join-Path $env:ANDROID_HOME 'platforms/android-36/android.jar'
$out = '.local/android'
function Invoke-BuildStep {
  $exe, $params = $args
  & $exe @params
  if ($LASTEXITCODE) { throw "$exe failed" }
}
New-Item -ItemType Directory -Force "$out/res/drawable","$out/classes" | Out-Null
Copy-Item dist/icon-192.png "$out/res/drawable/icon.png"
Invoke-BuildStep "$tools/aapt.exe" package -f -M android/AndroidManifest.xml -I $jar -A dist -S "$out/res" -F "$out/base.apk"
$source = Get-Content android/Main.java -Encoding utf8 -Raw
if ($DebugWebView) { $source = $source.Replace('super.onCreate(state);','super.onCreate(state); WebView.setWebContentsDebuggingEnabled(true);') }
[IO.File]::WriteAllText((Join-Path (Get-Location) "$out/Main.java"), $source, [Text.UTF8Encoding]::new($false))
Invoke-BuildStep javac -encoding UTF-8 -source 8 -target 8 -classpath $jar -d "$out/classes" "$out/Main.java"
$classes = (Get-ChildItem "$out/classes/io/github/kbgimf/nearme/*.class").FullName
Invoke-BuildStep "$tools/d8.bat" --lib $jar --min-api 26 --output $out @classes
Push-Location $out
try {
  Invoke-BuildStep "$tools/aapt.exe" add base.apk classes.dex
  Invoke-BuildStep "$tools/zipalign.exe" -f 4 base.apk aligned.apk
  if (!(Test-Path test.jks)) {
    Invoke-BuildStep keytool -genkeypair -keystore test.jks -alias local -storepass android -keypass android -keyalg RSA -validity 3650 -dname CN=NearMeTest
  }
  Invoke-BuildStep "$tools/apksigner.bat" sign --ks test.jks --ks-pass pass:android --out NearMe.apk aligned.apk
  Invoke-BuildStep "$tools/apksigner.bat" verify NearMe.apk
} finally { Pop-Location }
