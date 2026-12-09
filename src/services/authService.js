import { newId } from '../domain/ids.js';
import { DomainError } from '../domain/errors.js';
import { hashPassword, verifyPassword } from '../lib/password.js';
import { signToken, verifyToken } from '../lib/token.js';

// Public signup cannot create privileged staff accounts.
const signupRoles = new Set(['attendee', 'organizer']);
const fail = (message, code) => { throw new DomainError(message, code); };

function publicUser(user) {
  return { id: user.id, name: user.name, email: user.email, role: user.role, createdAt: user.createdAt };
}

function validateEmail(email) {
  if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) fail('A valid email is required', 'VALIDATION');
  return email.trim().toLowerCase();
}

export function createAuthService(repository) {
  return {
    async signup(details = {}) {
      if (!details || typeof details !== 'object' || Array.isArray(details)) fail('Signup details are required', 'VALIDATION');
      const { email, password, role = 'attendee', name } = details;
      const normalizedEmail = validateEmail(email);
      if (typeof password !== 'string' || password.length < 8) fail('Password must contain at least 8 characters', 'VALIDATION');
      if (!signupRoles.has(role)) fail('Role must be attendee or organizer', 'VALIDATION');
      const existing = await repository.getUserByEmail(normalizedEmail);
      if (existing) fail('This email is already registered', 'EMAIL_TAKEN');
      const user = {
        id: newId(), name: typeof name === 'string' && name.trim() ? name.trim() : normalizedEmail.split('@')[0],
        email: normalizedEmail, passwordHash: await hashPassword(password), role, createdAt: new Date().toISOString(),
      };
      try {
        const saved = await repository.createUser(user);
        if (!saved) fail('This email is already registered', 'EMAIL_TAKEN');
      } catch (error) {
        if (error.code === 'SQLITE_CONSTRAINT_UNIQUE' || error.code === 'SQLITE_CONSTRAINT_PRIMARYKEY') fail('This email is already registered', 'EMAIL_TAKEN');
        throw error;
      }
      const safeUser = publicUser(user);
      return { user: safeUser, token: signToken(safeUser) };
    },
    async login(credentials = {}) {
      if (!credentials || typeof credentials !== 'object' || Array.isArray(credentials)) fail('Login details are required', 'VALIDATION');
      const { email, password } = credentials;
      const normalizedEmail = validateEmail(email);
      if (typeof password !== 'string') fail('Email or password is incorrect', 'INVALID_CREDENTIALS');
      const user = await repository.getUserByEmail(normalizedEmail);
      const valid = user?.passwordHash ? await verifyPassword(password, user.passwordHash) : false;
      if (!valid) fail('Email or password is incorrect', 'INVALID_CREDENTIALS');
      const safeUser = publicUser(user);
      return { user: safeUser, token: signToken(safeUser) };
    },
    async getUserFromToken(token) {
      const claims = verifyToken(token);
      const user = await repository.getUser(claims.sub);
      if (!user) fail('A valid bearer token is required', 'UNAUTHENTICATED');
      return publicUser(user);
    },
    async getUserById(id) {
      const user = await repository.getUser(id);
      return user ? publicUser(user) : null;
    },
  };
}
