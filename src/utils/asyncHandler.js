'use strict';

/**
 * Wraps an async Express route handler so that any thrown error or rejected
 * promise is forwarded to Express's global error handler via next(err).
 *
 * Usage:
 *   router.get('/path', asyncHandler(async (req, res) => { ... }));
 */
const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

module.exports = asyncHandler;
