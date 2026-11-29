import "dotenv/config";
import { pruneStaleDemos } from "@/lib/demo";
import { prisma } from "@/lib/db";

// pnpm demo:prune [-- --hours=24]
const hours = Number(process.argv.find((a) => a.startsWith("--hours="))?.slice(8) ?? 24);

pruneStaleDemos(prisma, Number.isFinite(hours) && hours > 0 ? hours : 24)
  .then((r) => console.log(`Pruned ${r.organizations} demo workspaces and ${r.users} demo users.`))
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
