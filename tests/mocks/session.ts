export const sessionState: { user: null | { id: string; name: string; email: string; isDemo: boolean } } = { user: null };

export async function getSession() {
  return sessionState.user ? { user: sessionState.user } : null;
}
