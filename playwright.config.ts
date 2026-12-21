import { defineConfig, devices } from "@playwright/test";
import { loadEnvConfig } from "@next/env";

loadEnvConfig(process.cwd());

const localE2EEnabled=process.env.MATJARK_RUN_LOCAL_E2E==="1";
const supabaseUrl=process.env.NEXT_PUBLIC_SUPABASE_URL||"http://127.0.0.1:54321";
const localSupabasePort=process.env.MATJARK_LOCAL_SUPABASE_PORT||"54321";
if(localE2EEnabled){
  const parsed=new URL(supabaseUrl);
  if(!["127.0.0.1","localhost","::1"].includes(parsed.hostname)||parsed.port!==localSupabasePort) throw new Error(`Browser tests require the isolated local Supabase API on port ${localSupabasePort}.`);
  if(!process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY||!process.env.SUPABASE_SERVICE_ROLE_KEY) throw new Error("Local Supabase test keys are required.");
}
const baseURL="http://127.0.0.1:3111";

export default defineConfig({
  testDir:"./e2e",
  fullyParallel:false,
  workers:1,
  timeout:60_000,
  expect:{timeout:15_000},
  reporter:[["list"]],
  use:{baseURL,trace:"retain-on-failure",screenshot:"only-on-failure"},
  projects:[
    {name:"desktop-chromium",use:{...devices["Desktop Chrome"],viewport:{width:1440,height:900}}},
    {name:"mobile-chromium",use:{...devices["Pixel 7"]}},
  ],
  webServer:{
    command:"npm run dev -- --hostname 127.0.0.1 --port 3111",
    url:`${baseURL}/login`,
    reuseExistingServer:false,
    timeout:120_000,
    env:{...process.env,NEXT_PUBLIC_SUPABASE_URL:supabaseUrl,PAYMENT_WEBHOOKS_ENABLED:"true"},
  },
});
