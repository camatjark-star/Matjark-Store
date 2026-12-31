# بنية تطبيقات Matjark الثلاثة

## حدود التطبيقات

| التطبيق | مجلد المشروع | المنفذ المحلي الافتراضي | المسؤولية |
|---|---|---:|---|
| Matjark | جذر مساحة العمل | 3000 | واجهة العميل والكتالوج والسلة والطلبات |
| Matjark-Control | `Matjark-Control/` | 3001 | الإدارة والتجار والمنتجات والموردون والعمليات |
| Matjark-Driver | `Matjark-Driver/` | 3002 | بوابة السائق والعروض والتوصيل والتتبع |

لكل مجلد `package.json` و`package-lock.json` وتهيئة Next.js وTypeScript وESLint وملف `.env.example` خاص به. لا تستخدم الحزم أو ملفات البيئة الموجودة في مجلد تطبيق آخر. لا يوجد npm workspace يربط تشغيل التطبيقات ببعضها.

## التشغيل والفحص المنفرد

نفّذ الأوامر من مجلد التطبيق المقصود. أنشئ `.env.local` من `.env.example` لذلك التطبيق فقط، ثم ضع إعدادات Supabase الخاصة ببيئتك فيه.

```powershell
Set-Location D:\Matjark
npm ci
npm run dev
npm run typecheck
npm run lint
npm run build
```

```powershell
Set-Location D:\Matjark\Matjark-Control
npm ci
npm run dev
npm run typecheck
npm run lint
npm run build
```

```powershell
Set-Location D:\Matjark\Matjark-Driver
npm ci
npm run dev
npm run typecheck
npm run lint
npm run build
```

يعمل `npm start` من مجلد التطبيق بعد اكتمال بنائه. يعتمد `npm ci` على ملف القفل في المجلد نفسه.

## Supabase والعقود

تتصل التطبيقات بمرجع Supabase نفسه `msslufrbxcvnwmdrseyb`، لكن يملك كل تطبيق إعداداته. استخدم `NEXT_PUBLIC_SUPABASE_URL` و`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` في كل ملف بيئة مستقل. تبقى مفاتيح Service Role في متغيرات خادم غير عامة، ولا يطلب قالب Driver هذا المفتاح.

تستخدم التطبيقات حسابات Supabase Auth والأدوار الموجودة في قاعدة البيانات نفسها. الجلسات وملفات الارتباط مضبوطة لكل مضيف، وتُطبّق حواجز الأدوار على الخادم إضافةً إلى RLS. لا تنقل ملفات تعريف الارتباط أو إعدادات الإنتاج بين المجلدات.

لا تستورد التطبيقات ملفات من بعضها. فحص الحدود `node extraction-docs/tools/verify-independent-boundaries.mjs` يغطي التطبيقات الثلاثة ويتحقق من الواردات المحلية والحزم المعلنة. فحص `npm run test:app-boundaries` من الجذر يغطي حدود صفحات العميل والبوابات.

مصدر عقد حالات الطلب وخيارات أسعار المنتجات موجود في `shared/contracts/`. تُنسخ الملفات المطابقة إلى `src/lib/` داخل كل تطبيق كي لا يعتمد التشغيل على هذا المجلد. بعد تعديل عقد، استخدم `node scripts/sync-shared-contracts.mjs` ثم `npm run test:shared-contracts` من الجذر.

## فصل التطبيقات لاحقًا

انسخ مجلد التطبيق كاملًا، بما فيه ملف القفل والتهيئة وملف البيئة النموذجي والاختبارات والأصول. لا تنقل `.env` أو `.env.local` أو `.next` أو `node_modules`. في المستودع الجديد نفّذ `npm ci` ثم أوامر الفحص والبناء أعلاه. لا يحتاج تشغيل أي تطبيق إلى جذر مساحة العمل أو إلى تشغيل التطبيقين الآخرين.

## مصدر Migrations

المصدر النشط المرجعي هو `Matjark-Control/supabase/migrations`. تحققت قراءة CLI البعيدة من تطابق أرقام إصدارات Control 0001–0130 و0140–0144 مع سجل Supabase. مجلد الجذر يحتوي ملفات 0142–0143 محلية متعارضة ويفتقد 0144؛ لا تشغّل Supabase CLI منه.

راجِع `supabase/diagnostics/migration-audit/WORKSPACE_STATUS_2026-12-31.md` قبل تعديل migration. تم حفظ استعادة `get_global_checkout_payment_preview()` كاقتراح 0145 خارج مجلد التنفيذ النشط إلى أن تُراجع على مخطط الإنتاج. لم تُنفذ SQL أو أوامر دفع أو reset أو repair.
