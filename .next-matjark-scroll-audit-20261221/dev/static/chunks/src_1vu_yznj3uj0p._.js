(()=>{"use strict";(globalThis.TURBOPACK||(globalThis.TURBOPACK=[])).push(["object"==typeof document?document.currentScript:void 0,"[project]/src/app/data:08de64 [app-client] (ecmascript) <text/javascript>",((__turbopack_context__) => {


__turbopack_context__.s([
    "refreshCurrentPage",
    ()=>$$RSC_SERVER_ACTION_0
]);
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$build$2f$webpack$2f$loaders$2f$next$2d$flight$2d$loader$2f$action$2d$client$2d$wrapper$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/dist/build/webpack/loaders/next-flight-loader/action-client-wrapper.js [app-client] (ecmascript)");
/* __next_internal_action_entry_do_not_use__ [{"40531f72d8009a68bff87647352b2629a610bef4eb":{"name":"refreshCurrentPage"}},"src/app/actions.ts",""] */ "use turbopack: no side effects";
;
const $$RSC_SERVER_ACTION_0 = /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$build$2f$webpack$2f$loaders$2f$next$2d$flight$2d$loader$2f$action$2d$client$2d$wrapper$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["createServerReference"])("40531f72d8009a68bff87647352b2629a610bef4eb", __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$build$2f$webpack$2f$loaders$2f$next$2d$flight$2d$loader$2f$action$2d$client$2d$wrapper$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["callServer"], void 0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$build$2f$webpack$2f$loaders$2f$next$2d$flight$2d$loader$2f$action$2d$client$2d$wrapper$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["findSourceMapURL"], "refreshCurrentPage");
;
if (typeof globalThis.$RefreshHelpers$ === 'object' && globalThis.$RefreshHelpers !== null) {
    __turbopack_context__.k.registerExports(__turbopack_context__.m, globalThis.$RefreshHelpers$);
}
}),"[project]/src/components/navigation-scroll-manager.tsx [app-client] (ecmascript)",((__turbopack_context__) => {


__turbopack_context__.s([
    "NavigationScrollManager",
    ()=>NavigationScrollManager
]);
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/dist/compiled/react/index.js [app-client] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$navigation$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/navigation.js [app-client] (ecmascript)");
var _s = __turbopack_context__.k.signature();
"use client";
;
;
function NavigationScrollManager() {
    _s();
    const pathname = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$navigation$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["usePathname"])();
    const previousPathname = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useRef"])(pathname);
    const popNavigation = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useRef"])(false);
    const initialEffect = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useRef"])(true);
    (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useLayoutEffect"])({
        "NavigationScrollManager.useLayoutEffect": ()=>{
            const onPopState = {
                "NavigationScrollManager.useLayoutEffect.onPopState": ()=>{
                    popNavigation.current = true;
                }
            }["NavigationScrollManager.useLayoutEffect.onPopState"];
            window.addEventListener("popstate", onPopState);
            return ({
                "NavigationScrollManager.useLayoutEffect": ()=>window.removeEventListener("popstate", onPopState)
            })["NavigationScrollManager.useLayoutEffect"];
        }
    }["NavigationScrollManager.useLayoutEffect"], []);
    (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useLayoutEffect"])({
        "NavigationScrollManager.useLayoutEffect": ()=>{
            if (initialEffect.current) {
                initialEffect.current = false;
                if (!window.location.hash) {
                    window.scrollTo({
                        top: 0,
                        left: 0,
                        behavior: "auto"
                    });
                    document.documentElement.scrollTop = 0;
                    document.body.scrollTop = 0;
                }
                return;
            }
            if (previousPathname.current === pathname) {
                popNavigation.current = false;
                return;
            }
            previousPathname.current = pathname;
            if (popNavigation.current) {
                popNavigation.current = false;
                return;
            }
            if (window.location.hash) return;
            window.scrollTo({
                top: 0,
                left: 0,
                behavior: "auto"
            });
            document.documentElement.scrollTop = 0;
            document.body.scrollTop = 0;
        }
    }["NavigationScrollManager.useLayoutEffect"], [
        pathname
    ]);
    return null;
}
_s(NavigationScrollManager, "lc/Dyrkuv1Avv/aOdC8cSlE017A=", false, function() {
    return [
        __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$navigation$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["usePathname"]
    ];
});
_c = NavigationScrollManager;
var _c;
__turbopack_context__.k.register(_c, "NavigationScrollManager");
if (typeof globalThis.$RefreshHelpers$ === 'object' && globalThis.$RefreshHelpers !== null) {
    __turbopack_context__.k.registerExports(__turbopack_context__.m, globalThis.$RefreshHelpers$);
}
}),"[project]/src/components/pwa/app-install-prompt.tsx [app-client] (ecmascript)",((__turbopack_context__) => {


__turbopack_context__.s([
    "AppInstallPrompt",
    ()=>AppInstallPrompt
]);
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/dist/compiled/react/jsx-dev-runtime.js [app-client] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$client$2f$image$2d$component$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__Image__as__default$3e$__ = __turbopack_context__.i("[project]/node_modules/next/dist/client/image-component.js [app-client] (ecmascript) <export Image as default>");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$navigation$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/navigation.js [app-client] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/dist/compiled/react/index.js [app-client] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$download$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Download$3e$__ = __turbopack_context__.i("[project]/node_modules/lucide-react/dist/esm/icons/download.js [app-client] (ecmascript) <export default as Download>");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$share$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Share$3e$__ = __turbopack_context__.i("[project]/node_modules/lucide-react/dist/esm/icons/share.js [app-client] (ecmascript) <export default as Share>");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$x$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__X$3e$__ = __turbopack_context__.i("[project]/node_modules/lucide-react/dist/esm/icons/x.js [app-client] (ecmascript) <export default as X>");
;
var _s = __turbopack_context__.k.signature();
"use client";
;
;
;
;
function AppInstallPrompt() {
    _s();
    const pathname = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$navigation$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["usePathname"])();
    const [installEvent, setInstallEvent] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])(null);
    const [visible, setVisible] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])(false);
    const isIos = typeof navigator !== "undefined" && (/iPad|iPhone|iPod/.test(navigator.userAgent) || navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const isIosSafari = typeof navigator !== "undefined" && isIos && /Safari/.test(navigator.userAgent) && !/CriOS|FxiOS|EdgiOS/.test(navigator.userAgent);
    const [showInstructions, setShowInstructions] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])(false);
    const [message, setMessage] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])("");
    const embeddedInvoice = /^\/(admin|merchant)\/orders\/[^/]+\/invoice$/.test(pathname) || pathname.startsWith("/account/orders/") && pathname.endsWith("/invoice/preview");
    const hiddenArea = embeddedInvoice || pathname.startsWith("/admin") || pathname.startsWith("/merchant") || pathname.startsWith("/login") || pathname.startsWith("/register");
    (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useEffect"])({
        "AppInstallPrompt.useEffect": ()=>{
            if (hiddenArea) return;
            const standalone = window.matchMedia("(display-mode: standalone)").matches || "standalone" in navigator && Boolean(navigator.standalone);
            if (standalone || localStorage.getItem("matjark-app-installed") === "1") return;
            const onBeforeInstall = {
                "AppInstallPrompt.useEffect.onBeforeInstall": (event)=>{
                    if (localStorage.getItem("matjark-install-dismissed") === "1") return;
                    event.preventDefault();
                    setInstallEvent(event);
                    setVisible(true);
                }
            }["AppInstallPrompt.useEffect.onBeforeInstall"];
            const onInstalled = {
                "AppInstallPrompt.useEffect.onInstalled": ()=>{
                    localStorage.setItem("matjark-app-installed", "1");
                    setInstallEvent(null);
                    setVisible(false);
                    setMessage("تم تثبيت التطبيق على جهازك.");
                }
            }["AppInstallPrompt.useEffect.onInstalled"];
            window.addEventListener("beforeinstallprompt", onBeforeInstall);
            window.addEventListener("appinstalled", onInstalled);
            if (isIosSafari && localStorage.getItem("matjark-install-dismissed") !== "1") {
                queueMicrotask({
                    "AppInstallPrompt.useEffect": ()=>setVisible(true)
                }["AppInstallPrompt.useEffect"]);
            }
            return ({
                "AppInstallPrompt.useEffect": ()=>{
                    window.removeEventListener("beforeinstallprompt", onBeforeInstall);
                    window.removeEventListener("appinstalled", onInstalled);
                }
            })["AppInstallPrompt.useEffect"];
        }
    }["AppInstallPrompt.useEffect"], [
        hiddenArea,
        isIosSafari
    ]);
    async function install() {
        if (!installEvent) {
            if (isIosSafari) setShowInstructions(true);
            return;
        }
        setInstallEvent(null);
        try {
            await installEvent.prompt();
            const choice = await installEvent.userChoice;
            if (choice.outcome === "accepted") {
                setMessage("تم قبول تثبيت متجرك. أكمل الخطوة التي يعرضها جهازك.");
                setVisible(false);
            } else {
                setVisible(false);
                localStorage.setItem("matjark-install-dismissed", "1");
            }
        } catch  {
            setMessage("تعذر بدء التثبيت. أعد تحميل الصفحة وحاول مرة أخرى.");
            setVisible(false);
        }
    }
    function dismiss() {
        setVisible(false);
        setShowInstructions(false);
        localStorage.setItem("matjark-install-dismissed", "1");
    }
    if (hiddenArea) return null;
    if (message) return /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
        role: "status",
        className: "fixed bottom-4 left-4 right-4 z-[90] mx-auto flex max-w-md items-center gap-3 rounded-2xl bg-[#282a2d] p-4 text-sm font-bold text-white shadow-xl",
        children: [
            message,
            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                type: "button",
                onClick: ()=>setMessage(""),
                "aria-label": "إغلاق",
                className: "mr-auto rounded-lg p-1 hover:bg-white/10",
                children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$x$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__X$3e$__["X"], {
                    size: 18
                }, void 0, false, {
                    fileName: "[project]/src/components/pwa/app-install-prompt.tsx",
                    lineNumber: 82,
                    columnNumber: 334
                }, this)
            }, void 0, false, {
                fileName: "[project]/src/components/pwa/app-install-prompt.tsx",
                lineNumber: 82,
                columnNumber: 209
            }, this)
        ]
    }, void 0, true, {
        fileName: "[project]/src/components/pwa/app-install-prompt.tsx",
        lineNumber: 82,
        columnNumber: 23
    }, this);
    if (!visible) return null;
    return /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("aside", {
        dir: "rtl",
        "aria-label": "تثبيت تطبيق متجرك",
        className: "fixed bottom-[calc(5.75rem+env(safe-area-inset-bottom))] left-3 right-3 z-[90] mx-auto max-w-lg rounded-2xl border border-[var(--line)] bg-white p-4 shadow-[0_12px_45px_rgba(25,31,38,.18)] md:bottom-5",
        children: [
            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                className: "flex items-start gap-3",
                children: [
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$client$2f$image$2d$component$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__Image__as__default$3e$__["default"], {
                        src: "/images/branding/install-app.png",
                        alt: "",
                        width: 48,
                        height: 48,
                        className: "h-12 w-12 rounded-xl"
                    }, void 0, false, {
                        fileName: "[project]/src/components/pwa/app-install-prompt.tsx",
                        lineNumber: 87,
                        columnNumber: 7
                    }, this),
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                        className: "min-w-0 flex-1",
                        children: [
                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("p", {
                                className: "font-extrabold text-[var(--ink)]",
                                children: "نزّل تطبيق متجرك"
                            }, void 0, false, {
                                fileName: "[project]/src/components/pwa/app-install-prompt.tsx",
                                lineNumber: 88,
                                columnNumber: 39
                            }, this),
                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("p", {
                                className: "mt-1 text-xs leading-5 text-[var(--muted)]",
                                children: "ثبّت المتجر على جهازك للوصول إليه بسرعة."
                            }, void 0, false, {
                                fileName: "[project]/src/components/pwa/app-install-prompt.tsx",
                                lineNumber: 88,
                                columnNumber: 107
                            }, this)
                        ]
                    }, void 0, true, {
                        fileName: "[project]/src/components/pwa/app-install-prompt.tsx",
                        lineNumber: 88,
                        columnNumber: 7
                    }, this),
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                        type: "button",
                        onClick: dismiss,
                        "aria-label": "إغلاق إشعار التثبيت",
                        className: "-mt-1 -ml-1 grid h-8 w-8 shrink-0 place-items-center rounded-lg text-[var(--muted)] hover:bg-[var(--surface)]",
                        children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$x$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__X$3e$__["X"], {
                            size: 18
                        }, void 0, false, {
                            fileName: "[project]/src/components/pwa/app-install-prompt.tsx",
                            lineNumber: 89,
                            columnNumber: 202
                        }, this)
                    }, void 0, false, {
                        fileName: "[project]/src/components/pwa/app-install-prompt.tsx",
                        lineNumber: 89,
                        columnNumber: 7
                    }, this)
                ]
            }, void 0, true, {
                fileName: "[project]/src/components/pwa/app-install-prompt.tsx",
                lineNumber: 86,
                columnNumber: 5
            }, this),
            showInstructions ? /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                className: "mt-3 rounded-xl bg-[var(--surface)] p-3 text-xs leading-6 text-[var(--ink)]",
                children: [
                    "اضغط زر المشاركة ",
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$share$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Share$3e$__["Share"], {
                        className: "mx-1 inline",
                        size: 15
                    }, void 0, false, {
                        fileName: "[project]/src/components/pwa/app-install-prompt.tsx",
                        lineNumber: 91,
                        columnNumber: 135
                    }, this),
                    " في Safari، ثم اختر «إضافة إلى الشاشة الرئيسية»."
                ]
            }, void 0, true, {
                fileName: "[project]/src/components/pwa/app-install-prompt.tsx",
                lineNumber: 91,
                columnNumber: 25
            }, this) : null,
            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                className: "mt-3 flex items-center justify-end gap-2",
                children: [
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                        type: "button",
                        onClick: dismiss,
                        className: "rounded-xl px-3 py-2 text-xs font-bold text-[var(--muted)]",
                        children: "لاحقاً"
                    }, void 0, false, {
                        fileName: "[project]/src/components/pwa/app-install-prompt.tsx",
                        lineNumber: 92,
                        columnNumber: 63
                    }, this),
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                        type: "button",
                        onClick: install,
                        className: "inline-flex items-center gap-2 rounded-xl bg-[var(--brand-orange)] px-4 py-2.5 text-sm font-extrabold text-white",
                        children: [
                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$download$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Download$3e$__["Download"], {
                                size: 17
                            }, void 0, false, {
                                fileName: "[project]/src/components/pwa/app-install-prompt.tsx",
                                lineNumber: 92,
                                columnNumber: 354
                            }, this),
                            installEvent ? "تثبيت التطبيق" : showInstructions ? "حسناً" : "طريقة التثبيت"
                        ]
                    }, void 0, true, {
                        fileName: "[project]/src/components/pwa/app-install-prompt.tsx",
                        lineNumber: 92,
                        columnNumber: 189
                    }, this)
                ]
            }, void 0, true, {
                fileName: "[project]/src/components/pwa/app-install-prompt.tsx",
                lineNumber: 92,
                columnNumber: 5
            }, this)
        ]
    }, void 0, true, {
        fileName: "[project]/src/components/pwa/app-install-prompt.tsx",
        lineNumber: 85,
        columnNumber: 10
    }, this);
}
_s(AppInstallPrompt, "gfSPHCI6xn7zushZhs3RDYJhWKU=", false, function() {
    return [
        __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$navigation$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["usePathname"]
    ];
});
_c = AppInstallPrompt;
var _c;
__turbopack_context__.k.register(_c, "AppInstallPrompt");
if (typeof globalThis.$RefreshHelpers$ === 'object' && globalThis.$RefreshHelpers !== null) {
    __turbopack_context__.k.registerExports(__turbopack_context__.m, globalThis.$RefreshHelpers$);
}
}),"[project]/src/components/pwa/pull-to-refresh.tsx [app-client] (ecmascript)",((__turbopack_context__) => {


__turbopack_context__.s([
    "PullToRefresh",
    ()=>PullToRefresh
]);
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/dist/compiled/react/jsx-dev-runtime.js [app-client] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/dist/compiled/react/index.js [app-client] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$navigation$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/navigation.js [app-client] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$app$2f$data$3a$08de64__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$text$2f$javascript$3e$__ = __turbopack_context__.i("[project]/src/app/data:08de64 [app-client] (ecmascript) <text/javascript>");
;
var _s = __turbopack_context__.k.signature();
"use client";
;
;
;
const PULL_DISTANCE = 72;
const MAX_DISTANCE = 112;
function PullToRefresh() {
    _s();
    const pathname = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$navigation$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["usePathname"])();
    const startY = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useRef"])(null);
    const startTarget = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useRef"])(null);
    const refreshing = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useRef"])(false);
    const distanceRef = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useRef"])(0);
    const [distance, setDistance] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])(0);
    const [status, setStatus] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])("idle");
    const finish = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useCallback"])({
        "PullToRefresh.useCallback[finish]": (succeeded)=>{
            refreshing.current = false;
            setStatus(succeeded ? "success" : "error");
            distanceRef.current = 0;
            setDistance(0);
        }
    }["PullToRefresh.useCallback[finish]"], []);
    const refresh = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useCallback"])({
        "PullToRefresh.useCallback[refresh]": ()=>{
            if (refreshing.current) return;
            refreshing.current = true;
            setStatus("refreshing");
            distanceRef.current = PULL_DISTANCE;
            setDistance(PULL_DISTANCE);
            void ({
                "PullToRefresh.useCallback[refresh]": async ()=>{
                    try {
                        await (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$app$2f$data$3a$08de64__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$text$2f$javascript$3e$__["refreshCurrentPage"])(pathname);
                        window.dispatchEvent(new Event("matjark:pull-refresh"));
                        finish(true);
                    } catch  {
                        finish(false);
                    }
                }
            })["PullToRefresh.useCallback[refresh]"]();
        }
    }["PullToRefresh.useCallback[refresh]"], [
        pathname,
        finish
    ]);
    (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useEffect"])({
        "PullToRefresh.useEffect": ()=>{
            if (!navigator.maxTouchPoints && !window.matchMedia("(pointer: coarse)").matches) return;
            const canPull = {
                "PullToRefresh.useEffect.canPull": (touchTarget)=>{
                    const active = document.activeElement;
                    if (active instanceof HTMLElement && (active.closest("input, textarea, select, [contenteditable='true']") || active.closest("[role='dialog']"))) return false;
                    if (window.scrollY > 1) return false;
                    const target = touchTarget instanceof Element ? touchTarget : document.elementFromPoint(window.innerWidth / 2, 1);
                    if (target?.closest("[data-no-pull-refresh], [role='dialog'], [role='menu'], [data-carousel], [data-horizontal-scroll]")) return false;
                    if (target?.closest("[data-preserve-on-refresh='true']")) return false;
                    let element = target;
                    while(element){
                        const style = window.getComputedStyle(element);
                        if (/(auto|scroll)/.test(style.overflowY) && element.scrollHeight > element.clientHeight && element.scrollTop > 0) return false;
                        element = element.parentElement;
                    }
                    return true;
                }
            }["PullToRefresh.useEffect.canPull"];
            const onTouchStart = {
                "PullToRefresh.useEffect.onTouchStart": (event)=>{
                    if (!canPull() || refreshing.current || event.touches.length !== 1) {
                        startY.current = null;
                        startTarget.current = null;
                        return;
                    }
                    startY.current = event.touches[0].clientY;
                    startTarget.current = event.target;
                }
            }["PullToRefresh.useEffect.onTouchStart"];
            const onTouchMove = {
                "PullToRefresh.useEffect.onTouchMove": (event)=>{
                    if (startY.current === null || refreshing.current || event.touches.length !== 1) return;
                    const delta = event.touches[0].clientY - startY.current;
                    if (delta <= 0) return;
                    if (canPull(startTarget.current)) {
                        event.preventDefault();
                        setStatus("pulling");
                        const nextDistance = Math.min(MAX_DISTANCE, delta * 0.55);
                        distanceRef.current = nextDistance;
                        setDistance(nextDistance);
                    }
                }
            }["PullToRefresh.useEffect.onTouchMove"];
            const onTouchEnd = {
                "PullToRefresh.useEffect.onTouchEnd": ()=>{
                    if (startY.current === null) return;
                    startY.current = null;
                    startTarget.current = null;
                    if (distanceRef.current >= PULL_DISTANCE) refresh();
                    else {
                        distanceRef.current = 0;
                        setDistance(0);
                        setStatus("idle");
                    }
                }
            }["PullToRefresh.useEffect.onTouchEnd"];
            document.addEventListener("touchstart", onTouchStart, {
                passive: true
            });
            document.addEventListener("touchmove", onTouchMove, {
                passive: false
            });
            document.addEventListener("touchend", onTouchEnd, {
                passive: true
            });
            return ({
                "PullToRefresh.useEffect": ()=>{
                    document.removeEventListener("touchstart", onTouchStart);
                    document.removeEventListener("touchmove", onTouchMove);
                    document.removeEventListener("touchend", onTouchEnd);
                }
            })["PullToRefresh.useEffect"];
        }
    }["PullToRefresh.useEffect"], [
        refresh
    ]);
    if (status === "idle" && distance === 0) return null;
    const progress = Math.min(1, distance / PULL_DISTANCE);
    const reduced = ("TURBOPACK compile-time value", "object") !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const message = status === "pulling" ? progress >= 1 ? "اترك للتحديث" : "اسحب لتحديث الصفحة" : status === "refreshing" ? "جارٍ تحديث البيانات" : status === "success" ? "تم تحديث البيانات" : "تعذر التحديث";
    return /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
        "aria-live": "polite",
        "aria-atomic": "true",
        "data-pull-to-refresh": true,
        "data-state": status,
        dir: "rtl",
        className: `pull-refresh-indicator pointer-events-none fixed inset-x-3 top-[calc(env(safe-area-inset-top)+0.75rem)] z-[120] mx-auto flex h-12 w-fit max-w-[calc(100vw-1.5rem)] items-center justify-center gap-2 rounded-2xl border px-3 py-2 text-[var(--ink)] shadow-[0_12px_36px_rgba(40,42,45,.16)] backdrop-blur-xl ${status === "error" ? "border-red-200 bg-[var(--surface-raised)]" : "border-[var(--line)] bg-[var(--surface-raised)]/95"}`,
        style: {
            transform: `translateY(${reduced ? 0 : Math.min(distance - 56, 56)}px)`,
            transition: status === "pulling" ? "none" : "transform 220ms cubic-bezier(0.2, 0.75, 0.25, 1), opacity 180ms ease",
            opacity: status === "pulling" ? Math.max(0.35, progress) : 1
        },
        children: [
            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                className: `grid h-8 w-8 shrink-0 place-items-center rounded-xl ${status === "success" ? "bg-[var(--accent-soft)] text-[var(--accent-ink)]" : status === "error" ? "bg-red-50 text-red-600" : "bg-[var(--accent-soft)] text-[var(--brand-orange)]"}`,
                children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("svg", {
                    "aria-hidden": "true",
                    viewBox: "0 0 24 24",
                    className: `pull-refresh-ring h-7 w-7 ${status === "refreshing" && !reduced ? "pull-refresh-spin" : ""}`,
                    fill: "none",
                    children: [
                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("circle", {
                            className: "pull-refresh-track",
                            cx: "12",
                            cy: "12",
                            r: "9",
                            stroke: "currentColor",
                            strokeWidth: "2"
                        }, void 0, false, {
                            fileName: "[project]/src/components/pwa/pull-to-refresh.tsx",
                            lineNumber: 138,
                            columnNumber: 11
                        }, this),
                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("circle", {
                            className: "pull-refresh-progress",
                            cx: "12",
                            cy: "12",
                            r: "9",
                            stroke: "currentColor",
                            strokeWidth: "2",
                            strokeLinecap: "round",
                            strokeDasharray: "56.55",
                            strokeDashoffset: status === "pulling" ? 56.55 * (1 - progress) : status === "refreshing" ? 36 : 0
                        }, void 0, false, {
                            fileName: "[project]/src/components/pwa/pull-to-refresh.tsx",
                            lineNumber: 139,
                            columnNumber: 11
                        }, this),
                        status === "success" ? /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("path", {
                            className: "pull-refresh-state-icon",
                            d: "m8 12 2.5 2.5L16.5 9",
                            stroke: "currentColor",
                            strokeWidth: "2",
                            strokeLinecap: "round",
                            strokeLinejoin: "round"
                        }, void 0, false, {
                            fileName: "[project]/src/components/pwa/pull-to-refresh.tsx",
                            lineNumber: 151,
                            columnNumber: 15
                        }, this) : status === "error" ? /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("path", {
                            className: "pull-refresh-state-icon",
                            d: "M12 8v5m0 3h.01",
                            stroke: "currentColor",
                            strokeWidth: "2",
                            strokeLinecap: "round"
                        }, void 0, false, {
                            fileName: "[project]/src/components/pwa/pull-to-refresh.tsx",
                            lineNumber: 153,
                            columnNumber: 17
                        }, this) : /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("path", {
                            className: "pull-refresh-state-icon",
                            d: "M12 7v9m-3-3 3 3 3-3",
                            stroke: "currentColor",
                            strokeWidth: "1.8",
                            strokeLinecap: "round",
                            strokeLinejoin: "round"
                        }, void 0, false, {
                            fileName: "[project]/src/components/pwa/pull-to-refresh.tsx",
                            lineNumber: 154,
                            columnNumber: 17
                        }, this)
                    ]
                }, void 0, true, {
                    fileName: "[project]/src/components/pwa/pull-to-refresh.tsx",
                    lineNumber: 137,
                    columnNumber: 9
                }, this)
            }, void 0, false, {
                fileName: "[project]/src/components/pwa/pull-to-refresh.tsx",
                lineNumber: 130,
                columnNumber: 7
            }, this),
            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                className: "pr-1 text-xs font-bold",
                children: message
            }, void 0, false, {
                fileName: "[project]/src/components/pwa/pull-to-refresh.tsx",
                lineNumber: 157,
                columnNumber: 7
            }, this)
        ]
    }, void 0, true, {
        fileName: "[project]/src/components/pwa/pull-to-refresh.tsx",
        lineNumber: 113,
        columnNumber: 5
    }, this);
}
_s(PullToRefresh, "BpyfaqPIvldzJlIgil6MCTLrlpM=", false, function() {
    return [
        __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$navigation$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["usePathname"]
    ];
});
_c = PullToRefresh;
var _c;
__turbopack_context__.k.register(_c, "PullToRefresh");
if (typeof globalThis.$RefreshHelpers$ === 'object' && globalThis.$RefreshHelpers !== null) {
    __turbopack_context__.k.registerExports(__turbopack_context__.m, globalThis.$RefreshHelpers$);
}
}),"[project]/src/components/storefront/cart-link.tsx [app-client] (ecmascript)",((__turbopack_context__) => {


__turbopack_context__.s([
    "CartLink",
    ()=>CartLink
]);
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/dist/compiled/react/jsx-dev-runtime.js [app-client] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$client$2f$app$2d$dir$2f$link$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/dist/client/app-dir/link.js [app-client] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/dist/compiled/react/index.js [app-client] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$shopping$2d$bag$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__ShoppingBag$3e$__ = __turbopack_context__.i("[project]/node_modules/lucide-react/dist/esm/icons/shopping-bag.js [app-client] (ecmascript) <export default as ShoppingBag>");
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$supabase$2f$browser$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/src/lib/supabase/browser.ts [app-client] (ecmascript)");
;
var _s = __turbopack_context__.k.signature();
"use client";
;
;
;
;
function CartLink({ userId, initialCount }) {
    _s();
    const [count, setCount] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])(initialCount);
    const requestInFlight = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useRef"])(false);
    const hasMounted = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useRef"])(false);
    (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useEffect"])({
        "CartLink.useEffect": ()=>{
            let active = true;
            const refresh = {
                "CartLink.useEffect.refresh": async ()=>{
                    if (!userId) {
                        setCount(0);
                        return;
                    }
                    if (requestInFlight.current || !navigator.onLine || document.visibilityState === "hidden") return;
                    requestInFlight.current = true;
                    try {
                        const db = (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$supabase$2f$browser$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__["createClient"])();
                        const { data, error } = await db.from("cart_items").select("quantity,carts!inner(user_id)").eq("carts.user_id", userId);
                        if (error) throw error;
                        const nextCount = (data ?? []).reduce({
                            "CartLink.useEffect.refresh.nextCount": (total, item)=>{
                                const quantity = Number(item.quantity);
                                return total + (Number.isSafeInteger(quantity) && quantity > 0 ? quantity : 0);
                            }
                        }["CartLink.useEffect.refresh.nextCount"], 0);
                        if (active) setCount(nextCount);
                    } catch (error) {
                        if (active) console.warn("Could not refresh the customer cart count.", error);
                    } finally{
                        requestInFlight.current = false;
                    }
                }
            }["CartLink.useEffect.refresh"];
            const refreshOnVisible = {
                "CartLink.useEffect.refreshOnVisible": ()=>{
                    if (document.visibilityState === "visible") void refresh();
                }
            }["CartLink.useEffect.refreshOnVisible"];
            const refreshAfterCartChange = {
                "CartLink.useEffect.refreshAfterCartChange": ()=>void refresh()
            }["CartLink.useEffect.refreshAfterCartChange"];
            if (hasMounted.current) void refresh();
            hasMounted.current = true;
            window.addEventListener("focus", refreshAfterCartChange);
            window.addEventListener("online", refreshAfterCartChange);
            window.addEventListener("matjark:cart-updated", refreshAfterCartChange);
            document.addEventListener("visibilitychange", refreshOnVisible);
            return ({
                "CartLink.useEffect": ()=>{
                    active = false;
                    window.removeEventListener("focus", refreshAfterCartChange);
                    window.removeEventListener("online", refreshAfterCartChange);
                    window.removeEventListener("matjark:cart-updated", refreshAfterCartChange);
                    document.removeEventListener("visibilitychange", refreshOnVisible);
                }
            })["CartLink.useEffect"];
        }
    }["CartLink.useEffect"], [
        userId
    ]);
    const visibleCount = Number.isSafeInteger(count) && count > 0 ? count : 0;
    return /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$client$2f$app$2d$dir$2f$link$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["default"], {
        href: "/cart",
        "aria-label": visibleCount ? `السلة، ${visibleCount} منتج` : "السلة",
        className: "relative grid h-10 w-10 shrink-0 place-items-center rounded-xl text-[var(--ink)] transition hover:bg-[var(--surface)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-orange)]",
        children: [
            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$shopping$2d$bag$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__ShoppingBag$3e$__["ShoppingBag"], {
                size: 20,
                strokeWidth: 1.9
            }, void 0, false, {
                fileName: "[project]/src/components/storefront/cart-link.tsx",
                lineNumber: 60,
                columnNumber: 5
            }, this),
            visibleCount > 0 ? /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                className: "absolute -left-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full border border-[var(--surface-raised)] bg-[var(--brand-green)] px-1 text-[9px] font-black text-white",
                children: visibleCount > 99 ? "٩٩+" : visibleCount.toLocaleString("ar-EG")
            }, void 0, false, {
                fileName: "[project]/src/components/storefront/cart-link.tsx",
                lineNumber: 61,
                columnNumber: 25
            }, this) : null
        ]
    }, void 0, true, {
        fileName: "[project]/src/components/storefront/cart-link.tsx",
        lineNumber: 58,
        columnNumber: 10
    }, this);
}
_s(CartLink, "j3aRQpOI2q4VaZjtTIGQhADPPQg=");
_c = CartLink;
var _c;
__turbopack_context__.k.register(_c, "CartLink");
if (typeof globalThis.$RefreshHelpers$ === 'object' && globalThis.$RefreshHelpers !== null) {
    __turbopack_context__.k.registerExports(__turbopack_context__.m, globalThis.$RefreshHelpers$);
}
}),"[project]/src/components/storefront/notification-bell.tsx [app-client] (ecmascript)",((__turbopack_context__) => {


__turbopack_context__.s([
    "NotificationBell",
    ()=>NotificationBell
]);
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/dist/compiled/react/jsx-dev-runtime.js [app-client] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/dist/compiled/react/index.js [app-client] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$client$2f$app$2d$dir$2f$link$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/dist/client/app-dir/link.js [app-client] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$navigation$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/navigation.js [app-client] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$archive$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Archive$3e$__ = __turbopack_context__.i("[project]/node_modules/lucide-react/dist/esm/icons/archive.js [app-client] (ecmascript) <export default as Archive>");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$bell$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Bell$3e$__ = __turbopack_context__.i("[project]/node_modules/lucide-react/dist/esm/icons/bell.js [app-client] (ecmascript) <export default as Bell>");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$check$2d$check$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__CheckCheck$3e$__ = __turbopack_context__.i("[project]/node_modules/lucide-react/dist/esm/icons/check-check.js [app-client] (ecmascript) <export default as CheckCheck>");
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$marketplace$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/src/lib/marketplace.ts [app-client] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$supabase$2f$browser$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/src/lib/supabase/browser.ts [app-client] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$supabase$2f$realtime$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/src/lib/supabase/realtime.ts [app-client] (ecmascript)");
;
var _s = __turbopack_context__.k.signature();
"use client";
;
;
;
;
;
;
;
function notificationRetryDelay(attempt) {
    return 250 * 2 ** attempt;
}
async function withNotificationFetchRetry(operation, retries = 2) {
    let attempt = 0;
    while(true){
        try {
            return await operation();
        } catch (error) {
            if (attempt >= retries) throw error;
            await new Promise((resolve)=>window.setTimeout(resolve, notificationRetryDelay(attempt)));
            attempt += 1;
        }
    }
}
function NotificationBell({ userId, placement = "header" }) {
    _s();
    const router = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$navigation$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useRouter"])();
    const rootRef = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useRef"])(null);
    const [open, setOpen] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])(false);
    const [items, setItems] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])([]);
    const [unread, setUnread] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])(0);
    const [loadFailed, setLoadFailed] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])(false);
    const [initialLoading, setInitialLoading] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])(true);
    const [retrying, setRetrying] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])(false);
    const [realtimeHealthy, setRealtimeHealthy] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])(false);
    const refreshInFlight = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useRef"])(null);
    const initialRefreshUser = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useRef"])(null);
    const failureLogged = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useRef"])(false);
    const itemsRef = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useRef"])([]);
    const markingRead = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useRef"])(new Set());
    (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useEffect"])({
        "NotificationBell.useEffect": ()=>{
            if (!open) return;
            const onPointerDown = {
                "NotificationBell.useEffect.onPointerDown": (event)=>{
                    if (event.target instanceof Node && !rootRef.current?.contains(event.target)) setOpen(false);
                }
            }["NotificationBell.useEffect.onPointerDown"];
            const onKeyDown = {
                "NotificationBell.useEffect.onKeyDown": (event)=>{
                    if (event.key === "Escape") setOpen(false);
                }
            }["NotificationBell.useEffect.onKeyDown"];
            document.addEventListener("pointerdown", onPointerDown);
            document.addEventListener("keydown", onKeyDown);
            return ({
                "NotificationBell.useEffect": ()=>{
                    document.removeEventListener("pointerdown", onPointerDown);
                    document.removeEventListener("keydown", onKeyDown);
                }
            })["NotificationBell.useEffect"];
        }
    }["NotificationBell.useEffect"], [
        open
    ]);
    const refresh = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useCallback"])({
        "NotificationBell.useCallback[refresh]": async ()=>{
            if (!userId) return false;
            if (!navigator.onLine) {
                setLoadFailed(true);
                setInitialLoading(false);
                setRetrying(false);
                return false;
            }
            if (document.visibilityState === "hidden") return false;
            if (refreshInFlight.current) return refreshInFlight.current;
            const request = ({
                "NotificationBell.useCallback[refresh].request": async ()=>{
                    try {
                        const result = await withNotificationFetchRetry({
                            "NotificationBell.useCallback[refresh].request": async ()=>{
                                const db = (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$supabase$2f$browser$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__["createClient"])();
                                const response = await Promise.all([
                                    db.from("notifications").select("id,title,body,data,is_read,created_at").eq("user_id", userId).eq("is_archived", false).order("created_at", {
                                        ascending: false
                                    }).limit(6),
                                    db.from("notifications").select("id", {
                                        count: "exact",
                                        head: true
                                    }).eq("user_id", userId).eq("is_archived", false).eq("is_read", false)
                                ]);
                                if (response[0].error || response[1].error) throw response[0].error || response[1].error;
                                return response;
                            }
                        }["NotificationBell.useCallback[refresh].request"]);
                        const [{ data, error: listError }, { count, error: countError }] = result;
                        if (listError || countError) throw listError ?? countError;
                        setLoadFailed(false);
                        failureLogged.current = false;
                        const nextItems = data ?? [];
                        const unique = new Map(nextItems.map({
                            "NotificationBell.useCallback[refresh].request": (item)=>[
                                    item.id,
                                    item
                                ]
                        }["NotificationBell.useCallback[refresh].request"]));
                        const sortedItems = [
                            ...unique.values()
                        ].sort({
                            "NotificationBell.useCallback[refresh].request.sortedItems": (a, b)=>b.created_at.localeCompare(a.created_at)
                        }["NotificationBell.useCallback[refresh].request.sortedItems"]).slice(0, 6);
                        itemsRef.current = sortedItems;
                        setItems(sortedItems);
                        setUnread(count ?? 0);
                        return true;
                    } catch (error) {
                        if (!failureLogged.current) {
                            console.warn("Notification inbox is temporarily unavailable; it will retry with backoff.", error);
                            failureLogged.current = true;
                        }
                        if (itemsRef.current.length === 0) setLoadFailed(true);
                        return false;
                    } finally{
                        setInitialLoading(false);
                        setRetrying(false);
                    }
                }
            })["NotificationBell.useCallback[refresh].request"]();
            refreshInFlight.current = request;
            try {
                return await request;
            } finally{
                if (refreshInFlight.current === request) refreshInFlight.current = null;
            }
        }
    }["NotificationBell.useCallback[refresh]"], [
        userId
    ]);
    (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useEffect"])({
        "NotificationBell.useEffect": ()=>{
            if (!userId) return;
            const onPullRefresh = {
                "NotificationBell.useEffect.onPullRefresh": ()=>{
                    if (!rootRef.current?.getClientRects().length) return;
                    void refresh();
                }
            }["NotificationBell.useEffect.onPullRefresh"];
            window.addEventListener("matjark:pull-refresh", onPullRefresh);
            return ({
                "NotificationBell.useEffect": ()=>window.removeEventListener("matjark:pull-refresh", onPullRefresh)
            })["NotificationBell.useEffect"];
        }
    }["NotificationBell.useEffect"], [
        userId,
        refresh
    ]);
    (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useEffect"])({
        "NotificationBell.useEffect": ()=>{
            if (!userId) return;
            let unsubscribeRealtime = null;
            try {
                unsubscribeRealtime = (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$supabase$2f$realtime$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__["subscribeToRealtimeTable"])({
                    table: "notifications",
                    filter: `user_id=eq.${userId}`,
                    identity: `user:${userId}`,
                    callback: {
                        "NotificationBell.useEffect": ()=>{
                            void refresh();
                        }
                    }["NotificationBell.useEffect"],
                    onStatus: {
                        "NotificationBell.useEffect": (status)=>setRealtimeHealthy(status === "SUBSCRIBED")
                    }["NotificationBell.useEffect"]
                });
            } catch (error) {
                console.warn("Notification Realtime subscription unavailable; polling fallback remains active.", error);
            }
            return ({
                "NotificationBell.useEffect": ()=>{
                    setRealtimeHealthy(false);
                    unsubscribeRealtime?.();
                }
            })["NotificationBell.useEffect"];
        }
    }["NotificationBell.useEffect"], [
        userId,
        refresh
    ]);
    (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useEffect"])({
        "NotificationBell.useEffect": ()=>{
            if (!userId) {
                initialRefreshUser.current = null;
                return;
            }
            let stopped = false;
            let pollTimer = null;
            let pollFailures = 0;
            const stopPoll = {
                "NotificationBell.useEffect.stopPoll": ()=>{
                    if (pollTimer !== null) window.clearTimeout(pollTimer);
                    pollTimer = null;
                }
            }["NotificationBell.useEffect.stopPoll"];
            const schedulePoll = {
                "NotificationBell.useEffect.schedulePoll": (delay = 30000)=>{
                    stopPoll();
                    if (stopped || realtimeHealthy || !navigator.onLine || document.visibilityState === "hidden") return;
                    pollTimer = window.setTimeout({
                        "NotificationBell.useEffect.schedulePoll": async ()=>{
                            pollTimer = null;
                            if (stopped || realtimeHealthy) return;
                            const succeeded = await refresh();
                            pollFailures = succeeded ? 0 : Math.min(pollFailures + 1, 4);
                            schedulePoll(Math.min(30000 * 2 ** pollFailures, 120000));
                        }
                    }["NotificationBell.useEffect.schedulePoll"], delay);
                }
            }["NotificationBell.useEffect.schedulePoll"];
            if (initialRefreshUser.current !== userId) {
                initialRefreshUser.current = userId;
                queueMicrotask({
                    "NotificationBell.useEffect": ()=>{
                        void refresh();
                    }
                }["NotificationBell.useEffect"]);
            }
            schedulePoll();
            const onOnline = {
                "NotificationBell.useEffect.onOnline": ()=>{
                    pollFailures = 0;
                    void refresh();
                    schedulePoll();
                }
            }["NotificationBell.useEffect.onOnline"];
            const onOffline = {
                "NotificationBell.useEffect.onOffline": ()=>stopPoll()
            }["NotificationBell.useEffect.onOffline"];
            const onVisibilityChange = {
                "NotificationBell.useEffect.onVisibilityChange": ()=>{
                    if (document.visibilityState === "hidden") stopPoll();
                    else {
                        pollFailures = 0;
                        void refresh();
                        schedulePoll();
                    }
                }
            }["NotificationBell.useEffect.onVisibilityChange"];
            window.addEventListener("online", onOnline);
            window.addEventListener("offline", onOffline);
            document.addEventListener("visibilitychange", onVisibilityChange);
            return ({
                "NotificationBell.useEffect": ()=>{
                    stopped = true;
                    window.removeEventListener("online", onOnline);
                    window.removeEventListener("offline", onOffline);
                    document.removeEventListener("visibilitychange", onVisibilityChange);
                    stopPoll();
                }
            })["NotificationBell.useEffect"];
        }
    }["NotificationBell.useEffect"], [
        userId,
        refresh,
        realtimeHealthy
    ]);
    if (!userId) return null;
    function openNotification(item) {
        const href = typeof item.data?.href === "string" && item.data.href.startsWith("/") && !item.data.href.startsWith("//") ? item.data.href : item.data?.application_id ? "/admin/merchant-requests" : "/account/orders";
        router.prefetch(href);
        setOpen(false);
        if (!item.is_read) {
            if (!markingRead.current.has(item.id)) {
                markingRead.current.add(item.id);
                setItems((current)=>{
                    const next = current.map((notification)=>notification.id === item.id ? {
                            ...notification,
                            is_read: true
                        } : notification);
                    itemsRef.current = next;
                    return next;
                });
                setUnread((current)=>Math.max(0, current - 1));
                try {
                    const db = (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$supabase$2f$browser$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__["createClient"])();
                    void db.from("notifications").update({
                        is_read: true
                    }).eq("id", item.id).eq("user_id", userId).then(({ error })=>{
                        markingRead.current.delete(item.id);
                        if (error) {
                            console.warn("Could not mark notification read.", error);
                            void refresh();
                        }
                    });
                } catch (error) {
                    markingRead.current.delete(item.id);
                    console.warn("Could not mark notification read.", error);
                    void refresh();
                }
            }
        }
        router.push(href);
    }
    function archive(item) {
        setItems((current)=>{
            const next = current.filter((notification)=>notification.id !== item.id);
            itemsRef.current = next;
            return next;
        });
        if (!item.is_read) setUnread((current)=>Math.max(0, current - 1));
        try {
            const db = (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$supabase$2f$browser$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__["createClient"])();
            void db.from("notifications").update({
                is_archived: true
            }).eq("id", item.id).eq("user_id", userId).then(({ error })=>{
                if (error) {
                    console.warn("Could not archive notification.", error);
                    void refresh();
                }
            });
        } catch (error) {
            console.warn("Could not archive notification.", error);
            void refresh();
        }
    }
    function markAllRead() {
        setItems((current)=>{
            const next = current.map((notification)=>({
                    ...notification,
                    is_read: true
                }));
            itemsRef.current = next;
            return next;
        });
        setUnread(0);
        try {
            const db = (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$supabase$2f$browser$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__["createClient"])();
            void db.from("notifications").update({
                is_read: true
            }).eq("user_id", userId).eq("is_archived", false).eq("is_read", false).then(({ error })=>{
                if (error) {
                    console.warn("Could not mark notifications read.", error);
                    void refresh();
                }
            });
        } catch (error) {
            console.warn("Could not mark notifications read.", error);
            void refresh();
        }
    }
    function togglePanel() {
        setOpen((current)=>{
            const next = !current;
            if (next) {
                setInitialLoading(items.length === 0);
                setRetrying(false);
                if (items.length === 0) void refresh();
            }
            return next;
        });
    }
    function retry() {
        setRetrying(true);
        setInitialLoading(items.length === 0);
        setLoadFailed(false);
        void refresh();
    }
    return /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
        ref: rootRef,
        className: `relative ${placement === "bottom" ? "notification-bell-bottom flex flex-col items-center" : "notification-bell-header"}`,
        children: [
            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                type: "button",
                onClick: togglePanel,
                "aria-label": `الإشعارات، ${unread} غير مقروء`,
                "aria-expanded": open,
                className: "relative grid h-10 w-10 place-items-center rounded-xl text-[var(--ink)] transition hover:bg-[var(--surface)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-orange)]",
                children: [
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$bell$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Bell$3e$__["Bell"], {
                        size: 20
                    }, void 0, false, {
                        fileName: "[project]/src/components/storefront/notification-bell.tsx",
                        lineNumber: 311,
                        columnNumber: 7
                    }, this),
                    unread > 0 ? /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                        className: "absolute -left-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-[var(--brand-orange)] px-1 text-[10px] font-black text-white",
                        children: unread > 99 ? "٩٩+" : unread
                    }, void 0, false, {
                        fileName: "[project]/src/components/storefront/notification-bell.tsx",
                        lineNumber: 312,
                        columnNumber: 21
                    }, this) : null
                ]
            }, void 0, true, {
                fileName: "[project]/src/components/storefront/notification-bell.tsx",
                lineNumber: 309,
                columnNumber: 5
            }, this),
            placement === "bottom" ? /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                className: "text-[10px] leading-3 text-[var(--muted)]",
                children: "الإشعارات"
            }, void 0, false, {
                fileName: "[project]/src/components/storefront/notification-bell.tsx",
                lineNumber: 314,
                columnNumber: 31
            }, this) : null,
            open ? /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("section", {
                dir: "rtl",
                "aria-label": "أحدث الإشعارات",
                className: "notification-panel absolute left-0 top-12 z-[80] flex max-h-[min(42rem,calc(100dvh-6rem))] w-[min(22rem,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--surface-raised)] text-[var(--ink)] shadow-xl",
                children: [
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("header", {
                        className: "flex items-center justify-between border-b border-[var(--line)] px-4 py-3",
                        children: [
                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("h2", {
                                className: "font-extrabold",
                                children: [
                                    "الإشعارات",
                                    unread ? ` (${unread})` : ""
                                ]
                            }, void 0, true, {
                                fileName: "[project]/src/components/storefront/notification-bell.tsx",
                                lineNumber: 317,
                                columnNumber: 9
                            }, this),
                            unread ? /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                                type: "button",
                                onClick: markAllRead,
                                className: "inline-flex items-center gap-1 text-xs font-bold text-[var(--brand-orange)]",
                                children: [
                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$check$2d$check$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__CheckCheck$3e$__["CheckCheck"], {
                                        size: 15
                                    }, void 0, false, {
                                        fileName: "[project]/src/components/storefront/notification-bell.tsx",
                                        lineNumber: 318,
                                        columnNumber: 151
                                    }, this),
                                    "قراءة الكل"
                                ]
                            }, void 0, true, {
                                fileName: "[project]/src/components/storefront/notification-bell.tsx",
                                lineNumber: 318,
                                columnNumber: 19
                            }, this) : null
                        ]
                    }, void 0, true, {
                        fileName: "[project]/src/components/storefront/notification-bell.tsx",
                        lineNumber: 316,
                        columnNumber: 7
                    }, this),
                    initialLoading && items.length === 0 ? /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                        role: "status",
                        "aria-label": "جارٍ تحميل الإشعارات",
                        className: "grid gap-3 p-4",
                        children: [
                            1,
                            2,
                            3
                        ].map((item)=>/*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                className: "animate-pulse rounded-xl border border-[var(--line)] p-3",
                                children: [
                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                        className: "h-3 w-2/3 rounded bg-[var(--surface)]"
                                    }, void 0, false, {
                                        fileName: "[project]/src/components/storefront/notification-bell.tsx",
                                        lineNumber: 322,
                                        columnNumber: 117
                                    }, this),
                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                        className: "mt-2 h-3 w-full rounded bg-[var(--surface)]"
                                    }, void 0, false, {
                                        fileName: "[project]/src/components/storefront/notification-bell.tsx",
                                        lineNumber: 322,
                                        columnNumber: 173
                                    }, this),
                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                        className: "mt-2 h-3 w-1/3 rounded bg-[var(--surface)]"
                                    }, void 0, false, {
                                        fileName: "[project]/src/components/storefront/notification-bell.tsx",
                                        lineNumber: 322,
                                        columnNumber: 235
                                    }, this)
                                ]
                            }, item, true, {
                                fileName: "[project]/src/components/storefront/notification-bell.tsx",
                                lineNumber: 322,
                                columnNumber: 32
                            }, this))
                    }, void 0, false, {
                        fileName: "[project]/src/components/storefront/notification-bell.tsx",
                        lineNumber: 321,
                        columnNumber: 9
                    }, this) : items.length ? /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("ul", {
                        className: "notification-panel-list max-h-[65vh] divide-y divide-[var(--line)] overflow-y-auto",
                        children: items.map((item)=>/*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("li", {
                                className: `flex items-start gap-2 px-3 py-3 ${item.is_read ? "" : "bg-[#f7faef]"}`,
                                children: [
                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                                        type: "button",
                                        onClick: ()=>void openNotification(item),
                                        className: "min-w-0 flex-1 text-right",
                                        children: [
                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                className: "block truncate text-sm font-extrabold",
                                                children: (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$marketplace$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__["localized"])(item.title)
                                            }, void 0, false, {
                                                fileName: "[project]/src/components/storefront/notification-bell.tsx",
                                                lineNumber: 327,
                                                columnNumber: 13
                                            }, this),
                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                className: "mt-1 line-clamp-2 block text-xs leading-5 text-[var(--muted)]",
                                                children: (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$marketplace$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__["localized"])(item.body)
                                            }, void 0, false, {
                                                fileName: "[project]/src/components/storefront/notification-bell.tsx",
                                                lineNumber: 328,
                                                columnNumber: 13
                                            }, this),
                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("time", {
                                                className: "mt-1 block text-[10px] text-[var(--muted)]",
                                                children: new Date(item.created_at).toLocaleString("ar-EG")
                                            }, void 0, false, {
                                                fileName: "[project]/src/components/storefront/notification-bell.tsx",
                                                lineNumber: 329,
                                                columnNumber: 13
                                            }, this)
                                        ]
                                    }, void 0, true, {
                                        fileName: "[project]/src/components/storefront/notification-bell.tsx",
                                        lineNumber: 326,
                                        columnNumber: 11
                                    }, this),
                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                                        type: "button",
                                        onClick: ()=>void archive(item),
                                        "aria-label": "أرشفة الإشعار",
                                        className: "grid h-8 w-8 shrink-0 place-items-center rounded-lg text-[var(--muted)] hover:bg-[var(--surface)]",
                                        children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$archive$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Archive$3e$__["Archive"], {
                                            size: 15
                                        }, void 0, false, {
                                            fileName: "[project]/src/components/storefront/notification-bell.tsx",
                                            lineNumber: 331,
                                            columnNumber: 205
                                        }, this)
                                    }, void 0, false, {
                                        fileName: "[project]/src/components/storefront/notification-bell.tsx",
                                        lineNumber: 331,
                                        columnNumber: 11
                                    }, this)
                                ]
                            }, item.id, true, {
                                fileName: "[project]/src/components/storefront/notification-bell.tsx",
                                lineNumber: 325,
                                columnNumber: 30
                            }, this))
                    }, void 0, false, {
                        fileName: "[project]/src/components/storefront/notification-bell.tsx",
                        lineNumber: 324,
                        columnNumber: 26
                    }, this) : loadFailed ? /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                        role: "alert",
                        className: "grid gap-3 p-6 text-center",
                        children: [
                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("p", {
                                className: "text-sm text-[var(--muted)]",
                                children: "تعذر تحميل الإشعارات من الخادم."
                            }, void 0, false, {
                                fileName: "[project]/src/components/storefront/notification-bell.tsx",
                                lineNumber: 334,
                                columnNumber: 66
                            }, this),
                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                                type: "button",
                                disabled: retrying,
                                onClick: retry,
                                className: "inline-flex min-h-10 items-center justify-center rounded-xl border border-[var(--line)] px-4 text-xs font-bold",
                                children: retrying ? "جارٍ إعادة المحاولة" : "إعادة المحاولة"
                            }, void 0, false, {
                                fileName: "[project]/src/components/storefront/notification-bell.tsx",
                                lineNumber: 334,
                                columnNumber: 144
                            }, this)
                        ]
                    }, void 0, true, {
                        fileName: "[project]/src/components/storefront/notification-bell.tsx",
                        lineNumber: 334,
                        columnNumber: 9
                    }, this) : /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("p", {
                        className: "p-6 text-center text-sm text-[var(--muted)]",
                        children: "لا توجد إشعارات جديدة."
                    }, void 0, false, {
                        fileName: "[project]/src/components/storefront/notification-bell.tsx",
                        lineNumber: 335,
                        columnNumber: 11
                    }, this),
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$client$2f$app$2d$dir$2f$link$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["default"], {
                        href: "/account/notifications",
                        onClick: ()=>setOpen(false),
                        className: "block border-t border-[var(--line)] p-3 text-center text-xs font-bold text-[var(--brand-orange)]",
                        children: "عرض كل الإشعارات"
                    }, void 0, false, {
                        fileName: "[project]/src/components/storefront/notification-bell.tsx",
                        lineNumber: 336,
                        columnNumber: 7
                    }, this)
                ]
            }, void 0, true, {
                fileName: "[project]/src/components/storefront/notification-bell.tsx",
                lineNumber: 315,
                columnNumber: 13
            }, this) : null
        ]
    }, void 0, true, {
        fileName: "[project]/src/components/storefront/notification-bell.tsx",
        lineNumber: 308,
        columnNumber: 10
    }, this);
}
_s(NotificationBell, "h5Jo/BFqlaeNCbnzSnYdcWj72YU=", false, function() {
    return [
        __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$navigation$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useRouter"]
    ];
});
_c = NotificationBell;
var _c;
__turbopack_context__.k.register(_c, "NotificationBell");
if (typeof globalThis.$RefreshHelpers$ === 'object' && globalThis.$RefreshHelpers !== null) {
    __turbopack_context__.k.registerExports(__turbopack_context__.m, globalThis.$RefreshHelpers$);
}
}),"[project]/src/components/storefront/social-links.tsx [app-client] (ecmascript)",((__turbopack_context__) => {


__turbopack_context__.s([
    "SocialLinks",
    ()=>SocialLinks
]);
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/dist/compiled/react/jsx-dev-runtime.js [app-client] (ecmascript)");
;
function SocialLinks({ variant = "icons", links: configuredLinks }) {
    const links = [
        ...configuredLinks?.facebook ? [
            {
                name: "Facebook",
                href: configuredLinks.facebook
            }
        ] : [],
        ...configuredLinks?.instagram ? [
            {
                name: "Instagram",
                href: configuredLinks.instagram
            }
        ] : [],
        ...configuredLinks?.tiktok ? [
            {
                name: "TikTok",
                href: configuredLinks.tiktok
            }
        ] : []
    ];
    return /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("nav", {
        "aria-label": "روابط التواصل الاجتماعي",
        className: variant === "cards" ? "grid gap-2 sm:grid-cols-3" : "flex items-center gap-2",
        children: links.map(({ name, href })=>/*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("a", {
                href: href,
                target: "_blank",
                rel: "noopener noreferrer",
                "aria-label": name,
                title: name,
                className: variant === "cards" ? "inline-flex min-h-12 items-center gap-3 rounded-xl border border-[var(--line)] bg-[var(--surface)] px-4 py-3 text-sm font-bold transition hover:border-[var(--brand-orange)] hover:text-[var(--brand-orange)]" : "inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--line)] bg-[var(--surface-raised)] text-[var(--ink)] transition hover:border-[var(--brand-orange)] hover:text-[var(--brand-orange)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-orange)]",
                children: [
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(SocialIcon, {
                        platform: name
                    }, void 0, false, {
                        fileName: "[project]/src/components/storefront/social-links.tsx",
                        lineNumber: 29,
                        columnNumber: 11
                    }, this),
                    variant === "cards" ? /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                        children: name
                    }, void 0, false, {
                        fileName: "[project]/src/components/storefront/social-links.tsx",
                        lineNumber: 30,
                        columnNumber: 34
                    }, this) : /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                        className: "sr-only",
                        children: name
                    }, void 0, false, {
                        fileName: "[project]/src/components/storefront/social-links.tsx",
                        lineNumber: 30,
                        columnNumber: 56
                    }, this)
                ]
            }, name, true, {
                fileName: "[project]/src/components/storefront/social-links.tsx",
                lineNumber: 18,
                columnNumber: 9
            }, this))
    }, void 0, false, {
        fileName: "[project]/src/components/storefront/social-links.tsx",
        lineNumber: 16,
        columnNumber: 5
    }, this);
}
_c = SocialLinks;
function SocialIcon({ platform }) {
    if (platform === "Facebook") {
        return /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("svg", {
            "aria-hidden": "true",
            viewBox: "0 0 24 24",
            className: "h-5 w-5",
            fill: "currentColor",
            children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("path", {
                d: "M13.5 21v-8.2h2.8l.4-3.2h-3.2V7.5c0-.9.3-1.6 1.6-1.6h1.7V3.1c-.3 0-1.4-.1-2.6-.1-2.6 0-4.4 1.6-4.4 4.5v2.1H7v3.2h2.8V21h3.7Z"
            }, void 0, false, {
                fileName: "[project]/src/components/storefront/social-links.tsx",
                lineNumber: 39,
                columnNumber: 96
            }, this)
        }, void 0, false, {
            fileName: "[project]/src/components/storefront/social-links.tsx",
            lineNumber: 39,
            columnNumber: 12
        }, this);
    }
    if (platform === "Instagram") {
        return /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("svg", {
            "aria-hidden": "true",
            viewBox: "0 0 24 24",
            className: "h-5 w-5",
            fill: "none",
            stroke: "currentColor",
            strokeWidth: "1.8",
            children: [
                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("rect", {
                    x: "3",
                    y: "3",
                    width: "18",
                    height: "18",
                    rx: "5"
                }, void 0, false, {
                    fileName: "[project]/src/components/storefront/social-links.tsx",
                    lineNumber: 42,
                    columnNumber: 128
                }, this),
                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("circle", {
                    cx: "12",
                    cy: "12",
                    r: "4"
                }, void 0, false, {
                    fileName: "[project]/src/components/storefront/social-links.tsx",
                    lineNumber: 42,
                    columnNumber: 177
                }, this),
                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("circle", {
                    cx: "17.5",
                    cy: "6.7",
                    r: ".9",
                    fill: "currentColor",
                    stroke: "none"
                }, void 0, false, {
                    fileName: "[project]/src/components/storefront/social-links.tsx",
                    lineNumber: 42,
                    columnNumber: 208
                }, this)
            ]
        }, void 0, true, {
            fileName: "[project]/src/components/storefront/social-links.tsx",
            lineNumber: 42,
            columnNumber: 12
        }, this);
    }
    return /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("svg", {
        "aria-hidden": "true",
        viewBox: "0 0 24 24",
        className: "h-5 w-5",
        fill: "currentColor",
        children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("path", {
            d: "M19.6 8.1a7.4 7.4 0 0 1-4.3-1.4v7.1a5.8 5.8 0 1 1-5-5.7v3.7a2.2 2.2 0 1 0 1.6 2.1V2.5h3.4c.2 2 1.5 3.6 3.4 4.1.3.1.6.1.9.2v1.3Z"
        }, void 0, false, {
            fileName: "[project]/src/components/storefront/social-links.tsx",
            lineNumber: 44,
            columnNumber: 94
        }, this)
    }, void 0, false, {
        fileName: "[project]/src/components/storefront/social-links.tsx",
        lineNumber: 44,
        columnNumber: 10
    }, this);
}
_c1 = SocialIcon;
var _c, _c1;
__turbopack_context__.k.register(_c, "SocialLinks");
__turbopack_context__.k.register(_c1, "SocialIcon");
if (typeof globalThis.$RefreshHelpers$ === 'object' && globalThis.$RefreshHelpers !== null) {
    __turbopack_context__.k.registerExports(__turbopack_context__.m, globalThis.$RefreshHelpers$);
}
}),"[project]/src/components/storefront/storefront-frame.tsx [app-client] (ecmascript)",((__turbopack_context__) => {


__turbopack_context__.s([
    "StorefrontFrame",
    ()=>StorefrontFrame
]);
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/dist/compiled/react/jsx-dev-runtime.js [app-client] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$navigation$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/navigation.js [app-client] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$components$2f$pwa$2f$app$2d$install$2d$prompt$2e$tsx__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/src/components/pwa/app-install-prompt.tsx [app-client] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$components$2f$pwa$2f$pull$2d$to$2d$refresh$2e$tsx__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/src/components/pwa/pull-to-refresh.tsx [app-client] (ecmascript)");
;
var _s = __turbopack_context__.k.signature();
"use client";
;
;
;
function StorefrontFrame({ header, footer, children }) {
    _s();
    const pathname = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$navigation$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["usePathname"])();
    if (pathname === "/") return /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["Fragment"], {
        children: [
            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$src$2f$components$2f$pwa$2f$pull$2d$to$2d$refresh$2e$tsx__$5b$app$2d$client$5d$__$28$ecmascript$29$__["PullToRefresh"], {}, void 0, false, {
                fileName: "[project]/src/components/storefront/storefront-frame.tsx",
                lineNumber: 8,
                columnNumber: 34
            }, this),
            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$src$2f$components$2f$pwa$2f$app$2d$install$2d$prompt$2e$tsx__$5b$app$2d$client$5d$__$28$ecmascript$29$__["AppInstallPrompt"], {}, void 0, false, {
                fileName: "[project]/src/components/storefront/storefront-frame.tsx",
                lineNumber: 8,
                columnNumber: 51
            }, this),
            children
        ]
    }, void 0, true, {
        fileName: "[project]/src/components/storefront/storefront-frame.tsx",
        lineNumber: 8,
        columnNumber: 32
    }, this);
    const dashboard = pathname.startsWith("/admin") || pathname.startsWith("/merchant");
    const embeddedInvoice = /^\/(admin|merchant)\/orders\/[^/]+\/invoice$/.test(pathname) || pathname.startsWith("/account/orders/") && pathname.endsWith("/invoice/preview");
    const bare = dashboard || embeddedInvoice;
    const mainClass = dashboard ? "min-h-[70vh]" : embeddedInvoice ? "min-h-screen" : "content-bottom min-h-[60vh]";
    return /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["Fragment"], {
        children: [
            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$src$2f$components$2f$pwa$2f$pull$2d$to$2d$refresh$2e$tsx__$5b$app$2d$client$5d$__$28$ecmascript$29$__["PullToRefresh"], {}, void 0, false, {
                fileName: "[project]/src/components/storefront/storefront-frame.tsx",
                lineNumber: 15,
                columnNumber: 12
            }, this),
            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$src$2f$components$2f$pwa$2f$app$2d$install$2d$prompt$2e$tsx__$5b$app$2d$client$5d$__$28$ecmascript$29$__["AppInstallPrompt"], {}, void 0, false, {
                fileName: "[project]/src/components/storefront/storefront-frame.tsx",
                lineNumber: 15,
                columnNumber: 29
            }, this),
            bare ? null : header,
            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("main", {
                className: mainClass,
                children: children
            }, void 0, false, {
                fileName: "[project]/src/components/storefront/storefront-frame.tsx",
                lineNumber: 15,
                columnNumber: 71
            }, this),
            bare ? null : footer
        ]
    }, void 0, true, {
        fileName: "[project]/src/components/storefront/storefront-frame.tsx",
        lineNumber: 15,
        columnNumber: 10
    }, this);
}
_s(StorefrontFrame, "xbyQPtUVMO7MNj7WjJlpdWqRcTo=", false, function() {
    return [
        __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$navigation$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["usePathname"]
    ];
});
_c = StorefrontFrame;
var _c;
__turbopack_context__.k.register(_c, "StorefrontFrame");
if (typeof globalThis.$RefreshHelpers$ === 'object' && globalThis.$RefreshHelpers !== null) {
    __turbopack_context__.k.registerExports(__turbopack_context__.m, globalThis.$RefreshHelpers$);
}
}),"[project]/src/components/storefront/storefront-navigation.tsx [app-client] (ecmascript)",((__turbopack_context__) => {


__turbopack_context__.s([
    "StorefrontDesktopAccountLinks",
    ()=>StorefrontDesktopAccountLinks,
    "StorefrontNavigation",
    ()=>StorefrontNavigation
]);
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/dist/compiled/react/jsx-dev-runtime.js [app-client] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$client$2f$app$2d$dir$2f$link$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/dist/client/app-dir/link.js [app-client] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$navigation$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/navigation.js [app-client] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/dist/compiled/react/index.js [app-client] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2d$dom$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/dist/compiled/react-dom/index.js [app-client] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$bell$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Bell$3e$__ = __turbopack_context__.i("[project]/node_modules/lucide-react/dist/esm/icons/bell.js [app-client] (ecmascript) <export default as Bell>");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$heart$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Heart$3e$__ = __turbopack_context__.i("[project]/node_modules/lucide-react/dist/esm/icons/heart.js [app-client] (ecmascript) <export default as Heart>");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$house$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Home$3e$__ = __turbopack_context__.i("[project]/node_modules/lucide-react/dist/esm/icons/house.js [app-client] (ecmascript) <export default as Home>");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$layout$2d$dashboard$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__LayoutDashboard$3e$__ = __turbopack_context__.i("[project]/node_modules/lucide-react/dist/esm/icons/layout-dashboard.js [app-client] (ecmascript) <export default as LayoutDashboard>");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$list$2d$tree$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__ListTree$3e$__ = __turbopack_context__.i("[project]/node_modules/lucide-react/dist/esm/icons/list-tree.js [app-client] (ecmascript) <export default as ListTree>");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$menu$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Menu$3e$__ = __turbopack_context__.i("[project]/node_modules/lucide-react/dist/esm/icons/menu.js [app-client] (ecmascript) <export default as Menu>");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$user$2d$round$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__UserRound$3e$__ = __turbopack_context__.i("[project]/node_modules/lucide-react/dist/esm/icons/user-round.js [app-client] (ecmascript) <export default as UserRound>");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$x$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__X$3e$__ = __turbopack_context__.i("[project]/node_modules/lucide-react/dist/esm/icons/x.js [app-client] (ecmascript) <export default as X>");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$clipboard$2d$list$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__ClipboardList$3e$__ = __turbopack_context__.i("[project]/node_modules/lucide-react/dist/esm/icons/clipboard-list.js [app-client] (ecmascript) <export default as ClipboardList>");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$settings$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Settings$3e$__ = __turbopack_context__.i("[project]/node_modules/lucide-react/dist/esm/icons/settings.js [app-client] (ecmascript) <export default as Settings>");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$store$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Store$3e$__ = __turbopack_context__.i("[project]/node_modules/lucide-react/dist/esm/icons/store.js [app-client] (ecmascript) <export default as Store>");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$log$2d$out$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__LogOut$3e$__ = __turbopack_context__.i("[project]/node_modules/lucide-react/dist/esm/icons/log-out.js [app-client] (ecmascript) <export default as LogOut>");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$book$2d$open$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__BookOpen$3e$__ = __turbopack_context__.i("[project]/node_modules/lucide-react/dist/esm/icons/book-open.js [app-client] (ecmascript) <export default as BookOpen>");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$file$2d$text$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__FileText$3e$__ = __turbopack_context__.i("[project]/node_modules/lucide-react/dist/esm/icons/file-text.js [app-client] (ecmascript) <export default as FileText>");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$shield$2d$check$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__ShieldCheck$3e$__ = __turbopack_context__.i("[project]/node_modules/lucide-react/dist/esm/icons/shield-check.js [app-client] (ecmascript) <export default as ShieldCheck>");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$phone$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Phone$3e$__ = __turbopack_context__.i("[project]/node_modules/lucide-react/dist/esm/icons/phone.js [app-client] (ecmascript) <export default as Phone>");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$circle$2d$question$2d$mark$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__CircleHelp$3e$__ = __turbopack_context__.i("[project]/node_modules/lucide-react/dist/esm/icons/circle-question-mark.js [app-client] (ecmascript) <export default as CircleHelp>");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$tag$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Tag$3e$__ = __turbopack_context__.i("[project]/node_modules/lucide-react/dist/esm/icons/tag.js [app-client] (ecmascript) <export default as Tag>");
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$components$2f$storefront$2f$notification$2d$bell$2e$tsx__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/src/components/storefront/notification-bell.tsx [app-client] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$components$2f$storefront$2f$cart$2d$link$2e$tsx__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/src/components/storefront/cart-link.tsx [app-client] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$i18n$2f$index$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$locals$3e$__ = __turbopack_context__.i("[project]/src/i18n/index.ts [app-client] (ecmascript) <locals>");
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$components$2f$theme$2f$appearance$2d$control$2e$tsx__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/src/components/theme/appearance-control.tsx [app-client] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$components$2f$storefront$2f$social$2d$links$2e$tsx__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/src/components/storefront/social-links.tsx [app-client] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$components$2f$storefront$2f$storefront$2d$session$2e$tsx__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/src/components/storefront/storefront-session.tsx [app-client] (ecmascript)");
;
var _s = __turbopack_context__.k.signature(), _s1 = __turbopack_context__.k.signature();
"use client";
;
;
;
;
;
;
;
;
;
;
;
const items = [
    {
        href: "/store",
        label: "الرئيسية",
        Icon: __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$house$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Home$3e$__["Home"]
    },
    {
        href: "/categories",
        label: "الأقسام",
        Icon: __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$list$2d$tree$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__ListTree$3e$__["ListTree"]
    },
    {
        href: "/used-market",
        label: (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$i18n$2f$index$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$locals$3e$__["t"])("navigation.usedMarket"),
        Icon: __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$tag$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Tag$3e$__["Tag"],
        center: true
    },
    {
        href: "/account/orders",
        label: "طلباتي",
        Icon: __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$clipboard$2d$list$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__ClipboardList$3e$__["ClipboardList"]
    },
    {
        href: "/account",
        label: "حسابي",
        Icon: __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$user$2d$round$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__UserRound$3e$__["UserRound"]
    }
];
function StorefrontDesktopAccountLinks() {
    _s();
    const { loaded, userId, isAdmin, isVendor } = (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$components$2f$storefront$2f$storefront$2d$session$2e$tsx__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useStorefrontSession"])();
    if (!loaded) return /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
        "aria-label": "جارٍ تحميل الحساب",
        role: "status",
        className: "mx-3 h-5 w-28 animate-pulse rounded bg-[var(--surface-muted)]"
    }, void 0, false, {
        fileName: "[project]/src/components/storefront/storefront-navigation.tsx",
        lineNumber: 26,
        columnNumber: 23
    }, this);
    return /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["Fragment"], {
        children: [
            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$client$2f$app$2d$dir$2f$link$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["default"], {
                href: isVendor ? "/merchant" : "/become-merchant",
                className: "rounded-xl px-3 py-2 transition hover:bg-[var(--surface)] hover:text-[var(--brand-orange)]",
                children: isVendor ? "لوحة التاجر" : "انضم كتاجر"
            }, void 0, false, {
                fileName: "[project]/src/components/storefront/storefront-navigation.tsx",
                lineNumber: 28,
                columnNumber: 5
            }, this),
            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$client$2f$app$2d$dir$2f$link$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["default"], {
                href: "/driver/register",
                className: "rounded-xl px-3 py-2 transition hover:bg-[var(--surface)] hover:text-[var(--brand-orange)]",
                children: "التقديم كسائق"
            }, void 0, false, {
                fileName: "[project]/src/components/storefront/storefront-navigation.tsx",
                lineNumber: 29,
                columnNumber: 5
            }, this),
            isAdmin ? /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$client$2f$app$2d$dir$2f$link$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["default"], {
                href: "/admin",
                className: "rounded-xl px-3 py-2 transition hover:bg-[var(--surface)] hover:text-[var(--brand-orange)]",
                children: "لوحة الإدارة"
            }, void 0, false, {
                fileName: "[project]/src/components/storefront/storefront-navigation.tsx",
                lineNumber: 30,
                columnNumber: 16
            }, this) : null,
            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$client$2f$app$2d$dir$2f$link$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["default"], {
                href: userId ? "/account" : "/login",
                className: "rounded-xl px-3 py-2 transition hover:bg-[var(--surface)] hover:text-[var(--brand-orange)]",
                children: userId ? "حسابي" : "تسجيل الدخول"
            }, void 0, false, {
                fileName: "[project]/src/components/storefront/storefront-navigation.tsx",
                lineNumber: 31,
                columnNumber: 5
            }, this)
        ]
    }, void 0, true, {
        fileName: "[project]/src/components/storefront/storefront-navigation.tsx",
        lineNumber: 27,
        columnNumber: 10
    }, this);
}
_s(StorefrontDesktopAccountLinks, "ZuFDp2gcZ/vIfRcAQdrUrv3KOsE=", false, function() {
    return [
        __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$components$2f$storefront$2f$storefront$2d$session$2e$tsx__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useStorefrontSession"]
    ];
});
_c = StorefrontDesktopAccountLinks;
function StorefrontNavigation({ initialTheme, socialLinks }) {
    _s1();
    const pathname = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$navigation$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["usePathname"])();
    const router = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$navigation$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useRouter"])();
    const { loaded, userId, isAdmin, isVendor } = (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$components$2f$storefront$2f$storefront$2d$session$2e$tsx__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useStorefrontSession"])();
    const signedIn = Boolean(userId);
    const [open, setOpen] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])(false);
    const [busy, setBusy] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])(false);
    const [openedOnPath, setOpenedOnPath] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])(pathname);
    const drawerOpen = open && openedOnPath === pathname;
    (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useEffect"])({
        "StorefrontNavigation.useEffect": ()=>{
            if (!drawerOpen) return;
            const previous = document.body.style.overflow;
            document.body.style.overflow = "hidden";
            const esc = {
                "StorefrontNavigation.useEffect.esc": (event)=>{
                    if (event.key === "Escape") setOpen(false);
                }
            }["StorefrontNavigation.useEffect.esc"];
            window.addEventListener("keydown", esc);
            return ({
                "StorefrontNavigation.useEffect": ()=>{
                    document.body.style.overflow = previous;
                    window.removeEventListener("keydown", esc);
                }
            })["StorefrontNavigation.useEffect"];
        }
    }["StorefrontNavigation.useEffect"], [
        drawerOpen
    ]);
    const visible = !pathname.startsWith("/login") && !pathname.startsWith("/register") && !pathname.startsWith("/reset-password") && !pathname.startsWith("/admin") && !pathname.startsWith("/merchant") && !pathname.startsWith("/account/update-password");
    const active = (href)=>{
        if (href === "/store") return pathname === "/store" || pathname === "/";
        if (href === "/account") return pathname === href || pathname.startsWith("/account/") && !pathname.startsWith("/account/orders");
        return pathname === href || pathname.startsWith(`${href}/`);
    };
    async function signOut() {
        setBusy(true);
        try {
            const { createClient } = await __turbopack_context__.A("[project]/src/lib/supabase/browser.ts [app-client] (ecmascript, async loader)");
            await createClient().auth.signOut();
            router.replace("/store");
            router.refresh();
        } finally{
            setBusy(false);
            setOpen(false);
        }
    }
    const drawer = drawerOpen ? /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2d$dom$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["createPortal"])(/*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
        className: "fixed inset-0 z-[9999] xl:hidden",
        children: [
            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                type: "button",
                "aria-label": "إغلاق القائمة",
                className: "absolute inset-0 h-full w-full bg-black/50",
                onClick: ()=>setOpen(false)
            }, void 0, false, {
                fileName: "[project]/src/components/storefront/storefront-navigation.tsx",
                lineNumber: 64,
                columnNumber: 7
            }, this),
            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("aside", {
                dir: "rtl",
                role: "dialog",
                "aria-modal": "true",
                "aria-label": "قائمة المتجر",
                className: "absolute bottom-0 right-0 top-0 flex h-[100dvh] max-h-[100dvh] w-[min(21rem,88vw)] flex-col overflow-hidden border-l border-[var(--line)] bg-[var(--surface-raised)] p-5 text-[var(--ink)] shadow-2xl",
                children: [
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                        className: "flex shrink-0 items-center justify-between border-b border-[var(--line)] pb-4",
                        children: [
                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                children: [
                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("p", {
                                        className: "text-lg font-black",
                                        children: "Matjark"
                                    }, void 0, false, {
                                        fileName: "[project]/src/components/storefront/storefront-navigation.tsx",
                                        lineNumber: 66,
                                        columnNumber: 109
                                    }, this),
                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("p", {
                                        className: "text-xs font-bold text-[var(--muted)]",
                                        children: "قائمة المتجر"
                                    }, void 0, false, {
                                        fileName: "[project]/src/components/storefront/storefront-navigation.tsx",
                                        lineNumber: 66,
                                        columnNumber: 154
                                    }, this)
                                ]
                            }, void 0, true, {
                                fileName: "[project]/src/components/storefront/storefront-navigation.tsx",
                                lineNumber: 66,
                                columnNumber: 104
                            }, this),
                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                                type: "button",
                                onClick: ()=>setOpen(false),
                                "aria-label": "إغلاق",
                                className: "grid h-10 w-10 place-items-center rounded-xl hover:bg-[var(--surface)]",
                                children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$x$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__X$3e$__["X"], {}, void 0, false, {
                                    fileName: "[project]/src/components/storefront/storefront-navigation.tsx",
                                    lineNumber: 66,
                                    columnNumber: 384
                                }, this)
                            }, void 0, false, {
                                fileName: "[project]/src/components/storefront/storefront-navigation.tsx",
                                lineNumber: 66,
                                columnNumber: 229
                            }, this)
                        ]
                    }, void 0, true, {
                        fileName: "[project]/src/components/storefront/storefront-navigation.tsx",
                        lineNumber: 66,
                        columnNumber: 9
                    }, this),
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                        className: "mt-5 min-h-0 flex-1 overflow-y-auto overscroll-contain touch-pan-y",
                        children: [
                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                className: "rounded-2xl bg-[var(--surface)] p-4",
                                children: [
                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("p", {
                                        className: "font-bold",
                                        children: !loaded ? "جارٍ التحقق من الحساب" : signedIn ? "مرحباً بعودتك" : "أهلاً بك في متجرك"
                                    }, void 0, false, {
                                        fileName: "[project]/src/components/storefront/storefront-navigation.tsx",
                                        lineNumber: 68,
                                        columnNumber: 64
                                    }, this),
                                    loaded ? /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$client$2f$app$2d$dir$2f$link$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["default"], {
                                        href: signedIn ? "/account" : "/login",
                                        onClick: ()=>setOpen(false),
                                        className: "mt-2 inline-flex text-sm font-bold text-[var(--brand-orange)]",
                                        children: signedIn ? "الملف الشخصي" : "تسجيل الدخول أو إنشاء حساب"
                                    }, void 0, false, {
                                        fileName: "[project]/src/components/storefront/storefront-navigation.tsx",
                                        lineNumber: 68,
                                        columnNumber: 189
                                    }, this) : /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                        "aria-hidden": "true",
                                        className: "mt-3 block h-4 w-28 animate-pulse rounded bg-[var(--surface-muted)]"
                                    }, void 0, false, {
                                        fileName: "[project]/src/components/storefront/storefront-navigation.tsx",
                                        lineNumber: 68,
                                        columnNumber: 408
                                    }, this)
                                ]
                            }, void 0, true, {
                                fileName: "[project]/src/components/storefront/storefront-navigation.tsx",
                                lineNumber: 68,
                                columnNumber: 11
                            }, this),
                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                className: "mt-3",
                                children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$src$2f$components$2f$theme$2f$appearance$2d$control$2e$tsx__$5b$app$2d$client$5d$__$28$ecmascript$29$__["AppearanceControl"], {
                                    initialTheme: initialTheme
                                }, void 0, false, {
                                    fileName: "[project]/src/components/storefront/storefront-navigation.tsx",
                                    lineNumber: 69,
                                    columnNumber: 33
                                }, this)
                            }, void 0, false, {
                                fileName: "[project]/src/components/storefront/storefront-navigation.tsx",
                                lineNumber: 69,
                                columnNumber: 11
                            }, this),
                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("nav", {
                                "aria-label": "روابط المتجر",
                                className: "mt-4 grid gap-1",
                                children: [
                                    {
                                        label: "الرئيسية",
                                        href: "/store",
                                        Icon: __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$house$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Home$3e$__["Home"]
                                    },
                                    {
                                        label: (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$i18n$2f$index$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$locals$3e$__["t"])("navigation.categories"),
                                        href: "/categories",
                                        Icon: __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$list$2d$tree$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__ListTree$3e$__["ListTree"]
                                    },
                                    {
                                        label: (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$i18n$2f$index$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$locals$3e$__["t"])("navigation.usedMarket"),
                                        href: "/used-market",
                                        Icon: __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$tag$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Tag$3e$__["Tag"]
                                    },
                                    {
                                        label: "المتاجر",
                                        href: "/stores",
                                        Icon: __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$store$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Store$3e$__["Store"]
                                    },
                                    {
                                        label: "طلباتي",
                                        href: "/account/orders",
                                        Icon: __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$clipboard$2d$list$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__ClipboardList$3e$__["ClipboardList"]
                                    },
                                    {
                                        label: "المفضلة",
                                        href: "/favorites",
                                        Icon: __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$heart$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Heart$3e$__["Heart"]
                                    },
                                    ...loaded && signedIn ? [
                                        {
                                            label: "إعلاناتي",
                                            href: "/used-market/my-listings",
                                            Icon: __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$tag$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Tag$3e$__["Tag"]
                                        },
                                        {
                                            label: "استفساراتي",
                                            href: "/used-market/inquiries",
                                            Icon: __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$clipboard$2d$list$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__ClipboardList$3e$__["ClipboardList"]
                                        }
                                    ] : [],
                                    {
                                        label: "الإعدادات",
                                        href: "/account/profile",
                                        Icon: __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$settings$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Settings$3e$__["Settings"]
                                    },
                                    {
                                        label: "التقديم كسائق",
                                        href: "/driver/register",
                                        Icon: __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$user$2d$round$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__UserRound$3e$__["UserRound"]
                                    },
                                    ...loaded ? [
                                        {
                                            label: isVendor ? "لوحة التاجر" : "انضم كتاجر",
                                            href: isVendor ? "/merchant" : "/become-merchant",
                                            Icon: __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$store$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Store$3e$__["Store"]
                                        }
                                    ] : [],
                                    ...loaded && isAdmin ? [
                                        {
                                            label: "لوحة الإدارة",
                                            href: "/admin",
                                            Icon: __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$layout$2d$dashboard$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__LayoutDashboard$3e$__["LayoutDashboard"]
                                        }
                                    ] : []
                                ].map(({ label, href, Icon })=>/*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$client$2f$app$2d$dir$2f$link$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["default"], {
                                        href: href,
                                        onClick: ()=>setOpen(false),
                                        className: "flex min-h-11 items-center gap-3 rounded-xl px-3 py-3 text-sm font-bold hover:bg-[var(--surface)]",
                                        children: [
                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(Icon, {
                                                size: 18
                                            }, void 0, false, {
                                                fileName: "[project]/src/components/storefront/storefront-navigation.tsx",
                                                lineNumber: 70,
                                                columnNumber: 1197
                                            }, this),
                                            label
                                        ]
                                    }, href, true, {
                                        fileName: "[project]/src/components/storefront/storefront-navigation.tsx",
                                        lineNumber: 70,
                                        columnNumber: 1027
                                    }, this))
                            }, void 0, false, {
                                fileName: "[project]/src/components/storefront/storefront-navigation.tsx",
                                lineNumber: 70,
                                columnNumber: 11
                            }, this),
                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                className: "mt-5 border-t border-[var(--line)] pt-3",
                                children: [
                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("p", {
                                        className: "px-3 pb-1 text-xs font-extrabold text-[var(--muted)]",
                                        children: "معلومات ومساعدة"
                                    }, void 0, false, {
                                        fileName: "[project]/src/components/storefront/storefront-navigation.tsx",
                                        lineNumber: 71,
                                        columnNumber: 68
                                    }, this),
                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("nav", {
                                        "aria-label": "معلومات ومساعدة",
                                        className: "grid gap-1",
                                        children: [
                                            {
                                                label: "من نحن",
                                                href: "/about",
                                                Icon: __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$book$2d$open$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__BookOpen$3e$__["BookOpen"]
                                            },
                                            {
                                                label: "اتصل بنا",
                                                href: "/contact",
                                                Icon: __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$phone$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Phone$3e$__["Phone"]
                                            },
                                            {
                                                label: "الأسئلة الشائعة",
                                                href: "/faq",
                                                Icon: __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$circle$2d$question$2d$mark$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__CircleHelp$3e$__["CircleHelp"]
                                            },
                                            {
                                                label: "الشروط والأحكام",
                                                href: "/terms",
                                                Icon: __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$file$2d$text$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__FileText$3e$__["FileText"]
                                            },
                                            {
                                                label: "سياسة الخصوصية",
                                                href: "/privacy",
                                                Icon: __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$shield$2d$check$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__ShieldCheck$3e$__["ShieldCheck"]
                                            }
                                        ].map(({ label, href, Icon })=>/*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$client$2f$app$2d$dir$2f$link$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["default"], {
                                                href: href,
                                                onClick: ()=>setOpen(false),
                                                className: "flex min-h-11 items-center gap-3 rounded-xl px-3 py-2 text-sm font-semibold text-[var(--muted)] hover:bg-[var(--surface)] hover:text-[var(--ink)]",
                                                children: [
                                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(Icon, {
                                                        size: 17
                                                    }, void 0, false, {
                                                        fileName: "[project]/src/components/storefront/storefront-navigation.tsx",
                                                        lineNumber: 71,
                                                        columnNumber: 760
                                                    }, this),
                                                    label
                                                ]
                                            }, href, true, {
                                                fileName: "[project]/src/components/storefront/storefront-navigation.tsx",
                                                lineNumber: 71,
                                                columnNumber: 542
                                            }, this))
                                    }, void 0, false, {
                                        fileName: "[project]/src/components/storefront/storefront-navigation.tsx",
                                        lineNumber: 71,
                                        columnNumber: 155
                                    }, this)
                                ]
                            }, void 0, true, {
                                fileName: "[project]/src/components/storefront/storefront-navigation.tsx",
                                lineNumber: 71,
                                columnNumber: 11
                            }, this),
                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                className: "mt-5 border-t border-[var(--line)] pt-4",
                                children: [
                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("p", {
                                        className: "px-1 pb-3 text-xs font-extrabold text-[var(--muted)]",
                                        children: "تابع متجرك"
                                    }, void 0, false, {
                                        fileName: "[project]/src/components/storefront/storefront-navigation.tsx",
                                        lineNumber: 72,
                                        columnNumber: 68
                                    }, this),
                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$src$2f$components$2f$storefront$2f$social$2d$links$2e$tsx__$5b$app$2d$client$5d$__$28$ecmascript$29$__["SocialLinks"], {
                                        variant: "cards",
                                        links: socialLinks
                                    }, void 0, false, {
                                        fileName: "[project]/src/components/storefront/storefront-navigation.tsx",
                                        lineNumber: 72,
                                        columnNumber: 150
                                    }, this)
                                ]
                            }, void 0, true, {
                                fileName: "[project]/src/components/storefront/storefront-navigation.tsx",
                                lineNumber: 72,
                                columnNumber: 11
                            }, this),
                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                className: "mt-3 border-t border-[var(--line)] pt-2",
                                children: loaded && signedIn ? /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                                    type: "button",
                                    disabled: busy,
                                    onClick: signOut,
                                    className: "flex w-full items-center gap-3 rounded-xl px-3 py-3 text-sm font-bold text-red-600",
                                    children: [
                                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$log$2d$out$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__LogOut$3e$__["LogOut"], {
                                            size: 18
                                        }, void 0, false, {
                                            fileName: "[project]/src/components/storefront/storefront-navigation.tsx",
                                            lineNumber: 73,
                                            columnNumber: 241
                                        }, this),
                                        busy ? "جارٍ تسجيل الخروج" : "تسجيل الخروج"
                                    ]
                                }, void 0, true, {
                                    fileName: "[project]/src/components/storefront/storefront-navigation.tsx",
                                    lineNumber: 73,
                                    columnNumber: 90
                                }, this) : null
                            }, void 0, false, {
                                fileName: "[project]/src/components/storefront/storefront-navigation.tsx",
                                lineNumber: 73,
                                columnNumber: 11
                            }, this)
                        ]
                    }, void 0, true, {
                        fileName: "[project]/src/components/storefront/storefront-navigation.tsx",
                        lineNumber: 67,
                        columnNumber: 9
                    }, this)
                ]
            }, void 0, true, {
                fileName: "[project]/src/components/storefront/storefront-navigation.tsx",
                lineNumber: 65,
                columnNumber: 7
            }, this)
        ]
    }, void 0, true, {
        fileName: "[project]/src/components/storefront/storefront-navigation.tsx",
        lineNumber: 63,
        columnNumber: 5
    }, this), document.body) : null;
    return /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["Fragment"], {
        children: [
            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                type: "button",
                onClick: ()=>{
                    setOpenedOnPath(pathname);
                    setOpen(true);
                },
                "aria-label": "فتح القائمة",
                className: "grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-[var(--line)] text-[var(--ink)] transition hover:bg-[var(--surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-orange)] xl:hidden",
                children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$menu$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Menu$3e$__["Menu"], {
                    size: 20
                }, void 0, false, {
                    fileName: "[project]/src/components/storefront/storefront-navigation.tsx",
                    lineNumber: 80,
                    columnNumber: 362
                }, this)
            }, void 0, false, {
                fileName: "[project]/src/components/storefront/storefront-navigation.tsx",
                lineNumber: 80,
                columnNumber: 5
            }, this),
            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("nav", {
                "aria-label": "التنقل الرئيسي",
                style: {
                    display: visible ? undefined : "none",
                    gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))`
                },
                className: "storefront-mobile-nav fixed inset-x-0 bottom-0 z-40 grid h-[68px] border-t border-[var(--line)] bg-[var(--surface-raised)]/95 px-1 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_26px_rgba(25,31,38,.12)] backdrop-blur-xl md:hidden",
                children: items.map(({ href, label, Icon, center })=>/*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$client$2f$app$2d$dir$2f$link$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["default"], {
                        href: href,
                        "aria-current": active(href) ? "page" : undefined,
                        "data-center": center ? "true" : undefined,
                        className: `group relative flex min-w-0 flex-col items-center justify-center gap-1 px-0.5 text-[10px] leading-none transition-colors ${active(href) && !center ? "font-extrabold text-[var(--brand-orange)]" : "font-semibold text-[var(--muted)]"} ${center ? "active:scale-95 motion-reduce:transition-none" : ""}`,
                        children: [
                            center ? /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                className: `absolute top-[-20px] grid h-[52px] w-[52px] place-items-center rounded-[18px] border-4 border-[var(--surface-raised)] bg-[var(--used-market-accent)] text-[var(--ink)] shadow-[0_8px_22px_rgba(111,157,24,.28)] transition-transform duration-200 group-active:scale-90 motion-reduce:transition-none ${active(href) ? "scale-100" : "scale-[0.96]"}`,
                                children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(Icon, {
                                    size: 25,
                                    strokeWidth: 2.2
                                }, void 0, false, {
                                    fileName: "[project]/src/components/storefront/storefront-navigation.tsx",
                                    lineNumber: 85,
                                    columnNumber: 13
                                }, this)
                            }, void 0, false, {
                                fileName: "[project]/src/components/storefront/storefront-navigation.tsx",
                                lineNumber: 84,
                                columnNumber: 11
                            }, this) : /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                className: "grid h-6 place-items-center",
                                children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(Icon, {
                                    size: 20,
                                    strokeWidth: active(href) ? 2.4 : 1.9
                                }, void 0, false, {
                                    fileName: "[project]/src/components/storefront/storefront-navigation.tsx",
                                    lineNumber: 88,
                                    columnNumber: 57
                                }, this)
                            }, void 0, false, {
                                fileName: "[project]/src/components/storefront/storefront-navigation.tsx",
                                lineNumber: 88,
                                columnNumber: 11
                            }, this),
                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                className: center ? "mt-auto mb-1 whitespace-nowrap text-[9px] font-black leading-3 text-[var(--ink)]" : "max-w-full truncate",
                                children: label
                            }, void 0, false, {
                                fileName: "[project]/src/components/storefront/storefront-navigation.tsx",
                                lineNumber: 90,
                                columnNumber: 9
                            }, this)
                        ]
                    }, href, true, {
                        fileName: "[project]/src/components/storefront/storefront-navigation.tsx",
                        lineNumber: 82,
                        columnNumber: 53
                    }, this))
            }, void 0, false, {
                fileName: "[project]/src/components/storefront/storefront-navigation.tsx",
                lineNumber: 81,
                columnNumber: 5
            }, this),
            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                style: {
                    display: visible ? undefined : "none"
                },
                className: "order-last flex h-11 w-[5.5rem] shrink-0 items-center justify-center gap-1 rounded-xl border border-[var(--line)] bg-[var(--surface-raised)] px-1 md:h-auto md:w-auto md:rounded-none md:border-0 md:border-r md:bg-transparent md:pr-2 md:pl-0",
                children: [
                    !loaded ? /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                        "aria-label": "جارٍ تحميل الحساب",
                        role: "status",
                        className: "h-8 w-8 animate-pulse rounded-xl bg-[var(--surface-muted)]"
                    }, void 0, false, {
                        fileName: "[project]/src/components/storefront/storefront-navigation.tsx",
                        lineNumber: 93,
                        columnNumber: 323
                    }, this) : signedIn ? /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$src$2f$components$2f$storefront$2f$notification$2d$bell$2e$tsx__$5b$app$2d$client$5d$__$28$ecmascript$29$__["NotificationBell"], {
                        userId: userId
                    }, void 0, false, {
                        fileName: "[project]/src/components/storefront/storefront-navigation.tsx",
                        lineNumber: 93,
                        columnNumber: 460
                    }, this) : /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$client$2f$app$2d$dir$2f$link$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["default"], {
                        href: "/login",
                        "aria-label": "سجل الدخول للاطلاع على الإشعارات",
                        title: "الإشعارات",
                        className: "grid h-10 w-10 place-items-center rounded-xl text-[var(--ink)] transition hover:bg-[var(--surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-orange)]",
                        children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$bell$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Bell$3e$__["Bell"], {
                            size: 20
                        }, void 0, false, {
                            fileName: "[project]/src/components/storefront/storefront-navigation.tsx",
                            lineNumber: 93,
                            columnNumber: 784
                        }, this)
                    }, void 0, false, {
                        fileName: "[project]/src/components/storefront/storefront-navigation.tsx",
                        lineNumber: 93,
                        columnNumber: 499
                    }, this),
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$src$2f$components$2f$storefront$2f$cart$2d$link$2e$tsx__$5b$app$2d$client$5d$__$28$ecmascript$29$__["CartLink"], {
                        userId: loaded ? userId : null,
                        initialCount: 0
                    }, void 0, false, {
                        fileName: "[project]/src/components/storefront/storefront-navigation.tsx",
                        lineNumber: 93,
                        columnNumber: 810
                    }, this)
                ]
            }, void 0, true, {
                fileName: "[project]/src/components/storefront/storefront-navigation.tsx",
                lineNumber: 93,
                columnNumber: 5
            }, this),
            drawer
        ]
    }, void 0, true, {
        fileName: "[project]/src/components/storefront/storefront-navigation.tsx",
        lineNumber: 79,
        columnNumber: 10
    }, this);
}
_s1(StorefrontNavigation, "vCW5onJzYc/W0XaiBN8RCELt1JU=", false, function() {
    return [
        __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$navigation$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["usePathname"],
        __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$navigation$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useRouter"],
        __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$components$2f$storefront$2f$storefront$2d$session$2e$tsx__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useStorefrontSession"]
    ];
});
_c1 = StorefrontNavigation;
var _c, _c1;
__turbopack_context__.k.register(_c, "StorefrontDesktopAccountLinks");
__turbopack_context__.k.register(_c1, "StorefrontNavigation");
if (typeof globalThis.$RefreshHelpers$ === 'object' && globalThis.$RefreshHelpers !== null) {
    __turbopack_context__.k.registerExports(__turbopack_context__.m, globalThis.$RefreshHelpers$);
}
}),"[project]/src/components/storefront/storefront-partner-footer.tsx [app-client] (ecmascript)",((__turbopack_context__) => {


__turbopack_context__.s([
    "StorefrontPartnerFooter",
    ()=>StorefrontPartnerFooter
]);
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/dist/compiled/react/jsx-dev-runtime.js [app-client] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$client$2f$app$2d$dir$2f$link$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/dist/client/app-dir/link.js [app-client] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$components$2f$storefront$2f$storefront$2d$session$2e$tsx__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/src/components/storefront/storefront-session.tsx [app-client] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$i18n$2f$index$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$locals$3e$__ = __turbopack_context__.i("[project]/src/i18n/index.ts [app-client] (ecmascript) <locals>");
;
var _s = __turbopack_context__.k.signature();
"use client";
;
;
;
function StorefrontPartnerFooter({ title }) {
    _s();
    const { loaded, isVendor } = (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$components$2f$storefront$2f$storefront$2d$session$2e$tsx__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useStorefrontSession"])();
    const partnerLinks = loaded ? [
        [
            isVendor ? "لوحة التاجر" : "انضم كتاجر",
            isVendor ? "/merchant" : "/become-merchant"
        ],
        [
            "التقديم كسائق",
            "/driver/register"
        ],
        [
            "تصفح الأقسام",
            "/categories"
        ],
        [
            (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$i18n$2f$index$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$locals$3e$__["t"])("navigation.usedMarket"),
            "/used-market"
        ]
    ] : [
        [
            "التقديم كسائق",
            "/driver/register"
        ],
        [
            "تصفح الأقسام",
            "/categories"
        ],
        [
            (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$i18n$2f$index$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$locals$3e$__["t"])("navigation.usedMarket"),
            "/used-market"
        ]
    ];
    return /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
        children: [
            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("h2", {
                className: "font-bold",
                children: title
            }, void 0, false, {
                fileName: "[project]/src/components/storefront/storefront-partner-footer.tsx",
                lineNumber: 13,
                columnNumber: 15
            }, this),
            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("nav", {
                className: "mt-3 grid gap-2 text-sm text-[var(--muted)]",
                children: partnerLinks.map(([label, href])=>/*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$client$2f$app$2d$dir$2f$link$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["default"], {
                        href: href,
                        className: "hover:text-[var(--brand-orange)]",
                        children: label
                    }, href, false, {
                        fileName: "[project]/src/components/storefront/storefront-partner-footer.tsx",
                        lineNumber: 13,
                        columnNumber: 151
                    }, this))
            }, void 0, false, {
                fileName: "[project]/src/components/storefront/storefront-partner-footer.tsx",
                lineNumber: 13,
                columnNumber: 53
            }, this)
        ]
    }, void 0, true, {
        fileName: "[project]/src/components/storefront/storefront-partner-footer.tsx",
        lineNumber: 13,
        columnNumber: 10
    }, this);
}
_s(StorefrontPartnerFooter, "2xFtNawwISpNdqLP/MC4duisYq0=", false, function() {
    return [
        __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$components$2f$storefront$2f$storefront$2d$session$2e$tsx__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useStorefrontSession"]
    ];
});
_c = StorefrontPartnerFooter;
var _c;
__turbopack_context__.k.register(_c, "StorefrontPartnerFooter");
if (typeof globalThis.$RefreshHelpers$ === 'object' && globalThis.$RefreshHelpers !== null) {
    __turbopack_context__.k.registerExports(__turbopack_context__.m, globalThis.$RefreshHelpers$);
}
}),"[project]/src/components/storefront/storefront-session.tsx [app-client] (ecmascript)",((__turbopack_context__) => {


__turbopack_context__.s([
    "StorefrontSessionProvider",
    ()=>StorefrontSessionProvider,
    "useStorefrontSession",
    ()=>useStorefrontSession
]);
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/dist/compiled/react/jsx-dev-runtime.js [app-client] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/dist/compiled/react/index.js [app-client] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$navigation$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/navigation.js [app-client] (ecmascript)");
;
var _s = __turbopack_context__.k.signature(), _s1 = __turbopack_context__.k.signature();
"use client";
;
;
const emptySession = {
    loaded: false,
    userId: null,
    isAdmin: false,
    isVendor: false
};
const StorefrontSessionContext = /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["createContext"])(emptySession);
function StorefrontSessionProvider({ children }) {
    _s();
    const pathname = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$navigation$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["usePathname"])();
    const [snapshot, setSnapshot] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])(null);
    const chromeHidden = pathname === "/" || pathname.startsWith("/admin") || pathname.startsWith("/merchant") || pathname.startsWith("/login") || pathname.startsWith("/register") || pathname.startsWith("/reset-password") || pathname.startsWith("/account/update-password") || /^\/(admin|merchant)\/orders\/[^/]+\/invoice$/.test(pathname) || pathname.startsWith("/account/orders/") && pathname.endsWith("/invoice/preview");
    (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useEffect"])({
        "StorefrontSessionProvider.useEffect": ()=>{
            if (chromeHidden) return;
            let active = true;
            let generation = 0;
            let unsubscribe;
            let removeRefreshListeners;
            const initialize = {
                "StorefrontSessionProvider.useEffect.initialize": async ()=>{
                    try {
                        const { createClient } = await __turbopack_context__.A("[project]/src/lib/supabase/browser.ts [app-client] (ecmascript, async loader)");
                        if (!active) return;
                        const client = createClient();
                        const loadSession = {
                            "StorefrontSessionProvider.useEffect.initialize.loadSession": async (knownUserId)=>{
                                const currentGeneration = ++generation;
                                let userId = knownUserId ?? null;
                                try {
                                    if (knownUserId === undefined) {
                                        const { data, error } = await client.auth.getSession();
                                        if (error) throw error;
                                        userId = data.session?.user.id ?? null;
                                    }
                                    if (!userId) {
                                        if (active && currentGeneration === generation) {
                                            setSnapshot({
                                                ...emptySession,
                                                loaded: true
                                            });
                                        }
                                        return;
                                    }
                                    const { data: profile, error } = await client.from("profiles").select("role").eq("id", userId).maybeSingle();
                                    if (error) throw error;
                                    if (active && currentGeneration === generation) {
                                        setSnapshot({
                                            loaded: true,
                                            userId,
                                            isAdmin: profile?.role === "admin" || profile?.role === "super_admin",
                                            isVendor: profile?.role === "vendor"
                                        });
                                    }
                                } catch (error) {
                                    console.error("Could not load storefront session state.", error);
                                    if (active && currentGeneration === generation) {
                                        setSnapshot({
                                            loaded: true,
                                            userId,
                                            isAdmin: false,
                                            isVendor: false
                                        });
                                    }
                                }
                            }
                        }["StorefrontSessionProvider.useEffect.initialize.loadSession"];
                        void loadSession();
                        const { data: { subscription } } = client.auth.onAuthStateChange({
                            "StorefrontSessionProvider.useEffect.initialize": (event, authSession)=>{
                                if (event === "INITIAL_SESSION") return;
                                void loadSession(authSession?.user.id ?? null);
                            }
                        }["StorefrontSessionProvider.useEffect.initialize"]);
                        unsubscribe = ({
                            "StorefrontSessionProvider.useEffect.initialize": ()=>subscription.unsubscribe()
                        })["StorefrontSessionProvider.useEffect.initialize"];
                        const refreshSession = {
                            "StorefrontSessionProvider.useEffect.initialize.refreshSession": ()=>{
                                void loadSession();
                            }
                        }["StorefrontSessionProvider.useEffect.initialize.refreshSession"];
                        window.addEventListener("focus", refreshSession);
                        window.addEventListener("matjark:pull-refresh", refreshSession);
                        removeRefreshListeners = ({
                            "StorefrontSessionProvider.useEffect.initialize": ()=>{
                                window.removeEventListener("focus", refreshSession);
                                window.removeEventListener("matjark:pull-refresh", refreshSession);
                            }
                        })["StorefrontSessionProvider.useEffect.initialize"];
                    } catch (error) {
                        console.error("Could not initialize storefront session state.", error);
                        if (active) setSnapshot({
                            ...emptySession,
                            loaded: true
                        });
                    }
                }
            }["StorefrontSessionProvider.useEffect.initialize"];
            void initialize();
            return ({
                "StorefrontSessionProvider.useEffect": ()=>{
                    active = false;
                    generation += 1;
                    unsubscribe?.();
                    removeRefreshListeners?.();
                }
            })["StorefrontSessionProvider.useEffect"];
        }
    }["StorefrontSessionProvider.useEffect"], [
        chromeHidden
    ]);
    const session = chromeHidden ? {
        ...emptySession,
        loaded: true
    } : snapshot ?? emptySession;
    return /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(StorefrontSessionContext.Provider, {
        value: session,
        children: children
    }, void 0, false, {
        fileName: "[project]/src/components/storefront/storefront-session.tsx",
        lineNumber: 99,
        columnNumber: 10
    }, this);
}
_s(StorefrontSessionProvider, "CQls5Ug1SP4Qb5IK2E/aABo1Mh0=", false, function() {
    return [
        __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$navigation$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["usePathname"]
    ];
});
_c = StorefrontSessionProvider;
function useStorefrontSession() {
    _s1();
    return (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useContext"])(StorefrontSessionContext);
}
_s1(useStorefrontSession, "gDsCjeeItUuvgOWf1v4qoK9RF6k=");
var _c;
__turbopack_context__.k.register(_c, "StorefrontSessionProvider");
if (typeof globalThis.$RefreshHelpers$ === 'object' && globalThis.$RefreshHelpers !== null) {
    __turbopack_context__.k.registerExports(__turbopack_context__.m, globalThis.$RefreshHelpers$);
}
}),"[project]/src/components/theme/appearance-control.tsx [app-client] (ecmascript)",((__turbopack_context__) => {


__turbopack_context__.s([
    "AppearanceControl",
    ()=>AppearanceControl
]);
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/dist/compiled/react/jsx-dev-runtime.js [app-client] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/dist/compiled/react/index.js [app-client] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$monitor$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Monitor$3e$__ = __turbopack_context__.i("[project]/node_modules/lucide-react/dist/esm/icons/monitor.js [app-client] (ecmascript) <export default as Monitor>");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$moon$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Moon$3e$__ = __turbopack_context__.i("[project]/node_modules/lucide-react/dist/esm/icons/moon.js [app-client] (ecmascript) <export default as Moon>");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$sun$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Sun$3e$__ = __turbopack_context__.i("[project]/node_modules/lucide-react/dist/esm/icons/sun.js [app-client] (ecmascript) <export default as Sun>");
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$i18n$2f$index$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$locals$3e$__ = __turbopack_context__.i("[project]/src/i18n/index.ts [app-client] (ecmascript) <locals>");
;
var _s = __turbopack_context__.k.signature();
"use client";
;
;
;
function AppearanceControl({ initialTheme, compact = false }) {
    _s();
    const [theme, setTheme] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])(initialTheme);
    (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useEffect"])({
        "AppearanceControl.useEffect": ()=>{
            const sync = {
                "AppearanceControl.useEffect.sync": (event)=>{
                    const value = event.detail;
                    if (value === "light" || value === "dark" || value === "system") setTheme(value);
                }
            }["AppearanceControl.useEffect.sync"];
            window.addEventListener("matjark-theme-change", sync);
            return ({
                "AppearanceControl.useEffect": ()=>window.removeEventListener("matjark-theme-change", sync)
            })["AppearanceControl.useEffect"];
        }
    }["AppearanceControl.useEffect"], []);
    function changeTheme(value) {
        setTheme(value);
        document.documentElement.dataset.theme = value;
        const secure = window.location.protocol === "https:" ? "; Secure" : "";
        document.cookie = "matjark-theme=" + value + "; Path=/; Max-Age=31536000; SameSite=Lax" + secure;
        window.dispatchEvent(new CustomEvent("matjark-theme-change", {
            detail: value
        }));
    }
    const Icon = theme === "dark" ? __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$moon$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Moon$3e$__["Moon"] : theme === "light" ? __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$sun$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Sun$3e$__["Sun"] : __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$monitor$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Monitor$3e$__["Monitor"];
    return /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("label", {
        style: {
            display: "none"
        },
        className: "inline-flex min-h-10 items-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--surface-raised)] px-2.5 text-sm text-[var(--ink)] " + (compact ? "max-w-[12rem]" : "w-fit"),
        children: [
            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(Icon, {
                "aria-hidden": "true",
                size: 17,
                className: "shrink-0 text-[var(--brand-orange)]"
            }, void 0, false, {
                fileName: "[project]/src/components/theme/appearance-control.tsx",
                lineNumber: 31,
                columnNumber: 7
            }, this),
            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                className: compact ? "sr-only" : "shrink-0 font-bold",
                children: (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$i18n$2f$index$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$locals$3e$__["t"])("appearance.label")
            }, void 0, false, {
                fileName: "[project]/src/components/theme/appearance-control.tsx",
                lineNumber: 32,
                columnNumber: 7
            }, this),
            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("select", {
                "aria-label": (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$i18n$2f$index$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$locals$3e$__["t"])("appearance.label"),
                title: (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$i18n$2f$index$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$locals$3e$__["t"])("appearance.label"),
                value: theme,
                onChange: (event)=>changeTheme(event.target.value),
                className: "min-w-0 cursor-pointer bg-transparent py-1 font-bold outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-orange)]",
                children: [
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("option", {
                        value: "light",
                        children: (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$i18n$2f$index$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$locals$3e$__["t"])("appearance.light")
                    }, void 0, false, {
                        fileName: "[project]/src/components/theme/appearance-control.tsx",
                        lineNumber: 40,
                        columnNumber: 9
                    }, this),
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("option", {
                        value: "dark",
                        children: (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$i18n$2f$index$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$locals$3e$__["t"])("appearance.dark")
                    }, void 0, false, {
                        fileName: "[project]/src/components/theme/appearance-control.tsx",
                        lineNumber: 41,
                        columnNumber: 9
                    }, this),
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("option", {
                        value: "system",
                        children: (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$i18n$2f$index$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$locals$3e$__["t"])("appearance.system")
                    }, void 0, false, {
                        fileName: "[project]/src/components/theme/appearance-control.tsx",
                        lineNumber: 42,
                        columnNumber: 9
                    }, this)
                ]
            }, void 0, true, {
                fileName: "[project]/src/components/theme/appearance-control.tsx",
                lineNumber: 33,
                columnNumber: 7
            }, this)
        ]
    }, void 0, true, {
        fileName: "[project]/src/components/theme/appearance-control.tsx",
        lineNumber: 30,
        columnNumber: 5
    }, this);
}
_s(AppearanceControl, "05H8UR13abkg1z8GiImRZ0Ym3KQ=");
_c = AppearanceControl;
var _c;
__turbopack_context__.k.register(_c, "AppearanceControl");
if (typeof globalThis.$RefreshHelpers$ === 'object' && globalThis.$RefreshHelpers !== null) {
    __turbopack_context__.k.registerExports(__turbopack_context__.m, globalThis.$RefreshHelpers$);
}
}),"[project]/src/i18n/config.ts [app-client] (ecmascript)",((__turbopack_context__) => {


__turbopack_context__.s([
    "DEFAULT_LOCALE",
    ()=>DEFAULT_LOCALE,
    "ENABLED_LOCALES",
    ()=>ENABLED_LOCALES,
    "SUPPORTED_LOCALES",
    ()=>SUPPORTED_LOCALES,
    "directionFor",
    ()=>directionFor,
    "intlLocale",
    ()=>intlLocale,
    "isLocale",
    ()=>isLocale,
    "resolveLocale",
    ()=>resolveLocale
]);
const DEFAULT_LOCALE = "ar";
const SUPPORTED_LOCALES = [
    "ar",
    "en"
];
const ENABLED_LOCALES = [
    "ar"
];
function isLocale(value) {
    return SUPPORTED_LOCALES.includes(value);
}
function resolveLocale(value) {
    if (value && isLocale(value)) return value;
    return DEFAULT_LOCALE;
}
function directionFor(locale) {
    return locale === "ar" ? "rtl" : "ltr";
}
function intlLocale(locale) {
    return locale === "ar" ? "ar-EG" : "en-US";
}
if (typeof globalThis.$RefreshHelpers$ === 'object' && globalThis.$RefreshHelpers !== null) {
    __turbopack_context__.k.registerExports(__turbopack_context__.m, globalThis.$RefreshHelpers$);
}
}),"[project]/src/i18n/index.ts [app-client] (ecmascript) <locals>",((__turbopack_context__) => {


__turbopack_context__.s([
    "formatCurrency",
    ()=>formatCurrency,
    "formatDate",
    ()=>formatDate,
    "formatNumber",
    ()=>formatNumber,
    "plural",
    ()=>plural,
    "t",
    ()=>t
]);
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$i18n$2f$locales$2f$ar$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/src/i18n/locales/ar.ts [app-client] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$i18n$2f$locales$2f$en$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/src/i18n/locales/en.ts [app-client] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$i18n$2f$config$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/src/i18n/config.ts [app-client] (ecmascript)");
;
;
;
const catalogs = {
    ar: __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$i18n$2f$locales$2f$ar$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__["default"],
    en: __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$i18n$2f$locales$2f$en$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__["default"]
};
const missingKeys = new Set();
function readMessage(catalog, key) {
    let node = catalog;
    for (const segment of key.split(".")){
        if (!node || typeof node !== "object" || !(segment in node)) return null;
        node = node[segment];
    }
    return typeof node === "string" ? node : null;
}
function interpolate(message, values) {
    if (!values) return message;
    return message.replace(/\{([A-Za-z0-9_]+)\}/g, (placeholder, name)=>String(values[name] ?? placeholder));
}
function t(key, options = {}) {
    const locale = (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$i18n$2f$config$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__["resolveLocale"])(options.locale);
    const message = readMessage(catalogs[locale], key) ?? readMessage(__TURBOPACK__imported__module__$5b$project$5d2f$src$2f$i18n$2f$locales$2f$ar$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__["default"], key);
    if (message !== null) return interpolate(message, options.values);
    if (("TURBOPACK compile-time value", "development") !== "production" && !missingKeys.has(key)) {
        missingKeys.add(key);
        console.warn(`[i18n] Missing translation "${key}"; using the Arabic fallback.`);
    }
    return interpolate(__TURBOPACK__imported__module__$5b$project$5d2f$src$2f$i18n$2f$locales$2f$ar$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__["default"].common.unavailable, options.values);
}
function plural(key, count, options = {}) {
    const locale = (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$i18n$2f$config$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__["resolveLocale"])(options.locale);
    const category = new Intl.PluralRules((0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$i18n$2f$config$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__["intlLocale"])(locale)).select(count);
    const candidate = `${key}.${category}`;
    const message = readMessage(catalogs[locale], candidate) ?? readMessage(__TURBOPACK__imported__module__$5b$project$5d2f$src$2f$i18n$2f$locales$2f$ar$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__["default"], candidate) ?? readMessage(catalogs[locale], `${key}.other`) ?? readMessage(__TURBOPACK__imported__module__$5b$project$5d2f$src$2f$i18n$2f$locales$2f$ar$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__["default"], `${key}.other`);
    if (!message) return t(key, {
        ...options,
        values: {
            ...options.values,
            count
        }
    });
    return interpolate(message, {
        ...options.values,
        count
    });
}
function formatNumber(value, options = {}) {
    const locale = (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$i18n$2f$config$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__["resolveLocale"])(options.locale);
    return new Intl.NumberFormat((0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$i18n$2f$config$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__["intlLocale"])(locale), {
        maximumFractionDigits: options.maximumFractionDigits ?? 2
    }).format(value);
}
function formatCurrency(value, currency = "EGP", options = {}) {
    const locale = (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$i18n$2f$config$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__["resolveLocale"])(options.locale);
    const code = /^[A-Z]{3}$/.test(currency) ? currency : "EGP";
    try {
        return new Intl.NumberFormat((0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$i18n$2f$config$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__["intlLocale"])(locale), {
            style: "currency",
            currency: code,
            minimumFractionDigits: options.minimumFractionDigits,
            maximumFractionDigits: options.maximumFractionDigits
        }).format(value);
    } catch  {
        return `${formatNumber(value, {
            locale
        })} ${code}`;
    }
}
function formatDate(value, options = {}) {
    const locale = (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$i18n$2f$config$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__["resolveLocale"])(options.locale);
    return new Intl.DateTimeFormat((0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$i18n$2f$config$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__["intlLocale"])(locale), {
        dateStyle: options.dateStyle ?? "medium",
        timeStyle: options.timeStyle
    }).format(new Date(value));
}
;
if (typeof globalThis.$RefreshHelpers$ === 'object' && globalThis.$RefreshHelpers !== null) {
    __turbopack_context__.k.registerExports(__turbopack_context__.m, globalThis.$RefreshHelpers$);
}
}),"[project]/src/i18n/locales/ar.ts [app-client] (ecmascript)",((__turbopack_context__) => {


__turbopack_context__.s([
    "ar",
    ()=>ar,
    "default",
    ()=>__TURBOPACK__default__export__
]);
const ar = {
    appearance: {
        label: "المظهر",
        light: "فاتح",
        dark: "داكن",
        system: "حسب الجهاز"
    },
    sales: {
        title: "مبيعات المتجر",
        description: "تُحتسب المبيعات المؤكدة من الطلبات المسلّمة والمدفوعة فقط. الأرقام مجمّعة في قاعدة البيانات لجميع النتائج المطابقة.",
        dateFrom: "من",
        dateTo: "إلى",
        orderStatus: "حالة الطلب",
        paymentMethod: "طريقة الدفع",
        allStatuses: "كل الحالات",
        allMethods: "كل الطرق",
        apply: "تطبيق",
        confirmed: "المبيعات المؤكدة · مسلّمة ومدفوعة",
        paidOrders: "قيمة الطلبات المدفوعة غير الملغاة",
        orders: "الطلبات",
        page: "الصفحة",
        previous: "السابق",
        next: "التالي",
        noMatches: "لا توجد طلبات مطابقة للفترة والفلاتر.",
        reportError: "تعذر حساب ملخص المبيعات. تأكد من تطبيق تحديث قاعدة البيانات.",
        ordersError: "تعذر جلب الطلبات. حاول تحديث الصفحة.",
        adminTitle: "التقارير والتحليل",
        adminDescription: "المبيعات المؤكدة تشمل الطلبات المسلّمة والمدفوعة فقط. التجميع يتم في قاعدة البيانات.",
        store: "المتجر",
        allStores: "كل المتاجر",
        applyFilters: "تطبيق الفلاتر",
        matchingOrders: "الطلبات المطابقة",
        completedPaid: "الطلبات المكتملة والمدفوعة",
        canceledOrRefunded: "الطلبات الملغاة أو المستردة",
        dailyPerformance: "الأداء اليومي",
        day: "اليوم",
        orderCount: "عدد الطلبات",
        confirmedSales: "مبيعات مؤكدة",
        seriesError: "تعذر تحميل تفاصيل الأيام.",
        accessError: "تعذر حساب التقرير. تحقق من صلاحية التقارير وتحديث قاعدة البيانات.",
        orderCountSummary: "{count} طلب · {page} من {pages}"
    },
    printer: {
        title: "الطابعات وأجهزة الطباعة",
        description: "أدر إعدادات الطباعة لأجهزتك. تحفظ الإعدادات على متجرك، أما إذن Bluetooth وUSB فيظل خاصاً بالمتصفح والجهاز الحالي.",
        limitations: "لا يستطيع المتصفح فتح اتصال TCP مباشر بعنوان IP. الطباعة الشبكية المباشرة تحتاج إلى وسيط طباعة محلي موثوق أو برنامج الشركة المصنّعة. Web Bluetooth وWebUSB متاحان في متصفحات وأجهزة محددة فقط.",
        connection: "الاتصال",
        connectionHelp: "اختر طريقة الاتصال. سيعرض المتصفح الأجهزة التي يدعمها بعد موافقتك.",
        connectionType: "طريقة الاتصال",
        bluetooth: "Bluetooth",
        usb: "USB",
        network: "شبكة / IP",
        ipAddress: "عنوان IP أو اسم الطابعة",
        port: "المنفذ",
        selectedDevice: "الجهاز المحدد",
        noDevice: "لم يتم اختيار جهاز",
        searchBluetooth: "البحث واختيار طابعة Bluetooth",
        chooseUsb: "اختيار جهاز USB",
        testConnection: "اختبار الاتصال",
        bluetoothUnsupported: "هذا المتصفح لا يدعم Web Bluetooth. استخدم متصفحاً وجهازاً متوافقين.",
        bluetoothFailed: "تعذر اكتشاف جهاز Bluetooth أو الاتصال به. تحقق من الإذن ودعم الطابعة.",
        bluetoothConnected: "تم فتح اتصال Bluetooth والتحقق منه. اختر حفظ لتخزين الإعداد.",
        usbUnsupported: "هذا المتصفح لا يدعم WebUSB. استخدم متصفحاً وجهازاً متوافقين.",
        usbFailed: "تعذر فتح جهاز USB. تحقق من الإذن ومن أن الجهاز يدعم WebUSB.",
        usbConnected: "تم فتح جهاز USB والتحقق من الاتصال. اختر حفظ لتخزين الإعداد.",
        unnamedDevice: "طابعة بدون اسم",
        networkBridgeRequired: "لم يُختبر اتصال الشبكة: لا يستطيع المتصفح الاتصال مباشرة بعناوين IP. يلزم تثبيت وسيط طباعة محلي قبل اختبار هذا العنوان.",
        selectDeviceFirst: "اختر الجهاز وامنح المتصفح إذن الوصول أولاً.",
        deviceConnectionWasTested: "نجح فتح الاتصال بالجهاز المحدد. لم يُرسل مستند اختبار.",
        deviceTestFailed: "فشل اختبار الاتصال. أعد اختيار الجهاز وتحقق من التوصيل.",
        invalidNetwork: "أدخل عنوان الطابعة ومنفذاً بين 1 و65535.",
        printSettings: "إعدادات الطباعة",
        paperSize: "مقاس الورق",
        copies: "عدد النسخ",
        orientation: "اتجاه الطباعة",
        portrait: "عمودي",
        landscape: "أفقي",
        defaultPrinter: "الطابعة الافتراضية",
        showLogo: "إظهار الشعار",
        showCustomer: "إظهار بيانات العميل",
        showBarcode: "إظهار الباركود أو QR عند توفره",
        save: "حفظ إعدادات الطابعة",
        saved: "تم حفظ إعدادات الطابعة.",
        saveFailed: "تعذر حفظ إعدادات الطابعة. تحقق من اتصالك وصلاحية المتجر.",
        loadFailed: "تعذر تحميل إعدادات الطابعة.",
        printTestPage: "طباعة صفحة اختبار من المتصفح",
        testPageTitle: "اختبار طباعة متجرك",
        testPageSuccess: "إذا ظهرت هذه الصفحة بوضوح، فإن الطباعة من المتصفح تعمل.",
        brand: "متجرك Matjark"
    },
    merchantCategory: {
        delete: "حذف التصنيف",
        archive: "أرشفة التصنيف",
        confirmDelete: "هل تريد حذف هذا التصنيف؟",
        confirmArchive: "هذا التصنيف مرتبط بـ {count} منتج. ستتم أرشفته مع الإبقاء على ربط المنتجات. هل تريد المتابعة؟",
        archived: "تمت أرشفة التصنيف المرتبط بالمنتجات.",
        deleted: "تم حذف التصنيف.",
        deleteFailed: "تعذر حذف التصنيف أو أرشفته."
    },
    common: {
        unavailable: "غير متاح",
        save: "حفظ",
        cancel: "إلغاء",
        downloadImage: "\u062a\u0646\u0632\u064a\u0644 \u0627\u0644\u0635\u0648\u0631\u0629",
        edit: "تعديل",
        add: "إضافة",
        search: "بحث",
        filter: "تصفية",
        all: "الكل",
        loading: "جارٍ التحميل…",
        retry: "إعادة المحاولة",
        confirm: "تأكيد",
        back: "رجوع",
        close: "إغلاق",
        yes: "نعم",
        no: "لا",
        required: "هذا الحقل مطلوب",
        saved: "تم الحفظ بنجاح.",
        saveFailed: "تعذر حفظ التغييرات. حاول مرة أخرى.",
        items: {
            one: "عنصر واحد",
            other: "{count} عناصر"
        }
    },
    navigation: {
        home: "الرئيسية",
        store: "المتجر",
        products: "المنتجات",
        categories: "الأقسام",
        usedMarket: "سوق المستعمل",
        stores: "المتاجر",
        cart: "السلة",
        account: "حسابي",
        orders: "طلباتي",
        notifications: "الإشعارات",
        support: "الدعم والشكاوى",
        signIn: "تسجيل الدخول",
        signOut: "تسجيل الخروج",
        admin: "الإدارة",
        merchant: "لوحة التاجر"
    },
    orderStatus: {
        pending: "بانتظار التأكيد",
        accepted: "تم تأكيد الطلب",
        preparing: "قيد التجهيز",
        ready: "جاهز للشحن",
        shipped: "تم الشحن",
        out_for_delivery: "خرج للتوصيل",
        delivered: "تم التسليم",
        completed: "مكتمل",
        cancelled: "ملغي",
        canceled: "ملغي",
        rejected: "مرفوض",
        delivery_failed: "فشل التسليم",
        refunded: "تم استرداد المبلغ",
        partially_refunded: "استرداد جزئي"
    },
    paymentStatus: {
        pending: "بانتظار تأكيد الدفع",
        unpaid: "غير مدفوع",
        paid: "تم تأكيد الدفع",
        failed: "فشل الدفع",
        rejected: "تم رفض الدفع",
        refunded: "تم استرداد المبلغ",
        partially_refunded: "استرداد جزئي",
        unknown: "حالة دفع غير معروفة"
    },
    status: {
        active: "نشط",
        inactive: "غير نشط",
        approved: "معتمد",
        archived: "مؤرشف",
        draft: "مسودة",
        open: "مفتوح",
        processing: "قيد التنفيذ",
        under_review: "قيد المراجعة",
        needs_changes: "مطلوب استكمال البيانات",
        new: "جديد",
        resolved: "تم الحل",
        closed: "مغلق",
        waiting_customer: "بانتظار العميل",
        in_progress: "قيد المعالجة",
        preview: "معاينة",
        posted: "تم الترحيل",
        suspended: "موقوف",
        unknown: "حالة غير معروفة"
    },
    paymentMethod: {
        apple_pay: "أبل باي",
        bank_transfer: "تحويل بنكي",
        cash: "نقداً",
        cash_on_delivery: "الدفع عند الاستلام",
        card: "بطاقة بنكية",
        cod: "الدفع عند الاستلام",
        google_pay: "جوجل باي",
        instapay: "إنستاباي",
        myfatoorah: "بوابة ماي فاتورة",
        online: "دفع إلكتروني",
        stripe: "بطاقة بنكية",
        vodafone_cash: "محفظة فودافون كاش",
        other: "طريقة دفع أخرى"
    },
    role: {
        admin: "مدير",
        customer: "عميل",
        driver: "سائق",
        guest: "زائر",
        merchant: "تاجر",
        vendor: "تاجر",
        super_admin: "مدير المنصة",
        unknown: "مستخدم"
    },
    currency: {
        egp: "جنيه مصري",
        code: "رمز العملة",
        nameArabic: "اسم العملة بالعربية",
        nameEnglish: "اسم العملة بالإنجليزية",
        symbol: "رمز العرض",
        decimalPlaces: "المنازل العشرية",
        exchangeRate: "سعر الصرف مقابل الجنيه المصري",
        exchangeRateHelp: "قيمة وحدة واحدة من العملة بالجنيه المصري. سعر الجنيه المصري يساوي 1.",
        lastUpdated: "آخر تحديث لسعر الصرف",
        default: "العملة الافتراضية",
        active: "مفعلة",
        inactive: "معطلة",
        defaultBadge: "افتراضية",
        history: "سجل أسعار الصرف",
        historyEmpty: "لا توجد تغييرات مسجلة على سعر الصرف.",
        add: "إضافة عملة",
        update: "تحديث العملة",
        setDefault: "تعيين كعملة افتراضية",
        activate: "تفعيل العملة",
        deactivate: "تعطيل العملة",
        rateNote: "سبب تحديث السعر",
        saveSuccess: "تم حفظ العملة وسعر الصرف.",
        saveError: "تعذر حفظ العملة. تحقق من البيانات والصلاحيات.",
        rateError: "سعر الصرف يجب أن يكون رقماً موجباً.",
        referenced: "لا يمكن حذف عملة مرتبطة بمعاملات مالية. عطّلها بدلاً من ذلك.",
        baseLocked: "الجنيه المصري هو العملة الأساسية المحاسبية.",
        futureSupport: "تغيير العملة الافتراضية لا يفعّل تلقائياً بوابات دفع غير مدعومة.",
        noRates: "لا توجد عملات أخرى مسجلة.",
        codeExists: "رمز العملة مستخدم بالفعل.",
        defaultRequired: "يجب تعيين عملة نشطة أخرى كافتراضية قبل تعطيل العملة الحالية.",
        loadFailed: "تعذر تحميل بيانات العملات وأسعار الصرف. أعد تحميل الصفحة.",
        currency: "العملة",
        rate: "سعر الصرف",
        updatedBy: "تم التحديث بواسطة"
    },
    finance: {
        subtotal: "قيمة المنتجات",
        discount: "الخصم",
        shipping: "التوصيل",
        tax: "الضريبة",
        total: "الإجمالي",
        commission: "العمولة",
        balance: "الرصيد",
        settlement: "التسوية",
        exchangeRateSnapshot: "سعر الصرف وقت العملية",
        currencySnapshot: "عملة العملية",
        mixedCurrencyBlocked: "لا يمكن جمع مبالغ بعملات مختلفة دون تحويل موثق."
    },
    settings: {
        currencies: "العملات",
        language: "اللغة",
        region: "المنطقة الزمنية",
        taxes: "الضرائب",
        paymentMethods: "طرق الدفع",
        shipping: "الشحن والتوصيل",
        orderStatuses: "حالات الطلبات",
        general: "الإعدادات العامة",
        currencyBase: "العملة الأساسية"
    },
    usedMarket: {
        contactDetailsBlocked: "أزل رقم الهاتف أو البريد من الوصف؛ أضف رقم التواصل في الحقل المخصص.",
        filterOptions: "خيارات التصفية",
        clearFilters: "مسح البحث والتصفية",
        contactPhone: "رقم التواصل",
        contactPhoneHelp: "أدخل رقماً محلياً أو دولياً، مثل 01xxxxxxxxx أو +20xxxxxxxxxx.",
        contactPhoneConsent: "أوافق على عرض هذا الرقم لكل من يفتح إعلاناً منشوراً لي. سيظهر رقم الإعلان فقط ولن تُعرض بيانات الاتصال من ملفي الشخصي.",
        contactPhoneVisibility: "سيظهر رقم التواصل المضاف في الإعلان المنشور.",
        dateFrom: "تاريخ الإعلان من",
        dateTo: "تاريخ الإعلان إلى",
        callSeller: "اتصال هاتفي",
        whatsappSeller: "واتساب",
        title: "سوق المستعمل",
        tagline: "بيع اللي مش محتاجه.. واشتري اللي يناسبك",
        description: "إعلانات شخصية مباشرة بين مستخدمي متجرك، مع تواصل آمن داخل المنصة.",
        homePromoTitle: "سوق المستعمل",
        homePromoText: "بيع اللي مش محتاجه.. واشتري اللي يناسبك",
        homePromoLink: "اكتشف الإعلانات",
        contactBlocked: "أزل رقم الهاتف أو البريد من الوصف؛ التواصل متاح داخل المنصة.",
        browse: "تصفّح السوق",
        createListing: "اعرض منتجك الآن",
        myListings: "إعلاناتي",
        inquiries: "استفساراتي",
        latest: "أحدث الإعلانات",
        featured: "إعلانات مميزة",
        searchPlaceholder: "ابحث عن منتج مستعمل…",
        search: "ابحث",
        category: "التصنيف",
        allCategories: "كل التصنيفات",
        condition: "حالة المنتج",
        allConditions: "كل الحالات",
        priceFrom: "السعر من",
        priceTo: "السعر إلى",
        sort: "ترتيب حسب",
        newest: "الأحدث",
        priceLow: "السعر: الأقل أولاً",
        priceHigh: "السعر: الأعلى أولاً",
        noListings: "لا توجد إعلانات مطابقة حالياً.",
        addFirst: "كن أول من يعرض منتجاً في هذا القسم.",
        details: "تفاصيل المنتج",
        descriptionLabel: "الوصف",
        seller: "صاحب الإعلان",
        buyer: "المشتري",
        you: "أنت",
        sellerPrivate: "تظهر بيانات البائع داخل المحادثة بعد بدء الاستفسار.",
        safeContact: "التواصل داخل متجرك",
        sendInquiry: "اسأل صاحب الإعلان",
        startInquiry: "ابدأ الاستفسار",
        inquiryMessage: "اكتب رسالتك لصاحب الإعلان",
        inquiryHelp: "اكتب سؤالك عن المنتج أو حالته أو طريقة الاستلام. ستظهر رسالتك في محادثة خاصة مع البائع.",
        inquiryPlaceholder: "مثال: هل المنتج متاح؟ وهل يمكن معاينته؟",
        inquiryTooShort: "اكتب رسالة من 5 أحرف على الأقل.",
        inquiryRateLimited: "وصلت إلى الحد اليومي للاستفسارات. حاول مجدداً لاحقاً.",
        inquiryUnavailable: "لم يعد هذا الإعلان متاحاً للاستفسارات.",
        inquiryFailed: "تعذر إرسال الاستفسار الآن. تحقق من الاتصال وحاول مرة أخرى.",
        sendingInquiry: "جارٍ إرسال الاستفسار…",
        sendMessage: "إرسال الرسالة",
        messageSent: "تم إرسال استفسارك بأمان.",
        report: "الإبلاغ عن الإعلان",
        reportSent: "تم استلام بلاغك للمراجعة.",
        reportReason: "سبب البلاغ",
        reportDetails: "تفاصيل إضافية (اختياري)",
        requiredFields: "الحقول التي تحمل نجمة مطلوبة.",
        productName: "اسم المنتج",
        productDescription: "وصف تفصيلي للمنتج",
        price: "السعر المطلوب بالجنيه المصري",
        conditionLikeNew: "مستعمل بحالة ممتازة",
        conditionVeryGood: "مستعمل بحالة جيدة جداً",
        conditionGood: "مستعمل بحالة جيدة",
        conditionNeedsRepair: "مستعمل يحتاج إلى إصلاح",
        conditionNew: "جديد لم يستخدم",
        brand: "الماركة أو الشركة (اختياري)",
        model: "الموديل (اختياري)",
        location: "المنطقة (اختياري)",
        photos: "صور المنتج",
        photosHelp: "حتى 8 صور واضحة، بحد أقصى 5 ميغابايت للصورة.",
        primaryPhoto: "الصورة الرئيسية",
        makePrimary: "اجعلها رئيسية",
        removePhoto: "حذف الصورة",
        reorderHelp: "اسحب الصور لتغيير ترتيبها.",
        preview: "معاينة الإعلان",
        publishForReview: "إرسال الإعلان للمراجعة",
        saveChanges: "حفظ التعديلات",
        edit: "تعديل الإعلان",
        delete: "حذف الإعلان",
        pause: "إيقاف مؤقت",
        resume: "إعادة الإرسال للمراجعة",
        markSold: "تم البيع",
        statusPending: "قيد المراجعة",
        statusPublished: "منشور",
        statusRejected: "مرفوض",
        statusPaused: "موقوف مؤقتاً",
        statusSold: "تم البيع",
        statusExpired: "منتهي الصلاحية",
        statusSuspended: "موقوف من الإدارة",
        rejectionReason: "سبب الرفض",
        views: "مشاهدة",
        adminTitle: "إدارة سوق المستعمل",
        review: "مراجعة الإعلانات",
        reports: "البلاغات",
        categories: "التصنيفات",
        duration: "مدة الإعلان بالأيام",
        saveSettings: "حفظ الإعدادات",
        approve: "قبول ونشر",
        reject: "رفض الإعلان",
        suspend: "إيقاف الإعلان",
        feature: "إعلان مميز",
        ownerId: "معرّف صاحب الإعلان",
        noReports: "لا توجد بلاغات مفتوحة.",
        noInquiries: "لا توجد استفسارات حتى الآن.",
        reportMisleading: "معلومات مضللة",
        reportProhibited: "منتج مخالف",
        reportScam: "اشتباه احتيال",
        reportDuplicate: "إعلان مكرر",
        reportOther: "سبب آخر",
        secureConversation: "محادثة خاصة بين المشتري وصاحب الإعلان",
        soldNotice: "أُغلق الإعلان بعد إتمام البيع.",
        failedUpload: "تعذر رفع الصور. تحقّق من نوعها وحجمها وحاول مجدداً.",
        failedSave: "تعذر حفظ الإعلان. راجع البيانات وحاول مجدداً.",
        loading: "جارٍ حفظ الإعلان والصور…",
        sellerNameUnavailable: "بائع على متجرك"
    },
    productGallery: {
        imageUnavailable: "تعذر تحميل الصورة",
        openViewer: "فتح الصورة بحجم كبير",
        viewImage: "عرض الصورة",
        closeViewer: "إغلاق عارض الصور",
        imageViewer: "عارض صور المنتج",
        zoomIn: "تكبير الصورة",
        zoomOut: "تصغير الصورة",
        resetZoom: "إعادة ضبط التكبير",
        previousImage: "الصورة السابقة",
        nextImage: "الصورة التالية",
        zoomLevel: "مستوى التكبير {percent} بالمئة"
    },
    productSuggestions: {
        sameStore: "منتجات أخرى من المتجر",
        sameCategory: "منتجات مقترحة من التصنيف نفسه",
        loading: "جارٍ تحميل المنتجات المقترحة",
        loadFailed: "تعذر تحميل المنتجات المقترحة. يمكنك متابعة تصفح المنتج.",
        partialLoadFailed: "تعذر تحميل بعض المنتجات المقترحة."
    },
    errors: {
        permission: "ليست لديك صلاحية لتنفيذ هذا الإجراء.",
        invalidInput: "راجع البيانات المدخلة وحاول مرة أخرى.",
        operationFailed: "تعذر إتمام العملية. حاول مرة أخرى.",
        notFound: "لم نعثر على البيانات المطلوبة.",
        unsupportedCurrency: "هذه العملة غير متاحة للعمليات المالية حالياً."
    }
};
const __TURBOPACK__default__export__ = ar;
if (typeof globalThis.$RefreshHelpers$ === 'object' && globalThis.$RefreshHelpers !== null) {
    __turbopack_context__.k.registerExports(__turbopack_context__.m, globalThis.$RefreshHelpers$);
}
}),"[project]/src/i18n/locales/en.ts [app-client] (ecmascript)",((__turbopack_context__) => {


__turbopack_context__.s([
    "default",
    ()=>__TURBOPACK__default__export__,
    "en",
    ()=>en
]);
const en = {
    appearance: {
        label: "Appearance",
        light: "Light",
        dark: "Dark",
        system: "System"
    },
    sales: {
        title: "Store sales",
        description: "Confirmed sales include delivered and paid orders only. Totals are aggregated in the database across all matching results.",
        dateFrom: "From",
        dateTo: "To",
        orderStatus: "Order status",
        paymentMethod: "Payment method",
        allStatuses: "All statuses",
        allMethods: "All methods",
        apply: "Apply",
        confirmed: "Confirmed sales · delivered and paid",
        paidOrders: "Paid order value excluding cancellations",
        orders: "Orders",
        page: "Page",
        previous: "Previous",
        next: "Next",
        noMatches: "No orders match this date range and these filters.",
        reportError: "Could not calculate sales. Check that the database migration is applied.",
        ordersError: "Could not load orders. Try reloading.",
        adminTitle: "Reports and analytics",
        adminDescription: "Confirmed sales include delivered and paid orders only. Totals are aggregated in the database.",
        store: "Store",
        allStores: "All stores",
        applyFilters: "Apply filters",
        matchingOrders: "Matching orders",
        completedPaid: "Completed and paid orders",
        canceledOrRefunded: "Cancelled or refunded orders",
        dailyPerformance: "Daily performance",
        day: "Day",
        orderCount: "Order count",
        confirmedSales: "Confirmed sales",
        seriesError: "Could not load daily details.",
        accessError: "Could not calculate the report. Check report permission and the database migration.",
        orderCountSummary: "{count} orders · {page} of {pages}"
    },
    printer: {
        title: "Printers and printing devices",
        description: "Manage printing settings for your devices. Settings are stored on your store, while Bluetooth and USB permissions remain with the current browser and device.",
        limitations: "Browsers cannot open a direct TCP connection to an IP address. Network printing needs a trusted local print bridge or manufacturer software. Web Bluetooth and WebUSB are available only on supported browsers and devices.",
        connection: "Connection",
        connectionHelp: "Choose a connection type. The browser will list supported devices after you grant permission.",
        connectionType: "Connection type",
        bluetooth: "Bluetooth",
        usb: "USB",
        network: "Network / IP",
        ipAddress: "Printer IP address or name",
        port: "Port",
        selectedDevice: "Selected device",
        noDevice: "No device selected",
        searchBluetooth: "Find and select a Bluetooth printer",
        chooseUsb: "Select a USB device",
        testConnection: "Test connection",
        bluetoothUnsupported: "This browser does not support Web Bluetooth. Use a compatible browser and device.",
        bluetoothFailed: "Could not find or connect to a Bluetooth device. Check permissions and printer support.",
        bluetoothConnected: "The Bluetooth connection opened and was verified. Save to store the setting.",
        usbUnsupported: "This browser does not support WebUSB. Use a compatible browser and device.",
        usbFailed: "Could not open the USB device. Check permissions and WebUSB support.",
        usbConnected: "The USB device opened and the connection was verified. Save to store the setting.",
        unnamedDevice: "Unnamed printer",
        networkBridgeRequired: "Network connectivity was not tested: browsers cannot connect directly to IP addresses. Install a local print bridge before testing this address.",
        selectDeviceFirst: "Select a device and grant browser access first.",
        deviceConnectionWasTested: "The selected device connection opened successfully. No test document was sent.",
        deviceTestFailed: "The connection test failed. Select the device again and check its connection.",
        invalidNetwork: "Enter a printer address and a port from 1 to 65535.",
        printSettings: "Print settings",
        paperSize: "Paper size",
        copies: "Number of copies",
        orientation: "Print orientation",
        portrait: "Portrait",
        landscape: "Landscape",
        defaultPrinter: "Default printer",
        showLogo: "Show logo",
        showCustomer: "Show customer details",
        showBarcode: "Show barcode or QR when available",
        save: "Save printer settings",
        saved: "Printer settings saved.",
        saveFailed: "Could not save printer settings. Check your connection and store permission.",
        loadFailed: "Could not load printer settings.",
        printTestPage: "Print a test page from the browser",
        testPageTitle: "Matjark print test",
        testPageSuccess: "If this page prints clearly, browser printing is working.",
        brand: "Matjark"
    },
    merchantCategory: {
        delete: "Delete category",
        archive: "Archive category",
        confirmDelete: "Delete this category?",
        confirmArchive: "This category is linked to {count} products. It will be archived and product links will be kept. Continue?",
        archived: "The category linked to products was archived.",
        deleted: "The category was deleted.",
        deleteFailed: "Could not delete or archive the category."
    },
    common: {
        unavailable: "Unavailable",
        save: "Save",
        cancel: "Cancel",
        downloadImage: "Download image",
        edit: "Edit",
        add: "Add",
        search: "Search",
        filter: "Filter",
        all: "All",
        loading: "Loading…",
        retry: "Retry",
        confirm: "Confirm",
        back: "Back",
        close: "Close",
        yes: "Yes",
        no: "No",
        required: "This field is required",
        saved: "Saved successfully.",
        saveFailed: "Could not save changes. Try again.",
        items: {
            one: "One item",
            other: "{count} items"
        }
    },
    navigation: {
        home: "Home",
        store: "Store",
        products: "Products",
        categories: "Categories",
        usedMarket: "Pre-loved market",
        stores: "Stores",
        cart: "Cart",
        account: "My account",
        orders: "My orders",
        notifications: "Notifications",
        support: "Help and support",
        signIn: "Sign in",
        signOut: "Sign out",
        admin: "Administration",
        merchant: "Merchant dashboard"
    },
    orderStatus: {
        pending: "Awaiting confirmation",
        accepted: "Order confirmed",
        preparing: "Preparing",
        ready: "Ready to ship",
        shipped: "Shipped",
        out_for_delivery: "Out for delivery",
        delivered: "Delivered",
        completed: "Complete",
        cancelled: "Cancelled",
        canceled: "Cancelled",
        rejected: "Rejected",
        delivery_failed: "Delivery failed",
        refunded: "Refunded",
        partially_refunded: "Partially refunded"
    },
    paymentStatus: {
        pending: "Awaiting payment",
        unpaid: "Unpaid",
        paid: "Payment confirmed",
        failed: "Payment failed",
        rejected: "Payment rejected",
        refunded: "Refunded",
        partially_refunded: "Partially refunded",
        unknown: "Unknown payment status"
    },
    status: {
        active: "Active",
        inactive: "Inactive",
        approved: "Approved",
        archived: "Archived",
        draft: "Draft",
        open: "Open",
        processing: "Processing",
        under_review: "Under review",
        needs_changes: "Changes required",
        new: "New",
        resolved: "Resolved",
        closed: "Closed",
        waiting_customer: "Waiting for customer",
        in_progress: "In progress",
        preview: "Preview",
        posted: "Posted",
        suspended: "Suspended",
        unknown: "Unknown status"
    },
    paymentMethod: {
        apple_pay: "Apple Pay",
        bank_transfer: "Bank transfer",
        cash: "Cash",
        cash_on_delivery: "Cash on delivery",
        card: "Bank card",
        cod: "Cash on delivery",
        google_pay: "Google Pay",
        instapay: "InstaPay",
        myfatoorah: "MyFatoorah",
        online: "Online payment",
        stripe: "Bank card",
        vodafone_cash: "Vodafone Cash",
        other: "Other payment method"
    },
    role: {
        admin: "Administrator",
        customer: "Customer",
        driver: "Driver",
        guest: "Guest",
        merchant: "Merchant",
        vendor: "Merchant",
        super_admin: "Platform owner",
        unknown: "User"
    },
    currency: {
        egp: "Egyptian pound",
        code: "Currency code",
        nameArabic: "Arabic currency name",
        nameEnglish: "English currency name",
        symbol: "Display symbol",
        decimalPlaces: "Decimal places",
        exchangeRate: "Exchange rate against EGP",
        exchangeRateHelp: "Value of one currency unit in Egyptian pounds. EGP is 1.",
        lastUpdated: "Exchange rate updated",
        default: "Default currency",
        active: "Active",
        inactive: "Inactive",
        defaultBadge: "Default",
        history: "Exchange rate history",
        historyEmpty: "No exchange rate changes recorded.",
        add: "Add currency",
        update: "Update currency",
        setDefault: "Set as default currency",
        activate: "Activate currency",
        deactivate: "Disable currency",
        rateNote: "Reason for rate update",
        saveSuccess: "Currency and exchange rate saved.",
        saveError: "Could not save the currency. Check the data and permissions.",
        rateError: "The exchange rate must be positive.",
        referenced: "A currency linked to financial transactions cannot be deleted. Disable it instead.",
        baseLocked: "The Egyptian pound is the accounting base currency.",
        futureSupport: "Changing the default currency does not enable unsupported payment gateways.",
        noRates: "No other currencies are registered.",
        codeExists: "This currency code is already in use.",
        defaultRequired: "Set another active currency as default before disabling the current one.",
        loadFailed: "Could not load currency and exchange rate data. Reload the page.",
        currency: "Currency",
        rate: "Exchange rate",
        updatedBy: "Updated by"
    },
    finance: {
        subtotal: "Items subtotal",
        discount: "Discount",
        shipping: "Shipping",
        tax: "Tax",
        total: "Total",
        commission: "Commission",
        balance: "Balance",
        settlement: "Settlement",
        exchangeRateSnapshot: "Exchange rate at transaction time",
        currencySnapshot: "Transaction currency",
        mixedCurrencyBlocked: "Amounts in different currencies cannot be added without a documented conversion."
    },
    settings: {
        currencies: "Currencies",
        language: "Language",
        region: "Time zone",
        taxes: "Taxes",
        paymentMethods: "Payment methods",
        shipping: "Shipping",
        orderStatuses: "Order statuses",
        general: "General settings",
        currencyBase: "Base currency"
    },
    usedMarket: {
        contactDetailsBlocked: "Remove phone numbers or email from the description; enter the phone in the contact field.",
        filterOptions: "Filter options",
        clearFilters: "Clear search and filters",
        contactPhone: "Contact phone",
        contactPhoneHelp: "Enter a local or international number, such as 01xxxxxxxxx or +20xxxxxxxxxx.",
        contactPhoneConsent: "I agree that this number will be visible to anyone who opens my published listing. Only the number entered for the listing is shown; my profile contact details are not exposed.",
        contactPhoneVisibility: "The contact number entered for this listing will appear when it is published.",
        dateFrom: "Listing date from",
        dateTo: "Listing date to",
        callSeller: "Call seller",
        whatsappSeller: "WhatsApp",
        title: "Pre-loved market",
        tagline: "Sell what you no longer need. Find what suits you.",
        description: "Personal listings from Matjark members, with secure in-platform contact.",
        homePromoTitle: "Pre-loved market",
        homePromoText: "Sell what you no longer need. Find what suits you.",
        homePromoLink: "Explore listings",
        contactBlocked: "Remove phone numbers or email from the description; contact is available in the platform.",
        browse: "Browse the market",
        createListing: "List an item",
        myListings: "My listings",
        inquiries: "My inquiries",
        latest: "Latest listings",
        featured: "Featured listings",
        searchPlaceholder: "Search pre-loved items…",
        search: "Search",
        category: "Category",
        allCategories: "All categories",
        allConditions: "All conditions",
        condition: "Condition",
        priceFrom: "Price from",
        priceTo: "Price to",
        sort: "Sort by",
        newest: "Newest",
        priceLow: "Price: low to high",
        priceHigh: "Price: high to low",
        noListings: "No matching listings yet.",
        addFirst: "Be the first to list an item here.",
        details: "Item details",
        descriptionLabel: "Description",
        seller: "Seller",
        buyer: "Buyer",
        you: "You",
        sellerPrivate: "Seller details appear in the conversation after you send an inquiry.",
        safeContact: "Contact through Matjark",
        sendInquiry: "Ask the seller",
        startInquiry: "Start inquiry",
        inquiryMessage: "Write a message to the seller",
        inquiryHelp: "Ask about the item, its condition, or pickup. Your message starts a private chat with the seller.",
        inquiryPlaceholder: "For example: Is this item still available? Can I see it?",
        inquiryTooShort: "Write a message with at least 5 characters.",
        inquiryRateLimited: "You have reached the daily inquiry limit. Please try again later.",
        inquiryUnavailable: "This listing is no longer available for inquiries.",
        inquiryFailed: "Your inquiry could not be sent. Check your connection and try again.",
        sendingInquiry: "Sending inquiry…",
        sendMessage: "Send message",
        messageSent: "Your inquiry was sent securely.",
        report: "Report listing",
        reportSent: "Your report was received for review.",
        reportReason: "Report reason",
        reportDetails: "More details (optional)",
        requiredFields: "Fields marked with an asterisk are required.",
        productName: "Item name",
        productDescription: "Detailed description",
        price: "Asking price in EGP",
        conditionLikeNew: "Pre-loved, like new",
        conditionVeryGood: "Pre-loved, very good",
        conditionGood: "Pre-loved, good",
        conditionNeedsRepair: "Pre-loved, needs repair",
        conditionNew: "New, unused",
        brand: "Brand (optional)",
        model: "Model (optional)",
        location: "Area (optional)",
        photos: "Item photos",
        photosHelp: "Up to 8 clear photos, maximum 5 MB each.",
        primaryPhoto: "Main photo",
        makePrimary: "Make main photo",
        removePhoto: "Remove photo",
        reorderHelp: "Drag photos to change their order.",
        preview: "Listing preview",
        publishForReview: "Submit for review",
        saveChanges: "Save changes",
        edit: "Edit listing",
        delete: "Delete listing",
        pause: "Pause listing",
        resume: "Resubmit for review",
        markSold: "Mark as sold",
        statusPending: "Under review",
        statusPublished: "Published",
        statusRejected: "Rejected",
        statusPaused: "Paused",
        statusSold: "Sold",
        statusExpired: "Expired",
        statusSuspended: "Suspended by staff",
        rejectionReason: "Rejection reason",
        views: "views",
        adminTitle: "Used market management",
        review: "Listing review",
        reports: "Reports",
        categories: "Categories",
        duration: "Listing duration in days",
        saveSettings: "Save settings",
        approve: "Approve and publish",
        reject: "Reject listing",
        suspend: "Suspend listing",
        feature: "Featured listing",
        ownerId: "Listing owner ID",
        noReports: "There are no open reports.",
        noInquiries: "No inquiries yet.",
        reportMisleading: "Misleading information",
        reportProhibited: "Prohibited item",
        reportScam: "Suspected scam",
        reportDuplicate: "Duplicate listing",
        reportOther: "Other",
        secureConversation: "Private chat between the buyer and seller",
        soldNotice: "This listing was closed after the sale.",
        failedUpload: "Could not upload the photos. Check their type and size, then try again.",
        failedSave: "Could not save the listing. Check the details and try again.",
        loading: "Saving the listing and photos…",
        sellerNameUnavailable: "Matjark seller"
    },
    productGallery: {
        imageUnavailable: "Image could not be loaded",
        openViewer: "Open image viewer",
        viewImage: "View image",
        closeViewer: "Close image viewer",
        imageViewer: "Product image viewer",
        zoomIn: "Zoom in",
        zoomOut: "Zoom out",
        resetZoom: "Reset zoom",
        previousImage: "Previous image",
        nextImage: "Next image",
        zoomLevel: "Zoom level {percent} percent"
    },
    productSuggestions: {
        sameStore: "More from this store",
        sameCategory: "Suggested in this category",
        loading: "Loading suggested products",
        loadFailed: "Suggested products could not load. You can keep viewing this product.",
        partialLoadFailed: "Some suggested products could not load."
    },
    errors: {
        permission: "You are not allowed to perform this action.",
        invalidInput: "Check the entered information and try again.",
        operationFailed: "The operation could not be completed. Try again.",
        notFound: "The requested information was not found.",
        unsupportedCurrency: "This currency is not currently available for financial transactions."
    }
};
const __TURBOPACK__default__export__ = en;
if (typeof globalThis.$RefreshHelpers$ === 'object' && globalThis.$RefreshHelpers !== null) {
    __turbopack_context__.k.registerExports(__turbopack_context__.m, globalThis.$RefreshHelpers$);
}
}),"[project]/src/lib/localization.ts [app-client] (ecmascript)",((__turbopack_context__) => {


__turbopack_context__.s([
    "displayText",
    ()=>displayText,
    "paymentMethodLabel",
    ()=>paymentMethodLabel,
    "paymentStatusLabel",
    ()=>paymentStatusLabel,
    "roleLabel",
    ()=>roleLabel,
    "statusLabel",
    ()=>statusLabel
]);
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$i18n$2f$index$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$locals$3e$__ = __turbopack_context__.i("[project]/src/i18n/index.ts [app-client] (ecmascript) <locals>");
;
const statusLabels = {
    accepted: "مقبول",
    active: "نشط",
    approved: "معتمد",
    archived: "مؤرشف",
    draft: "مسودة",
    cancelled: "ملغي",
    canceled: "ملغي",
    completed: "مكتمل",
    delivered: "تم التسليم",
    failed: "فشل",
    inactive: "غير نشط",
    needs_changes: "مطلوب استكمال",
    open: "مفتوح",
    out_for_delivery: "خرج للتوصيل",
    paid: "مدفوع",
    partially_refunded: "مسترد جزئياً",
    pending: "قيد الانتظار",
    preparing: "قيد التجهيز",
    processing: "قيد التنفيذ",
    ready: "جاهز",
    refunded: "مسترد",
    rejected: "مرفوض",
    shipped: "تم الشحن",
    under_review: "قيد المراجعة",
    unpaid: "غير مدفوع"
};
const paymentMethodLabels = {
    apple_pay: "أبل باي",
    bank_transfer: "تحويل بنكي",
    cash: "نقداً",
    cash_on_delivery: "الدفع عند الاستلام",
    card: "بطاقة بنكية",
    cod: "الدفع عند الاستلام",
    google_pay: "جوجل باي",
    instapay: "إنستاباي",
    myfatoorah: "بوابة ماي فاتورة",
    online: "دفع إلكتروني",
    stripe: "بوابة سترايب",
    vodafone_cash: "محفظة فودافون كاش",
    other: "طريقة دفع أخرى"
};
const roleLabels = {
    admin: "مدير",
    customer: "عميل",
    driver: "سائق",
    guest: "ضيف",
    merchant: "تاجر",
    vendor: "تاجر",
    super_admin: "مالك التطبيق"
};
const financeEntryLabels = {
    order_accrual: "استحقاق طلب",
    commission: "عمولة",
    adjustment: "تعديل",
    reversal: "عكس قيد",
    payout: "تسوية مدفوعة"
};
const escapedUnicode = /\\u[0-9a-f]{4}/gi;
const arabic = /[\u0600-\u06ff]/;
function displayText(value) {
    if (!value) return "";
    const escapes = value.match(escapedUnicode);
    if (!escapes || escapes.length < 2) return value;
    const decoded = value.replace(escapedUnicode, (escape)=>String.fromCharCode(Number.parseInt(escape.slice(2), 16)));
    return arabic.test(decoded) ? decoded : value;
}
function statusLabel(value, locale) {
    const normalized = value.trim().toLowerCase();
    const orderStatuses = {
        pending: "orderStatus.pending",
        accepted: "orderStatus.accepted",
        preparing: "orderStatus.preparing",
        ready: "orderStatus.ready",
        shipped: "orderStatus.shipped",
        out_for_delivery: "orderStatus.out_for_delivery",
        delivery_failed: "orderStatus.delivery_failed",
        delivered: "orderStatus.delivered",
        completed: "orderStatus.completed",
        rejected: "orderStatus.rejected",
        cancelled: "orderStatus.cancelled",
        canceled: "orderStatus.canceled",
        refunded: "paymentStatus.refunded",
        partially_refunded: "paymentStatus.partially_refunded"
    };
    const commonStatuses = {
        active: "status.active",
        inactive: "status.inactive",
        approved: "status.approved",
        archived: "status.archived",
        draft: "status.draft",
        open: "status.open",
        processing: "status.processing",
        under_review: "status.under_review",
        needs_changes: "status.needs_changes",
        new: "status.new",
        resolved: "status.resolved",
        closed: "status.closed",
        waiting_customer: "status.waiting_customer",
        in_progress: "status.in_progress",
        preview: "status.preview",
        posted: "status.posted",
        suspended: "status.suspended",
        paid: "paymentStatus.paid",
        unpaid: "paymentStatus.unpaid",
        failed: "paymentStatus.failed",
        rejected: "paymentStatus.rejected"
    };
    const key = orderStatuses[normalized] ?? commonStatuses[normalized];
    return key ? (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$i18n$2f$index$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$locals$3e$__["t"])(key, {
        locale
    }) : statusLabels[normalized] ?? financeEntryLabels[normalized] ?? (/[\u0600-\u06ff]/.test(value) ? displayText(value) : (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$i18n$2f$index$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$locals$3e$__["t"])("status.unknown", {
        locale
    }));
}
function paymentStatusLabel(value, locale) {
    const normalized = value.trim().toLowerCase();
    const keys = {
        pending: "paymentStatus.pending",
        unpaid: "paymentStatus.unpaid",
        paid: "paymentStatus.paid",
        failed: "paymentStatus.failed",
        rejected: "paymentStatus.rejected",
        refunded: "paymentStatus.refunded",
        partially_refunded: "paymentStatus.partially_refunded"
    };
    const key = keys[normalized];
    return key ? (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$i18n$2f$index$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$locals$3e$__["t"])(key, {
        locale
    }) : (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$i18n$2f$index$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$locals$3e$__["t"])("paymentStatus.unknown", {
        locale
    });
}
function paymentMethodLabel(value, locale) {
    const normalized = value.trim().toLowerCase();
    const keys = {
        apple_pay: "paymentMethod.apple_pay",
        bank_transfer: "paymentMethod.bank_transfer",
        cash: "paymentMethod.cash",
        cash_on_delivery: "paymentMethod.cash_on_delivery",
        card: "paymentMethod.card",
        cod: "paymentMethod.cod",
        google_pay: "paymentMethod.google_pay",
        instapay: "paymentMethod.instapay",
        myfatoorah: "paymentMethod.myfatoorah",
        online: "paymentMethod.online",
        stripe: "paymentMethod.stripe",
        vodafone_cash: "paymentMethod.vodafone_cash",
        other: "paymentMethod.other"
    };
    const key = keys[normalized];
    return key ? (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$i18n$2f$index$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$locals$3e$__["t"])(key, {
        locale
    }) : paymentMethodLabels[normalized] ?? (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$i18n$2f$index$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$locals$3e$__["t"])("paymentMethod.other", {
        locale
    });
}
function roleLabel(value, locale) {
    const normalized = value.trim().toLowerCase();
    const keys = {
        admin: "role.admin",
        customer: "role.customer",
        driver: "role.driver",
        guest: "role.guest",
        merchant: "role.merchant",
        vendor: "role.vendor",
        super_admin: "role.super_admin"
    };
    const key = keys[normalized];
    return key ? (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$i18n$2f$index$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$locals$3e$__["t"])(key, {
        locale
    }) : roleLabels[normalized] ?? (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$i18n$2f$index$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$locals$3e$__["t"])("role.unknown", {
        locale
    });
}
if (typeof globalThis.$RefreshHelpers$ === 'object' && globalThis.$RefreshHelpers !== null) {
    __turbopack_context__.k.registerExports(__turbopack_context__.m, globalThis.$RefreshHelpers$);
}
}),"[project]/src/lib/marketplace.ts [app-client] (ecmascript)",((__turbopack_context__) => {


__turbopack_context__.s([
    "formatPrice",
    ()=>formatPrice,
    "localized",
    ()=>localized,
    "productImage",
    ()=>productImage,
    "safeRemoteImage",
    ()=>safeRemoteImage,
    "vendorName",
    ()=>vendorName
]);
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$localization$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/src/lib/localization.ts [app-client] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$i18n$2f$index$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$locals$3e$__ = __turbopack_context__.i("[project]/src/i18n/index.ts [app-client] (ecmascript) <locals>");
;
;
function localized(value, locale = "ar") {
    if (typeof value === "string") return (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$localization$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__["displayText"])(value);
    return (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$localization$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__["displayText"])(value?.[locale] ?? value?.en ?? Object.values(value ?? {})[0] ?? "");
}
function productImage(images) {
    if (!Array.isArray(images)) return null;
    const first = images.find((item)=>typeof item === "string" && item.length > 0);
    return typeof first === "string" ? safeRemoteImage(first) : null;
}
function safeRemoteImage(value) {
    if (!value) return null;
    try {
        const url = new URL(value);
        if (url.protocol === "https:" && url.hostname.endsWith(".supabase.co")) return value;
        if (("TURBOPACK compile-time value", "development") !== "production" && [
            "127.0.0.1",
            "localhost",
            "[::1]"
        ].includes(url.hostname) && [
            "http:",
            "https:"
        ].includes(url.protocol)) return value;
        return null;
    } catch  {
        return null;
    }
}
function vendorName(vendor) {
    const name = Array.isArray(vendor) ? vendor[0]?.business_name : vendor?.business_name;
    return (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$localization$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__["displayText"])(name);
}
function formatPrice(price, currency = "EGP", locale = "ar") {
    return (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$i18n$2f$index$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$locals$3e$__["formatCurrency"])(price, currency, {
        locale
    });
}
if (typeof globalThis.$RefreshHelpers$ === 'object' && globalThis.$RefreshHelpers !== null) {
    __turbopack_context__.k.registerExports(__turbopack_context__.m, globalThis.$RefreshHelpers$);
}
}),"[project]/src/lib/supabase/browser.ts [app-client] (ecmascript)",((__turbopack_context__) => {


__turbopack_context__.s([
    "createClient",
    ()=>createClient
]);
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f40$supabase$2f$ssr$2f$dist$2f$module$2f$createBrowserClient$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/@supabase/ssr/dist/module/createBrowserClient.js [app-client] (ecmascript)");
;
function createClient() {
    const url = ("TURBOPACK compile-time value", "http://localhost:55321");
    const key = ("TURBOPACK compile-time value", "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0") || ("TURBOPACK compile-time value", "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0");
    if ("TURBOPACK compile-time falsy", 0) //TURBOPACK unreachable
    ;
    return (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f40$supabase$2f$ssr$2f$dist$2f$module$2f$createBrowserClient$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["createBrowserClient"])(url, key);
}
if (typeof globalThis.$RefreshHelpers$ === 'object' && globalThis.$RefreshHelpers !== null) {
    __turbopack_context__.k.registerExports(__turbopack_context__.m, globalThis.$RefreshHelpers$);
}
}),"[project]/src/lib/supabase/realtime.ts [app-client] (ecmascript)",((__turbopack_context__) => {


__turbopack_context__.s([
    "buildRealtimeChannelKey",
    ()=>buildRealtimeChannelKey,
    "subscribeToRealtimeTable",
    ()=>subscribeToRealtimeTable
]);
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$build$2f$polyfills$2f$process$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = /*#__PURE__*/ __turbopack_context__.i("[project]/node_modules/next/dist/build/polyfills/process.js [app-client] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$supabase$2f$browser$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/src/lib/supabase/browser.ts [app-client] (ecmascript)");
;
const channels = new Map();
function buildRealtimeChannelKey({ projectScope, identity, table, event, filter }) {
    return [
        projectScope,
        identity,
        table,
        event,
        filter
    ].join("|");
}
function getProjectScope() {
    return ("TURBOPACK compile-time value", "http://localhost:55321") || __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$build$2f$polyfills$2f$process$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["default"].env.SUPABASE_URL || "unknown-project";
}
function subscribeToRealtimeTable({ table, filter, event = "*", callback, onStatus, identity }) {
    const key = buildRealtimeChannelKey({
        projectScope: getProjectScope(),
        identity,
        table,
        event,
        filter
    });
    let managed = channels.get(key);
    if (!managed) {
        const db = (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$supabase$2f$browser$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__["createClient"])();
        const channel = db.channel(`matjark:${key}`);
        const callbacks = new Set();
        const statusCallbacks = new Set();
        managed = {
            channel,
            callbacks,
            statusCallbacks,
            refCount: 0
        };
        channels.set(key, managed);
        channel.on("postgres_changes", {
            event,
            schema: "public",
            table,
            filter
        }, (payload)=>{
            managed?.callbacks.forEach((subscriber)=>subscriber(payload));
        });
        channel.subscribe((status)=>{
            managed?.statusCallbacks.forEach((subscriber)=>subscriber(status));
        });
    }
    managed.refCount += 1;
    managed.callbacks.add(callback);
    if (onStatus) managed.statusCallbacks.add(onStatus);
    let active = true;
    return ()=>{
        if (!active) return;
        active = false;
        managed?.callbacks.delete(callback);
        if (onStatus) managed?.statusCallbacks.delete(onStatus);
        if (!managed) return;
        managed.refCount -= 1;
        if (managed.refCount <= 0) {
            channels.delete(key);
            void managed.channel.unsubscribe();
        }
    };
}
if (typeof globalThis.$RefreshHelpers$ === 'object' && globalThis.$RefreshHelpers !== null) {
    __turbopack_context__.k.registerExports(__turbopack_context__.m, globalThis.$RefreshHelpers$);
}
})]);})()

//# sourceMappingURL=src_1vu_yznj3uj0p._.js.map