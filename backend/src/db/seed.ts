import 'dotenv/config'
import argon2 from 'argon2'
import { pool } from './pool.js'

async function seed() {
  if (process.env.NODE_ENV === 'production') throw new Error('Demo seed data is not allowed in production.')
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const passwordHash = await argon2.hash('DemoSecure2026', { type: argon2.argon2id })
    const user = await client.query<{ id: string }>(
      `INSERT INTO users(full_name,email,password_hash,email_verified_at)
       VALUES ('Akosua Mensah','demo@smeflow.local',$1,now())
       ON CONFLICT (email) DO UPDATE SET updated_at=now()
       RETURNING id`,
      [passwordHash],
    )
    const business = await client.query<{ id: string }>(
      `INSERT INTO businesses(name,business_type) VALUES ('Akosua’s Crafts','Retail & Craft')
       ON CONFLICT DO NOTHING RETURNING id`,
    )
    let businessId = business.rows[0]?.id
    if (!businessId) {
      const existing = await client.query<{ id: string }>('SELECT id FROM businesses WHERE name=$1 LIMIT 1', ['Akosua’s Crafts'])
      businessId = existing.rows[0]!.id
    }
    await client.query(
      `INSERT INTO business_members(business_id,user_id,role) VALUES ($1,$2,'Owner')
       ON CONFLICT (business_id,user_id) DO UPDATE SET role='Owner'`,
      [businessId, user.rows[0]!.id],
    )
    await client.query(
      `INSERT INTO business_settings(business_id,settings) VALUES ($1,$2)
       ON CONFLICT (business_id) DO NOTHING`,
      [businessId, { business: { name: 'Akosua’s Crafts', type: 'Retail & Craft' }, regional: { country: 'Ghana', currency: 'GHS', timezone: 'Africa/Accra', dateFormat: 'DD/MM/YYYY', numberFormat: '1,234.56' } }],
    )
    await client.query('COMMIT')
    console.info('Development demo seed created: demo@smeflow.local / DemoSecure2026')
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
  }
}

seed().catch((error: unknown) => {
  console.error('Database seed failed.', error)
  process.exitCode = 1
}).finally(() => pool.end())
