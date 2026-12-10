import 'dotenv/config'
import { createApp } from './app.js'
import { loadConfig } from './config.js'
import { pool } from './db/pool.js'
import { createEmailService } from './email/emailService.js'

const config = loadConfig()
const app = createApp(config, pool, createEmailService(config))
const server = app.listen(config.PORT, () => {
  console.info(`SMEFlow API listening on port ${config.PORT}.`)
})

async function shutdown(signal: string) {
  console.info(`Received ${signal}; shutting down API.`)
  server.close(async (error) => {
    if (error) {
      console.error('API server shutdown failed.', error)
      process.exitCode = 1
    }
    try {
      await pool.end()
    } catch (poolError) {
      console.error('Database pool shutdown failed.', poolError)
      process.exitCode = 1
    }
  })
}

process.on('SIGINT', () => void shutdown('SIGINT'))
process.on('SIGTERM', () => void shutdown('SIGTERM'))
