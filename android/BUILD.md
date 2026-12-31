# XO Android app (WebView wrapper)

The APK wraps the live site in a WebView: `https://xo-store.onrender.com/`.
Links to other hosts (WhatsApp, tel:, mailto:) open in the phone's own apps.

Built with the Android SDK command line tools (build-tools 34.0.0, platform android-34, JDK 17):

```bash
aapt2 compile --dir res -o out/res.zip
aapt2 link -o out/base.apk -I $ANDROID_JAR --manifest AndroidManifest.xml -R out/res.zip \
  --java out/gen --auto-add-overlay --min-sdk-version 24 --target-sdk-version 34
javac -source 8 -target 8 -bootclasspath $ANDROID_JAR -d out/classes $(find src out/gen -name '*.java')
d8 --lib $ANDROID_JAR --min-api 24 --output out/dex $(find out/classes -name '*.class')
zip -u out/base.apk out/dex/classes.dex
zipalign -f -p 4 out/base.apk out/aligned.apk
apksigner sign --ks <keystore> --out XO.apk out/aligned.apk
```

The release keystore is kept outside this repo. Keep using the same key for future
versions, otherwise Android treats the update as a different app and refuses to install it.
