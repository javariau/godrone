import cors from 'cors'
import express from 'express'
import helmet from 'helmet'
import { env } from './config/env.js'
import { healthRouter } from './routes/health.js'
import { authRouter } from './routes/auth.js'

const app = express()

app.use(helmet())
app.use(cors({ origin: env.corsOrigin }))
app.use(express.json({ limit: '16kb' }))
app.use('/api/health', healthRouter)
app.use('/api/auth', authRouter)

app.listen(env.port, () => {
  console.log(`Food Drone backend listening on http://localhost:${env.port}`)
})
