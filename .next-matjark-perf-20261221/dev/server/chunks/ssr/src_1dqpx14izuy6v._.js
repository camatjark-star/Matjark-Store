(()=>{"use strict";module.exports=["[project]/src/components/forms/auth-form.tsx [app-ssr] (ecmascript)",((__turbopack_context__) => {


__turbopack_context__.s([
    "AuthForm",
    ()=>AuthForm
]);
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$ssr$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$ssr$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/dist/server/route-modules/app-page/vendored/ssr/react-jsx-dev-runtime.js [app-ssr] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$ssr$2f$react$2e$js__$5b$app$2d$ssr$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/dist/server/route-modules/app-page/vendored/ssr/react.js [app-ssr] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$navigation$2e$js__$5b$app$2d$ssr$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/navigation.js [app-ssr] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$client$2f$app$2d$dir$2f$link$2e$js__$5b$app$2d$ssr$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/dist/client/app-dir/link.js [app-ssr] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$supabase$2f$browser$2e$ts__$5b$app$2d$ssr$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/src/lib/supabase/browser.ts [app-ssr] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$auth$2d$redirect$2e$ts__$5b$app$2d$ssr$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/src/lib/auth-redirect.ts [app-ssr] (ecmascript)");
"use client";
;
;
;
;
;
;
function AuthForm({ mode }) {
    const router = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$navigation$2e$js__$5b$app$2d$ssr$5d$__$28$ecmascript$29$__["useRouter"])();
    const params = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$navigation$2e$js__$5b$app$2d$ssr$5d$__$28$ecmascript$29$__["useSearchParams"])();
    const [busy, setBusy] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$ssr$2f$react$2e$js__$5b$app$2d$ssr$5d$__$28$ecmascript$29$__["useState"])(false);
    const [message, setMessage] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$ssr$2f$react$2e$js__$5b$app$2d$ssr$5d$__$28$ecmascript$29$__["useState"])(params.get("auth") === "google_failed" ? "تعذر إكمال تسجيل الدخول عبر Google. حاول مرة أخرى." : "");
    const next = (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$auth$2d$redirect$2e$ts__$5b$app$2d$ssr$5d$__$28$ecmascript$29$__["safeAuthDestination"])(params.get("next"), mode === "register" ? "/welcome" : "/account");
    async function submit(event) {
        event.preventDefault();
        setBusy(true);
        setMessage("");
        const form = new FormData(event.currentTarget);
        const email = String(form.get("email") || "").trim();
        const password = String(form.get("password") || "");
        const db = (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$supabase$2f$browser$2e$ts__$5b$app$2d$ssr$5d$__$28$ecmascript$29$__["createClient"])();
        try {
            if (mode === "reset") {
                const { error } = await db.auth.resetPasswordForEmail(email, {
                    redirectTo: authCallbackUrl("/account/update-password")
                });
                if (error) throw error;
                setMessage("إذا كان البريد مسجلاً، ستصلك رسالة لاستعادة كلمة المرور.");
                return;
            }
            if (mode === "register") {
                const { error } = await db.auth.signUp({
                    email,
                    password,
                    options: {
                        data: {
                            full_name: String(form.get("full_name") || "").trim()
                        },
                        emailRedirectTo: authCallbackUrl(next)
                    }
                });
                if (error) throw error;
                setMessage("تحقق من بريدك الإلكتروني لتأكيد إنشاء الحساب.");
                return;
            }
            const { error } = await db.auth.signInWithPassword({
                email,
                password
            });
            if (error) throw error;
            router.replace(next);
            router.refresh();
        } catch  {
            setMessage(mode === "login" ? "تعذر تسجيل الدخول. تحقق من البريد وكلمة المرور." : "تعذر إتمام الطلب. تحقق من البيانات وحاول مجدداً.");
        } finally{
            setBusy(false);
        }
    }
    async function google() {
        setBusy(true);
        setMessage("");
        try {
            const { error } = await (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$supabase$2f$browser$2e$ts__$5b$app$2d$ssr$5d$__$28$ecmascript$29$__["createClient"])().auth.signInWithOAuth({
                provider: "google",
                options: {
                    redirectTo: authCallbackUrl(next)
                }
            });
            if (error) throw error;
        } catch  {
            setMessage("تعذر إكمال الدخول عبر Google. حاول مرة أخرى أو سجّل الدخول بالحساب نفسه.");
            setBusy(false);
        }
    }
    const title = mode === "login" ? "مرحباً بعودتك" : mode === "register" ? "أنشئ حساباً جديداً" : "استعادة كلمة المرور";
    return /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$ssr$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$ssr$5d$__$28$ecmascript$29$__["jsxDEV"])("section", {
        className: "mx-auto w-full max-w-md px-4 py-10",
        children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$ssr$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$ssr$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
            className: "rounded-3xl border border-[var(--line)] bg-white p-6 shadow-sm sm:p-8",
            children: [
                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$ssr$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$ssr$5d$__$28$ecmascript$29$__["jsxDEV"])("p", {
                    className: "text-xs font-bold text-[#749a37]",
                    children: "حساب متجرك"
                }, void 0, false, {
                    fileName: "[project]/src/components/forms/auth-form.tsx",
                    lineNumber: 22,
                    columnNumber: 153
                }, this),
                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$ssr$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$ssr$5d$__$28$ecmascript$29$__["jsxDEV"])("h1", {
                    className: "mt-1 text-2xl font-black",
                    children: title
                }, void 0, false, {
                    fileName: "[project]/src/components/forms/auth-form.tsx",
                    lineNumber: 22,
                    columnNumber: 215
                }, this),
                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$ssr$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$ssr$5d$__$28$ecmascript$29$__["jsxDEV"])("p", {
                    className: "mt-2 text-sm text-[var(--muted)]",
                    children: mode === "login" ? "سجّل الدخول لمتابعة طلباتك وقائمة المفضلة." : mode === "register" ? "أنشئ حساباً للتسوق ومتابعة طلباتك." : "أدخل بريدك الإلكتروني لإرسال رابط الاستعادة."
                }, void 0, false, {
                    fileName: "[project]/src/components/forms/auth-form.tsx",
                    lineNumber: 22,
                    columnNumber: 268
                }, this),
                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$ssr$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$ssr$5d$__$28$ecmascript$29$__["jsxDEV"])("form", {
                    onSubmit: submit,
                    className: "mt-6 grid gap-4",
                    children: [
                        mode === "register" ? /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$ssr$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$ssr$5d$__$28$ecmascript$29$__["jsxDEV"])("label", {
                            className: "grid gap-1.5 text-sm font-bold",
                            children: [
                                "الاسم",
                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$ssr$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$ssr$5d$__$28$ecmascript$29$__["jsxDEV"])("input", {
                                    name: "full_name",
                                    required: true,
                                    maxLength: 100,
                                    autoComplete: "name",
                                    className: "rounded-xl border border-[var(--line)] px-3 py-3 font-normal outline-none focus:border-[var(--brand-orange)]"
                                }, void 0, false, {
                                    fileName: "[project]/src/components/forms/auth-form.tsx",
                                    lineNumber: 22,
                                    columnNumber: 625
                                }, this)
                            ]
                        }, void 0, true, {
                            fileName: "[project]/src/components/forms/auth-form.tsx",
                            lineNumber: 22,
                            columnNumber: 570
                        }, this) : null,
                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$ssr$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$ssr$5d$__$28$ecmascript$29$__["jsxDEV"])("label", {
                            className: "grid gap-1.5 text-sm font-bold",
                            children: [
                                "البريد الإلكتروني",
                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$ssr$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$ssr$5d$__$28$ecmascript$29$__["jsxDEV"])("input", {
                                    type: "email",
                                    name: "email",
                                    required: true,
                                    autoComplete: "email",
                                    className: "rounded-xl border border-[var(--line)] px-3 py-3 font-normal outline-none focus:border-[var(--brand-orange)]"
                                }, void 0, false, {
                                    fileName: "[project]/src/components/forms/auth-form.tsx",
                                    lineNumber: 22,
                                    columnNumber: 900
                                }, this)
                            ]
                        }, void 0, true, {
                            fileName: "[project]/src/components/forms/auth-form.tsx",
                            lineNumber: 22,
                            columnNumber: 833
                        }, this),
                        mode !== "reset" ? /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$ssr$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$ssr$5d$__$28$ecmascript$29$__["jsxDEV"])("label", {
                            className: "grid gap-1.5 text-sm font-bold",
                            children: [
                                "كلمة المرور",
                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$ssr$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$ssr$5d$__$28$ecmascript$29$__["jsxDEV"])("input", {
                                    type: "password",
                                    name: "password",
                                    required: true,
                                    minLength: 8,
                                    autoComplete: mode === "login" ? "current-password" : "new-password",
                                    className: "rounded-xl border border-[var(--line)] px-3 py-3 font-normal outline-none focus:border-[var(--brand-orange)]"
                                }, void 0, false, {
                                    fileName: "[project]/src/components/forms/auth-form.tsx",
                                    lineNumber: 22,
                                    columnNumber: 1175
                                }, this)
                            ]
                        }, void 0, true, {
                            fileName: "[project]/src/components/forms/auth-form.tsx",
                            lineNumber: 22,
                            columnNumber: 1114
                        }, this) : null,
                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$ssr$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$ssr$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                            disabled: busy,
                            className: "mt-1 rounded-xl bg-[var(--brand-orange)] px-5 py-3 font-extrabold text-white disabled:opacity-60",
                            children: busy ? "جارٍ الإرسال…" : mode === "login" ? "تسجيل الدخول" : mode === "register" ? "إنشاء الحساب" : "إرسال رابط الاستعادة"
                        }, void 0, false, {
                            fileName: "[project]/src/components/forms/auth-form.tsx",
                            lineNumber: 22,
                            columnNumber: 1446
                        }, this)
                    ]
                }, void 0, true, {
                    fileName: "[project]/src/components/forms/auth-form.tsx",
                    lineNumber: 22,
                    columnNumber: 495
                }, this),
                mode !== "reset" ? /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$ssr$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$ssr$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$ssr$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$ssr$5d$__$28$ecmascript$29$__["Fragment"], {
                    children: [
                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$ssr$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$ssr$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                            className: "my-3 flex items-center gap-3 text-xs text-[var(--muted)]",
                            children: [
                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$ssr$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$ssr$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                    className: "h-px flex-1 bg-[var(--line)]"
                                }, void 0, false, {
                                    fileName: "[project]/src/components/forms/auth-form.tsx",
                                    lineNumber: 22,
                                    columnNumber: 1815
                                }, this),
                                "أو",
                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$ssr$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$ssr$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                    className: "h-px flex-1 bg-[var(--line)]"
                                }, void 0, false, {
                                    fileName: "[project]/src/components/forms/auth-form.tsx",
                                    lineNumber: 22,
                                    columnNumber: 1866
                                }, this)
                            ]
                        }, void 0, true, {
                            fileName: "[project]/src/components/forms/auth-form.tsx",
                            lineNumber: 22,
                            columnNumber: 1741
                        }, this),
                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$ssr$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$ssr$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                            type: "button",
                            disabled: busy,
                            onClick: google,
                            className: "w-full rounded-xl border border-[var(--line)] px-5 py-3 text-sm font-bold disabled:opacity-60",
                            children: mode === "register" ? "إنشاء حساب باستخدام Google" : "المتابعة باستخدام Google"
                        }, void 0, false, {
                            fileName: "[project]/src/components/forms/auth-form.tsx",
                            lineNumber: 22,
                            columnNumber: 1921
                        }, this)
                    ]
                }, void 0, true, {
                    fileName: "[project]/src/components/forms/auth-form.tsx",
                    lineNumber: 22,
                    columnNumber: 1739
                }, this) : null,
                message ? /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$ssr$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$ssr$5d$__$28$ecmascript$29$__["jsxDEV"])("p", {
                    role: "status",
                    className: "mt-4 rounded-xl bg-[var(--surface)] p-3 text-sm text-[var(--muted)]",
                    children: message
                }, void 0, false, {
                    fileName: "[project]/src/components/forms/auth-form.tsx",
                    lineNumber: 22,
                    columnNumber: 2194
                }, this) : null,
                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$ssr$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$ssr$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                    className: "mt-5 flex flex-wrap justify-between gap-3 text-sm text-[var(--muted)]",
                    children: mode === "login" ? /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$ssr$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$ssr$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$ssr$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$ssr$5d$__$28$ecmascript$29$__["Fragment"], {
                        children: [
                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$ssr$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$ssr$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$client$2f$app$2d$dir$2f$link$2e$js__$5b$app$2d$ssr$5d$__$28$ecmascript$29$__["default"], {
                                href: "/reset-password",
                                className: "hover:text-[var(--brand-orange)]",
                                children: "نسيت كلمة المرور؟"
                            }, void 0, false, {
                                fileName: "[project]/src/components/forms/auth-form.tsx",
                                lineNumber: 22,
                                columnNumber: 2421
                            }, this),
                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$ssr$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$ssr$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$client$2f$app$2d$dir$2f$link$2e$js__$5b$app$2d$ssr$5d$__$28$ecmascript$29$__["default"], {
                                href: `/register?next=${encodeURIComponent(next)}`,
                                className: "font-bold text-[var(--brand-orange)]",
                                children: "إنشاء حساب"
                            }, void 0, false, {
                                fileName: "[project]/src/components/forms/auth-form.tsx",
                                lineNumber: 22,
                                columnNumber: 2519
                            }, this)
                        ]
                    }, void 0, true, {
                        fileName: "[project]/src/components/forms/auth-form.tsx",
                        lineNumber: 22,
                        columnNumber: 2419
                    }, this) : mode === "register" ? /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$ssr$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$ssr$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$client$2f$app$2d$dir$2f$link$2e$js__$5b$app$2d$ssr$5d$__$28$ecmascript$29$__["default"], {
                        href: `/login?next=${encodeURIComponent(next)}`,
                        className: "font-bold text-[var(--brand-orange)]",
                        children: "لديك حساب؟ سجل الدخول"
                    }, void 0, false, {
                        fileName: "[project]/src/components/forms/auth-form.tsx",
                        lineNumber: 22,
                        columnNumber: 2671
                    }, this) : /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$ssr$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$ssr$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$client$2f$app$2d$dir$2f$link$2e$js__$5b$app$2d$ssr$5d$__$28$ecmascript$29$__["default"], {
                        href: "/login",
                        className: "font-bold text-[var(--brand-orange)]",
                        children: "العودة لتسجيل الدخول"
                    }, void 0, false, {
                        fileName: "[project]/src/components/forms/auth-form.tsx",
                        lineNumber: 22,
                        columnNumber: 2806
                    }, this)
                }, void 0, false, {
                    fileName: "[project]/src/components/forms/auth-form.tsx",
                    lineNumber: 22,
                    columnNumber: 2312
                }, this)
            ]
        }, void 0, true, {
            fileName: "[project]/src/components/forms/auth-form.tsx",
            lineNumber: 22,
            columnNumber: 66
        }, this)
    }, void 0, false, {
        fileName: "[project]/src/components/forms/auth-form.tsx",
        lineNumber: 22,
        columnNumber: 10
    }, this);
}
function authCallbackUrl(next) {
    const appOrigin = ("TURBOPACK compile-time falsy", 0) ? "TURBOPACK unreachable" : location.origin;
    const callbackUrl = new URL("/auth/callback", appOrigin);
    callbackUrl.searchParams.set("next", next);
    return callbackUrl.toString();
}
}),"[project]/src/lib/auth-redirect.ts [app-ssr] (ecmascript)",((__turbopack_context__) => {


__turbopack_context__.s([
    "safeAuthDestination",
    ()=>safeAuthDestination
]);
function safeAuthDestination(value, fallback) {
    return value && value.startsWith("/") && !value.startsWith("//") && !value.startsWith("/\\") ? value : fallback;
}
})];})()

//# sourceMappingURL=src_1dqpx14izuy6v._.js.map