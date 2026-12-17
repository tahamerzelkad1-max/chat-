# WhatsChat 💬

تطبيق دردشة لحظي بتصميم WhatsApp Web. التقنيات: React + TypeScript + Tailwind + Supabase (Auth, Postgres, Realtime, Storage).

**المزايا:** حسابات، محادثات فردية وجماعية لحظية، صور/فيديو/ملفات، ملصقات (جاهزة + مفضلة + رفع ملصقاتك، بعضها متحرك)، رد مع معاينة، منشن `@` مع قائمة اقتراحات، حالة الاتصال وآخر ظهور، مؤشر الكتابة، علامات ✓ / ✓✓ / ✓✓ زرقاء، إشعارات المتصفح، عربي/إنجليزي (RTL)، ليلي/نهاري، متجاوب.

## 1) التشغيل على الكمبيوتر
1. ثبّت [Node.js 18+](https://nodejs.org).
2. أنشئ مشروعاً مجانياً في [Supabase](https://supabase.com).
3. من **SQL Editor** الصق محتوى `supabase/schema.sql` كاملاً ثم **Run**.
4. من **Authentication → Providers → Email** عطّل **Confirm email** لتجربة أسرع (اختياري).
5. انسخ `.env.example` إلى `.env` وضع القيمتين من **Settings → API**: `Project URL` و`anon public key`.
   لا تضع مفتاح `service_role` في المشروع أبداً. مفتاح anon عام بطبيعته، والحماية تتم عبر سياسات RLS.
6. شغّل:
```bash
npm install
npm run dev
```
افتح http://localhost:5173 وأنشئ حسابين (في متصفحين مختلفين) للتجربة. كل مستخدم جديد ينضم تلقائياً إلى مجموعة "WhatsChat 👋".

## 2) الرفع على GitHub
```bash
git init
git add .
git commit -m "WhatsChat"
git branch -M main
git remote add origin https://github.com/USERNAME/whatschat.git
git push -u origin main
```
ملف `.env` مُستثنى تلقائياً عبر `.gitignore`.

## 3) النشر على الإنترنت (Vercel أو Netlify)
1. أدخل مستودع GitHub في [Vercel](https://vercel.com) → **Add New Project**.
2. الإعدادات: Framework = Vite، Build = `npm run build`، Output = `dist`.
3. أضف متغيرَي البيئة `VITE_SUPABASE_URL` و`VITE_SUPABASE_ANON_KEY` ثم **Deploy**.
4. في Supabase → **Authentication → URL Configuration** ضع رابط موقعك في **Site URL**.

## البنية
`src/App.tsx` الواجهة · `src/lib.ts` الاتصال والترجمة والملصقات · `supabase/schema.sql` الجداول والصلاحيات والتخزين.
