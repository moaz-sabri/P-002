<!-- Managed by Foundation — identical in every full-stack project. -->
# النشر — JoudCraft

## Docker (التطوير)
```bash
cp .env.example .env
docker compose up -d       # http://127.0.0.1:8002 · phpMyAdmin http://127.0.0.1:9002
docker compose logs -f app-002
docker compose exec app-002 composer test
docker compose down        # docker compose down -v يحذف القاعدة
```
الخدمات: `app-002` (PHP-FPM، يشغّل `composer install` ويبني قاعدة فارغة من `database/schema.sql` عند البدء)، `web-002` (nginx)، `mysql-002`، `phpmyadmin-002`، `node-002` (بناء ومراقبة الأصول).

## استضافة PHP (الإنتاج)
```bash
composer install --no-dev -o     # أو داخل حاوية app-002
npm ci && npm run package        # ← release/joudcraft-<الوقت>.zip
```
ارفع الزيب وفكّه، ثم اتبع `DEPLOY.txt` الموجود داخله (فيه أيضاً `deploy/nginx.conf`).

**HTTPS** إلزامي للكوكيز الآمنة والتثبيت والعمل دون إنترنت.
