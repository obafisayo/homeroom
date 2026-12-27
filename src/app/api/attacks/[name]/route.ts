import { runAttack } from "@/server/attack";
import { respond, tooMany } from "@/server/http";
import { LIMITS } from "@/server/limits";
import { currentVisitor } from "@/server/visitor";

export function POST(_request: Request, context: RouteContext<"/api/attacks/[name]">) {
  return respond(async () => {
    const visitor = await currentVisitor();
    if (!LIMITS.attacks.take(visitor.id)) throw tooMany();
    return runAttack(visitor, (await context.params).name);
  });
}
