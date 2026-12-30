# TAAFY
Requires Node.js 24 (or 22.13+). No packages to install.

    node server.js   ->  http://localhost:3000

Data is stored in taafy.db (SQLite). Do not open the HTML files directly or use Live Server.
Before real use: HTTPS with NODE_ENV=production, database backups, a privacy policy,
password reset by email, and a way for parents to delete their data.

## بيانات تجريبية للعرض
شغّل `node seed-demo.js` لإنشاء/إعادة إنشاء قاعدة بيانات منفصلة باسم `demo-taafy.db` بها حسابان و6 أطفال وتقييمات تاريخية لمدة شهرين. هذه بيانات وهمية فقط.
على Windows CMD لتشغيل التطبيق بهذه القاعدة:

    set DB_FILE=demo-taafy.db && node server.js

كلمة المرور المشتركة للحسابين: `TaafyDemo2026!`
- `mariam.parent@example.com` — هاتف وهمي: `+20 100 000 0001`
- `ahmed.parent@example.com` — هاتف وهمي: `+20 100 000 0002`

القاعدة التجريبية لا تستبدل `taafy.db` الأساسية. شغّل سكربت seed-demo.js فقط في بيئة الاختبار؛ فهو يحذف ويعيد إنشاء ملف demo-taafy.db.
