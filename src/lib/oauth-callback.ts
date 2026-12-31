export const GOOGLE_OAUTH_FAILURE_REASONS = [
  "GOOGLE_OAUTH_CALLBACK_MISSING_CODE",
  "GOOGLE_OAUTH_PROVIDER_REJECTED",
  "GOOGLE_OAUTH_ACCESS_DENIED",
  "GOOGLE_OAUTH_CODE_EXCHANGE_FAILED",
  "GOOGLE_OAUTH_SESSION_NOT_CREATED",
  "GOOGLE_OAUTH_PKCE_VERIFIER_MISSING",
  "GOOGLE_OAUTH_INVALID_REDIRECT",
  "GOOGLE_OAUTH_SESSION_PERSISTENCE_FAILED",
] as const;

export type GoogleOAuthFailureReason = (typeof GOOGLE_OAUTH_FAILURE_REASONS)[number];

export function getGoogleOAuthProviderFailure(searchParams: URLSearchParams): GoogleOAuthFailureReason | null {
  const providerError = searchParams.get("error")?.trim().toLowerCase();
  const providerErrorCode = searchParams.get("error_code")?.trim().toLowerCase();
  if (providerError === "access_denied" || providerErrorCode === "access_denied") return "GOOGLE_OAUTH_ACCESS_DENIED";
  if (searchParams.has("error") || searchParams.has("error_code") || searchParams.has("error_description")) return "GOOGLE_OAUTH_PROVIDER_REJECTED";
  if (!searchParams.get("code")) return "GOOGLE_OAUTH_CALLBACK_MISSING_CODE";
  return null;
}

export function classifyGoogleOAuthExchangeError(error: unknown): GoogleOAuthFailureReason {
  const record = error && typeof error === "object" ? error as Record<string, unknown> : {};
  const code = typeof record.code === "string" ? record.code : "";
  const message = typeof record.message === "string" ? record.message : "";
  if (/verifier|pkce|flow[_ -]?state/i.test(`${code} ${message}`)) return "GOOGLE_OAUTH_PKCE_VERIFIER_MISSING";
  return "GOOGLE_OAUTH_CODE_EXCHANGE_FAILED";
}

export function getSafeOAuthErrorDetails(error: unknown) {
  const record = error && typeof error === "object" ? error as Record<string, unknown> : {};
  const safeCode = typeof record.code === "string" && /^[a-z0-9_.-]{1,80}$/i.test(record.code) ? record.code : null;
  const safeName = typeof record.name === "string" && /^[a-z0-9_.-]{1,80}$/i.test(record.name) ? record.name : "UnknownError";
  const status = typeof record.status === "number" && Number.isFinite(record.status) ? record.status : null;
  return { errorName: safeName, errorCode: safeCode, status };
}

export function getGoogleOAuthFailureMessage(reason: string | null) {
  switch (reason) {
    case "GOOGLE_OAUTH_ACCESS_DENIED": return "ألغيت موافقة Google. يمكنك إعادة المحاولة عندما تكون مستعدًا.";
    case "GOOGLE_OAUTH_PROVIDER_REJECTED": return "لم يكمل Google التفويض. أعد المحاولة أو استخدم وسيلة دخول أخرى.";
    case "GOOGLE_OAUTH_CALLBACK_MISSING_CODE": return "لم تصل استجابة التفويض كاملة. ابدأ تسجيل الدخول مرة أخرى.";
    case "GOOGLE_OAUTH_PKCE_VERIFIER_MISSING": return "انتهت جلسة التفويض أو لم يُعثر على رمز التحقق في هذا المتصفح. ابدأ المحاولة من صفحة الدخول.";
    case "GOOGLE_OAUTH_INVALID_REDIRECT": return "عنوان العودة غير صالح لهذا التطبيق. ابدأ تسجيل الدخول من جديد.";
    case "GOOGLE_OAUTH_SESSION_PERSISTENCE_FAILED": return "تمت الموافقة، لكن تعذر حفظ جلسة الدخول على هذا التطبيق. أعد المحاولة.";
    case "GOOGLE_OAUTH_SESSION_NOT_CREATED": return "لم تُنشأ جلسة دخول صالحة بعد موافقة Google. أعد المحاولة.";
    case "GOOGLE_OAUTH_CODE_EXCHANGE_FAILED": return "انتهت صلاحية رمز التفويض أو تعذر التحقق منه. ابدأ محاولة جديدة.";
    default: return "تعذر إكمال تسجيل الدخول عبر Google. حاول مرة أخرى.";
  }
}
