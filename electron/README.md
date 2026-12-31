# بناء وتثبيت «RaHaF_Soft» على Windows (EXE)

تم تجهيز إعدادات Electron بالكامل لفتح النسخة المنشورة مباشرة:
`https://rahaf-soft.ai.studio/`

مع دعم:
- تسجيل الدخول بحساب Google داخل نافذة آمنة.
- فتح روابط واتساب والدفع في المتصفح الافتراضي.
- أيقونة التطبيق واختصار سطح المكتب.
- شاشة إعادة المحاولة إذا كان الجهاز بدون إنترنت عند الفتح.

## خطوات استخراج ملف الـ EXE على جهازك (Windows)
1. اسحب آخر تعديلات من GitHub:
   ```bash
   git pull
   ```
2. ثبّت أدوات بناء Electron (مرة واحدة فقط):
   ```bash
   npm install
   npm install -D electron electron-builder
   ```
3. أنشئ ملف التثبيت:
   ```bash
   npm run dist:exe
   ```
ستجد ملف التثبيت **`RaHaF_Soft Setup.exe`** داخل مجلد **`release/`** جاهزاً لتثبيته على أجهزة العملاء.
