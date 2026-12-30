# تغليف «RaHaF_Soft» كبرنامج Windows بصيغة EXE

تم تضمين ملف التشغيل الرئيسي لـ Electron في `electron/main.cjs`.

## خطوات التصدير إلى ملف EXE على جهازك:
1. قم بتنزيل ملفات المشروع وتشغيل:
   ```bash
   npm install
   npm run build
   ```
2. ثبّت حزمة Electron و Electron Builder:
   ```bash
   npm install -D electron electron-builder
   ```
3. أضف الحقول التالية إلى `package.json`:
   ```json
   "main": "electron/main.cjs",
   "build": {
     "appId": "com.rahaf.soft",
     "productName": "RaHaF_Soft",
     "files": ["dist/**/*", "electron/**/*"],
     "win": { "target": "nsis" }
   }
   ```
4. نفّذ أمر البناء:
   ```bash
   npx electron-builder --win
   ```
سيتم إنشاء ملف التثبيت `.exe` داخل مجلد `dist/`.

> **بديل فوري بدون بناء:** يمكنك تثبيت التطبيق الآن مباشرة عبر زر **«تثبيت التطبيق»** من متصفح Chrome أو Edge ليعمل في نافذة مستقلة على Windows مع دعم كامل للعمل بدون إنترنت.
