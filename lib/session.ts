import { cache } from "react";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";

/** Session for the current request (deduplicated per render pass). */
export const getSession = cache(async () => {
  return auth.api.getSession({ headers: await headers() });
});
