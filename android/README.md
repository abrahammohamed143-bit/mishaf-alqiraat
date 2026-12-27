# براعم لنظام Android

ده غلاف Android حوالين تطبيق براعم نفسه. ملفات التطبيق (index.html و app.js و styles.css و sw.js و manifest و مجلدات `audio/` و `icons/`) مش متكررة هنا في الريبو؛ سكربت الـ workflow بينسخها من جذر المشروع جوه `app/src/main/assets/` قبل البناء، فالنسخة اللي في الـ APK دايمًا هي آخر نسخة منشورة.

الـ WebView بياخد الملفات من `https://appassets.androidplatform.net/assets/` عن طريق `WebViewAssetLoader` (مش `file://`)، عشان يبقى ليها أصل https حقيقي: التخزين المحلي (نتيجة واجب اليوم) يفضل محفوظ، ومقاطع الصوت تشتغل من غير نت، وفيديوهات يوتيوب تلاقي referrer سليم.

## البناء من GitHub Actions

`.github/workflows/build-android-apk.yml` بيبني الـ APK على كل push للـ main، وبينشر الملف في Release باسم `apk-build-<رقم البناء>`.

آخر نسخة دايمًا على الرابط ده:

```
https://github.com/abrahammohamed143-bit/baraem-atfal/releases/latest/download/baraem-atfal.apk
```

## البناء على جهاز

1. نزّل Android Studio وثبّته.
2. افتح مجلد `android` من المشروع.
3. انسخ ملفات الويب الأول (من جذر المشروع):

   ```
   mkdir -p android/app/src/main/assets
   cp index.html app.js styles.css manifest.webmanifest sw.js android/app/src/main/assets/
   cp -R audio icons android/app/src/main/assets/
   ```

4. من القائمة: **Build > Build Bundle(s) / APK(s) > Build APK(s)**.
5. الـ APK هيطلع في `android/app/build/outputs/apk/debug/app-debug.apk`. انقله للموبايل وافتحه، وممكن يطلب منك السماح بالتثبيت من المصدر ده.
