import { useCallback, useEffect, useRef, useState } from 'react'

const initialCallState = {
  status: 'idle',
  callId: null,
  conversationId: null,
  counterparty: '',
  message: '',
  duration: 0,
  muted: false,
}

function emitWithAck(socket, eventName, payload) {
  return new Promise((resolve, reject) => {
    socket.timeout(8000).emit(eventName, payload, (timeoutError, result) => {
      if (timeoutError) {
        reject(new Error('The server did not respond. Please try again.'))
      } else if (!result?.ok) {
        const error = new Error(result?.error || 'The call request failed.')
        error.status = result?.status
        reject(error)
      } else {
        resolve(result)
      }
    })
  })
}

export function useSupportAudioCall({ socket, role, conversationId }) {
  const [callState, setCallState] = useState(initialCallState)
  const [remoteStream, setRemoteStream] = useState(null)
  const peerRef = useRef(null)
  const localStreamRef = useRef(null)
  const callIdRef = useRef(null)
  const callInfoRef = useRef(null)
  const pendingAcceptedRef = useRef(null)
  const pendingCandidatesRef = useRef([])
  const connectionRecoveryTimerRef = useRef(null)
  const callStateRef = useRef(callState)
  const audioRef = useRef(null)
  callStateRef.current = callState

  const releaseMedia = useCallback(() => {
    peerRef.current?.close()
    peerRef.current = null
    window.clearTimeout(connectionRecoveryTimerRef.current)
    connectionRecoveryTimerRef.current = null
    localStreamRef.current?.getTracks().forEach((track) => track.stop())
    localStreamRef.current = null
    pendingCandidatesRef.current = []
    setRemoteStream(null)
  }, [])

  const finishLocally = useCallback((message, status = 'ended') => {
    releaseMedia()
    callIdRef.current = null
    callInfoRef.current = null
    pendingAcceptedRef.current = null
    setCallState({
      ...initialCallState,
      status,
      message,
    })
  }, [releaseMedia])

  const setupPeer = useCallback((info) => {
    if (!localStreamRef.current || peerRef.current) return peerRef.current
    const peer = new RTCPeerConnection({ iceServers: info.iceServers })
    peerRef.current = peer
    localStreamRef.current.getTracks().forEach((track) => {
      peer.addTrack(track, localStreamRef.current)
    })
    peer.onicecandidate = (event) => {
      if (!socket?.connected || callIdRef.current !== info.callId) return
      socket.emit('call:ice', {
        callId: info.callId,
        candidate: event.candidate?.toJSON() || null,
      }, (result) => {
        if (result && !result.ok) {
          finishLocally(result.error || 'Call signaling failed.', 'failed')
        }
      })
    }
    peer.ontrack = (event) => {
      const stream = event.streams[0] || new MediaStream([event.track])
      setRemoteStream(stream)
    }
    peer.onconnectionstatechange = () => {
      if (peer.connectionState === 'connected') {
        window.clearTimeout(connectionRecoveryTimerRef.current)
        setCallState((current) => ({ ...current, status: 'active', message: '' }))
      }
      if (peer.connectionState === 'disconnected') {
        window.clearTimeout(connectionRecoveryTimerRef.current)
        connectionRecoveryTimerRef.current = window.setTimeout(() => {
          if (peer.connectionState !== 'disconnected') return
          socket?.emit('call:end', { callId: info.callId, reason: 'failed' })
          finishLocally('The audio connection was lost.', 'failed')
        }, 10_000)
      }
      if (peer.connectionState === 'failed') {
        window.clearTimeout(connectionRecoveryTimerRef.current)
        socket?.emit('call:end', { callId: info.callId, reason: 'failed' })
        finishLocally('The audio connection failed. Please try again.', 'failed')
      }
    }
    setCallState((current) => ({ ...current, status: 'connecting', message: '' }))
    return peer
  }, [finishLocally, socket])

  const applyAccepted = useCallback(async (info) => {
    if (!callIdRef.current || callIdRef.current !== info.callId) return
    callInfoRef.current = info
    const peer = setupPeer(info)
    if (!peer || role !== 'customer') return

    try {
      const offer = await peer.createOffer()
      await peer.setLocalDescription(offer)
      await emitWithAck(socket, 'call:offer', {
        callId: info.callId,
        description: { type: offer.type, sdp: offer.sdp },
      })
    } catch (error) {
      socket.emit('call:end', { callId: info.callId, reason: 'failed' })
      finishLocally(error.message || 'Could not start the audio connection.', 'failed')
    }
  }, [finishLocally, role, setupPeer, socket])

  useEffect(() => {
    if (!socket) return undefined

    const handleIncoming = (info) => {
      if (role !== 'admin') return
      callIdRef.current = info.callId
      callInfoRef.current = info
      setCallState({
        ...initialCallState,
        status: 'incoming',
        callId: info.callId,
        conversationId: info.conversationId,
        counterparty: info.customerName || 'Customer',
        message: 'Incoming audio call',
      })
    }
    const handleAccepted = (info) => {
      if (callIdRef.current !== info.callId) {
        if (role === 'customer' && callStateRef.current.status === 'requesting') {
          pendingAcceptedRef.current = info
        }
        return
      }
      setCallState((current) => ({
        ...current,
        status: 'connecting',
        message: 'Connecting audio…',
      }))
      void applyAccepted(info)
    }
    const handleOffer = async (signal) => {
      if (
        role !== 'admin' ||
        callIdRef.current !== signal.callId ||
        !callInfoRef.current
      ) return
      try {
        const peer = setupPeer(callInfoRef.current)
        if (!peer) throw new Error('Could not create the audio connection.')
        await peer.setRemoteDescription(signal.description)
        for (const candidate of pendingCandidatesRef.current) {
          await peer.addIceCandidate(candidate)
        }
        pendingCandidatesRef.current = []
        const answer = await peer.createAnswer()
        await peer.setLocalDescription(answer)
        await emitWithAck(socket, 'call:answer', {
          callId: signal.callId,
          description: { type: answer.type, sdp: answer.sdp },
        })
      } catch (error) {
        socket.emit('call:end', { callId: signal.callId, reason: 'failed' })
        finishLocally(error.message || 'Could not answer the audio call.', 'failed')
      }
    }
    const handleAnswer = async (signal) => {
      if (
        role !== 'customer' ||
        callIdRef.current !== signal.callId ||
        !peerRef.current
      ) return
      try {
        await peerRef.current.setRemoteDescription(signal.description)
        for (const candidate of pendingCandidatesRef.current) {
          await peerRef.current.addIceCandidate(candidate)
        }
        pendingCandidatesRef.current = []
      } catch {
        socket.emit('call:end', { callId: signal.callId, reason: 'failed' })
        finishLocally('Could not establish the audio connection.', 'failed')
      }
    }
    const handleIce = async (signal) => {
      if (callIdRef.current !== signal.callId || !signal.candidate) return
      const candidate = new RTCIceCandidate(signal.candidate)
      const peer = peerRef.current
      if (!peer?.remoteDescription) {
        pendingCandidatesRef.current.push(candidate)
        return
      }
      try {
        await peer.addIceCandidate(candidate)
      } catch {
        socket.emit('call:end', { callId: signal.callId, reason: 'failed' })
        finishLocally('Could not establish the audio connection.', 'failed')
      }
    }
    const handleEnded = (event) => {
      if (callIdRef.current !== event.callId) return
      const outcomes = {
        declined: {
          message: 'The administrator declined the call.',
          status: 'rejected',
        },
        timeout: {
          message: 'No administrator answered. Please try again later.',
          status: 'ended',
        },
        offline: {
          message: 'No administrator is online right now.',
          status: 'offline',
        },
        busy: {
          message: 'All administrators are busy. Please try again shortly.',
          status: 'busy',
        },
        disconnected: {
          message: 'The other participant disconnected.',
          status: 'failed',
        },
      }
      const outcome = outcomes[event.reason] || { message: 'Call ended.', status: 'ended' }
      finishLocally(outcome.message, outcome.status)
    }
    const handleDisconnect = () => {
      if (callIdRef.current) finishLocally('Connection lost. The call has ended.', 'failed')
    }

    socket.on('call:incoming', handleIncoming)
    socket.on('call:accepted', handleAccepted)
    socket.on('call:offer', handleOffer)
    socket.on('call:answer', handleAnswer)
    socket.on('call:ice', handleIce)
    socket.on('call:ended', handleEnded)
    socket.on('disconnect', handleDisconnect)

    return () => {
      socket.off('call:incoming', handleIncoming)
      socket.off('call:accepted', handleAccepted)
      socket.off('call:offer', handleOffer)
      socket.off('call:answer', handleAnswer)
      socket.off('call:ice', handleIce)
      socket.off('call:ended', handleEnded)
      socket.off('disconnect', handleDisconnect)
      if (callIdRef.current && socket.connected) {
        socket.emit('call:end', { callId: callIdRef.current })
      }
      releaseMedia()
    }
  }, [applyAccepted, finishLocally, releaseMedia, role, setupPeer, socket])

  useEffect(() => {
    let timer
    if (callState.status === 'active') {
      timer = window.setInterval(() => {
        setCallState((current) => ({ ...current, duration: current.duration + 1 }))
      }, 1000)
    }
    return () => window.clearInterval(timer)
  }, [callState.status])

  useEffect(() => {
    if (audioRef.current) audioRef.current.srcObject = remoteStream
  }, [remoteStream])

  async function getMicrophone() {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Audio calling is not supported by this browser.')
    }
    return navigator.mediaDevices.getUserMedia({ audio: true, video: false })
  }

  async function startCall() {
    if (!socket?.connected || !conversationId || callState.status === 'requesting') return
    setCallState({ ...initialCallState, status: 'requesting', message: 'Requesting microphone access…' })
    try {
      localStreamRef.current = await getMicrophone()
      const result = await emitWithAck(socket, 'call:request', { conversationId })
      callIdRef.current = result.callId
      callInfoRef.current = result
      setCallState({
        ...initialCallState,
        status: 'ringing',
        callId: result.callId,
        counterparty: 'Studio team',
        message: 'Calling the studio team…',
      })
      if (pendingAcceptedRef.current?.callId === result.callId) {
        const accepted = pendingAcceptedRef.current
        pendingAcceptedRef.current = null
        await applyAccepted(accepted)
      }
    } catch (error) {
      finishLocally(
        error.message || 'Could not start the call.',
        ['busy', 'offline'].includes(error.status) ? error.status : 'failed',
      )
    }
  }

  async function acceptCall() {
    const info = callInfoRef.current
    if (!info || !socket?.connected) return
    try {
      setCallState((current) => ({ ...current, status: 'requesting', message: 'Requesting microphone access…' }))
      localStreamRef.current = await getMicrophone()
      await emitWithAck(socket, 'call:accept', { callId: info.callId })
    } catch (error) {
      if (socket.connected) {
        await emitWithAck(socket, 'call:reject', {
          callId: info.callId,
          reason: 'media-unavailable',
        }).catch(() => {})
      }
      finishLocally(error.message || 'Could not accept the call.', 'failed')
    }
  }

  async function rejectCall() {
    const callId = callIdRef.current
    if (!callId) return
    try {
      await emitWithAck(socket, 'call:reject', { callId, reason: 'declined' })
    } catch (error) {
      setCallState((current) => ({ ...current, message: error.message }))
    } finally {
      finishLocally('You declined the incoming call.', 'rejected')
    }
  }

  async function endCall() {
    const callId = callIdRef.current
    if (!callId) return
    try {
      await emitWithAck(socket, 'call:end', { callId })
    } catch {
      // The local media must still be released if the server is unreachable.
    } finally {
      finishLocally('Call ended.', 'ended')
    }
  }

  function dismissCall() {
    if (callIdRef.current) return
    setCallState(initialCallState)
  }

  function toggleMute() {
    const stream = localStreamRef.current
    if (!stream) return
    const nextMuted = !callState.muted
    stream.getAudioTracks().forEach((track) => { track.enabled = !nextMuted })
    setCallState((current) => ({ ...current, muted: nextMuted }))
  }

  const visible = callState.status !== 'idle'
  return {
    callState,
    visible,
    audioRef,
    startCall,
    acceptCall,
    rejectCall,
    endCall,
    toggleMute,
    dismissCall,
  }
}
