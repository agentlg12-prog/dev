// Behavioural archetypes. Each persona is a set of daily probabilities that
// drive the agent engine. Tuned to be plausible, not precise — the point is to
// exercise every code path and produce a believable economy, then let the
// stats tell us where the money and the bugs are.
import type { Rng } from "./rng.ts";

export type PersonaName =
  | "casual"
  | "hunter"
  | "donor"
  | "premium_regular"
  | "whale"
  | "churner"
  | "abuser";

export interface Persona {
  name: PersonaName;
  // probability per active day
  pPublish: number;       // lists an item
  pBrowseClaim: number;   // tries to claim something it finds attractive
  pBuyPack: number;       // buys a key pack (when low on keys)
  pSubscribe: number;     // starts premium (if not already)
  pMessage: number;       // chats on an open claim
  pCompletePickup: number; // follows through to confirm_pickup once claimed
  pCancel: number;        // cancels an open claim instead of completing
  pGhostAsOwner: number;  // never replies as owner → claim expires
  pLike: number;          // likes an item
  pAsk: number;           // asks a public question
  pChurnDay: number;      // probability of going dormant for good on a given day
  preferredPack: "token_1" | "token_5" | "token_10" | "token_20";
  abusive: boolean;       // engine runs adversarial probes for these
}

export const PERSONAS: Record<PersonaName, Persona> = {
  casual: {
    name: "casual",
    pPublish: 0.06, pBrowseClaim: 0.1, pBuyPack: 0.5, pSubscribe: 0.002, pMessage: 0.6,
    pCompletePickup: 0.8, pCancel: 0.08, pGhostAsOwner: 0.12, pLike: 0.2, pAsk: 0.05,
    pChurnDay: 0.01, preferredPack: "token_1", abusive: false,
  },
  hunter: {
    name: "hunter",
    pPublish: 0.03, pBrowseClaim: 0.45, pBuyPack: 0.7, pSubscribe: 0.01, pMessage: 0.8,
    pCompletePickup: 0.88, pCancel: 0.06, pGhostAsOwner: 0.05, pLike: 0.35, pAsk: 0.15,
    pChurnDay: 0.008, preferredPack: "token_10", abusive: false,
  },
  donor: {
    name: "donor",
    pPublish: 0.55, pBrowseClaim: 0.04, pBuyPack: 0.2, pSubscribe: 0.005, pMessage: 0.7,
    pCompletePickup: 0.7, pCancel: 0.05, pGhostAsOwner: 0.18, pLike: 0.1, pAsk: 0.02,
    pChurnDay: 0.01, preferredPack: "token_1", abusive: false,
  },
  premium_regular: {
    name: "premium_regular",
    pPublish: 0.12, pBrowseClaim: 0.5, pBuyPack: 0.05, pSubscribe: 1.0, pMessage: 0.85,
    pCompletePickup: 0.9, pCancel: 0.05, pGhostAsOwner: 0.04, pLike: 0.3, pAsk: 0.12,
    pChurnDay: 0.004, preferredPack: "token_5", abusive: false,
  },
  whale: {
    name: "whale",
    pPublish: 0.1, pBrowseClaim: 0.6, pBuyPack: 0.85, pSubscribe: 0.3, pMessage: 0.7,
    pCompletePickup: 0.92, pCancel: 0.04, pGhostAsOwner: 0.03, pLike: 0.25, pAsk: 0.1,
    pChurnDay: 0.005, preferredPack: "token_20", abusive: false,
  },
  churner: {
    name: "churner",
    pPublish: 0.04, pBrowseClaim: 0.2, pBuyPack: 0.4, pSubscribe: 0.15, pMessage: 0.4,
    pCompletePickup: 0.6, pCancel: 0.2, pGhostAsOwner: 0.25, pLike: 0.15, pAsk: 0.05,
    pChurnDay: 0.06, preferredPack: "token_5", abusive: false,
  },
  abuser: {
    name: "abuser",
    pPublish: 0.2, pBrowseClaim: 0.6, pBuyPack: 0.1, pSubscribe: 0.05, pMessage: 0.3,
    pCompletePickup: 0.5, pCancel: 0.3, pGhostAsOwner: 0.4, pLike: 0.05, pAsk: 0.02,
    pChurnDay: 0.02, preferredPack: "token_1", abusive: true,
  },
};

export interface Agent {
  userId: string;
  email: string;
  displayName: string;
  persona: Persona;
  city: string;
  country: string;
  lat: number;
  lng: number;
  urbanAreaId: string | null;
  // mutable runtime state
  alive: boolean;
  premiumSubId: string | null;
  premiumActive: boolean;
  keysBoughtTotal: number;
  lastPurchase: { chargeId: string; paymentIntentId: string; pack: string } | null;
  joinedDay: number;
}

export function pickPersona(rng: Rng, weights: Record<string, number>): PersonaName {
  const entries = Object.entries(weights);
  const total = entries.reduce((s, [, w]) => s + w, 0);
  let r = rng() * total;
  for (const [k, w] of entries) {
    r -= w;
    if (r <= 0) return k as PersonaName;
  }
  return "casual";
}
