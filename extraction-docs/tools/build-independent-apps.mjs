import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const graphText = fs.readFileSync(path.join(root, "extraction-docs/THREE_APP_DEPENDENCY_GRAPH.json"), "utf8").replace(/^\uFEFF/, "");
const graph = JSON.parse(graphText);
const originalPackage = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const originalLock = JSON.parse(fs.readFileSync(path.join(root, "package-lock.json"), "utf8"));

function mkdirFor(file) { fs.mkdirSync(path.dirname(file), { recursive: true }); }
const windows1252Reverse = new Map([
  [0x20ac, 0x80], [0x201a, 0x82], [0x0192, 0x83], [0x201e, 0x84], [0x2026, 0x85], [0x2020, 0x86], [0x2021, 0x87],
  [0x02c6, 0x88], [0x2030, 0x89], [0x0160, 0x8a], [0x2039, 0x8b], [0x0152, 0x8c], [0x017d, 0x8e], [0x2018, 0x91],
  [0x2019, 0x92], [0x201c, 0x93], [0x201d, 0x94], [0x2022, 0x95], [0x2013, 0x96], [0x2014, 0x97], [0x02dc, 0x98],
  [0x2122, 0x99], [0x0161, 0x9a], [0x203a, 0x9b], [0x0153, 0x9c], [0x017e, 0x9e], [0x0178, 0x9f],
]);
function repairMojibake(text) {
  if (!/[ØÙ][\u0080-\u00ff]|â€/.test(text)) return text;
  const bytes = [];
  for (const character of text) {
    const point = character.codePointAt(0);
    if (point <= 0xff) bytes.push(point);
    else if (windows1252Reverse.has(point)) bytes.push(windows1252Reverse.get(point));
    else bytes.push(...Buffer.from(character, "utf8"));
  }
  const repaired = Buffer.from(bytes).toString("utf8");
  return !/[\u0600-\u06ff]/.test(repaired) ? text : repaired;
}
function copyText(source, destination) {
  const text = fs.readFileSync(source, "utf8");
  mkdirFor(destination);
  fs.writeFileSync(destination, repairMojibake(text), "utf8");
}
function copyBinary(source, destination) {
  mkdirFor(destination);
  fs.copyFileSync(source, destination);
}
function copyTree(source, destination, filter = () => true) {
  if (!fs.existsSync(source)) return;
  for (const entry of fs.readdirSync(source, { withFileTypes: true })) {
    if (!filter(entry, path.join(source, entry.name))) continue;
    const from = path.join(source, entry.name);
    const to = path.join(destination, entry.name);
    if (entry.isDirectory()) copyTree(from, to, filter);
    else if (entry.isFile()) {
      const extension = path.extname(entry.name).toLowerCase();
      if ([".png", ".jpg", ".jpeg", ".webp", ".svg", ".ico", ".woff", ".woff2", ".ttf", ".json", ".webmanifest"].includes(extension) || entry.name === "sw.js") copyBinary(from, to);
      else copyText(from, to);
    }
  }
}

const commonDev = ["@tailwindcss/turbopack", "@types/node", "@types/react", "@types/react-dom", "eslint", "eslint-config-next", "postcss", "tailwindcss", "typescript"];
const sharedRootFiles = ["src/app/actions.ts", "src/app/error.tsx", "src/app/loading.tsx", "src/app/not-found.tsx", "src/app/globals.css", "src/app/manifest.ts", "src/instrumentation.ts"];
const configs = {
  control: {
    dir: "control.matjark.store",
    packageName: "matjark-control",
    title: "متجرك | الإدارة والتجار",
    appUrl: "https://control.matjark.store",
    entries: [
      ...graph.control.files,
      ...sharedRootFiles,
      "src/app/account/page.tsx",
      "src/app/page.tsx",
      "src/app/layout.tsx",
      "src/proxy.ts",
    ],
  },
  driver: {
    dir: "driver.matjark.store",
    packageName: "matjark-driver",
    title: "متجرك | السائق",
    appUrl: "https://driver.matjark.store",
    entries: [
      ...graph.driver.files,
      ...sharedRootFiles,
      "src/app/page.tsx",
      "src/app/layout.tsx",
      "src/proxy.ts",
    ],
  },
};

