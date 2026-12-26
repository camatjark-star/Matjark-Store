module.exports=["[project]/src/lib/maps/config.ts [instrumentation] (ecmascript)",((__turbopack_context__) => {
"use strict";

__turbopack_context__.s([
    "getGoogleServerApiKey",
    ()=>getGoogleServerApiKey,
    "getMapsEnvironmentStatus",
    ()=>getMapsEnvironmentStatus,
    "getMapsProviderId",
    ()=>getMapsProviderId
]);
;
function getMapsEnvironmentStatus() {
    const serverProvider = process.env.MAPS_PROVIDER?.trim().toLowerCase() || null;
    const browserProvider = ("TURBOPACK compile-time value", "google")?.trim().toLowerCase() || null;
    return {
        serverProvider,
        browserProvider,
        browserKeyConfigured: Boolean(("TURBOPACK compile-time value", "AIzaSyAyvy1WfigeA4wR0kYG_1x2wtI2b1tOuRI")?.trim()),
        serverKeyConfigured: Boolean(process.env.MAPS_SERVER_API_KEY?.trim()),
        providersMatch: Boolean(serverProvider && browserProvider && serverProvider === browserProvider),
        providerSupported: serverProvider === "google" && browserProvider === "google"
    };
}
function getMapsProviderId() {
    const status = getMapsEnvironmentStatus();
    if (!status.providerSupported || !status.providersMatch) {
        throw new Error("MAPS_PROVIDER_NOT_CONFIGURED");
    }
    return "google";
}
function getGoogleServerApiKey() {
    getMapsProviderId();
    const apiKey = process.env.MAPS_SERVER_API_KEY?.trim();
    if (!apiKey) throw new Error("MAPS_SERVER_KEY_MISSING");
    return apiKey;
}
})];

//# sourceMappingURL=src_lib_maps_config_ts_0goqk11we91qw._.js.map