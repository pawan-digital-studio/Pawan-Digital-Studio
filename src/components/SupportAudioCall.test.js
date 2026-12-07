import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

let vite
let SupportAudioCallPanel

before(async () => {
  vite = await createServer({
    configFile: './vite.config.js',
    server: { middlewareMode: true },
    appType: 'custom',
  })
  ;({ SupportAudioCallPanel } = await vite.ssrLoadModule(
    '/src/components/SupportAudioCall.jsx',
  ))
})

after(async () => {
  await vite?.close()
})

function renderCallPanel(status, overrides = {}) {
  const callState = {
    status,
    callId: null,
    conversationId: null,
    counterparty: '',
    message: '',
    duration: 0,
    muted: false,
    ...overrides,
  }
  const call = {
    callState,
    visible: status !== 'idle',
    audioRef: { current: null },
    startCall() {},
    acceptCall() {},
    rejectCall() {},
    endCall() {},
    toggleMute() {},
    dismissCall() {},
  }
  return renderToStaticMarkup(createElement(SupportAudioCallPanel, {
    call,
    canStart: true,
  }))
}

test('customer chat header exposes the audio call action before a call starts', () => {
  const html = renderCallPanel('idle')
  assert.match(html, /Call the studio/)
})

test('incoming call UI exposes accept and reject controls', () => {
  const html = renderCallPanel('incoming', { counterparty: 'Studio admin' })
  assert.match(html, /Incoming call/)
  assert.match(html, /Accept audio call/)
  assert.match(html, /Reject audio call/)
})

test('audio call lifecycle exposes clear connecting, connected, busy, and failed states', () => {
  assert.match(renderCallPanel('connecting'), /Connecting/)
  assert.match(renderCallPanel('active'), /Connected/)
  assert.match(renderCallPanel('busy'), /Administrators are busy/)
  assert.match(renderCallPanel('failed'), /Call failed/)
})
