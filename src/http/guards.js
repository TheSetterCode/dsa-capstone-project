import { DomainError } from '../domain/errors.js';

export async function requireUser(request, authService) {
  const authorization = request.headers.authorization;
  const match = typeof authorization === 'string' && /^Bearer\s+(.+)$/i.exec(authorization);
  if (!match) throw new DomainError('A valid bearer token is required', 'UNAUTHENTICATED');
  return authService.getUserFromToken(match[1]);
}

export function requireRole(user, ...allowedRoles) {
  if (!allowedRoles.includes(user.role)) throw new DomainError('You do not have permission to do this', 'FORBIDDEN');
  return user;
}
