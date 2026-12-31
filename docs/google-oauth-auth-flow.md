# تسجيل الدخول عبر Google في Matjark

## رحلة التفويض والجلسة

تبدأ الأزرار في كل تطبيق من عميل `createBrowserClient` الخاص بـ `@supabase/ssr`، مع PKCE صريح و`redirectTo` خاص بمضيف التطبيق:

| التطبيق | Callback داخلي |
|---|---|
| Matjark | `/auth/callback` على `matjark.store` أو `localhost:3000` |
| Matjark-Control | `/auth/callback` على `control.matjark.store` أو `localhost:3001` |
| Matjark-Driver | `/auth/callback` على `driver.matjark.store` أو `localhost:3002` |

يبني Supabase عنوان التفويض إلى Google. عنوان العودة المسجل لدى Google هو callback الخاص بـ Supabase Auth، وليس Route Handler داخل Next.js. بعد موافقة Google، يعالج Supabase التفويض ثم يعيد المتصفح إلى Callback التطبيق ومعه `code`. ينفذ Route Handler في التطبيق `exchangeCodeForSession(code)`، ويتحقق من الجلسة عبر `getUser()`، ويتأكد من أن معالج cookies كتب جلسة صالحة قبل التوجيه. لا تطابق Proxy التطبيقات مسار `/auth/callback`.

تستخدم التطبيقات ملفات cookies منفصلة في التطوير ولا تضبط `Domain` مشتركًا. في الإنتاج تبقى cookies host-only؛ الإعداد `SameSite=Lax` و`Secure` على HTTPS. لذلك لا تنقل جلسة Control تلقائيًا إلى مضيف Matjark أو Driver.

## سبب الرجوع دون جلسة

كان Control يوجه حسابات `customer` إلى `/store` على مضيف Matjark، وحسابات `driver` إلى مضيف Driver بعد إنشاء الجلسة على مضيف Control. بما أن cookie خاص بمضيف Control، يصل المستخدم إلى التطبيق الآخر دون الجلسة. أصبح Control يعرض وجهة تسجيل الدخول المناسبة ورابطًا صريحًا للمضيف الصحيح، كي تُنشأ الجلسة على مضيفه.

وتستخدم Supabase قيمة Site URL كوجهة بديلة عندما لا تكون قيمة `redirectTo` مسموحة. كان ملف إعداد Supabase المحلي في الجذر يسمح بعنوان مختلف عن callback الفعلي، ولم يكن ملف Driver يعرف قائمة callbacks. أضيفت callbacks المحلية لكل المنافذ إلى إعدادات Supabase المحلية، مع إبقاء إعدادات الإنتاج دون تغيير.

## مراجعة الإعدادات خارج المستودع

لم تتغير إعدادات Google Cloud أو Supabase الإنتاجية. راجع يدويًا لوحة المشروع `msslufrbxcvnwmdrseyb`:

1. في Google OAuth Client، استخدم Authorized redirect URI المعروض في إعداد Google Provider بلوحة Supabase. عند استخدام نطاق Supabase الافتراضي للمشروع، يكون `https://msslufrbxcvnwmdrseyb.supabase.co/auth/v1/callback`؛ إذا كان للمشروع نطاق Auth مخصص فالقيمة المعروضة في اللوحة هي المرجع.
2. في Supabase Auth URL Configuration، اجعل Site URL هو المضيف الأساسي المعتمد، وأضف كقيم Redirect URL منفصلة:
   - `https://matjark.store/auth/callback`
   - `https://control.matjark.store/auth/callback`
   - `https://driver.matjark.store/auth/callback`
3. عند استخدام مشروع Supabase البعيد أثناء التطوير، أضف callbacks المحلية المطابقة للمضيف والمنفذ الفعليين: `localhost:3000`, `localhost:3001`, و`localhost:3002`، مع مسار `/auth/callback`.
4. لا تسجل Client Secret في المستودع أو في متغير `NEXT_PUBLIC_*`. لم أقرأ ملفات `.env` ولم أغيّر مفاتيح المزود أو نطاقاته.

عنوان redirect المرفوض قد يجعل Supabase يعود إلى Site URL بدل callback الذي طلبه التطبيق. توصي وثائق Supabase بتسجيل callback المستعمل في `redirectTo` ضمن Redirect URLs، واستخدام المسار الدقيق في الإنتاج: [إعداد Redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls). يوضح دليل Google flow فصل PKCE عن عودة Google إلى Supabase ثم عودة Supabase إلى تطبيق SSR: [Supabase Google OAuth](https://supabase.com/docs/guides/auth/social-sign-in/auth-google).
