# P-002 — JoudCraft

## ما هو
لعبة بناء إبداعي بمنظور الشخص الأول (Three.js)، Local-First: تعمل كاملة في المتصفح بلا حساب. العوالم في IndexedDB، وتصدير/استيراد JSON، وPWA دون إنترنت. دخول اختياري عبر TAM يزامن العوالم بين الأجهزة (الخادم PHP للدخول والمزامنة فقط).

## النوع
`full-stack` — راجع `foundation.json` (`build.rtl: false`: واجهة اللعب لا تنعكس).

## المجالات
| المجال | الملفات |
|---|---|
| العالم والقطع | `src/js/engine/world/`, `engine/blocks/` |
| الفيزياء والحركة | `engine/physics/`, `engine/player/`, `engine/vehicle/` |
| البناء (تحديد، نسخ، Undo/Redo) | `engine/building/` |
| الرسم | `engine/render/` (Three.js فقط هنا) |
| صيغة الملف | `src/js/domain/world-format.js` |
| التخزين | `src/js/repositories/world-repository.js` (IndexedDB `p002`) |
| الجلسة والحفظ التلقائي | `src/js/services/{session,autosave}.js` |
| الدخول والمزامنة | `src/js/ui/account.js`, `domain/sync-records.js`؛ الباقي من وحدة Foundation `tam-sync` (`foundation/{sync,account}.js` وملفات الخادم). ملك المشروع: `app/Config/sync.php` (المخازن وحدودها ومعرّف الكتلة) و`PlanLimits` |
| الواجهة | `src/js/ui/*.js` |

## خاص بهذا المشروع
- `engine/world`, `engine/physics`, `engine/building` لا تعتمد على Three.js أو DOM.
- خطوة فيزياء ثابتة 60Hz. لا طيران.
- الترجمة صريحة اللغة: `t(lang, key)` و `blockName(lang, block)`.
- أي تغيير في صيغة الملف يرفع `formatVersion` مع ترقية للملفات الأقدم.
- كل كتابة لـ `worlds/chunks/images` تمرّ من `world-repository.js` لأنها تسجّل `outbox` في المعاملة نفسها.
- المجسّمات في `public/models/` (ليس `assets/`: البناء يمسح `assets/`).
- الأداء: راجع `docs/PERFORMANCE.md` قبل تغيير الرسم.
