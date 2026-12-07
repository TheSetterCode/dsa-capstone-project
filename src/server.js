import { createApp } from './http/app.js';
import { config } from './config.js';
import { createSQLiteRepository } from './repositories/sqlite.js';

const server = createApp({ repository: createSQLiteRepository() });
server.listen(config.port, () => {
  console.log(`Ticketing server listening on port ${config.port}`);
});
