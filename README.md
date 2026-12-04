# JoudCraft

لعبة بناء إبداعي محلية بمنظور الشخص الأول. المعمارية: `docs/ARCHITECTURE.md`.

## التشغيل
```bash
docker compose up --build          # تطوير: http://localhost:3000
docker build --target prod -t joudcraft . && docker run --rm -p 3000:3000 joudcraft   # إنتاج
```
بعد تغيير الحزم: `docker compose up --build -V`.

## الاختبارات
```bash
docker compose run --rm app-002 npx vitest run
```
(يحتاج مجلد `tests` داخل الصورة، فأعد البناء بعد تعديل الاختبارات.)

## الحالة
المراحل 1–4: الحركة، البناء، أدوات التعديل وUndo/Redo، وتحكم اللمس مع إعدادات الأزرار. ثم الحفظ التلقائي وإدارة العوالم وتصدير واستيراد JSON. ثم PWA ومنع تكبير الشاشة.

## الهاتف
من هاتف على نفس الشبكة: `http://<عنوان-الكمبيوتر>:3000`. اللعب بالوضع الأفقي فقط.

## تسلق الجدار
اقفز على الجدار واستمر بالدفع للأمام حتى القمة.

## التثبيت والعمل دون إنترنت
Service Worker يعمل في نسخة الإنتاج فقط:
```bash
docker compose --profile prod up --build prod-002    # http://localhost:8080
```
التثبيت على هاتف يتطلب استضافة بـ HTTPS (عنوان الشبكة المحلية بـ HTTP لا يكفي).

## وثائق
`docs/ARCHITECTURE.md` · `docs/TESTING.md` · `docs/PERFORMANCE.md` · `docs/DEPLOY.md` · `docs/NEXT.md` · `CHANGELOG.md`

## إضافة قطعة جديدة
خامة أو شكل موجود: سطر في `src/blocks/registry.ts`. خامة جديدة: رسامها في `src/render/textures.ts` واسمها في `src/ui/i18n.ts`.

## الترخيص
MIT (ملف `LICENSE`). مكتبات التشغيل: three (MIT) و idb (ISC) و express (MIT) و workbox (MIT).

## الأبواب والألوان والصور
- `F` أو ✋ يفتح الباب ويغلقه، و`P` أو 🖌 يلوّن القطعة المستهدفة.
- اللون والصورة يُختاران من المكتبة. السطح يلتصق بالوجه المستهدف (أرض، جدار، سقف).
- أسطح الصورة نفسها المتجاورة تعرض صورة واحدة ممتدة.
- وضع الليل من الإعدادات؛ تضيء أقرب 8 مصابيح للاعب.
