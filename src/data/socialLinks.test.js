import assert from 'node:assert/strict'
import { test } from 'node:test'
import { contactDetails } from './contact.js'
import { socialLinks } from './socialLinks.js'

test('social links stay disabled while preserving the configured Contact details', () => {
  assert.deepEqual(
    socialLinks.map(({ id }) => id),
    ['instagram', 'facebook', 'youtube', 'linkedin'],
  )
  assert.equal(socialLinks[0].url, 'https://www.instagram.com/pawan.yadav_9/')
  assert.ok(socialLinks.every(({ enabled }) => enabled === false))
  assert.ok(socialLinks.slice(1).every(({ url }) => url === null))
  assert.equal(contactDetails.whatsappUrl, 'https://wa.me/919334294779')
})
