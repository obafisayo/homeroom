import { buildProof } from "@/hub/proof";
import { respond } from "@/server/http";
import { currentVisitor } from "@/server/visitor";

/** The visitor's own record, for `npm run verify`. */
export const GET = () =>
  respond(async () => {
    const { hub } = await currentVisitor();
    return buildProof(hub);
  });
