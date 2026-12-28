import { createPublicKey, type KeyObject, randomUUID } from "node:crypto";
import type { z } from "zod";
import { agentIdFor, type MessageType, signEnvelope, writePublicKey } from "../core/envelope";
import type { Reply } from "../hub/log";

/** How a signed message reaches the hub. A direct call and HTTP look the same to an agent. */
export type Transport = (envelope: unknown) => Promise<Reply>;

export const httpTransport =
  (url: string): Transport =>
  async (envelope) => {
    const response = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(envelope),
    });
    return (await response.json()) as Reply;
  };

/** The hub said no to something the agent needed. */
export class Refused extends Error {
  constructor(
    readonly reasonCode: string,
    message: string,
  ) {
    super(message);
  }
}

/** Holds one agent's private key. The key cannot be read back out, and send() is all an agent can do. */
export class AgentClient {
  readonly #privateKey: KeyObject;
  readonly #transport: Transport;
  readonly #now: () => number;
  /** Data permits, by contract. They come with the work and are shown when asking for student data. */
  readonly #permits = new Map<string, unknown>();
  readonly publicKey: string;
  readonly id: string;

  constructor(privateKey: KeyObject, transport: Transport, now: () => number = Date.now) {
    this.#privateKey = privateKey;
    this.#transport = transport;
    this.#now = now;
    this.publicKey = writePublicKey(createPublicKey(privateKey));
    this.id = agentIdFor(this.publicKey) ?? "";
  }

  async send(type: MessageType, given: unknown): Promise<Reply> {
    const { contractId = "" } = given as { contractId?: string };
    const permit = type === "GET_DATA" ? this.#permits.get(contractId) : undefined;
    const body = permit ? { permit, ...(given as object) } : given;
    const at = new Date(this.#now()).toISOString();
    const unsigned = { v: 1 as const, id: randomUUID(), from: this.id, keyId: this.id, type, at, body };
    const reply = await this.#transport(signEnvelope(unsigned, this.#privateKey));
    if (type === "ACCEPT" && reply.ok) {
      const { permit: issued } = reply.data as { permit?: unknown };
      if (issued) this.#permits.set(contractId, issued);
    }
    return reply;
  }

  /** Sends, checks the shape of the reply and returns it. Throws Refused if the hub says no. */
  async request<T>(type: MessageType, body: unknown, shape: z.ZodType<T>): Promise<T> {
    const reply = await this.send(type, body);
    if (!reply.ok) throw new Refused(reply.reasonCode, `${type} was refused: ${reply.reason}`);
    return shape.parse(reply.data);
  }
}
