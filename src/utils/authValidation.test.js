import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  validatePasswordConfirmation,
  validateRegistrationInput,
} from './authValidation.js'

const validRegistration = {
  name: 'Ada Lovelace',
  email: 'ada@example.com',
  phone: '9876543210',
  password: 'a secure password',
  confirmPassword: 'a secure password',
}

test('registration validation accepts valid customer details', () => {
  assert.equal(validateRegistrationInput(validRegistration), '')
})

test('registration validation rejects invalid name, email, phone length, and password length', () => {
  assert.match(
    validateRegistrationInput({ ...validRegistration, name: 'A' }),
    /name between 2 and 100/,
  )
  assert.match(
    validateRegistrationInput({ ...validRegistration, email: 'not-an-email' }),
    /valid email/,
  )
  assert.match(
    validateRegistrationInput({ ...validRegistration, phone: '1'.repeat(25) }),
    /Phone number/,
  )
  assert.match(
    validateRegistrationInput({ ...validRegistration, password: 'short' }),
    /password between 12 and 128/,
  )
})

test('registration and reset validation reject mismatched passwords', () => {
  assert.match(
    validateRegistrationInput({
      ...validRegistration,
      confirmPassword: 'another password',
    }),
    /passwords do not match/,
  )
  assert.match(
    validatePasswordConfirmation('a secure password', 'different password'),
    /passwords do not match/,
  )
})
