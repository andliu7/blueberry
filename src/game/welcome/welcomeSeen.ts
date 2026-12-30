/** When the welcome sheet was last on screen. One key on this device, shared by its tabs. */
export const WELCOME_SEEN_KEY = "blueberry.welcomeSeen.v1";

export function welcomeSeenAt(): string | null {
  try {
    const at = localStorage.getItem(WELCOME_SEEN_KEY);
    return at !== null && Number.isFinite(Date.parse(at)) ? at : null;
  } catch {
    return null;
  }
}

export function markWelcomeSeen(at: string): void {
  try {
    localStorage.setItem(WELCOME_SEEN_KEY, at);
  } catch {
    /* Storage is blocked: the sheet may show again on the next open. */
  }
}
