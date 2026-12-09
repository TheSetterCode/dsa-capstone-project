import { createApp } from './http/app.js';
import { config } from './config.js';
import { createSQLiteRepository } from './repositories/sqlite.js';
import { createMockPaymentGateway } from './lib/mockPaymentGateway.js';
import { runMaintenance } from './jobs/maintenance.js';

if (!config.jwtSecret || config.jwtSecret.length < 32) {
  throw new Error('Set JWT_SECRET to a secret with at least 32 characters before starting the server.');
}
if (!config.ticketTokenSecret || config.ticketTokenSecret.length < 32 || config.ticketTokenSecret === config.jwtSecret) {
  throw new Error('Set TICKET_TOKEN_SECRET to a different secret with at least 32 characters before starting the server.');
}

const repository = createSQLiteRepository();
const paymentGateway = createMockPaymentGateway();
const server = createApp({ repository, paymentGateway, ticketTokenSecret: config.ticketTokenSecret });
const maintenanceTimer = setInterval(() => {
  runMaintenance(repository).catch((error) => console.error('Maintenance job failed:', error.message));
}, 30_000);
maintenanceTimer.unref();
server.listen(config.port, () => {
  console.log(`Ticketing server listening on port ${config.port}`);
});