function makePackage(config, appKey) {
  const neededPackages = new Set(graph[appKey].packages);
  const exactVersion = (name, version) => originalLock.packages?.[`node_modules/${name}`]?.version || version;
  const dependencies = Object.fromEntries(Object.entries(originalPackage.dependencies).filter(([name]) => neededPackages.has(name)).map(([name, version]) => [name, exactVersion(name, version)]));
  const devDependencies = Object.fromEntries(Object.entries(originalPackage.devDependencies).filter(([name]) => commonDev.includes(name) && (name !== "@types/web-push" || neededPackages.has("web-push"))).map(([name, version]) => [name, exactVersion(name, version)]));
  if (neededPackages.has("web-push")) devDependencies["@types/web-push"] = originalPackage.devDependencies["@types/web-push"];
  return {
    name: config.packageName,
    version: "1.0.0",
    private: true,
    scripts: {
      dev: "next dev",
      build: "next build",
      start: "next start",
      lint: "eslint .",
      typecheck: "tsc --noEmit",
      ...(appKey === "control" ? { "test:dropshipping": "tsx --test tests/dropshipping-pricing.test.ts", "test:database": "supabase test db" } : {}),
    },
    dependencies,
    devDependencies,
  };
}

for (const [appKey, config] of Object.entries(configs)) {
  const target = path.join(root, config.dir);
  fs.mkdirSync(target, { recursive: true });
  for (const relative of new Set(config.entries)) {
    if (relative === "src/app/layout.tsx" || relative === "src/app/page.tsx" || relative === "src/proxy.ts") continue;
    const from = path.join(root, relative);
    if (!fs.existsSync(from)) throw new Error(`Missing dependency in ${appKey}: ${relative}`);
    copyText(from, path.join(target, relative));
  }
  for (const extra of ["src/types"]) copyTree(path.join(root, extra), path.join(target, extra));
  copyTree(path.join(root, "public"), path.join(target, "public"));
  copyText(path.join(root, "AGENTS.md"), path.join(target, "AGENTS.md"));
  copyText(path.join(root, "eslint.config.mjs"), path.join(target, "eslint.config.mjs"));
  if (appKey === "control") {
    const nextConfig = fs.readFileSync(path.join(root, "next.config.ts"), "utf8").replace("  turbopack: {\n", "  turbopack: {\n    root: process.cwd(),\n");
    fs.writeFileSync(path.join(target, "next.config.ts"), nextConfig, "utf8");
  } else {
    fs.writeFileSync(path.join(target, "next.config.ts"), `import type { NextConfig } from "next";\nconst nextConfig: NextConfig = {\n  turbopack: { root: process.cwd(), rules: { "*.css": { loaders: ["@tailwindcss/turbopack"] } } },\n  serverExternalPackages: ["sharp", "web-push"],\n  experimental: { serverActions: { bodySizeLimit: "25mb" } },\n  poweredByHeader: false,\n  images: { remotePatterns: [{ protocol: "https", hostname: "**.supabase.co" }] },\n};\nexport default nextConfig;\n`, "utf8");
  }

  const packageJson = makePackage(config, appKey);
  fs.writeFileSync(path.join(target, "package.json"), `${JSON.stringify(packageJson, null, 2)}\n`, "utf8");
  fs.writeFileSync(path.join(target, "tsconfig.json"), JSON.stringify({
    compilerOptions: {
      target: "ES2020", lib: ["dom", "dom.iterable", "esnext"], allowJs: false, skipLibCheck: true,
      strict: true, noEmit: true, esModuleInterop: true, module: "esnext", moduleResolution: "bundler",
      resolveJsonModule: true, isolatedModules: true, jsx: "react-jsx", incremental: true,
      plugins: [{ name: "next" }], paths: { "@/*": ["./src/*"] },
    },
    include: ["next-env.d.ts", ".next/types/**/*.ts", "**/*.ts", "**/*.tsx", ".next/dev/types/**/*.ts"],
    exclude: ["node_modules"],
  }, null, 2) + "\n", "utf8");
  fs.writeFileSync(path.join(target, "next-env.d.ts"), "/// <reference types=\"next\" />\n/// <reference types=\"next/image-types/global\" />\n\n// NOTE: This file should not be edited\n// see https://nextjs.org/docs/app/api-reference/config/typescript for more information.\n", "utf8");
  fs.writeFileSync(path.join(target, ".gitignore"), "node_modules/\n.next/\n.next-*/\n.env\n.env.*\n!.env.example\n.vercel/\n*.tsbuildinfo\n", "utf8");
  fs.writeFileSync(path.join(target, ".env.example"), appKey === "control" ? [
    `NEXT_PUBLIC_APP_URL=${config.appUrl}`,
    "NEXT_PUBLIC_SUPABASE_URL=https://YOUR-TEST-PROJECT.supabase.co",
    "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=replace-with-test-project-publishable-key",
    "# Server-only fallback; never expose a service-role key to the browser.",
    "SUPABASE_URL=https://YOUR-TEST-PROJECT.supabase.co",
    "SUPABASE_SERVICE_ROLE_KEY=",
    "MAPS_PROVIDER=google",
    "NEXT_PUBLIC_MAPS_PROVIDER=google",
    "NEXT_PUBLIC_MAPS_API_KEY=",
    "MAPS_SERVER_API_KEY=",
    "NEXT_PUBLIC_VAPID_PUBLIC_KEY=",
    "VAPID_PRIVATE_KEY=",
    "VAPID_SUBJECT=mailto:ops@example.invalid",
    "PUSH_DELIVERY_SECRET=",
    "DROPSHIPPING_ENCRYPTION_KEY=",
    "DROPSHIPPING_JOB_SECRET=",
    "INVOICE_ARCHIVE_SECRET=",
    "PAYMENT_WEBHOOK_RETRY_SECRET=",
    "PAYMENT_WEBHOOKS_ENABLED=false",
    "MATJARK_PERF_DIAGNOSTICS=0",
    "GOOGLE_SITE_VERIFICATION=",
    "",
  ].join("\n") : [
    `NEXT_PUBLIC_APP_URL=${config.appUrl}`,
    "NEXT_PUBLIC_SUPABASE_URL=https://YOUR-TEST-PROJECT.supabase.co",
    "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=replace-with-test-project-publishable-key",
    "# Server-only fallback; never expose a service-role key to the browser.",
    "SUPABASE_URL=https://YOUR-TEST-PROJECT.supabase.co",
    "MAPS_PROVIDER=google",
    "NEXT_PUBLIC_MAPS_PROVIDER=google",
    "NEXT_PUBLIC_MAPS_API_KEY=",
    "MAPS_SERVER_API_KEY=",
    "NEXT_PUBLIC_VAPID_PUBLIC_KEY=",
    "VAPID_PRIVATE_KEY=",
    "VAPID_SUBJECT=mailto:ops@example.invalid",
    "PUSH_DELIVERY_SECRET=",
    "MATJARK_PERF_DIAGNOSTICS=0",
    "",
  ].join("\n"), "utf8");

  const layout = `import type { Metadata, Viewport } from "next";\nimport "./globals.css";\n\nexport const metadata: Metadata = { title: { default: "${config.title}", template: "%s | ${config.title}" }, description: "بوابة متجرك المستقلة", manifest: "/manifest.webmanifest", robots: { index: false, follow: false } };\nexport const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#ffffff" };\n\nexport default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="ar" dir="rtl"><body>{children}</body></html>; }\n`;
  fs.writeFileSync(path.join(target, "src/app/layout.tsx"), repairMojibake(layout), "utf8");
  const rootPage = appKey === "control" ? `import Link from "next/link";\nimport { getOptionalUser } from "@/lib/auth";\n\nexport const dynamic = "force-dynamic";\nexport default async function HomePage() {\n  const { user, profile } = await getOptionalUser();\n  const destination = profile?.role === "vendor" ? "/merchant" : "/admin";\n  return <main className="mx-auto grid min-h-dvh max-w-5xl place-items-center px-4 py-10" dir="rtl"><section className="w-full max-w-2xl rounded-3xl border border-[var(--line)] bg-white p-6 shadow-sm sm:p-10"><p className="text-sm font-extrabold text-[#64852e]">متجرك · مركز العمليات</p><h1 className="mt-2 text-3xl font-black">الإدارة والتجار</h1><p className="mt-3 leading-7 text-[var(--muted)]">بوابة مستقلة لإدارة المنصة والمتاجر والعمليات التجارية والمنتجات العالمية.</p><div className="mt-6 flex flex-wrap gap-3">{user ? <Link className="rounded-xl bg-[var(--brand-orange)] px-5 py-3 font-bold text-white" href={destination}>فتح لوحة العمل</Link> : <Link className="rounded-xl bg-[var(--brand-orange)] px-5 py-3 font-bold text-white" href="/login?next=%2Fadmin">تسجيل الدخول</Link>}<a className="rounded-xl border border-[var(--line)] px-5 py-3 font-bold" href="https://matjark.store">متجر العملاء</a></div></section></main>;\n}\n` : `import { redirect } from "next/navigation";\nexport default function HomePage() { redirect("/driver"); }\n`;
  fs.writeFileSync(path.join(target, "src/app/page.tsx"), repairMojibake(rootPage), "utf8");
  const proxy = appKey === "control"
    ? fs.readFileSync(path.join(root, "src/proxy.ts"), "utf8")
    : fs.readFileSync(path.join(root, "src/proxy.ts"), "utf8").replace('matcher: ["/account/:path*", "/merchant/:path*", "/admin/:path*", "/cart", "/checkout", "/favorites"]', 'matcher: ["/driver", "/driver/offers/:path*", "/driver/orders/:path*", "/driver/map", "/driver/history", "/driver/earnings", "/driver/ratings", "/driver/notifications", "/driver/profile"]');
  fs.writeFileSync(path.join(target, "src/proxy.ts"), repairMojibake(proxy), "utf8");
  fs.rmSync(path.join(target, "proxy.ts"), { force: true });

  if (appKey === "control") {
    for (const relative of new Set(config.entries)) {
      if (!relative.endsWith(".tsx")) continue;
      const file = path.join(target, relative);
      if (!fs.existsSync(file)) continue;
      const content = fs.readFileSync(file, "utf8")
        .replaceAll('href="/driver', 'href="https://driver.matjark.store/driver')
        .replaceAll('href={`/driver', 'href={`https://driver.matjark.store/driver');
      fs.writeFileSync(file, content, "utf8");
    }
  }

  const manifest = fs.readFileSync(path.join(target, "src/app/manifest.ts"), "utf8").replace("متجرك | Matjark", config.title).replace("اكتشف وتسوق من المتاجر المحلية في مكان واحد.", appKey === "control" ? "بوابة إدارة المنصة والتجار والعمليات التجارية." : "بوابة السائقين لطلبات التوصيل والخرائط والمستحقات.");
  fs.writeFileSync(path.join(target, "src/app/manifest.ts"), manifest, "utf8");

  fs.writeFileSync(path.join(target, "src/app/manifest.ts"), repairMojibake(`import type { MetadataRoute } from "next";\nexport default function manifest(): MetadataRoute.Manifest { return { name: "${config.title}", short_name: "${appKey === "control" ? "الإدارة" : "السائق"}", description: "${appKey === "control" ? "بوابة إدارة المنصة والتجار والعمليات التجارية." : "بوابة السائقين لطلبات التوصيل والخرائط والمستحقات."}", lang: "ar", dir: "rtl", start_url: "${appKey === "control" ? "/admin" : "/driver"}", display: "standalone", background_color: "#ffffff", theme_color: "#ffffff", icons: [{ src: "/icons/icon-192x192.png", sizes: "192x192", type: "image/png", purpose: "any" }, { src: "/icons/icon-512x512.png", sizes: "512x512", type: "image/png", purpose: "maskable" }] }; }\n`), "utf8");
  const loginPath = path.join(target, "src/app/login/page.tsx");
  if (fs.existsSync(loginPath)) {
    let login = fs.readFileSync(loginPath, "utf8");
    login = login.replace('<AuthForm mode="login" />', `<AuthForm mode="login" fallbackDestination="${appKey === "driver" ? "/driver" : "/admin"}" />`);
    fs.writeFileSync(loginPath, login, "utf8");
  }
  const registerPath = path.join(target, "src/app/register/page.tsx");
  if (fs.existsSync(registerPath)) {
    let register = fs.readFileSync(registerPath, "utf8");
    register = register.replace('<AuthForm mode="register" />', `<AuthForm mode="register" fallbackDestination="${appKey === "driver" ? "/driver/register" : "/account"}" />`);
    fs.writeFileSync(registerPath, register, "utf8");
  }
  const authFormPath = path.join(target, "src/components/forms/auth-form.tsx");
  if (fs.existsSync(authFormPath)) {
    let authForm = fs.readFileSync(authFormPath, "utf8");
    authForm = authForm.replace(
      'export function AuthForm({ mode }: { mode: "login" | "register" | "reset" }) {',
      'export function AuthForm({ mode, fallbackDestination = mode === "register" ? "/welcome" : "/account" }: { mode: "login" | "register" | "reset"; fallbackDestination?: string }) {'
    );
    authForm = authForm.replace('const next = safeAuthDestination(params.get("next"), mode === "register" ? "/welcome" : "/account");', 'const next = safeAuthDestination(params.get("next"), fallbackDestination);');
    if (appKey === "driver") authForm = authForm.replace('href="/account/profile"', 'href="/driver/profile"');
    fs.writeFileSync(authFormPath, authForm, "utf8");
  }
  if (appKey === "driver") {
    const authPath = path.join(target, "src/lib/auth.ts");
    let auth = fs.readFileSync(authPath, "utf8").replace('redirect("/account?denied=driver")', 'redirect("/login?denied=driver&next=%2Fdriver")');
    fs.writeFileSync(authPath, auth, "utf8");
    const applicationPath = path.join(target, "src/app/driver/register/page.tsx");
    let application = fs.readFileSync(applicationPath, "utf8").replace('href="/store"', 'href="https://matjark.store"').replace('href="/account"', 'href="/driver/profile"');
    fs.writeFileSync(applicationPath, application, "utf8");
    const passwordForm = path.join(target, "src/components/forms/update-password-form.tsx");
    if (fs.existsSync(passwordForm)) fs.writeFileSync(passwordForm, fs.readFileSync(passwordForm, "utf8").replace('router.replace("/account/profile")', 'router.replace("/driver/profile")'), "utf8");
    const serviceWorker = path.join(target, "public/sw.js");
    if (fs.existsSync(serviceWorker)) fs.writeFileSync(serviceWorker, fs.readFileSync(serviceWorker, "utf8").replaceAll("/account/notifications", "/driver/notifications"), "utf8");
  }

  if (appKey === "control") {
    const accountPath = path.join(target, "src/app/account/page.tsx");
    fs.writeFileSync(accountPath, `import Link from "next/link";\nimport { redirect } from "next/navigation";\nimport { getOptionalUser } from "@/lib/auth";\n\nexport const dynamic = "force-dynamic";\nexport default async function ControlAccountPage() {\n  const { user, profile } = await getOptionalUser();\n  if (!user) redirect("/login?next=%2Faccount");\n  if (profile?.role === "admin" || profile?.role === "super_admin") redirect("/admin");\n  if (profile?.role === "vendor") redirect("/merchant");\n  return <main className="mx-auto max-w-2xl px-4 py-12" dir="rtl"><section className="rounded-2xl border border-[var(--line)] bg-white p-6"><h1 className="text-2xl font-black">هذه البوابة مخصصة للإدارة والتجار</h1><p className="mt-3 leading-7 text-[var(--muted)]">حسابك لا يملك صلاحية لوحة التحكم. يمكنك متابعة التسوق من متجر متجرك.</p><Link className="mt-5 inline-flex rounded-xl bg-[var(--brand-orange)] px-5 py-3 font-bold text-white" href="https://matjark.store">الانتقال إلى متجر العملاء</Link></section></main>;\n}\n`, "utf8");
    fs.mkdirSync(path.join(target, "tests"), { recursive: true });
    copyText(path.join(root, "tests/dropshipping-pricing.test.ts"), path.join(target, "tests/dropshipping-pricing.test.ts"));
    copyTree(path.join(root, "supabase/migrations"), path.join(target, "supabase/migrations"));
    copyTree(path.join(root, "supabase/tests"), path.join(target, "supabase/tests"));
    copyText(path.join(root, "supabase/config.toml"), path.join(target, "supabase/config.toml"));
  }
  const readme = appKey === "control" ? `# ${config.title}\n\nتطبيق مستقل لواجهات الإدارة والتجار، ويشمل عمليات Global Dropshipping الحالية.\n\n## التشغيل المحلي\n\n1. ثبّت Node.js 20.9 أو أحدث ونسخة Supabase CLI عند تشغيل اختبارات قاعدة البيانات.\n2. انسخ '.env.example' إلى '.env.local' واستخدم مشروع Supabase اختباريًا منفصلًا.\n3. نفّذ 'npm ci' ثم 'npm run dev'.\n4. افحص الأنواع عبر 'npm run typecheck' والقواعد عبر 'npm run lint'.\n5. اختبارات التسعير: 'npm run test:dropshipping'. اختبارات SQL: 'npm run test:database' بعد تشغيل Supabase محلي معزول.\n6. بناء الإنتاج المحلي: 'npm run build'، ثم 'npm start'. لا يطبق البناء أي Migration.\n\n## Supabase والهوية\n\nالإعدادات تستخدم عنوان ومفتاح مشروع Supabase الاختباري. تسجيل الدخول مستقل على هذا النطاق لأن جلسة المتصفح تحفظ في ملفات ارتباط لهذا المضيف. وجود الحساب في مشروع Auth نفسه لا ينشئ SSO بين النطاقات. لا تُدخل Service Role إلا في متغير خادم خاص ولا تضعه في متغير يبدأ بـ 'NEXT_PUBLIC_'. تبقى حماية الصفحات وRLS وServer Actions كما هي في النسخة المستخرجة. ملفات 'supabase/migrations' هنا مرجع تشغيل مركزي؛ شغّلها محليًا على قاعدة معزولة فقط.\n\n## خرائط وإشعارات\n\nحمّل خرائط Google عند الحاجة، ويتطلب المفتاح العام تقييد النطاقات في Google Cloud. يبقى 'MAPS_SERVER_API_KEY' على الخادم. إشعارات Push تحتاج مفاتيح VAPID وإعدادات المتصفح المناسبة.\n\n## النشر\n\nاربط هذا المجلد كمشروع Vercel مستقل واضبط Root Directory عليه، مع نطاق 'control.matjark.store' وEnvironment Variables خاصة به. أضف نطاق OAuth redirect لهذا المضيف ضمن Supabase Auth. لا تستخدم ملف بيئة المشروع الأصلي. راجع 'docs/' قبل النشر.\n` : `# ${config.title}\n\nتطبيق مستقل لبوابة السائقين: العروض والطلبات وسجل التوصيل والخرائط والمستحقات والإشعارات.\n\n## التشغيل المحلي\n\n1. ثبّت Node.js 20.9 أو أحدث.\n2. انسخ '.env.example' إلى '.env.local' واربطه بمشروع Supabase اختباري معزول.\n3. نفّذ 'npm ci' ثم 'npm run dev'.\n4. نفّذ 'npm run typecheck' و'npm run lint' للتحقق المحلي، و'npm run build' لبناء مستقل.\n\n## Supabase والمصادقة\n\nتتصل البوابة بمشروع Supabase نفسه عبر الإعدادات الخاصة بها. الجلسات محفوظة لكل مضيف؛ سجّل الدخول على نطاق السائق، ولا يُفترض انتقال Cookie من متجر العملاء أو لوحة التحكم. تظل حماية 'requireDriver' وRLS والتحقق على الخادم مفعّلة. التسجيل كسائق متاح عبر '/driver/register' ويتطلب حساب عميل مؤهلًا ومراجعة الإدارة.\n\n## الخرائط والموقع\n\nلا تحمّل Google Maps إلا في صفحات الخرائط. المفتاح العام يُقيّد بنطاقات التطبيق وواجهات JavaScript اللازمة، ومفتاح الخادم 'MAPS_SERVER_API_KEY' لا يرسل إلى المتصفح. يلزم تفعيل Billing والخدمات المسموح بها في Google Cloud قبل تحقق رحلة خرائط فعلية. يعمل الموقع عبر صلاحية الجهاز والاتصال؛ الرفض أو انقطاع الشبكة لا يمنح بيانات إضافية.\n\n## النشر\n\nأنشئ مشروع Vercel منفصلًا لهذا المجلد وحدد Root Directory عليه، وأضف نطاق 'driver.matjark.store' وإعدادات البيئة وإعادة توجيه OAuth لهذا المضيف في Supabase Auth. اختبره على بيئة غير إنتاجية قبل التبديل.\n`;
  fs.writeFileSync(path.join(target, "README.md"), repairMojibake(readme), "utf8");
  fs.rmSync(path.join(target, ".archive-exclude"), { force: true });
  console.log(`${appKey}: copied ${new Set(config.entries).size} dependency-graph entries into ${config.dir}`);
}

