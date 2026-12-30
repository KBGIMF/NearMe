param([switch]$DebugWebView, [switch]$WithAMap)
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
$manifest = Get-Content android/AndroidManifest.xml -Raw -Encoding utf8
$source = Get-Content android/Main.java -Encoding utf8 -Raw
$cp = $jar
$libs = @()
$sources = @('android/Position.java')
if ($WithAMap) {
  $key = $env:AMAP_ANDROID_KEY
  if (!$key -and (Test-Path .env)) {
    $key = node -e "process.stdout.write(require('util').parseEnv(require('fs').readFileSync('.env','utf8')).AMAP_ANDROID_KEY||'')"
  }
  if ($key -notmatch '^[a-zA-Z0-9]{32}$') { throw 'Missing or invalid AMAP_ANDROID_KEY' }
  $sdk = '.local/amap.jar'
  if (!(Test-Path $sdk)) {
    Invoke-WebRequest -UseBasicParsing -Uri https://repo.maven.apache.org/maven2/com/amap/api/location/6.5.1/location-6.5.1.jar -OutFile $sdk
  }
  if ((Get-FileHash $sdk).Hash -ne 'BB3D497433D0ED51C9183EAFE6104D615D49E91770ABD711BFF327B30FC73722') { throw 'Unexpected location SDK digest' }
  $manifest = $manifest.Replace('<application ', '<uses-permission android:name="android.permission.INTERNET"/><uses-permission android:name="android.permission.ACCESS_NETWORK_STATE"/><uses-permission android:name="android.permission.ACCESS_WIFI_STATE"/><application ')
  $manifest = $manifest.Replace('</application>', ('<service android:name="com.amap.api.location.APSService" android:exported="false"/><meta-data android:name="com.amap.api.v2.apikey" android:value="'+$key+'"/></application>'))
  $source = $source.Replace('ASSISTED = false','ASSISTED = true')
  $libs += $sdk
  $sources += 'android/Assisted.java'
  $cp += ";$sdk"
}
[IO.File]::WriteAllText((Join-Path (Get-Location) "$out/AndroidManifest.xml"), $manifest, [Text.UTF8Encoding]::new($false))
Invoke-BuildStep "$tools/aapt.exe" package -f -M "$out/AndroidManifest.xml" -I $jar -A dist -S "$out/res" -F "$out/base.apk"
if ($DebugWebView) { $source = $source.Replace('super.onCreate(state);','super.onCreate(state); WebView.setWebContentsDebuggingEnabled(true);') }
[IO.File]::WriteAllText((Join-Path (Get-Location) "$out/Main.java"), $source, [Text.UTF8Encoding]::new($false))
Invoke-BuildStep javac -encoding UTF-8 -source 8 -target 8 -classpath $cp -d "$out/classes" "$out/Main.java" @sources
$classes = (Get-ChildItem "$out/classes/io/github/kbgimf/nearme/*.class" | Where-Object { $WithAMap -or $_.Name -notlike "Assisted*" }).FullName
Invoke-BuildStep "$tools/d8.bat" --lib $jar --min-api 26 --output $out @classes @libs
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
