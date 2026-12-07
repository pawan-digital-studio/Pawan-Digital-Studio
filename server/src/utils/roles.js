export const STAFF_ROLES = Object.freeze(['admin', 'owner'])

export function isStaffRole(role) {
  return STAFF_ROLES.includes(role)
}
