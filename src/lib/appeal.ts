// Lightweight global event-based opener for the appeal dialog.
// Any component can call openAppeal({...}) to prompt the user to file an appeal
// for a moderation decision without prop-drilling.

export type AppealKind = "item" | "message";

export interface OpenAppealPayload {
  decisionId: string;
  kind: AppealKind;
  // Optional context shown to the user inside the dialog
  reason?: string;
  surface?: string;
}

export const APPEAL_EVENT = "lovable:open-appeal";

export function openAppeal(payload: OpenAppealPayload) {
  window.dispatchEvent(new CustomEvent<OpenAppealPayload>(APPEAL_EVENT, { detail: payload }));
}