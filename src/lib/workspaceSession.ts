type WorkspaceSession = { email: string; role: string; name?: string; id?: string };
export const retiredGuestEmail = 'guest@meetrix.ai';

export function parseWorkspaceSession(value: string | undefined): WorkspaceSession | null {
  if (!value) return null;

  let user: Partial<WorkspaceSession> | null;
  try {
    try {
      user = JSON.parse(value);
    } catch {
      user = JSON.parse(decodeURIComponent(value));
    }
  } catch {
    return null;
  }

  if (typeof user?.email !== 'string' || !user.email.trim()) return null;
  return {
    email: user.email,
    role: typeof user.role === 'string' ? user.role : 'member',
    name: typeof user.name === 'string' ? user.name : undefined,
    id: typeof user.id === 'string' ? user.id : undefined,
  };
}

export function isRetiredGuest(session: WorkspaceSession | null) {
  return session?.role.toLowerCase() === 'guest' || session?.email.toLowerCase() === retiredGuestEmail;
}

export function readWorkspaceSession(value: string | undefined) {
  const session = parseWorkspaceSession(value);
  return isRetiredGuest(session) ? null : session;
}
