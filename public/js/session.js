const sessionKey = 'ticketly-session';

export function saveSession({ token, user }) {
  sessionStorage.setItem(sessionKey, JSON.stringify({ token, user }));
}

export function getSession() {
  try {
    const value = JSON.parse(sessionStorage.getItem(sessionKey) ?? 'null');
    return value && typeof value.token === 'string' && value.user ? value : null;
  } catch {
    return null;
  }
}

export function getToken() { return getSession()?.token ?? null; }
export function getUser() { return getSession()?.user ?? null; }
export function clearSession() { sessionStorage.removeItem(sessionKey); }
