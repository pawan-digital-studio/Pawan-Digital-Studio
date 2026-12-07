export function authorizeRole(...roles) {
  return (request, response, next) => {
    if (!request.user || !roles.includes(request.user.role)) {
      return response.status(403).json({ error: 'You are not authorized to access this resource.' })
    }

    return next()
  }
}

export const requireCustomer = authorizeRole('customer')
export const requireAdmin = authorizeRole('admin', 'owner')
export const requireOwner = authorizeRole('owner')
