import cors from 'cors'
import express from 'express'
import session from 'express-session'
import rateLimit from 'express-rate-limit'
import helmet from 'helmet'
import { env } from './config/env.js'
import { getDatabaseStatus } from './database.js'
import { errorHandler } from './middleware/errorHandler.js'
import { notFound } from './middleware/notFound.js'
import './models/Owner.js'
import assistantHandler from '../../api/assistant.js'
import adminRoutes from './routes/admin.routes.js'
import authRoutes from './routes/auth.routes.js'
import enquiryRoutes from './routes/enquiry.routes.js'
import healthRoutes from './routes/health.routes.js'
import supportRoutes from './routes/support.routes.js'

const sessionLifetimeMs = 7 * 24 * 60 * 60 * 1000

export function createApp(sessionStore = null) {
  const app = express()

  app.disable('x-powered-by')
  app.set('trust proxy', env.nodeEnv === 'production' ? 1 : false)
  app.use(helmet())
  app.use(cors({
    origin(origin, callback) {
      if (!origin || origin === env.clientOrigin) {
        return callback(null, true)
      }

      const error = new Error('Origin is not allowed.')
      error.status = 403
      return callback(error)
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  }))
  app.use('/api', rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 100,
    standardHeaders: true,
    legacyHeaders: false,
    handler(request, response) {
      response.status(429).json({ error: 'Too many requests. Please try again later.' })
    },
  }))
  app.use(express.json({ limit: '1mb' }))
  app.use('/api', healthRoutes)
  app.use('/api/enquiries', enquiryRoutes)
  app.post('/api/assistant', assistantHandler)

  const requireSessionStore = (request, response, next) => {
    if (!sessionStore || !getDatabaseStatus().connected) {
      return response.status(503).json({ error: 'Authentication service is unavailable.' })
    }
    return next()
  }
  const disableProtectedApiCaching = (request, response, next) => {
    response.set('Cache-Control', 'no-store')
    return next()
  }
  const apiSession = sessionStore
    ? session({
      name: 'pds.sid',
      secret: env.sessionSecret,
      store: sessionStore,
      resave: false,
      saveUninitialized: false,
      cookie: {
        path: '/api',
        httpOnly: true,
        secure: env.nodeEnv === 'production',
        sameSite: env.sessionCookieSameSite,
        maxAge: sessionLifetimeMs,
      },
    })
    : (request, response, next) => next()
  app.locals.apiSession = apiSession

  app.use(
    '/api/auth',
    requireSessionStore,
    disableProtectedApiCaching,
    apiSession,
    authRoutes,
  )
  app.use(
    '/api/admin',
    requireSessionStore,
    disableProtectedApiCaching,
    apiSession,
    adminRoutes,
  )
  app.use(
    '/api/support',
    requireSessionStore,
    disableProtectedApiCaching,
    apiSession,
    supportRoutes,
  )
  app.use(notFound)
  app.use(errorHandler)

  return app
}

export default createApp()
