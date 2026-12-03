import { DomainError } from '../domain/errors.js';

function compilePath(path) {
  if (typeof path !== 'string' || !path.startsWith('/')) throw new TypeError('Route path must start with /');
  const names = [];
  const pattern = path.split('/').map((part) => {
    if (part.startsWith(':')) {
      names.push(part.slice(1));
      return '([^/]+)';
    }
    return part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }).join('/');
  return { regex: new RegExp(`^${pattern}/?$`), names };
}

export function createRouter() {
  const routes = [];
  return {
    add(method, path, handler) {
      if (typeof method !== 'string' || typeof handler !== 'function') throw new TypeError('Route method and handler are required');
      const compiled = compilePath(path);
      routes.push({ method: method.toUpperCase(), ...compiled, handler });
      return this;
    },
    async dispatch(request) {
      const pathname = new URL(request.url, 'http://localhost').pathname;
      for (const route of routes) {
        if (route.method !== request.method.toUpperCase()) continue;
        const match = route.regex.exec(pathname);
        if (!match) continue;
        const params = {};
        route.names.forEach((name, index) => {
          try { params[name] = decodeURIComponent(match[index + 1]); }
          catch { throw new DomainError('Malformed URL parameter', 'VALIDATION'); }
        });
        return route.handler({ request, params, pathname });
      }
      return null;
    },
  };
}
