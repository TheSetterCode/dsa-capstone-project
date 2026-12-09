import { requireUser } from '../http/guards.js';

export function registerAuthRoutes(router, authService) {
  router.add('POST', '/api/auth/signup', async ({ request }) => ({
    status: 201,
    body: await authService.signup(request.body),
  }));
  router.add('POST', '/api/auth/login', async ({ request }) => ({
    status: 200,
    body: await authService.login(request.body),
  }));
  router.add('GET', '/api/auth/me', async ({ request }) => ({
    status: 200,
    body: { user: await requireUser(request, authService) },
  }));
}
