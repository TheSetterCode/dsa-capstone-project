import path from 'node:path';

function parsePort(value) {
  if (value === undefined || value === '') return 3000;
  const port = Number(value);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT must be an integer from 1 to 65535');
  return port;
}

export const config = Object.freeze({
  port: parsePort(process.env.PORT),
  databasePath: process.env.DATABASE_PATH || path.resolve('data/ticketing.db'),
  jwtSecret: process.env.JWT_SECRET,
  ticketTokenSecret: process.env.TICKET_TOKEN_SECRET,
});
