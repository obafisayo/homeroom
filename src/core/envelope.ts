import { createHash, createPublicKey, type KeyObject, sign, verify } from "node:crypto";
import canonicalize from "canonicalize";
import { z } from "zod";
import { permitSchema } from "./permit";
import { skillSchema } from "./schemas";
import { MAX_SAY } from "./talk";

export const MAX_BODY_BYTES = 64 * 1024;
const id = z.string().min(1).max(64);
const contractOnly = z.strictObject({ contractId: id });
const hiring = {
  contractId: id,
  skill: z.enum(["write_practice", "check_practice"]),
};

const bodies = {
  REGISTER: z.strictObject({
    publicKey: z.string().max(200),
    invite: z.string().max(100),
    displayName: z.string().trim().min(1).max(40),
    skills: z.array(skillSchema).min(1).max(3),
    about: z.string().max(300),
  }),
  DISCOVER: z.strictObject(hiring),
  OFFER: z.strictObject({ ...hiring, workerId: id }),
  ACCEPT: contractOnly,
  GET_DATA: z.strictObject({ contractId: id, permit: permitSchema.optional() }),
  // The hub checks output against the contract's skill.
  SUBMIT: z.strictObject({ contractId: id, output: z.unknown() }),
  DECLINE: z.strictObject({
    contractId: id,
    reasonCode: z.enum(["CANNOT_MEET_CHECKS", "NO_RULE_FOUND"]),
  }),
  REVIEW: z.strictObject({
    contractId: id,
    subjectId: id,
    stars: z.number().int().min(1).max(5),
    text: z.string().max(500),
  }),
  /** An answer to a question from the teacher. It never changes trust, a contract or a verdict. */
  SAY: z.strictObject({ contractId: id, askId: id, text: z.string().trim().min(1).max(MAX_SAY) }),
};

/** Strict, so nobody can add a field that the signature check would not see. */
const message = <T extends keyof typeof bodies>(type: T) =>
  z.strictObject({
    v: z.literal(1),
    id: z.uuid(),
    from: id,
    keyId: id,
    type: z.literal(type),
    at: z.iso.datetime(),
    body: bodies[type],
    sig: z.string().max(200),
  });

export const envelopeSchema = z.discriminatedUnion("type", [
  message("REGISTER"),
  message("DISCOVER"),
  message("OFFER"),
  message("ACCEPT"),
  message("GET_DATA"),
  message("SUBMIT"),
  message("DECLINE"),
  message("REVIEW"),
  message("SAY"),
]);

export type Envelope = z.infer<typeof envelopeSchema>;
export type MessageType = Envelope["type"];
export type Unsigned = Omit<Envelope, "sig" | "body"> & { body: unknown };

export function parseEnvelope(raw: unknown): Envelope | null {
  try {
    const envelope = envelopeSchema.parse(raw);
    return Buffer.byteLength(JSON.stringify(envelope.body)) <= MAX_BODY_BYTES ? envelope : null;
  } catch {
    return null; // Wrong shape, or something JSON cannot hold.
  }
}

/** The exact bytes that are signed: canonical JSON of everything except sig. */
function signedBytes({ sig: _, ...rest }: Unsigned & { sig?: string }): Buffer {
  return Buffer.from(canonicalize(rest) ?? "");
}

export function signEnvelope(unsigned: Unsigned, privateKey: KeyObject): Unsigned & { sig: string } {
  return {
    ...unsigned,
    sig: sign(null, signedBytes(unsigned), privateKey).toString("base64url"),
  };
}

function readPublicKey(text: string): KeyObject {
  const key = createPublicKey({
    key: Buffer.from(text, "base64url"),
    format: "der",
    type: "spki",
  });
  if (key.asymmetricKeyType !== "ed25519") throw new Error("Only Ed25519 keys are allowed");
  return key;
}

export function verifyEnvelope(envelope: Envelope, publicKey: string): boolean {
  try {
    return verify(
      null,
      signedBytes(envelope),
      readPublicKey(publicKey),
      Buffer.from(envelope.sig, "base64url"),
    );
  } catch {
    return false; // An unreadable key or text proves nothing, the same as a wrong signature.
  }
}

export const writePublicKey = (key: KeyObject): string =>
  key.export({ format: "der", type: "spki" }).toString("base64url");

/** First 16 hex characters of the key's SHA-256, so nobody can choose an ID. Null if unreadable. */
export function agentIdFor(publicKey: string): string | null {
  try {
    const bytes = readPublicKey(publicKey).export({
      format: "der",
      type: "spki",
    });
    return createHash("sha256").update(bytes).digest("hex").slice(0, 16);
  } catch {
    return null;
  }
}

export const MAX_AGE_MS = 2 * 60 * 1000;

/** Written so that a date which cannot be read is never fresh: NaN <= x is false. */
export const isFresh = (at: string, now: number): boolean => Math.abs(now - Date.parse(at)) <= MAX_AGE_MS;
