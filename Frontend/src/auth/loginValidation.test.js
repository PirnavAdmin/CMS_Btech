import test from 'node:test'
import assert from 'node:assert/strict'
import { validateLogin } from './loginValidation.js'

const validate = (identifier, password = 'x') => validateLogin({ identifier, password })

test('login accepts registered identifier formats and existing password lengths', () => {
  for (const identifier of ['9876543210', 'student@college.edu.in', 'REG-2026-227263']) {
    assert.deepEqual(validate(identifier), { identifier: '', password: '' })
  }
})

test('login reports missing and malformed identifier values precisely', () => {
  assert.match(validate(' ').identifier, /registered mobile number, email ID or student ID/)
  assert.match(validate('987654321').identifier, /valid 10-digit Indian mobile/)
  assert.match(validate('98765432101').identifier, /valid 10-digit Indian mobile/)
  assert.match(validate('11111111111111111111111111').identifier, /valid 10-digit Indian mobile/)
  assert.match(validate('9999999999').identifier, /valid 10-digit Indian mobile/)
  assert.match(validate('student@college').identifier, /valid email address/)
})

test('login requires a password without applying password-creation rules', () => {
  assert.equal(validate('student@college.edu.in', '').password, 'Password is required.')
  assert.equal(validate('student@college.edu.in', 'old').password, '')
})
