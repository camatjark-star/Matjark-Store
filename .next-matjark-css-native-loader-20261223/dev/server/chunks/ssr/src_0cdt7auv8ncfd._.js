module.exports=[(()=>{"use strict";return["[project]/src/app/layout.tsx [app-rsc] (ecmascript)",((__turbopack_context__) => {


__turbopack_context__.s([
    "default",
    ()=>RootLayout,
    "generateMetadata",
    ()=>generateMetadata,
    "viewport",
    ()=>viewport
]);
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/dist/server/route-modules/app-page/vendored/rsc/react-jsx-dev-runtime.js [app-rsc] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$script$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/script.js [app-rsc] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f40$vercel$2f$speed$2d$insights$2f$dist$2f$next$2f$index$2e$mjs__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/@vercel/speed-insights/dist/next/index.mjs [app-rsc] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$components$2f$storefront$2f$storefront$2d$shell$2e$tsx__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/src/components/storefront/storefront-shell.tsx [app-rsc] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$seo$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__$3c$locals$3e$__ = __turbopack_context__.i("[project]/src/lib/seo.ts [app-rsc] (ecmascript) <locals>");
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$site$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/src/lib/site.ts [app-rsc] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$i18n$2f$index$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__$3c$locals$3e$__ = __turbopack_context__.i("[project]/src/i18n/index.ts [app-rsc] (ecmascript) <locals>");
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$i18n$2f$config$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/src/i18n/config.ts [app-rsc] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$theme$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/src/lib/theme.ts [app-rsc] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$components$2f$navigation$2d$scroll$2d$manager$2e$tsx__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/src/components/navigation-scroll-manager.tsx [app-rsc] (ecmascript)");
;
;
;
;
;
;
;
;
;
const googleTagManagerId = "GTM-NBQTG8ZQ";
async function generateMetadata() {
    const platform = await (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$seo$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__$3c$locals$3e$__["getPublicPlatformSettings"])();
    const seo = platform.seo;
    let image = "/images/branding/social-preview.png";
    if (seo.og_image.startsWith("/") && !seo.og_image.startsWith("//")) image = seo.og_image;
    else {
        try {
            const parsed = new URL(seo.og_image);
            if (parsed.protocol === "https:" && !parsed.username && !parsed.password) image = parsed.href;
        } catch  {}
    }
    return {
        title: {
            default: seo.title,
            template: `%s | ${seo.title.split("|")[0].trim() || "متجرك"}`
        },
        description: seo.description,
        keywords: seo.keywords.split(/[،,]/).map((word)=>word.trim()).filter(Boolean),
        metadataBase: new URL(__TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$site$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["SITE_ORIGIN"]),
        verification: process.env.GOOGLE_SITE_VERIFICATION ? {
            google: process.env.GOOGLE_SITE_VERIFICATION
        } : undefined,
        robots: {
            index: seo.indexing,
            follow: seo.indexing
        },
        openGraph: {
            siteName: seo.title,
            locale: "ar_EG",
            type: "website",
            title: seo.title,
            description: seo.description,
            images: [
                {
                    url: image,
                    width: 1200,
                    height: 630,
                    alt: seo.title
                }
            ]
        },
        twitter: {
            card: "summary_large_image",
            title: seo.title,
            description: seo.description,
            images: [
                image
            ]
        },
        manifest: "/manifest.webmanifest",
        icons: {
            icon: [
                {
                    url: platform.icon_url.startsWith("/") || platform.icon_url.startsWith("https://") ? platform.icon_url : "/icons/icon-32x32.png"
                },
                {
                    url: "/icons/icon-32x32.png",
                    sizes: "32x32",
                    type: "image/png"
                }
            ],
            apple: [
                {
                    url: "/apple-touch-icon.png",
                    sizes: "180x180",
                    type: "image/png"
                }
            ]
        }
    };
}
const viewport = {
    themeColor: "#ffffff",
    width: "device-width",
    initialScale: 1
};
async function RootLayout({ children }) {
    const locale = __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$i18n$2f$config$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["DEFAULT_LOCALE"];
    const theme = await (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$theme$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["getThemePreference"])();
    const platform = await (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$seo$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__$3c$locals$3e$__["getPublicPlatformSettings"])();
    const siteUrl = __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$site$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["SITE_ORIGIN"];
    const structuredData = siteUrl ? {
        "@context": "https://schema.org",
        "@graph": [
            {
                "@type": "Organization",
                "@id": `${siteUrl}/#organization`,
                name: platform.app_name,
                description: platform.description,
                url: siteUrl,
                logo: `${siteUrl}${platform.logo_url.startsWith("/") ? platform.logo_url : "/brand/logo-full.png"}`
            },
            {
                "@type": "WebSite",
                "@id": `${siteUrl}/#website`,
                name: platform.app_name,
                description: platform.description,
                url: siteUrl,
                inLanguage: "ar-EG",
                potentialAction: {
                    "@type": "SearchAction",
                    target: `${siteUrl}/search?q={search_term_string}`,
                    "query-input": "required name=search_term_string"
                }
            }
        ]
    } : null;
    return /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["jsxDEV"])("html", {
        lang: locale,
        dir: (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$i18n$2f$config$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["directionFor"])(locale),
        "data-theme": theme,
        "data-scroll-behavior": "auto",
        children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["jsxDEV"])("body", {
            children: [
                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$src$2f$components$2f$navigation$2d$scroll$2d$manager$2e$tsx__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["NavigationScrollManager"], {}, void 0, false, {
                    fileName: "[project]/src/app/layout.tsx",
                    lineNumber: 49,
                    columnNumber: 110
                }, this),
                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["jsxDEV"])("noscript", {
                    children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["jsxDEV"])("iframe", {
                        src: `https://www.googletagmanager.com/ns.html?id=${googleTagManagerId}`,
                        height: "0",
                        width: "0",
                        style: {
                            display: "none",
                            visibility: "hidden"
                        },
                        title: "Google Tag Manager"
                    }, void 0, false, {
                        fileName: "[project]/src/app/layout.tsx",
                        lineNumber: 49,
                        columnNumber: 147
                    }, this)
                }, void 0, false, {
                    fileName: "[project]/src/app/layout.tsx",
                    lineNumber: 49,
                    columnNumber: 137
                }, this),
                structuredData ? /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["jsxDEV"])("script", {
                    type: "application/ld+json",
                    dangerouslySetInnerHTML: {
                        __html: JSON.stringify(structuredData).replace(/</g, "\\u003c")
                    }
                }, void 0, false, {
                    fileName: "[project]/src/app/layout.tsx",
                    lineNumber: 49,
                    columnNumber: 358
                }, this) : null,
                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$src$2f$components$2f$storefront$2f$storefront$2d$shell$2e$tsx__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["StorefrontShell"], {
                    theme: theme,
                    children: children
                }, void 0, false, {
                    fileName: "[project]/src/app/layout.tsx",
                    lineNumber: 49,
                    columnNumber: 497
                }, this),
                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$script$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["default"], {
                    id: "google-tag-manager",
                    strategy: "afterInteractive",
                    children: `(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','${googleTagManagerId}');`
                }, void 0, false, {
                    fileName: "[project]/src/app/layout.tsx",
                    lineNumber: 49,
                    columnNumber: 556
                }, this),
                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f40$vercel$2f$speed$2d$insights$2f$dist$2f$next$2f$index$2e$mjs__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["SpeedInsights"], {}, void 0, false, {
                    fileName: "[project]/src/app/layout.tsx",
                    lineNumber: 49,
                    columnNumber: 976
                }, this)
            ]
        }, void 0, true, {
            fileName: "[project]/src/app/layout.tsx",
            lineNumber: 49,
            columnNumber: 104
        }, this)
    }, void 0, false, {
        fileName: "[project]/src/app/layout.tsx",
        lineNumber: 49,
        columnNumber: 10
    }, this);
}
}),"[project]/src/components/brand/logo.tsx [app-rsc] (ecmascript)",((__turbopack_context__) => {


__turbopack_context__.s([
    "BrandLogo",
    ()=>BrandLogo
]);
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/dist/server/route-modules/app-page/vendored/rsc/react-jsx-dev-runtime.js [app-rsc] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$client$2f$image$2d$component$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__$3c$export__Image__as__default$3e$__ = __turbopack_context__.i("[project]/node_modules/next/dist/client/image-component.js [app-rsc] (ecmascript) <export Image as default>");
;
;
function BrandLogo({ compact = false, src, alt = "متجرك Matjark" }) {
    const localOrHttps = src?.startsWith("/") || src?.startsWith("https://");
    const logoSrc = localOrHttps && src ? src : "/brand/logo-full.png";
    return /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$client$2f$image$2d$component$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__$3c$export__Image__as__default$3e$__["default"], {
        src: logoSrc,
        alt: alt,
        width: compact ? 150 : 200,
        height: compact ? 60 : 80,
        loading: "eager",
        className: compact ? "h-12 w-auto object-contain" : "h-16 w-auto object-contain"
    }, void 0, false, {
        fileName: "[project]/src/components/brand/logo.tsx",
        lineNumber: 5,
        columnNumber: 10
    }, this);
}
}),"[project]/src/components/navigation-scroll-manager.tsx [app-rsc] (client reference proxy)",((__turbopack_context__) => {


__turbopack_context__.s([
    "NavigationScrollManager",
    ()=>NavigationScrollManager
]);
// This file is generated by next-core EcmascriptClientReferenceModule.
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$server$2d$dom$2d$turbopack$2d$server$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/dist/server/route-modules/app-page/vendored/rsc/react-server-dom-turbopack-server.js [app-rsc] (ecmascript)");
;
const NavigationScrollManager = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$server$2d$dom$2d$turbopack$2d$server$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["registerClientReference"])(function() {
    throw new Error("Attempted to call NavigationScrollManager() from the server but NavigationScrollManager is on the client. It's not possible to invoke a client function from the server, it can only be rendered as a Component or passed to props of a Client Component.");
}, "[project]/src/components/navigation-scroll-manager.tsx", "NavigationScrollManager");
}),"[project]/src/components/navigation-scroll-manager.tsx [app-rsc] (ecmascript)",((__turbopack_context__) => {


var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$components$2f$navigation$2d$scroll$2d$manager$2e$tsx__$5b$app$2d$rsc$5d$__$28$client__reference__proxy$29$__ = __turbopack_context__.i("[project]/src/components/navigation-scroll-manager.tsx [app-rsc] (client reference proxy)");
;
__turbopack_context__.n(__TURBOPACK__imported__module__$5b$project$5d2f$src$2f$components$2f$navigation$2d$scroll$2d$manager$2e$tsx__$5b$app$2d$rsc$5d$__$28$client__reference__proxy$29$__);
}),"[project]/src/components/storefront/social-links.tsx [app-rsc] (ecmascript)",((__turbopack_context__) => {


__turbopack_context__.s([
    "SocialLinks",
    ()=>SocialLinks
]);
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/dist/server/route-modules/app-page/vendored/rsc/react-jsx-dev-runtime.js [app-rsc] (ecmascript)");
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
    return /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["jsxDEV"])("nav", {
        "aria-label": "روابط التواصل الاجتماعي",
        className: variant === "cards" ? "grid gap-2 sm:grid-cols-3" : "flex items-center gap-2",
        children: links.map(({ name, href })=>/*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["jsxDEV"])("a", {
                href: href,
                target: "_blank",
                rel: "noopener noreferrer",
                "aria-label": name,
                title: name,
                className: variant === "cards" ? "inline-flex min-h-12 items-center gap-3 rounded-xl border border-[var(--line)] bg-[var(--surface)] px-4 py-3 text-sm font-bold transition hover:border-[var(--brand-orange)] hover:text-[var(--brand-orange)]" : "inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--line)] bg-[var(--surface-raised)] text-[var(--ink)] transition hover:border-[var(--brand-orange)] hover:text-[var(--brand-orange)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-orange)]",
                children: [
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["jsxDEV"])(SocialIcon, {
                        platform: name
                    }, void 0, false, {
                        fileName: "[project]/src/components/storefront/social-links.tsx",
                        lineNumber: 29,
                        columnNumber: 11
                    }, this),
                    variant === "cards" ? /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                        children: name
                    }, void 0, false, {
                        fileName: "[project]/src/components/storefront/social-links.tsx",
                        lineNumber: 30,
                        columnNumber: 34
                    }, this) : /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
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
function SocialIcon({ platform }) {
    if (platform === "Facebook") {
        return /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["jsxDEV"])("svg", {
            "aria-hidden": "true",
            viewBox: "0 0 24 24",
            className: "h-5 w-5",
            fill: "currentColor",
            children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["jsxDEV"])("path", {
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
        return /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["jsxDEV"])("svg", {
            "aria-hidden": "true",
            viewBox: "0 0 24 24",
            className: "h-5 w-5",
            fill: "none",
            stroke: "currentColor",
            strokeWidth: "1.8",
            children: [
                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["jsxDEV"])("rect", {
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
                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["jsxDEV"])("circle", {
                    cx: "12",
                    cy: "12",
                    r: "4"
                }, void 0, false, {
                    fileName: "[project]/src/components/storefront/social-links.tsx",
                    lineNumber: 42,
                    columnNumber: 177
                }, this),
                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["jsxDEV"])("circle", {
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
    return /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["jsxDEV"])("svg", {
        "aria-hidden": "true",
        viewBox: "0 0 24 24",
        className: "h-5 w-5",
        fill: "currentColor",
        children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["jsxDEV"])("path", {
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
}),"[project]/src/components/storefront/storefront-frame.tsx [app-rsc] (client reference proxy)",((__turbopack_context__) => {


__turbopack_context__.s([
    "StorefrontFrame",
    ()=>StorefrontFrame
]);
// This file is generated by next-core EcmascriptClientReferenceModule.
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$server$2d$dom$2d$turbopack$2d$server$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/dist/server/route-modules/app-page/vendored/rsc/react-server-dom-turbopack-server.js [app-rsc] (ecmascript)");
;
const StorefrontFrame = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$server$2d$dom$2d$turbopack$2d$server$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["registerClientReference"])(function() {
    throw new Error("Attempted to call StorefrontFrame() from the server but StorefrontFrame is on the client. It's not possible to invoke a client function from the server, it can only be rendered as a Component or passed to props of a Client Component.");
}, "[project]/src/components/storefront/storefront-frame.tsx", "StorefrontFrame");
}),"[project]/src/components/storefront/storefront-frame.tsx [app-rsc] (ecmascript)",((__turbopack_context__) => {


var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$components$2f$storefront$2f$storefront$2d$frame$2e$tsx__$5b$app$2d$rsc$5d$__$28$client__reference__proxy$29$__ = __turbopack_context__.i("[project]/src/components/storefront/storefront-frame.tsx [app-rsc] (client reference proxy)");
;
__turbopack_context__.n(__TURBOPACK__imported__module__$5b$project$5d2f$src$2f$components$2f$storefront$2f$storefront$2d$frame$2e$tsx__$5b$app$2d$rsc$5d$__$28$client__reference__proxy$29$__);
}),"[project]/src/components/storefront/storefront-navigation.tsx [app-rsc] (client reference proxy)",((__turbopack_context__) => {


__turbopack_context__.s([
    "StorefrontDesktopAccountLinks",
    ()=>StorefrontDesktopAccountLinks,
    "StorefrontNavigation",
    ()=>StorefrontNavigation
]);
// This file is generated by next-core EcmascriptClientReferenceModule.
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$server$2d$dom$2d$turbopack$2d$server$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/dist/server/route-modules/app-page/vendored/rsc/react-server-dom-turbopack-server.js [app-rsc] (ecmascript)");
;
const StorefrontDesktopAccountLinks = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$server$2d$dom$2d$turbopack$2d$server$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["registerClientReference"])(function() {
    throw new Error("Attempted to call StorefrontDesktopAccountLinks() from the server but StorefrontDesktopAccountLinks is on the client. It's not possible to invoke a client function from the server, it can only be rendered as a Component or passed to props of a Client Component.");
}, "[project]/src/components/storefront/storefront-navigation.tsx", "StorefrontDesktopAccountLinks");
const StorefrontNavigation = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$server$2d$dom$2d$turbopack$2d$server$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["registerClientReference"])(function() {
    throw new Error("Attempted to call StorefrontNavigation() from the server but StorefrontNavigation is on the client. It's not possible to invoke a client function from the server, it can only be rendered as a Component or passed to props of a Client Component.");
}, "[project]/src/components/storefront/storefront-navigation.tsx", "StorefrontNavigation");
}),"[project]/src/components/storefront/storefront-navigation.tsx [app-rsc] (ecmascript)",((__turbopack_context__) => {


var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$components$2f$storefront$2f$storefront$2d$navigation$2e$tsx__$5b$app$2d$rsc$5d$__$28$client__reference__proxy$29$__ = __turbopack_context__.i("[project]/src/components/storefront/storefront-navigation.tsx [app-rsc] (client reference proxy)");
;
__turbopack_context__.n(__TURBOPACK__imported__module__$5b$project$5d2f$src$2f$components$2f$storefront$2f$storefront$2d$navigation$2e$tsx__$5b$app$2d$rsc$5d$__$28$client__reference__proxy$29$__);
}),"[project]/src/components/storefront/storefront-partner-footer.tsx [app-rsc] (client reference proxy)",((__turbopack_context__) => {


__turbopack_context__.s([
    "StorefrontPartnerFooter",
    ()=>StorefrontPartnerFooter
]);
// This file is generated by next-core EcmascriptClientReferenceModule.
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$server$2d$dom$2d$turbopack$2d$server$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/dist/server/route-modules/app-page/vendored/rsc/react-server-dom-turbopack-server.js [app-rsc] (ecmascript)");
;
const StorefrontPartnerFooter = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$server$2d$dom$2d$turbopack$2d$server$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["registerClientReference"])(function() {
    throw new Error("Attempted to call StorefrontPartnerFooter() from the server but StorefrontPartnerFooter is on the client. It's not possible to invoke a client function from the server, it can only be rendered as a Component or passed to props of a Client Component.");
}, "[project]/src/components/storefront/storefront-partner-footer.tsx", "StorefrontPartnerFooter");
}),"[project]/src/components/storefront/storefront-partner-footer.tsx [app-rsc] (ecmascript)",((__turbopack_context__) => {


var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$components$2f$storefront$2f$storefront$2d$partner$2d$footer$2e$tsx__$5b$app$2d$rsc$5d$__$28$client__reference__proxy$29$__ = __turbopack_context__.i("[project]/src/components/storefront/storefront-partner-footer.tsx [app-rsc] (client reference proxy)");
;
__turbopack_context__.n(__TURBOPACK__imported__module__$5b$project$5d2f$src$2f$components$2f$storefront$2f$storefront$2d$partner$2d$footer$2e$tsx__$5b$app$2d$rsc$5d$__$28$client__reference__proxy$29$__);
}),"[project]/src/components/storefront/storefront-session.tsx [app-rsc] (client reference proxy)",((__turbopack_context__) => {


__turbopack_context__.s([
    "StorefrontSessionProvider",
    ()=>StorefrontSessionProvider,
    "useStorefrontSession",
    ()=>useStorefrontSession
]);
// This file is generated by next-core EcmascriptClientReferenceModule.
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$server$2d$dom$2d$turbopack$2d$server$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/dist/server/route-modules/app-page/vendored/rsc/react-server-dom-turbopack-server.js [app-rsc] (ecmascript)");
;
const StorefrontSessionProvider = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$server$2d$dom$2d$turbopack$2d$server$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["registerClientReference"])(function() {
    throw new Error("Attempted to call StorefrontSessionProvider() from the server but StorefrontSessionProvider is on the client. It's not possible to invoke a client function from the server, it can only be rendered as a Component or passed to props of a Client Component.");
}, "[project]/src/components/storefront/storefront-session.tsx", "StorefrontSessionProvider");
const useStorefrontSession = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$server$2d$dom$2d$turbopack$2d$server$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["registerClientReference"])(function() {
    throw new Error("Attempted to call useStorefrontSession() from the server but useStorefrontSession is on the client. It's not possible to invoke a client function from the server, it can only be rendered as a Component or passed to props of a Client Component.");
}, "[project]/src/components/storefront/storefront-session.tsx", "useStorefrontSession");
}),"[project]/src/components/storefront/storefront-session.tsx [app-rsc] (ecmascript)",((__turbopack_context__) => {


var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$components$2f$storefront$2f$storefront$2d$session$2e$tsx__$5b$app$2d$rsc$5d$__$28$client__reference__proxy$29$__ = __turbopack_context__.i("[project]/src/components/storefront/storefront-session.tsx [app-rsc] (client reference proxy)");
;
__turbopack_context__.n(__TURBOPACK__imported__module__$5b$project$5d2f$src$2f$components$2f$storefront$2f$storefront$2d$session$2e$tsx__$5b$app$2d$rsc$5d$__$28$client__reference__proxy$29$__);
}),"[project]/src/components/storefront/storefront-shell.tsx [app-rsc] (ecmascript)",((__turbopack_context__) => {


__turbopack_context__.s([
    "StorefrontShell",
    ()=>StorefrontShell
]);
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/dist/server/route-modules/app-page/vendored/rsc/react-jsx-dev-runtime.js [app-rsc] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$client$2f$app$2d$dir$2f$link$2e$react$2d$server$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/dist/client/app-dir/link.react-server.js [app-rsc] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$components$2f$storefront$2f$storefront$2d$navigation$2e$tsx__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/src/components/storefront/storefront-navigation.tsx [app-rsc] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$components$2f$brand$2f$logo$2e$tsx__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/src/components/brand/logo.tsx [app-rsc] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$components$2f$storefront$2f$storefront$2d$frame$2e$tsx__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/src/components/storefront/storefront-frame.tsx [app-rsc] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$i18n$2f$index$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__$3c$locals$3e$__ = __turbopack_context__.i("[project]/src/i18n/index.ts [app-rsc] (ecmascript) <locals>");
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$components$2f$theme$2f$appearance$2d$control$2e$tsx__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/src/components/theme/appearance-control.tsx [app-rsc] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$components$2f$storefront$2f$social$2d$links$2e$tsx__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/src/components/storefront/social-links.tsx [app-rsc] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$seo$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__$3c$locals$3e$__ = __turbopack_context__.i("[project]/src/lib/seo.ts [app-rsc] (ecmascript) <locals>");
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$components$2f$storefront$2f$storefront$2d$session$2e$tsx__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/src/components/storefront/storefront-session.tsx [app-rsc] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$components$2f$storefront$2f$storefront$2d$partner$2d$footer$2e$tsx__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/src/components/storefront/storefront-partner-footer.tsx [app-rsc] (ecmascript)");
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
async function StorefrontShell({ children, theme }) {
    const platform = await (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$seo$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__$3c$locals$3e$__["getPublicPlatformSettings"])();
    const header = /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["jsxDEV"])("header", {
        className: "sticky top-0 z-40 border-b border-[var(--line)] bg-[var(--surface-raised)] shadow-sm",
        children: [
            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                className: "mx-auto flex h-16 max-w-7xl items-center gap-2 px-3 sm:gap-3 sm:px-4 md:h-[4.75rem] lg:gap-4 lg:px-6 xl:gap-5 xl:px-8",
                children: [
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$src$2f$components$2f$storefront$2f$storefront$2d$navigation$2e$tsx__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["StorefrontNavigation"], {
                        initialTheme: theme,
                        socialLinks: platform.contact
                    }, void 0, false, {
                        fileName: "[project]/src/components/storefront/storefront-shell.tsx",
                        lineNumber: 17,
                        columnNumber: 9
                    }, this),
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$client$2f$app$2d$dir$2f$link$2e$react$2d$server$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["default"], {
                        href: "/store",
                        "aria-label": `${platform.app_name} الرئيسية`,
                        className: "shrink-0 rounded-xl transition-opacity hover:opacity-80",
                        children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$src$2f$components$2f$brand$2f$logo$2e$tsx__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["BrandLogo"], {
                            compact: true,
                            src: platform.logo_url,
                            alt: platform.app_name
                        }, void 0, false, {
                            fileName: "[project]/src/components/storefront/storefront-shell.tsx",
                            lineNumber: 18,
                            columnNumber: 142
                        }, this)
                    }, void 0, false, {
                        fileName: "[project]/src/components/storefront/storefront-shell.tsx",
                        lineNumber: 18,
                        columnNumber: 9
                    }, this),
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["jsxDEV"])("form", {
                        action: "/search",
                        role: "search",
                        className: "hidden h-11 min-w-0 flex-1 items-center gap-2 rounded-2xl border border-[var(--line)] bg-[var(--surface)] px-3 transition focus-within:border-[var(--brand-orange)] focus-within:bg-[var(--surface-raised)] md:flex",
                        children: [
                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["jsxDEV"])(SearchIcon, {}, void 0, false, {
                                fileName: "[project]/src/components/storefront/storefront-shell.tsx",
                                lineNumber: 20,
                                columnNumber: 11
                            }, this),
                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["jsxDEV"])("input", {
                                name: "q",
                                placeholder: "ابحث عن منتج أو متجر",
                                className: "min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-[var(--muted)]",
                                "aria-label": "بحث"
                            }, void 0, false, {
                                fileName: "[project]/src/components/storefront/storefront-shell.tsx",
                                lineNumber: 21,
                                columnNumber: 11
                            }, this),
                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                                className: "rounded-xl bg-[var(--brand-orange)] px-5 py-2 text-sm font-bold text-white transition hover:brightness-95",
                                children: "بحث"
                            }, void 0, false, {
                                fileName: "[project]/src/components/storefront/storefront-shell.tsx",
                                lineNumber: 22,
                                columnNumber: 11
                            }, this)
                        ]
                    }, void 0, true, {
                        fileName: "[project]/src/components/storefront/storefront-shell.tsx",
                        lineNumber: 19,
                        columnNumber: 9
                    }, this),
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["jsxDEV"])("nav", {
                        "aria-label": "روابط المتجر",
                        className: "mr-auto hidden shrink-0 items-center gap-0.5 text-[13px] font-bold xl:flex",
                        children: [
                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$client$2f$app$2d$dir$2f$link$2e$react$2d$server$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["default"], {
                                href: "/categories",
                                className: "rounded-xl px-3 py-2 transition hover:bg-[var(--surface)] hover:text-[var(--brand-orange)]",
                                children: "الأقسام"
                            }, void 0, false, {
                                fileName: "[project]/src/components/storefront/storefront-shell.tsx",
                                lineNumber: 25,
                                columnNumber: 11
                            }, this),
                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$client$2f$app$2d$dir$2f$link$2e$react$2d$server$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["default"], {
                                href: "/used-market",
                                className: "rounded-xl px-3 py-2 transition hover:bg-[var(--surface)] hover:text-[var(--brand-orange)]",
                                children: (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$i18n$2f$index$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__$3c$locals$3e$__["t"])("navigation.usedMarket")
                            }, void 0, false, {
                                fileName: "[project]/src/components/storefront/storefront-shell.tsx",
                                lineNumber: 26,
                                columnNumber: 11
                            }, this),
                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$client$2f$app$2d$dir$2f$link$2e$react$2d$server$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["default"], {
                                href: "/stores",
                                className: "rounded-xl px-3 py-2 transition hover:bg-[var(--surface)] hover:text-[var(--brand-orange)]",
                                children: "المتاجر"
                            }, void 0, false, {
                                fileName: "[project]/src/components/storefront/storefront-shell.tsx",
                                lineNumber: 27,
                                columnNumber: 11
                            }, this),
                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$src$2f$components$2f$storefront$2f$storefront$2d$navigation$2e$tsx__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["StorefrontDesktopAccountLinks"], {}, void 0, false, {
                                fileName: "[project]/src/components/storefront/storefront-shell.tsx",
                                lineNumber: 28,
                                columnNumber: 11
                            }, this)
                        ]
                    }, void 0, true, {
                        fileName: "[project]/src/components/storefront/storefront-shell.tsx",
                        lineNumber: 24,
                        columnNumber: 9
                    }, this),
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                        className: "hidden md:block",
                        children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$src$2f$components$2f$theme$2f$appearance$2d$control$2e$tsx__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["AppearanceControl"], {
                            initialTheme: theme,
                            compact: true
                        }, void 0, false, {
                            fileName: "[project]/src/components/storefront/storefront-shell.tsx",
                            lineNumber: 30,
                            columnNumber: 42
                        }, this)
                    }, void 0, false, {
                        fileName: "[project]/src/components/storefront/storefront-shell.tsx",
                        lineNumber: 30,
                        columnNumber: 9
                    }, this)
                ]
            }, void 0, true, {
                fileName: "[project]/src/components/storefront/storefront-shell.tsx",
                lineNumber: 16,
                columnNumber: 7
            }, this),
            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["jsxDEV"])("form", {
                action: "/search",
                role: "search",
                className: "flex items-center gap-2 border-t border-[var(--line)] bg-[var(--surface-raised)] px-3 py-2.5 sm:px-4 md:hidden",
                children: [
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                        className: "flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3 focus-within:border-[var(--brand-orange)] focus-within:bg-[var(--surface-raised)]",
                        children: [
                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["jsxDEV"])(SearchIcon, {}, void 0, false, {
                                fileName: "[project]/src/components/storefront/storefront-shell.tsx",
                                lineNumber: 34,
                                columnNumber: 11
                            }, this),
                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["jsxDEV"])("input", {
                                name: "q",
                                placeholder: "ابحث عن منتج أو متجر",
                                className: "h-10 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-[var(--muted)]",
                                "aria-label": "بحث"
                            }, void 0, false, {
                                fileName: "[project]/src/components/storefront/storefront-shell.tsx",
                                lineNumber: 35,
                                columnNumber: 11
                            }, this)
                        ]
                    }, void 0, true, {
                        fileName: "[project]/src/components/storefront/storefront-shell.tsx",
                        lineNumber: 33,
                        columnNumber: 9
                    }, this),
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                        className: "h-10 rounded-xl bg-[var(--brand-orange)] px-4 text-sm font-bold text-white transition hover:brightness-95",
                        children: "بحث"
                    }, void 0, false, {
                        fileName: "[project]/src/components/storefront/storefront-shell.tsx",
                        lineNumber: 37,
                        columnNumber: 9
                    }, this)
                ]
            }, void 0, true, {
                fileName: "[project]/src/components/storefront/storefront-shell.tsx",
                lineNumber: 32,
                columnNumber: 7
            }, this)
        ]
    }, void 0, true, {
        fileName: "[project]/src/components/storefront/storefront-shell.tsx",
        lineNumber: 15,
        columnNumber: 18
    }, this);
    const footer = /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["jsxDEV"])("footer", {
        className: "border-t border-[var(--line)] bg-[var(--surface)] px-4 pb-28 pt-10 md:pb-10",
        children: [
            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                className: "mx-auto grid max-w-7xl gap-8 sm:grid-cols-2 lg:grid-cols-4",
                children: [
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                        children: [
                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$src$2f$components$2f$brand$2f$logo$2e$tsx__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["BrandLogo"], {
                                compact: true,
                                src: platform.logo_url,
                                alt: platform.app_name
                            }, void 0, false, {
                                fileName: "[project]/src/components/storefront/storefront-shell.tsx",
                                lineNumber: 42,
                                columnNumber: 14
                            }, this),
                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["jsxDEV"])("p", {
                                className: "mt-2 max-w-xs text-sm leading-7 text-[var(--muted)]",
                                children: platform.description
                            }, void 0, false, {
                                fileName: "[project]/src/components/storefront/storefront-shell.tsx",
                                lineNumber: 42,
                                columnNumber: 83
                            }, this),
                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["jsxDEV"])("h2", {
                                className: "mt-4 text-sm font-bold",
                                children: "تابعنا"
                            }, void 0, false, {
                                fileName: "[project]/src/components/storefront/storefront-shell.tsx",
                                lineNumber: 42,
                                columnNumber: 176
                            }, this),
                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                className: "mt-2",
                                children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$src$2f$components$2f$storefront$2f$social$2d$links$2e$tsx__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["SocialLinks"], {
                                    links: platform.contact
                                }, void 0, false, {
                                    fileName: "[project]/src/components/storefront/storefront-shell.tsx",
                                    lineNumber: 42,
                                    columnNumber: 248
                                }, this)
                            }, void 0, false, {
                                fileName: "[project]/src/components/storefront/storefront-shell.tsx",
                                lineNumber: 42,
                                columnNumber: 226
                            }, this)
                        ]
                    }, void 0, true, {
                        fileName: "[project]/src/components/storefront/storefront-shell.tsx",
                        lineNumber: 42,
                        columnNumber: 9
                    }, this),
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["jsxDEV"])(FooterGroup, {
                        title: platform.app_name,
                        links: [
                            [
                                "من نحن",
                                "/about"
                            ],
                            [
                                "اتصل بنا",
                                "/contact"
                            ],
                            [
                                "الأسئلة الشائعة",
                                "/faq"
                            ],
                            [
                                "المتاجر",
                                "/stores"
                            ]
                        ]
                    }, void 0, false, {
                        fileName: "[project]/src/components/storefront/storefront-shell.tsx",
                        lineNumber: 43,
                        columnNumber: 9
                    }, this),
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["jsxDEV"])(FooterGroup, {
                        title: "المساعدة",
                        links: [
                            [
                                "سياسة الخصوصية",
                                "/privacy"
                            ],
                            [
                                "الشروط والأحكام",
                                "/terms"
                            ],
                            [
                                "حسابي",
                                "/account"
                            ],
                            [
                                "الدعم والشكاوى",
                                "/account/support"
                            ]
                        ]
                    }, void 0, false, {
                        fileName: "[project]/src/components/storefront/storefront-shell.tsx",
                        lineNumber: 44,
                        columnNumber: 9
                    }, this),
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$src$2f$components$2f$storefront$2f$storefront$2d$partner$2d$footer$2e$tsx__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["StorefrontPartnerFooter"], {
                        title: "الشركاء"
                    }, void 0, false, {
                        fileName: "[project]/src/components/storefront/storefront-shell.tsx",
                        lineNumber: 45,
                        columnNumber: 9
                    }, this)
                ]
            }, void 0, true, {
                fileName: "[project]/src/components/storefront/storefront-shell.tsx",
                lineNumber: 41,
                columnNumber: 7
            }, this),
            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["jsxDEV"])("p", {
                className: "mx-auto mt-8 max-w-7xl border-t border-[var(--line)] pt-5 text-xs text-[var(--muted)]",
                children: [
                    "© ",
                    new Date().getFullYear(),
                    " ",
                    platform.app_name
                ]
            }, void 0, true, {
                fileName: "[project]/src/components/storefront/storefront-shell.tsx",
                lineNumber: 47,
                columnNumber: 7
            }, this)
        ]
    }, void 0, true, {
        fileName: "[project]/src/components/storefront/storefront-shell.tsx",
        lineNumber: 40,
        columnNumber: 18
    }, this);
    return /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$src$2f$components$2f$storefront$2f$storefront$2d$session$2e$tsx__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["StorefrontSessionProvider"], {
        children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$src$2f$components$2f$storefront$2f$storefront$2d$frame$2e$tsx__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["StorefrontFrame"], {
            header: header,
            footer: footer,
            children: children
        }, void 0, false, {
            fileName: "[project]/src/components/storefront/storefront-shell.tsx",
            lineNumber: 49,
            columnNumber: 37
        }, this)
    }, void 0, false, {
        fileName: "[project]/src/components/storefront/storefront-shell.tsx",
        lineNumber: 49,
        columnNumber: 10
    }, this);
}
function FooterGroup({ title, links }) {
    return /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
        children: [
            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["jsxDEV"])("h2", {
                className: "font-bold",
                children: title
            }, void 0, false, {
                fileName: "[project]/src/components/storefront/storefront-shell.tsx",
                lineNumber: 53,
                columnNumber: 15
            }, this),
            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["jsxDEV"])("nav", {
                className: "mt-3 grid gap-2 text-sm text-[var(--muted)]",
                children: links.map(([label, href])=>/*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$client$2f$app$2d$dir$2f$link$2e$react$2d$server$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["default"], {
                        href: href,
                        className: "hover:text-[var(--brand-orange)]",
                        children: label
                    }, href, false, {
                        fileName: "[project]/src/components/storefront/storefront-shell.tsx",
                        lineNumber: 53,
                        columnNumber: 141
                    }, this))
            }, void 0, false, {
                fileName: "[project]/src/components/storefront/storefront-shell.tsx",
                lineNumber: 53,
                columnNumber: 53
            }, this)
        ]
    }, void 0, true, {
        fileName: "[project]/src/components/storefront/storefront-shell.tsx",
        lineNumber: 53,
        columnNumber: 10
    }, this);
}
function SearchIcon() {
    return /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["jsxDEV"])("svg", {
        "aria-hidden": "true",
        viewBox: "0 0 24 24",
        className: "h-4 w-4 shrink-0 text-[var(--muted)]",
        fill: "none",
        stroke: "currentColor",
        strokeWidth: "1.8",
        children: [
            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["jsxDEV"])("circle", {
                cx: "10.8",
                cy: "10.8",
                r: "6.8"
            }, void 0, false, {
                fileName: "[project]/src/components/storefront/storefront-shell.tsx",
                lineNumber: 56,
                columnNumber: 177
            }, this),
            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["jsxDEV"])("path", {
                d: "m16 16 4.2 4.2"
            }, void 0, false, {
                fileName: "[project]/src/components/storefront/storefront-shell.tsx",
                lineNumber: 56,
                columnNumber: 214
            }, this)
        ]
    }, void 0, true, {
        fileName: "[project]/src/components/storefront/storefront-shell.tsx",
        lineNumber: 56,
        columnNumber: 32
    }, this);
}
}),"[project]/src/components/theme/appearance-control.tsx [app-rsc] (client reference proxy)",((__turbopack_context__) => {


__turbopack_context__.s([
    "AppearanceControl",
    ()=>AppearanceControl
]);
// This file is generated by next-core EcmascriptClientReferenceModule.
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$server$2d$dom$2d$turbopack$2d$server$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/dist/server/route-modules/app-page/vendored/rsc/react-server-dom-turbopack-server.js [app-rsc] (ecmascript)");
;
const AppearanceControl = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2d$server$2d$dom$2d$turbopack$2d$server$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["registerClientReference"])(function() {
    throw new Error("Attempted to call AppearanceControl() from the server but AppearanceControl is on the client. It's not possible to invoke a client function from the server, it can only be rendered as a Component or passed to props of a Client Component.");
}, "[project]/src/components/theme/appearance-control.tsx", "AppearanceControl");
}),"[project]/src/components/theme/appearance-control.tsx [app-rsc] (ecmascript)",((__turbopack_context__) => {


var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$components$2f$theme$2f$appearance$2d$control$2e$tsx__$5b$app$2d$rsc$5d$__$28$client__reference__proxy$29$__ = __turbopack_context__.i("[project]/src/components/theme/appearance-control.tsx [app-rsc] (client reference proxy)");
;
__turbopack_context__.n(__TURBOPACK__imported__module__$5b$project$5d2f$src$2f$components$2f$theme$2f$appearance$2d$control$2e$tsx__$5b$app$2d$rsc$5d$__$28$client__reference__proxy$29$__);
}),"[project]/src/i18n/config.ts [app-rsc] (ecmascript)",((__turbopack_context__) => {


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
}),"[project]/src/i18n/index.ts [app-rsc] (ecmascript) <locals>",((__turbopack_context__) => {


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
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$i18n$2f$locales$2f$ar$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/src/i18n/locales/ar.ts [app-rsc] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$i18n$2f$locales$2f$en$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/src/i18n/locales/en.ts [app-rsc] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$i18n$2f$config$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/src/i18n/config.ts [app-rsc] (ecmascript)");
;
;
;
const catalogs = {
    ar: __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$i18n$2f$locales$2f$ar$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["default"],
    en: __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$i18n$2f$locales$2f$en$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["default"]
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
    const locale = (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$i18n$2f$config$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["resolveLocale"])(options.locale);
    const message = readMessage(catalogs[locale], key) ?? readMessage(__TURBOPACK__imported__module__$5b$project$5d2f$src$2f$i18n$2f$locales$2f$ar$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["default"], key);
    if (message !== null) return interpolate(message, options.values);
    if (("TURBOPACK compile-time value", "development") !== "production" && !missingKeys.has(key)) {
        missingKeys.add(key);
        console.warn(`[i18n] Missing translation "${key}"; using the Arabic fallback.`);
    }
    return interpolate(__TURBOPACK__imported__module__$5b$project$5d2f$src$2f$i18n$2f$locales$2f$ar$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["default"].common.unavailable, options.values);
}
function plural(key, count, options = {}) {
    const locale = (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$i18n$2f$config$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["resolveLocale"])(options.locale);
    const category = new Intl.PluralRules((0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$i18n$2f$config$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["intlLocale"])(locale)).select(count);
    const candidate = `${key}.${category}`;
    const message = readMessage(catalogs[locale], candidate) ?? readMessage(__TURBOPACK__imported__module__$5b$project$5d2f$src$2f$i18n$2f$locales$2f$ar$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["default"], candidate) ?? readMessage(catalogs[locale], `${key}.other`) ?? readMessage(__TURBOPACK__imported__module__$5b$project$5d2f$src$2f$i18n$2f$locales$2f$ar$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["default"], `${key}.other`);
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
    const locale = (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$i18n$2f$config$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["resolveLocale"])(options.locale);
    return new Intl.NumberFormat((0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$i18n$2f$config$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["intlLocale"])(locale), {
        maximumFractionDigits: options.maximumFractionDigits ?? 2
    }).format(value);
}
function formatCurrency(value, currency = "EGP", options = {}) {
    const locale = (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$i18n$2f$config$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["resolveLocale"])(options.locale);
    const code = /^[A-Z]{3}$/.test(currency) ? currency : "EGP";
    try {
        return new Intl.NumberFormat((0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$i18n$2f$config$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["intlLocale"])(locale), {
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
    const locale = (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$i18n$2f$config$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["resolveLocale"])(options.locale);
    return new Intl.DateTimeFormat((0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$i18n$2f$config$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["intlLocale"])(locale), {
        dateStyle: options.dateStyle ?? "medium",
        timeStyle: options.timeStyle
    }).format(new Date(value));
}
;
}),"[project]/src/i18n/locales/ar.ts [app-rsc] (ecmascript)",((__turbopack_context__) => {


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
}),"[project]/src/i18n/locales/en.ts [app-rsc] (ecmascript)",((__turbopack_context__) => {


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
}),"[project]/src/lib/performance-diagnostics.ts [app-rsc] (ecmascript)",((__turbopack_context__) => {


__turbopack_context__.s([
    "createSupabaseFetchTracker",
    ()=>createSupabaseFetchTracker,
    "getSupabaseFetchSnapshot",
    ()=>getSupabaseFetchSnapshot,
    "logServerPerformance",
    ()=>logServerPerformance,
    "monotonicNow",
    ()=>monotonicNow,
    "registerSupabaseFetchTracker",
    ()=>registerSupabaseFetchTracker,
    "summarizeSupabaseFetches",
    ()=>summarizeSupabaseFetches
]);
;
const emptySnapshot = ()=>({
        fetchCount: 0,
        fetchDurationMs: 0,
        byService: {
            auth: {
                count: 0,
                durationMs: 0
            },
            database: {
                count: 0,
                durationMs: 0
            },
            rpc: {
                count: 0,
                durationMs: 0
            },
            storage: {
                count: 0,
                durationMs: 0
            },
            realtime: {
                count: 0,
                durationMs: 0
            },
            other: {
                count: 0,
                durationMs: 0
            }
        },
        requests: []
    });
function requestDetails(input, init) {
    const requestUrl = input instanceof Request ? input.url : String(input);
    const method = String(init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
    try {
        const url = new URL(requestUrl);
        const pathname = url.pathname;
        let service = "other";
        let endpoint = "other";
        let requestType = "other";
        if (pathname.startsWith("/auth/v1/")) {
            service = "auth";
            if (pathname === "/auth/v1/token") {
                endpoint = pathname;
                requestType = url.searchParams.get("grant_type") === "refresh_token" ? "refresh_session" : "auth_token";
            } else if (pathname === "/auth/v1/.well-known/jwks.json") {
                endpoint = pathname;
                requestType = "signing_key_lookup";
            } else if (pathname === "/auth/v1/user") {
                endpoint = pathname;
                requestType = "get_user";
            } else {
                endpoint = pathname.replace(/\/[0-9a-f-]{36}(?=\/|$)/gi, "/:id");
                requestType = "auth_endpoint";
            }
        } else if (pathname.startsWith("/rest/v1/rpc/")) {
            service = "rpc";
            endpoint = `/rest/v1/rpc/${pathname.slice("/rest/v1/rpc/".length).split("/")[0] || "rpc"}`;
            requestType = "rpc_call";
        } else if (pathname.startsWith("/rest/v1/")) {
            service = "database";
            endpoint = `/rest/v1/${pathname.slice("/rest/v1/".length).split("/")[0] || "database"}`;
            requestType = "database_request";
        } else if (pathname.startsWith("/storage/v1/")) {
            service = "storage";
            const match = pathname.match(/^\/storage\/v1\/(?:object|sign|upload\/sign)\/([^/]+)/);
            endpoint = match ? `/storage/v1/object/{${match[1]}}` : "/storage/v1";
            requestType = "storage_request";
        } else if (pathname.startsWith("/realtime/v1/")) {
            service = "realtime";
            endpoint = "/realtime/v1";
            requestType = "realtime_request";
        }
        return {
            service,
            method,
            endpoint,
            requestType
        };
    } catch  {
        return {
            service: "other",
            method,
            endpoint: "other",
            requestType: "other"
        };
    }
}
function createSupabaseFetchTracker() {
    const snapshot = emptySnapshot();
    const fetch = async (input, init)=>{
        const details = requestDetails(input, init);
        const trace = {
            ...details,
            durationMs: 0,
            status: null,
            errorCategory: null
        };
        snapshot.requests.push(trace);
        const startedAt = performance.now();
        snapshot.fetchCount += 1;
        snapshot.byService[details.service].count += 1;
        try {
            const response = await globalThis.fetch(input, init);
            trace.status = response.status;
            if (response.status >= 500) trace.errorCategory = "http_5xx";
            else if (response.status >= 400) trace.errorCategory = "http_4xx";
            return response;
        } catch (error) {
            trace.errorCategory = error instanceof Error ? error.name : "network_error";
            throw error;
        } finally{
            const durationMs = performance.now() - startedAt;
            trace.durationMs = Number(durationMs.toFixed(1));
            snapshot.fetchDurationMs += durationMs;
            snapshot.byService[details.service].durationMs += durationMs;
        }
    };
    return {
        fetch,
        snapshot: ()=>structuredClone(snapshot)
    };
}
const clientTrackers = new WeakMap();
function registerSupabaseFetchTracker(client, tracker) {
    clientTrackers.set(client, tracker);
}
function getSupabaseFetchSnapshot(client) {
    return clientTrackers.get(client)?.snapshot() ?? emptySnapshot();
}
function summarizeSupabaseFetches(snapshot) {
    return {
        supabaseRequestCount: snapshot.fetchCount,
        supabaseRequestMs: Number(snapshot.fetchDurationMs.toFixed(1)),
        authRequestCount: snapshot.byService.auth.count,
        databaseRequestCount: snapshot.byService.database.count,
        rpcRequestCount: snapshot.byService.rpc.count,
        storageRequestCount: snapshot.byService.storage.count
    };
}
function logServerPerformance(event, details) {
    if (process.env.MATJARK_PERF_DIAGNOSTICS !== "1") return;
    const values = typeof details === "function" ? details() : details;
    console.info(JSON.stringify({
        event,
        ...values
    }));
}
function monotonicNow() {
    return performance.now();
}
}),"[project]/src/lib/seo.ts [app-rsc] (ecmascript) <locals>",((__turbopack_context__) => {


__turbopack_context__.s([
    "DEFAULT_PUBLIC_PLATFORM",
    ()=>DEFAULT_PUBLIC_PLATFORM,
    "DEFAULT_PUBLIC_SEO",
    ()=>DEFAULT_PUBLIC_SEO,
    "getPublicPlatformSettings",
    ()=>getPublicPlatformSettings,
    "getPublicSeoSettings",
    ()=>getPublicSeoSettings
]);
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/dist/server/route-modules/app-page/vendored/rsc/react.js [app-rsc] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$cache$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/cache.js [app-rsc] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f40$supabase$2f$supabase$2d$js$2f$dist$2f$index$2e$mjs__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__$3c$locals$3e$__ = __turbopack_context__.i("[project]/node_modules/@supabase/supabase-js/dist/index.mjs [app-rsc] (ecmascript) <locals>");
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$performance$2d$diagnostics$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/src/lib/performance-diagnostics.ts [app-rsc] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$site$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/src/lib/site.ts [app-rsc] (ecmascript)");
;
;
;
;
;
;
;
const DEFAULT_PUBLIC_SEO = {
    title: "متجرك | Matjark",
    description: "اكتشف وتسوق من المتاجر المحلية في مكان واحد مع متجرك.",
    og_image: "/images/branding/social-preview.png",
    keywords: "متاجر، منتجات، تسوق",
    indexing: true
};
const DEFAULT_PUBLIC_PLATFORM = {
    app_name: "متجرك",
    description: "سوق يجمعك بالمتاجر المحلية في مكان واحد.",
    logo_url: "/brand/logo-full.png",
    icon_url: "/icons/icon-192x192.png",
    seo: DEFAULT_PUBLIC_SEO,
    contact: {
        phone: "",
        whatsapp: "",
        email: "",
        facebook: "",
        instagram: "",
        tiktok: "",
        address: "",
        working_hours: ""
    }
};
const readPublicPlatformSettings = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$cache$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["unstable_cache"])(async (url, key)=>{
    const startedAt = performance.now();
    const tracker = process.env.MATJARK_PERF_DIAGNOSTICS === "1" ? (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$performance$2d$diagnostics$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["createSupabaseFetchTracker"])() : null;
    const db = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f40$supabase$2f$supabase$2d$js$2f$dist$2f$index$2e$mjs__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__$3c$locals$3e$__["createClient"])(url, key, {
        auth: {
            persistSession: false,
            autoRefreshToken: false
        },
        ...tracker ? {
            global: {
                fetch: tracker.fetch
            }
        } : {}
    });
    const { data, error } = await db.rpc("get_public_platform_settings");
    (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$performance$2d$diagnostics$2e$ts__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["logServerPerformance"])("matjark_public_platform_settings", {
        requestCount: 1,
        durationMs: Number((performance.now() - startedAt).toFixed(1)),
        supabaseRequests: tracker?.snapshot() ?? null,
        outcome: error ? "failed" : "loaded",
        errorCode: error?.code ?? null
    });
    if (error) throw error;
    if (!data || typeof data !== "object") throw new Error("Public platform settings are unavailable.");
    return data;
}, [
    "public-platform-settings-v1"
], {
    revalidate: 3600,
    tags: [
        "public-platform-settings"
    ]
});
const getPublicPlatformSettings = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$server$2f$route$2d$modules$2f$app$2d$page$2f$vendored$2f$rsc$2f$react$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["cache"])(async ()=>{
    try {
        const url = ("TURBOPACK compile-time value", "https://msslufrbxcvnwmdrseyb.supabase.co") || process.env.SUPABASE_URL;
        const key = ("TURBOPACK compile-time value", "sb_publishable_irvuAY8NtGh6gDC964h09g_VD3QY8O-") || ("TURBOPACK compile-time value", "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1zc2x1ZnJieGN2bndtZHJzZXliIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzM2MTAxNTEsImV4cCI6MjA4OTE4NjE1MX0.AZsb4Ca78EihRFlpRV-hfmd3KO0KCc6qee4vqK3uBOU");
        if ("TURBOPACK compile-time falsy", 0) //TURBOPACK unreachable
        ;
        const row = await readPublicPlatformSettings(url, key);
        const seo = row.seo && typeof row.seo === "object" ? row.seo : DEFAULT_PUBLIC_SEO;
        const contact = row.contact && typeof row.contact === "object" ? row.contact : DEFAULT_PUBLIC_PLATFORM.contact;
        return {
            app_name: typeof row.app_name === "string" && row.app_name.trim() ? row.app_name.trim().slice(0, 120) : DEFAULT_PUBLIC_PLATFORM.app_name,
            description: typeof row.description === "string" && row.description.trim() ? row.description.trim().slice(0, 500) : DEFAULT_PUBLIC_PLATFORM.description,
            logo_url: typeof row.logo_url === "string" && row.logo_url.trim() ? row.logo_url.trim().slice(0, 500) : DEFAULT_PUBLIC_PLATFORM.logo_url,
            icon_url: typeof row.icon_url === "string" && row.icon_url.trim() ? row.icon_url.trim().slice(0, 500) : DEFAULT_PUBLIC_PLATFORM.icon_url,
            seo: {
                title: typeof seo.title === "string" && seo.title.trim() ? seo.title.trim().slice(0, 120) : DEFAULT_PUBLIC_SEO.title,
                description: typeof seo.description === "string" && seo.description.trim() ? seo.description.trim().slice(0, 320) : DEFAULT_PUBLIC_SEO.description,
                og_image: typeof seo.og_image === "string" && seo.og_image.trim() ? seo.og_image.trim().slice(0, 500) : DEFAULT_PUBLIC_SEO.og_image,
                keywords: typeof seo.keywords === "string" ? seo.keywords.trim().slice(0, 500) : DEFAULT_PUBLIC_SEO.keywords,
                indexing: typeof seo.indexing === "boolean" ? seo.indexing : DEFAULT_PUBLIC_SEO.indexing
            },
            contact: {
                phone: typeof contact.phone === "string" ? contact.phone.trim().slice(0, 100) : "",
                whatsapp: typeof contact.whatsapp === "string" ? contact.whatsapp.trim().slice(0, 100) : "",
                email: typeof contact.email === "string" ? contact.email.trim().slice(0, 160) : "",
                facebook: typeof contact.facebook === "string" ? contact.facebook.trim().slice(0, 500) : "",
                instagram: typeof contact.instagram === "string" ? contact.instagram.trim().slice(0, 500) : "",
                tiktok: typeof contact.tiktok === "string" ? contact.tiktok.trim().slice(0, 500) : "",
                address: typeof contact.address === "string" ? contact.address.trim().slice(0, 500) : "",
                working_hours: typeof contact.working_hours === "string" ? contact.working_hours.trim().slice(0, 500) : ""
            }
        };
    } catch (error) {
        const errorCode = error && typeof error === "object" && "code" in error ? String(error.code) : null;
        console.error("Failed to load public platform settings; using defaults.", {
            errorName: error instanceof Error ? error.name : "unknown",
            errorCode
        });
        return DEFAULT_PUBLIC_PLATFORM;
    }
});
async function getPublicSeoSettings() {
    return (await getPublicPlatformSettings()).seo;
}
}),"[project]/src/lib/site.ts [app-rsc] (ecmascript)",((__turbopack_context__) => {


__turbopack_context__.s([
    "SITE_ORIGIN",
    ()=>SITE_ORIGIN
]);
const SITE_ORIGIN = "https://matjark.store";
}),"[project]/src/lib/theme.ts [app-rsc] (ecmascript)",((__turbopack_context__) => {


__turbopack_context__.s([
    "getThemePreference",
    ()=>getThemePreference
]);
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$headers$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/headers.js [app-rsc] (ecmascript)");
;
async function getThemePreference() {
    const value = (await (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$headers$2e$js__$5b$app$2d$rsc$5d$__$28$ecmascript$29$__["cookies"])()).get("matjark-theme")?.value;
    return value === "light" || value === "dark" || value === "system" ? value : "system";
}
})]})(),"[project]/src/app/layout.tsx [app-rsc] (ecmascript, Next.js Server Component)",(function(__turbopack_context__){

__turbopack_context__.n(__turbopack_context__.i("[project]/src/app/layout.tsx [app-rsc] (ecmascript)"));
})];

//# sourceMappingURL=src_0cdt7auv8ncfd._.js.map