export type ErrorCode =
  | 'MALFORMED'
  | 'UNSUPPORTED'
  | 'INVALID_SIGNATURE'
  | 'EXPIRED'
  | 'NOT_YET_VALID'
  | 'INVALID_CLAIM'
  | 'INVALID_AUDIENCE'
  | 'INVALID_SUBJECT'
  | 'WRONG_EXECUTOR'
  | 'UNAVAILABLE_PROOF'
  | 'COMMAND_NOT_COVERED'
  | 'POLICY_VIOLATION'
  | 'REVOKED'
  | 'REVOCATION_UNKNOWN'
  | 'REPLAYED'
  | 'SPENDING_LIMIT_MISSING'
  | 'SPENDING_LIMIT_EXCEEDED';

/** Every rejection carries a stable code. Absence of a thrown error is the only success signal. */
export class AuthorizationError extends Error {
  override readonly name = 'AuthorizationError';
  readonly code: ErrorCode;

  constructor(code: ErrorCode, message: string, options?: ErrorOptions) {
    super(message, options);
    this.code = code;
  }
}
