// One error type for the whole backend. The router (http.js) turns it into a JSON response
// with the right HTTP status, so a business rule never fails silently.
export class AppError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const badRequest = (message, details) => new AppError(400, 'VALIDATION_ERROR', message, details);
export const unauthorized = (message = 'Authentication required') => new AppError(401, 'UNAUTHORIZED', message);
export const forbidden = (message = 'You are not allowed to do this') => new AppError(403, 'FORBIDDEN', message);
export const notFound = (what = 'Resource') => new AppError(404, 'NOT_FOUND', `${what} not found`);
export const conflict = (message, details) => new AppError(409, 'CONFLICT', message, details);
// 422 = the request is well formed but breaks a business rule (e.g. skipping a lifecycle step).
export const ruleViolation = (code, message, details) => new AppError(422, code, message, details);
