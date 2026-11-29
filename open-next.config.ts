import { defineCloudflareConfig } from "@opennextjs/cloudflare";

// Defaults are enough for Veloce: no ISR/incremental cache is used (all pages are dynamic and
// tenant-scoped), so no R2/KV bindings are required and the deployment stays on the free plan.
export default defineCloudflareConfig();
