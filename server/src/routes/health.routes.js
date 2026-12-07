import { Router } from 'express'
import { env } from '../config/env.js'
import { getDatabaseStatus } from '../database.js'

const router = Router()

router.get('/health', (request, response) => {
  response.status(200).json({
    status: 'ok',
    service: 'api',
  })
})

router.get('/health/ready', (request, response) => {
  if (!env.mongodbUri) {
    return response.status(503).json({
      status: 'not_ready',
      database: {
        status: 'disconnected',
        reason: 'MONGODB_URI is not configured.',
      },
    })
  }

  const database = getDatabaseStatus()
  if (!database.connected) {
    return response.status(503).json({
      status: 'not_ready',
      database: {
        status: database.state,
        reason: 'MongoDB is not connected.',
      },
    })
  }

  return response.status(200).json({
    status: 'ready',
    database: {
      status: 'connected',
    },
  })
})

export default router
