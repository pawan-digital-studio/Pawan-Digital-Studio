export function normalizeIndianMobile(value) {
  return value.replace(/[\s-]/g, '')
}

export function getIndianMobileValidationError(value) {
  const normalized = normalizeIndianMobile(value)

  if (!/^\d+$/.test(normalized)) {
    return 'Use digits only; spaces and hyphens are removed automatically.'
  }
  if (normalized.length !== 10) {
    return 'Enter exactly 10 digits for an Indian mobile number.'
  }
  if (/^(\d)\1{9}$/.test(normalized)) {
    return 'Repeated-digit numbers are not valid mobile numbers.'
  }
  if (!/^[6-9]/.test(normalized)) {
    return 'Indian mobile numbers must start with 6, 7, 8, or 9.'
  }

  return ''
}

export function isValidIndianMobile(value) {
  return getIndianMobileValidationError(value) === ''
}
