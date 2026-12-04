# JoudCraft (P-002) — تعريف المشروع لأدوات الذكاء الاصطناعي

> هذا الملف (وما يليه RULES.md وWORKFLOW.md) يتّبع معيار `AI/` من Development Foundation.
> **المشروع هنا ليس PHP** — معايير Foundation الستة (naming/structure/docker/coding/security/testing)
> مكتوبة أصلًا لمولّد مشاريع PHP، فطُبِّقت هنا بمبادئها لا بحرفيتها. راجع RULES.md للانحرافات المتعمدة.

## ما هو هذا المشروع
لعبة بناء إبداعي بمنظور الشخص الأول (TypeScript + Three.js + Vite)، محلية بالكامل (لا خادم بيانات،
لا حسابات مستخدمين، لا قاعدة بيانات) — التخزين عبر IndexedDB في المتصفح فقط. PWA تعمل دون إنترنت.
المعمارية الكاملة والمراحل المُنجزة في `docs/ARCHITECTURE.md`.

## المكدّس التقني الفعلي
- TypeScript (strict) + Three.js + Vite — بناء static بالكامل، لا SSR
- `idb` للتخزين (IndexedDB)، `vite-plugin-pwa` للعمل دون إنترنت
- `vitest` للاختبارات (7 ملفات، تغطي body/building/car/editor/features/gamepad/storage)
- واجهة HTML/CSS بلا إطار عمل، عربية افتراضية (RTL) + إنجليزية (`src/ui/i18n.ts`)
- خادم الإنتاج: Express صغير (`server/index.js`) يقدّم ملفات `dist/` الثابتة فقط — لا منطق أعمال فيه
- Docker: مرحلة `dev` (Vite dev server) ومرحلة `prod` (بناء static + Express)
- خدمات Docker المحلية تتبع معيار Foundation `{service}-{project_id}`: `app-002` (تطوير)، `prod-002`
  (إنتاج محلي، profile `prod`)

## لماذا لا يوجد app/Controllers أو app/Models أو database/
هذا تصميم متعمّد وليس نقصًا: لا يوجد خادم بيانات ولا طلبات HTTP تحمل منطق أعمال يستحق طبقات
Controller→Service→Repository. البنية الفعلية (`src/core, world, blocks, physics, player, render,
building, storage, ui, pwa`) هي تطبيق Foundation لمبدأ "فصل الطبقات" بما يناسب محرك لعبة عميل-فقط:
- `src/world`, `src/physics`, `src/building` — منطق مستقل لا يعتمد على Three.js أو DOM (قابل للاختبار بمعزل)
- `src/render`, `src/player` — طبقة العرض والإدخال (تعادل دور "Controller" هنا)
- `src/storage` — الوصول للبيانات (IndexedDB)، يعادل دور Repository
- `server/index.js` هو الـ "Controller" الوحيد الذي يلمس HTTP فعليًا، وهو متعمّد البساطة (ملف واحد)

## البنية
```
src/
  core/      حلقة اللعبة، الإعدادات، الأحداث
  world/     World, Chunk, Grid, حدود المنصة
  blocks/    السجل المركزي للقطع وأشكالها
  physics/   الجاذبية والتصادم و raycast
  player/    الحركة، الكاميرا، الإدخال
  render/    المشهد، الإضاءة، الخامات، InstancedMesh
  building/  الوضع، المعاينة، التحديد، السجل (Undo/Redo)
  storage/   IndexedDB، الحفظ التلقائي، التصدير/الاستيراد
  ui/        الشاشات والمكونات والترجمة (i18n ar/en)
  pwa/       تسجيل Service Worker وشاشة التحديث
server/      خادم static للإنتاج (Express، ملف واحد)
public/      أيقونات PWA
scripts/     أدوات بناء/قياس أداء (make-worlds.mjs)
docs/        ARCHITECTURE, DEPLOY, NEXT, PERFORMANCE, TESTING
tests/       vitest — 7 ملفات اختبار
AI/          PROJECT.md, RULES.md, WORKFLOW.md (هذا الملف وما يليه)
docker-compose.yml, Dockerfile, .env.example
```

## الوضع الحالي (الإصدار 1.5.0)
المراحل 1–6 مكتملة (المحرك، البناء، Undo/Redo، اللمس، الحفظ/العوالم، PWA). قائمة اختبار يدوية من
23 بندًا في `docs/TESTING.md`؛ 61 اختبارًا آليًا + متصفح محاكٍ منفَّذة.

## التوثيق الموجود
- `README.md` — نظرة عامة وتشغيل
- `docs/ARCHITECTURE.md` — المعمارية المعتمدة والمراحل
- `docs/TESTING.md` — قائمة الاختبار اليدوي الكاملة
- `docs/PERFORMANCE.md` — قياسات الأداء
- `docs/DEPLOY.md` — النشر (ملفات static فقط)
- `docs/NEXT.md` — استئناف العمل لاحقًا
- `CHANGELOG.md`
