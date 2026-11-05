export type SecurityPreviewState = "default" | "error" | "loading" | "expired";

export type SecurityDialog =
  "lock" | "expiry" | "recovery-confirm" | "recovery-codes" | null;

export type SecurityProfile = {
  displayName: string;
  username: string;
  department: string;
  initials: string;
};
