import { AiError } from "../agents/llm";
import { Refusal } from "../hub/log";

/** A problem to show to the person, in plain words. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export const tooMany = () => new HttpError(429, "Too many requests. Wait a minute and try again.");

/** Runs a route. Known problems become a clear message, and anything else a plain one with no details. */
export async function respond(work: () => unknown | Promise<unknown>): Promise<Response> {
  const headers = { "cache-control": "no-store" };
  try {
    return Response.json(await work(), { headers });
  } catch (error) {
    if (error instanceof HttpError)
      return Response.json({ error: error.message }, { status: error.status, headers });
    if (error instanceof Refusal)
      return Response.json({ error: error.message, reasonCode: error.reasonCode }, { status: 409, headers });
    if (error instanceof AiError) return Response.json({ error: error.message }, { status: 503, headers });
    console.error(error); // The full error stays on the server.
    return Response.json({ error: "Something went wrong on the server." }, { status: 500, headers });
  }
}

/** Reads a JSON body and stops as soon as it is too big, whatever the length header claims. */
export async function readJson(request: Request, maxBytes: number): Promise<unknown> {
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    throw new HttpError(415, "Send JSON.");
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = request.body?.getReader();
  for (;;) {
    const part = await reader?.read();
    if (!part || part.done) break;
    size += part.value.byteLength;
    if (size > maxBytes) {
      await reader?.cancel();
      throw new HttpError(413, "That request is too big.");
    }
    chunks.push(part.value);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new HttpError(400, "That is not valid JSON.");
  }
}
