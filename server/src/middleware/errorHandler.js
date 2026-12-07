export function errorHandler(error, request, response, next) {
  if (response.headersSent) {
    return next(error)
  }

  const status = Number(error.statusCode || error.status)
  const statusCode = Number.isInteger(status) && status >= 400 && status < 600
    ? status
    : 500
  const message = statusCode === 400 && error.type === 'entity.parse.failed'
    ? 'Invalid JSON request body.'
    : statusCode === 403
      ? 'Origin is not allowed.'
      : statusCode === 413
        ? 'Request body is too large.'
        : statusCode === 404
          ? 'Route not found.'
          : 'Internal server error.'

  if (statusCode >= 500) {
    console.error('Unhandled API error.', {
      name: error.name,
      code: error.code,
    })
  }

  return response.status(statusCode).json({ error: message })
}
