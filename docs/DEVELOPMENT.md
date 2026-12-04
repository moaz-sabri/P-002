# التطوير — JoudCraft

```bash
npm install
npm run dev        # بناء + مراقبة + http://127.0.0.1:8002
npm run check      # معيار Foundation + الترجمات
npm test           # eslint + node --test (74 اختبار)
npm run build      # → dist/
npm run perf:worlds  # عوالم كبيرة للأداء → tests/fixtures/perf-worlds/
```
Docker: `docker compose up -d` → http://127.0.0.1:8002

## قواعد
- JavaScript فقط (قرار Foundation 0003). التوثيق الاختياري للأنواع عبر JSDoc.
- `engine/world`, `engine/physics`, `engine/building` بلا Three.js ولا DOM — تُختبر في `tests/`.
- كل نص في `src/i18n/ar.json` و `en.json` (نفس المفاتيح)، ويُستدعى `t(lang, key)` من `src/js/i18n.js`.
- الأنماط لا تنعكس مع العربية (أزرار اللعب بمكانها الفيزيائي): `foundation.json` → `build.rtl: false`.
- الإعدادات في `localStorage['p002.settings']` (يُقرأ المفتاح القديم `joudcraft.settings` مرة للترحيل). العوالم في IndexedDB `joudcraft` (الاسم القديم محفوظ كي لا تضيع العوالم).
- اختبار يدوي: قائمة `docs/TESTING.md`.
