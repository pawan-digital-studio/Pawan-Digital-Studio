
import { io } from 'socket.io-client'

const apiOrigin = import.meta.env.DEV
  ? (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '')
  : ''

export function createSupportSocket() {
  return io(apiOrigin || window.location.origin, {
    autoConnect: false,
    path: '/api/socket.io',
    withCredentials: true,
    transports: ['polling'],
  })
}
