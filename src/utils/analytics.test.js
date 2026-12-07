import assert from 'node:assert/strict'
import test from 'node:test'
import {
  getAnalyticsConsent,
  isAnalyticsConfigured,
  trackContactSuccess,
  trackMainCtaClick,
  trackPageView,
  trackProjectDemoClick,
  trackWhatsAppClick,
} from './analytics.js'

test('analytics stays disabled and tracking calls are safe without a configured ID', () => {
  assert.equal(isAnalyticsConfigured(), false)
  assert.equal(getAnalyticsConsent(), null)
  assert.doesNotThrow(() => trackPageView('/'))
  assert.doesNotThrow(() => trackContactSuccess())
  assert.doesNotThrow(() => trackWhatsAppClick('contact'))
  assert.doesNotThrow(() => trackProjectDemoClick('urban-threads'))
  assert.doesNotThrow(() => trackMainCtaClick('hero'))
})
