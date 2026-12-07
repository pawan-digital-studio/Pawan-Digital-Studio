import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'

const serverEntry = fileURLToPath(new URL('../src/index.js', import.meta.url))

test('API does not start in a partially initialized state when MongoDB is unavailable', () => {
  const result = spawnSync(process.execPath, [serverEntry], {
    encoding: 'utf8',
    timeout: 15_000,
    env: {
      ...process.env,
      NODE_ENV: 'development',
      PORT: '4001',
      CLIENT_ORIGIN: 'http://localhost:5173',
      MONGODB_URI: 'mongodb://127.0.0.1:1/pds-startup-test',
    },
  })

  assert.equal(result.error, undefined, result.error?.message)
  assert.equal(result.status, 1, result.stderr)
  assert.match(result.stderr, /API startup failed/)
  assert.doesNotMatch(result.stdout, /API listening/)
})
