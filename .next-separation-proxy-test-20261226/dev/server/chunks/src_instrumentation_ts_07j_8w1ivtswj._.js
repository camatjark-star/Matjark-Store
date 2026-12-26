module.exports=["[project]/src/instrumentation.ts [instrumentation] (ecmascript)",((__turbopack_context__) => {
"use strict";

__turbopack_context__.s([
    "register",
    ()=>register
]);
async function register() {
    if ("TURBOPACK compile-time falsy", 0) //TURBOPACK unreachable
    ;
    const { getMapsEnvironmentStatus } = await __turbopack_context__.A("[project]/src/lib/maps/config.ts [instrumentation] (ecmascript, async loader)");
    const status = getMapsEnvironmentStatus();
    const missing = [];
    if (!status.serverProvider) missing.push("MAPS_PROVIDER");
    if (!status.browserProvider) missing.push("NEXT_PUBLIC_MAPS_PROVIDER");
    if (!status.browserKeyConfigured) missing.push("NEXT_PUBLIC_MAPS_API_KEY");
    if (!status.serverKeyConfigured) missing.push("MAPS_SERVER_API_KEY");
    if (status.serverProvider && status.browserProvider && !status.providersMatch) missing.push("provider names must match");
    if ((status.serverProvider || status.browserProvider) && !status.providerSupported) missing.push("supported provider: google");
    if (missing.length) console.warn("Matjark Maps configuration is incomplete; map features are disabled until configured.", {
        missing
    });
}
})];

//# sourceMappingURL=src_instrumentation_ts_07j_8w1ivtswj._.js.map