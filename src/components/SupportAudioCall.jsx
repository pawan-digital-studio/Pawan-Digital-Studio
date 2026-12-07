import { LoaderCircle, Mic, MicOff, Phone, PhoneOff, Volume2 } from 'lucide-react'
import './SupportAudioCall.css'

function formatDuration(seconds) {
  const minutes = Math.floor(seconds / 60).toString().padStart(2, '0')
  const remainder = (seconds % 60).toString().padStart(2, '0')
  return `${minutes}:${remainder}`
}

const statusLabels = {
  requesting: 'Requesting microphone',
  ringing: 'Calling',
  incoming: 'Incoming call',
  connecting: 'Connecting',
  active: 'Connected',
  rejected: 'Call rejected',
  busy: 'Administrators are busy',
  offline: 'Team offline',
  failed: 'Call failed',
  ended: 'Call ended',
}

export function SupportAudioCallPanel({
  call,
  canStart = false,
  disabled = false,
}) {
  const { callState } = call
  return (
    <div className="support-audio-call">
      {canStart && !call.visible && (
        <button
          className="support-audio-call-start"
          disabled={disabled}
          onClick={call.startCall}
          type="button"
        >
          <Phone size={15} /> Call the studio
        </button>
      )}
      {call.visible && (
        <section className={`support-audio-call-panel is-${callState.status}`} aria-live="polite">
          <audio autoPlay ref={call.audioRef} />
          <div className="support-audio-call-copy">
            <Volume2 size={16} aria-hidden="true" />
            <span>
              <strong>
                {callState.status === 'incoming'
                  ? statusLabels.incoming
                  : callState.counterparty || statusLabels[callState.status] || 'Audio call'}
              </strong>
              <small>
                {callState.status === 'active'
                  ? formatDuration(callState.duration)
                  : callState.message || statusLabels[callState.status] || 'Call in progress'}
              </small>
            </span>
          </div>
          {callState.status === 'incoming' ? (
            <div className="support-audio-call-actions">
              <button
                aria-label="Accept audio call"
                className="is-accept"
                onClick={call.acceptCall}
                type="button"
              >
                <Phone size={15} />
              </button>
              <button
                aria-label="Reject audio call"
                className="is-end"
                onClick={call.rejectCall}
                type="button"
              >
                <PhoneOff size={15} />
              </button>
            </div>
          ) : ['requesting', 'ringing', 'connecting', 'active'].includes(callState.status) ? (
            <div className="support-audio-call-actions">
              {callState.status === 'active' ? (
                <button
                  aria-label={callState.muted ? 'Unmute microphone' : 'Mute microphone'}
                  onClick={call.toggleMute}
                  type="button"
                >
                  {callState.muted ? <MicOff size={15} /> : <Mic size={15} />}
                </button>
              ) : (
                <LoaderCircle aria-label="Connecting" className="support-audio-call-spinner" size={16} />
              )}
              <button
                aria-label="End audio call"
                className="is-end"
                onClick={call.endCall}
                type="button"
              >
                <PhoneOff size={15} />
              </button>
            </div>
          ) : (
            <button
              aria-label="Dismiss call status"
              className="support-audio-call-dismiss"
              onClick={call.dismissCall}
              type="button"
            >
              Close
            </button>
          )}
        </section>
      )}
    </div>
  )
}
