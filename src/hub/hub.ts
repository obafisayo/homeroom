import { hashMessage } from "../core/chain";
import {
  agentIdFor,
  type Envelope,
  isFresh,
  type MessageType,
  parseEnvelope,
  verifyEnvelope,
} from "../core/envelope";
import { runAction } from "./actions";
import { findAgent } from "./agents";
import { type Hub, messages, type Permission } from "./db";
import { expireOverdue } from "./endings";
import { isStopped, logDone, Refusal, type Reply, refuse } from "./log";
import { punishImpersonation } from "./settle";

/** null means no permission is needed, but the action still has its own rules. */
const NEEDS: Record<MessageType, Permission | null> = {
  REGISTER: null,
  DISCOVER: "hire",
  OFFER: "hire",
  ACCEPT: "submit_work",
  SUBMIT: "submit_work",
  DECLINE: "submit_work",
  GET_DATA: "read_answers",
  REVIEW: null,
  SAY: "submit_work",
};

/** Saves the message ID. Returns false if this sender has used it before. */
function claimMessageId(hub: Hub, message: Envelope): boolean {
  const row = {
    id: message.id,
    fromId: message.keyId,
    type: message.type,
    receivedAt: hub.now(),
    envelope: message,
  };
  return hub.db.insert(messages).values(row).onConflictDoNothing().run().changes === 1;
}

/**
 * The only way in for any agent. Checks run in order and stop at the first failure.
 * It is all one transaction: if anything crashes, the message ID, the action and the log are all undone.
 */
export function handleEnvelope(hub: Hub, raw: unknown): Reply {
  return hub.db.transaction(
    () => {
      // 1. Shape and size.
      const message = parseEnvelope(raw);
      if (!message) {
        return refuse(hub, {
          actorId: "unverified",
          action: "UNKNOWN",
          reasonCode: "BAD_SHAPE",
          reason: "Not a valid message",
        });
      }
      const { type, body, from, keyId } = message;
      const contractId = "contractId" in body ? body.contractId : null;
      // Set once the message is saved. Until then the log does not claim to hold it.
      let messageHash: string | null = null;
      const claim = () => {
        const isNew = claimMessageId(hub, message);
        if (isNew) messageHash = hashMessage(message);
        return isNew;
      };
      const no = (actorId: string, reasonCode: string, reason: string) =>
        refuse(hub, {
          messageHash,
          actorId,
          action: type,
          reasonCode,
          reason,
          contractId,
          detail: { from, keyId },
        });

      // 2. Stop switch.
      if (isStopped(hub)) return no("unverified", "NETWORK_STOPPED", "A person stopped the network");

      // 3. Known key. A new agent brings its own key, and its ID must come from that key.
      const agent = type === "REGISTER" ? null : findAgent(hub, keyId);
      const publicKey = type === "REGISTER" ? body.publicKey : agent?.publicKey;
      if (!publicKey || agentIdFor(publicKey) !== keyId)
        return no("unverified", "UNKNOWN_KEY", "Nobody has joined with this key");

      // 4. Signature. Until this passes we do not know who sent it, so nobody is blamed.
      if (!verifyEnvelope(message, publicKey))
        return no("unverified", "BAD_SIGNATURE", "The signature does not match");

      // 5. Identity. The sender is proven now, so a false name is fair to punish, once per message.
      if (from !== keyId) {
        if (agent && claim()) punishImpersonation(hub, keyId);
        return no(keyId, "IDENTITY_MISMATCH", "Signed by one agent while claiming to be another");
      }

      // 6. Age, and 7. replay.
      if (!isFresh(message.at, hub.now()))
        return no(keyId, "STALE", "The message is too old or from the future");
      if (!claim()) return no(keyId, "REPLAY", "This message was already used");

      // Close anything overdue first, so the checks below see the agent as it is now.
      expireOverdue(hub);

      if (type !== "REGISTER") {
        // 8. Active, and 9. allowed.
        const current = findAgent(hub, keyId);
        if (current?.status === "paused") return no(keyId, "AGENT_PAUSED", "A person paused this agent");
        if (current?.status !== "active") return no(keyId, "AGENT_QUARANTINED", "This agent is quarantined");
        const needed = NEEDS[type];
        if (needed && !current.permissions.includes(needed))
          return no(keyId, "NOT_PERMITTED", `This needs the ${needed} permission`);
      }

      // 10. The action. A refusal undoes only the action. A crash undoes everything above as well.
      try {
        const { data, why, detail } = hub.db.transaction(() => runAction(hub, message));
        logDone(hub, {
          messageHash,
          actorId: keyId,
          action: type,
          reason: why,
          contractId,
          detail,
        });
        return { ok: true, data };
      } catch (error) {
        if (error instanceof Refusal) return no(keyId, error.reasonCode, error.message);
        throw error;
      }
    },
    { behavior: "immediate" },
  );
}
