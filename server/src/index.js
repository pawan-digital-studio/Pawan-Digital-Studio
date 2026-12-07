import { createServer } from 'node:http'
import mongoose from 'mongoose'
import MongoStore from 'connect-mongo'
import { createApp } from './app.js'
import { env } from './config/env.js'
import { connectDatabase } from './database.js'
import { attachSupportChat } from './realtime/supportChat.js'

const sessionLifetimeSeconds = 7 * 24 * 60 * 60

async function startServer() {
  if (env.mongodbUri) {
    await connectDatabase()
  } else {
    console.warn('MONGODB_URI is not configured; database readiness will remain unavailable.')
  }

  const sessionStore = mongoose.connection.readyState === 1
    ? MongoStore.create({
      client: mongoose.connection.getClient(),
      collectionName: 'sessions',
      ttl: sessionLifetimeSeconds,
    })
    : null
  const app = createApp(sessionStore)
  const server = createServer(app)
  const supportIo = sessionStore
    ? attachSupportChat(server, app.locals.apiSession, sessionStore)
    : null
  app.locals.supportIo = supportIo

  server.listen(env.port, () => {
    console.info(`API listening on port ${env.port}.`)
  })

  server.on('error', (error) => {
    console.error('API server failed to start.', {
      name: error.name,
      code: error.code,
    })
    process.exitCode = 1
  })

  let shuttingDown = false
  const shutdown = (signal) => {
    if (shuttingDown) {
      return
    }
    shuttingDown = true
    console.info(`Received ${signal}; shutting down API.`)

    const closeServer = (callback) => {
      if (supportIo) {
        supportIo.close(callback)
      } else {
        server.close(callback)
      }
    }
    closeServer(async () => {
      try {
        await mongoose.disconnect()
        console.info('API shutdown complete.')
      } catch (error) {
        console.error('Database shutdown failed.', {
          name: error.name,
          code: error.code,
        })
        process.exitCode = 1
      }
    })
  }

  process.on('SIGINT', () => shutdown('SIGINT'))
  process.on('SIGTERM', () => shutdown('SIGTERM'))
}

startServer().catch(async (error) => {
  console.error('API startup failed.', {
    name: error.name,
    code: error.code,
  })
  await mongoose.disconnect()
  process.exitCode = 1
})
