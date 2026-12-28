import { toBmp } from "@/core/studio/bmp";
import { taskPhoto } from "@/hub/view-tasks";
import { currentVisitor } from "@/server/visitor";

const NAMES = ["before", "after", "second"] as const;

/** ?job=...&which=before, after or second. Only from the visitor's own network. */
export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  const which = NAMES.find((name) => name === query.get("which"));
  const visitor = await currentVisitor().catch(() => null);
  const photo = visitor && which ? taskPhoto(visitor.hub, query.get("job") ?? "", which) : null;
  if (!photo) return new Response("There is no such picture.", { status: 404 });
  const headers = { "content-type": "image/bmp", "cache-control": "private, max-age=3600" };
  return new Response(toBmp(photo), { headers });
}
