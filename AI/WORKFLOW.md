# سير العمل على JoudCraft / P-002

## التشغيل محليًا (تطوير)
```bash
docker compose up --build          # app-002 → http://localhost:3000
```
بعد تغيير الحزم (`package.json`): `docker compose up --build -V`.

## الإنتاج محليًا (مع العمل دون إنترنت)
```bash
docker compose --profile prod up --build prod-002    # http://localhost:8080
```
التثبيت كـ PWA على هاتف يتطلب HTTPS فعليًا (HTTP على الشبكة المحلية لا يكفي).

## الاختبار
```bash
docker compose run --rm app-002 npx vitest run
# أو محليًا بدون Docker:
npm test
```
ثم راجع قائمة الاختبار اليدوي الكاملة (23 بندًا) في `docs/TESTING.md` قبل أي إصدار.
**لا تُعلن أي تعديل "جاهزًا" قبل تشغيل الاثنين (vitest + القائمة اليدوية ذات الصلة).**

## قياس الأداء
```bash
npm run perf:worlds
# أو عبر Docker:
docker compose run --rm -v ./perf-worlds:/app/perf-worlds app-002 node scripts/make-worlds.mjs
```
استورد الملفات الناتجة من `perf-worlds/` داخل اللعبة وفعّل "إظهار الأداء"، ثم سجّل الأرقام في
`docs/PERFORMANCE.md`.

## إضافة قطعة أو خامة جديدة
1. عرّف القطعة في `src/blocks/registry.ts` (المعرّف، التصنيف، الشكل، صناديق التصادم، `solid`).
2. إن احتاجت خامة جديدة: ارسمها في `src/render/textures.ts`.
3. أضف اسمها في `src/ui/i18n.ts` لكلا اللغتين (ar/en).
4. لا تُغيّر معرّف قطعة موجودة أبدًا — فقط أضف جديدة.

## تغيير شكل البيانات المحفوظة
1. ارفع `FORMAT_VERSION` في `src/storage/format.ts`.
2. أضف مسار ترقية (migration) من الإصدار السابق.
3. اختبر: استيراد ملف عالم بصيغة قديمة يجب أن يُرقَّى بنجاح أو يُرفض بوضوح إن كان تالفًا.

## النشر للإنتاج (خادم خارجي)
راجع `docs/DEPLOY.md` — اللعبة ملفات static بالكامل (`dist/`)، تُرفع لأي استضافة static أو تُشغَّل
عبر `server/index.js` (Express) خلف Nginx/HTTPS.

## قبل أي Commit
- `npm run build` (يشمل `tsc --noEmit`) يمر بدون أخطاء type
- `npm test` يمر بدون فشل جديد
- أي بند من `docs/TESTING.md` يتأثر بالتغيير أُعيد اختباره يدويًا
- `CHANGELOG.md` محدَّث إن كان التغيير يستحق سطرًا
