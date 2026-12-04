# P-002 — JoudCraft

## ما هو
لعبة بناء إبداعي بمنظور الشخص الأول (Three.js)، محلية بالكامل: لا خادم، لا حسابات. العوالم في IndexedDB، وتصدير/استيراد JSON. PWA تعمل دون إنترنت.

## النوع
`frontend` — راجع `foundation.json` (`build.rtl: false`: واجهة اللعب لا تنعكس).

## المجالات
| المجال | الملفات |
|---|---|
| العالم والقطع | `src/js/engine/world/`, `engine/blocks/` |
| الفيزياء والحركة | `engine/physics/`, `engine/player/`, `engine/vehicle/` |
| البناء (تحديد، نسخ، Undo/Redo) | `engine/building/` |
| الرسم | `engine/render/` (Three.js فقط هنا) |
| صيغة الملف | `src/js/domain/world-format.js` |
| التخزين | `src/js/repositories/world-repository.js` (IndexedDB `joudcraft`) |
| الجلسة والحفظ التلقائي | `src/js/services/{session,autosave}.js` |
| الواجهة | `src/js/ui/*.js` |

## خاص بهذا المشروع
- `engine/world`, `engine/physics`, `engine/building` لا تعتمد على Three.js أو DOM.
- خطوة فيزياء ثابتة 60Hz. لا طيران.
- الترجمة صريحة اللغة: `t(lang, key)` و `blockName(lang, block)`.
- أي تغيير في صيغة الملف يرفع `formatVersion` مع ترقية للملفات الأقدم.
- الأداء: راجع `docs/PERFORMANCE.md` قبل تغيير الرسم.
