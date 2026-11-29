"use client";

import { createAuthClient } from "better-auth/react";

// No baseURL on purpose: the auth API lives on the same origin as the app, so the browser
// uses whatever domain it is on (localhost, production, previews). A build-time
// NEXT_PUBLIC_* URL would be baked into the bundle and break on any other domain.
export const authClient = createAuthClient();
