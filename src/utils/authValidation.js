export function validateRegistrationInput({
  name,
  email,
  phone,
  password,
  confirmPassword,
}) {
  const normalizedName = name.trim()
  const normalizedEmail = email.trim()
  const normalizedPhone = phone.trim()

  if (normalizedName.length < 2 || normalizedName.length > 100) {
    return 'Enter a name between 2 and 100 characters.'
  }
  if (
    normalizedEmail.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)
  ) {
    return 'Enter a valid email address.'
  }
  if (normalizedPhone.length > 24) {
    return 'Phone number must be 24 characters or fewer.'
  }
  if (password.length < 12 || password.length > 128) {
    return 'Choose a password between 12 and 128 characters.'
  }
  if (password !== confirmPassword) {
    return 'Your passwords do not match.'
  }

  return ''
}

export function validatePasswordConfirmation(password, confirmPassword) {
  if (password.length < 12 || password.length > 128) {
    return 'Choose a password between 12 and 128 characters.'
  }
  if (password !== confirmPassword) {
    return 'Your passwords do not match.'
  }

  return ''
}
