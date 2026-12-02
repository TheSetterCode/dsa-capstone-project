export class DomainError extends Error {
  constructor(message, code = 'VALIDATION') {
    if (typeof message !== 'string' || message.trim().length === 0) {
      throw new TypeError('DomainError message must be a non-empty string');
    }
    if (typeof code !== 'string' || code.trim().length === 0) {
      throw new TypeError('DomainError code must be a non-empty string');
    }

    super(message);
    this.name = 'DomainError';
    this.code = code;
  }
}
