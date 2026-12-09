import { createApp } from './http/app.js';
import { config } from './config.js';
import { createSQLiteRepository } from './repositories/sqlite.js';

if (!config.jwtSecret || config.jwtSecret.length < 32) {
  throw new Error('Set JWT_SECRET to a secret with at least 32 characters before starting the server.');
}

const server = createApp({ repository: createSQLiteRepository() });
server.listen(config.port, () => {
  console.log(`Ticketing server listening on port ${config.port}`);
});
