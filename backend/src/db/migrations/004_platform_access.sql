ALTER TABLE businesses
  ADD COLUMN IF NOT EXISTS account_status TEXT NOT NULL DEFAULT 'active'
    CHECK (account_status IN ('active', 'suspended')),
  ADD COLUMN IF NOT EXISTS suspended_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS suspension_reason TEXT;

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS account_status TEXT NOT NULL DEFAULT 'active'
    CHECK (account_status IN ('active', 'suspended')),
  ADD COLUMN IF NOT EXISTS suspended_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS suspension_reason TEXT;

ALTER TABLE subscription_plans
  ADD COLUMN IF NOT EXISTS price_yearly NUMERIC(16, 2) CHECK (price_yearly IS NULL OR price_yearly >= 0),
  ADD COLUMN IF NOT EXISTS currency CHAR(3) NOT NULL DEFAULT 'GHS',
  ADD COLUMN IF NOT EXISTS description TEXT NOT NULL DEFAULT '';

UPDATE subscription_plans SET name = 'Free', price_monthly = 0, currency = 'GHS' WHERE code = 'free';
UPDATE subscription_plans SET name = 'Starter', price_monthly = 49, currency = 'GHS' WHERE code = 'starter';
UPDATE subscription_plans SET name = 'Business', price_monthly = 199, currency = 'GHS' WHERE code = 'business';
INSERT INTO subscription_plans(code, name, price_monthly, currency, description, limits, features)
VALUES ('growth', 'Growth', 99, 'GHS', '', '{"users":10,"products":5000}', '["dashboard","customers","sales","reports","team"]')
ON CONFLICT (code) DO NOTHING;

CREATE TABLE IF NOT EXISTS platform_permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS platform_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  protected BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS platform_role_permissions (
  role_id UUID NOT NULL REFERENCES platform_roles(id) ON DELETE CASCADE,
  permission_id UUID NOT NULL REFERENCES platform_permissions(id) ON DELETE CASCADE,
  PRIMARY KEY (role_id, permission_id)
);

