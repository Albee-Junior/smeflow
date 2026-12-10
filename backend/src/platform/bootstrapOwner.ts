import 'dotenv/config'
import { pool } from '../db/pool.js'

const email = process.argv[2]?.trim().toLowerCase()
const secret = process.env.PLATFORM_BOOTSTRAP_SECRET

async function bootstrapOwner() {
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('Usage: npm run platform:bootstrap -- verified-account@example.com')
  }
  if (!secret || Buffer.byteLength(secret, 'utf8') < 32) {
    throw new Error('Set PLATFORM_BOOTSTRAP_SECRET to a deployment-controlled secret of at least 32 bytes.')
  }
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    await client.query("SELECT pg_advisory_xact_lock(hashtext('smeflow-platform-owner-bootstrap'))")
    const user = await client.query<{ id: string }>(
      `SELECT id FROM users WHERE lower(email) = $1 AND email_verified_at IS NOT NULL AND account_status = 'active' FOR UPDATE`,
      [email],
    )
    if (!user.rowCount) throw new Error('The target account must exist, be active, and have a verified email address.')

    const role = await client.query<{ id: string }>("SELECT id FROM platform_roles WHERE code = 'platform_owner'")
    if (!role.rowCount) throw new Error('Platform roles are not initialized. Apply database migrations first.')

    const existingOwner = await client.query('SELECT 1 FROM platform_staff WHERE is_platform_owner = true')
    if (existingOwner.rowCount) throw new Error('A Platform Owner has already been provisioned; bootstrap is one-time only.')

    await client.query(
      `INSERT INTO platform_staff(user_id, status, is_platform_owner) VALUES ($1, 'active', true)
       ON CONFLICT (user_id) DO UPDATE SET status = 'active', is_platform_owner = true, deactivated_at = NULL`,
      [user.rows[0]!.id],
    )
    await client.query(
      'INSERT INTO platform_staff_role_assignments(user_id, role_id) VALUES ($1,$2) ON CONFLICT DO NOTHING',
      [user.rows[0]!.id, role.rows[0]!.id],
    )
    await client.query(
      `INSERT INTO platform_audit_logs(actor_user_id, action, resource_type, resource_id, reason, metadata)
       VALUES ($1,'platform.owner_bootstrapped','platform_staff',$1,'Secure one-time CLI bootstrap', '{"bootstrap":true}'::jsonb)`,
      [user.rows[0]!.id],
    )
    await client.query('COMMIT')
    console.info(`Platform Owner provisioned for verified account ${email}. Remove PLATFORM_BOOTSTRAP_SECRET from the deployment environment.`)
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
  }
}

bootstrapOwner()
  .catch((error: unknown) => {
    console.error('Platform Owner bootstrap failed.', error instanceof Error ? error.message : 'Unexpected error.')
    process.exitCode = 1
  })
  .finally(() => pool.end())
