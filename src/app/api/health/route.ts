import { sql } from "drizzle-orm";
import { connection } from "next/server";
import { openNetwork } from "@/hub/seed";
import { respond } from "@/server/http";
import { liveAi } from "@/server/live";
import { usesRecordings } from "@/server/run";

/** For the host. It passes only if a network can be opened, so a broken database driver is noticed. */
export async function GET() {
  await connection();
  return respond(() => {
    const { db } = openNetwork(":memory:");
    db.get(sql`select 1`);
    db.$client.close();
    const live = liveAi();
    // Never the key or the provider's own words. Only enough for the owner to see what is wrong.
    const ai = live && { model: live.model, trouble: live.trouble };
    return { ok: true, recorded: usesRecordings(), ai };
  });
}