CREATE TABLE IF NOT EXISTS platform_staff (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE RESTRICT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  is_platform_owner BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deactivated_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX IF NOT EXISTS platform_staff_single_owner_idx
  ON platform_staff (is_platform_owner) WHERE is_platform_owner = true;

CREATE TABLE IF NOT EXISTS platform_staff_role_assignments (
  user_id UUID NOT NULL REFERENCES platform_staff(user_id) ON DELETE CASCADE,
  role_id UUID NOT NULL REFERENCES platform_roles(id) ON DELETE RESTRICT,
  assigned_by UUID REFERENCES platform_staff(user_id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, role_id)
);

CREATE TABLE IF NOT EXISTS platform_invitations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL,
  role_id UUID NOT NULL REFERENCES platform_roles(id) ON DELETE RESTRICT,
  invited_by UUID NOT NULL REFERENCES platform_staff(user_id) ON DELETE RESTRICT,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  accepted_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS platform_invitations_pending_email_idx
  ON platform_invitations (lower(email))
  WHERE accepted_at IS NULL AND revoked_at IS NULL;

CREATE TABLE IF NOT EXISTS platform_audit_logs (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT,
  reason TEXT,
  ip_address INET,
  request_id TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS platform_audit_logs_date_idx ON platform_audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS platform_audit_logs_resource_idx ON platform_audit_logs(resource_type, resource_id, created_at DESC);

ALTER TABLE support_tickets
  ADD COLUMN IF NOT EXISTS category TEXT NOT NULL DEFAULT 'General',
  ADD COLUMN IF NOT EXISTS assigned_staff_user_id UUID REFERENCES platform_staff(user_id) ON DELETE SET NULL;
ALTER TABLE support_tickets DROP CONSTRAINT IF EXISTS support_tickets_status_check;
ALTER TABLE support_tickets ADD CONSTRAINT support_tickets_status_check
  CHECK (status IN ('Open', 'In Progress', 'Waiting for User', 'Escalated', 'Resolved', 'Closed'));
ALTER TABLE support_messages
  ADD COLUMN IF NOT EXISTS internal_note BOOLEAN NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS support_tickets_staff_queue_idx
  ON support_tickets(assigned_staff_user_id, status, updated_at DESC);

CREATE TABLE IF NOT EXISTS platform_ticket_activity (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  ticket_id UUID NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE,
  actor_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS platform_ticket_activity_ticket_idx
  ON platform_ticket_activity(ticket_id, created_at DESC);

INSERT INTO permissions(code, description) VALUES
  ('team.view', 'View team members and roles'),
  ('team.invite', 'Invite business team members'),
  ('team.manage', 'Manage business team members and roles'),
  ('settings.view', 'View business settings'),
  ('subscriptions.manage', 'Manage business subscription')
ON CONFLICT (code) DO NOTHING;

INSERT INTO role_permissions(role_id, permission_id)
SELECT role.id, permission.id
FROM roles role
CROSS JOIN permissions permission
WHERE role.business_id IS NULL AND role.is_system = true
  AND (
    role.name IN ('Owner', 'Admin') AND permission.code IN ('team.view','team.invite','team.manage','settings.view')
    OR role.name = 'Owner' AND permission.code = 'subscriptions.manage'
    OR role.name = 'Manager' AND permission.code IN ('team.view','settings.view')
  )
ON CONFLICT DO NOTHING;

INSERT INTO platform_permissions(code, description) VALUES
  ('platform.dashboard.view', 'View the platform overview'),
  ('platform.businesses.view', 'View business directory and details'),
  ('platform.businesses.manage', 'Manage business account records'),
  ('platform.businesses.suspend', 'Suspend or reactivate business accounts'),
  ('platform.users.view', 'View the global user directory'),
  ('platform.users.manage', 'Manage user account status'),
  ('platform.subscriptions.view', 'View subscription records'),
  ('platform.subscriptions.manage', 'Manage subscriptions'),
  ('platform.plans.view', 'View subscription plans'),
  ('platform.plans.manage', 'Manage subscription plans'),
  ('platform.staff.view', 'View platform staff'),
  ('platform.staff.invite', 'Invite platform staff'),
  ('platform.staff.manage', 'Manage platform staff'),
  ('platform.roles.manage', 'Manage platform roles'),
  ('platform.support.view', 'View platform support tickets'),
  ('platform.support.assign', 'Assign platform support tickets'),
  ('platform.support.respond', 'Respond to platform support tickets'),
  ('platform.support.manage', 'Manage platform support tickets'),
  ('platform.analytics.view', 'View permitted aggregate analytics'),
  ('platform.audit.view', 'View platform audit logs'),
  ('platform.system.view', 'View platform system status'),
  ('platform.announcements.manage', 'Manage platform announcements')
ON CONFLICT (code) DO NOTHING;

INSERT INTO platform_roles(code, name, protected) VALUES
  ('platform_owner', 'Platform Owner', true),
  ('super_administrator', 'Super Administrator', true),
  ('platform_administrator', 'Platform Administrator', true),
  ('support_manager', 'Support Manager', true),
  ('support_agent', 'Support Agent', true),
  ('finance_manager', 'Finance Manager', true),
  ('operations_manager', 'Operations Manager', true),
  ('analyst', 'Analyst', true)
ON CONFLICT (code) DO NOTHING;

INSERT INTO platform_role_permissions(role_id, permission_id)
SELECT r.id, p.id
FROM platform_roles r
CROSS JOIN platform_permissions p
WHERE r.code IN ('platform_owner', 'super_administrator')
ON CONFLICT DO NOTHING;

INSERT INTO platform_role_permissions(role_id, permission_id)
SELECT r.id, p.id
FROM platform_roles r
CROSS JOIN platform_permissions p
WHERE r.code = 'platform_administrator'
  AND p.code NOT IN ('platform.staff.manage', 'platform.roles.manage')
ON CONFLICT DO NOTHING;

INSERT INTO platform_role_permissions(role_id, permission_id)
SELECT r.id, p.id
FROM platform_roles r
CROSS JOIN platform_permissions p
WHERE (r.code = 'support_manager' AND p.code IN (
    'platform.dashboard.view', 'platform.support.view', 'platform.support.assign',
    'platform.support.respond', 'platform.support.manage', 'platform.users.view',
    'platform.businesses.view'
  ))
  OR (r.code = 'support_agent' AND p.code IN (
    'platform.dashboard.view', 'platform.support.view', 'platform.support.respond'
  ))
  OR (r.code = 'finance_manager' AND p.code IN (
    'platform.dashboard.view', 'platform.subscriptions.view', 'platform.subscriptions.manage',
    'platform.plans.view', 'platform.analytics.view', 'platform.audit.view'
  ))
  OR (r.code = 'operations_manager' AND p.code IN (
    'platform.dashboard.view', 'platform.businesses.view', 'platform.businesses.manage',
    'platform.businesses.suspend', 'platform.users.view', 'platform.users.manage',
    'platform.analytics.view', 'platform.audit.view'
  ))
  OR (r.code = 'analyst' AND p.code IN (
    'platform.dashboard.view', 'platform.analytics.view'
  ))
ON CONFLICT DO NOTHING;
