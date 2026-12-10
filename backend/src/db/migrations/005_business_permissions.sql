INSERT INTO permissions(code, description) VALUES
  ('dashboard.read', 'View business dashboard'),
  ('products.read', 'View business products'),
  ('products.write', 'Create and manage business products'),
  ('inventory.read', 'View inventory and stock movements'),
  ('inventory.write', 'Adjust stock and manage inventory'),
  ('customers.read', 'View business customers'),
  ('customers.write', 'Create and manage business customers'),
  ('suppliers.read', 'View business suppliers'),
  ('suppliers.write', 'Create and manage business suppliers'),
  ('sales.read', 'View sales records'),
  ('sales.write', 'Create sales and record sale payments'),
  ('sales.refund', 'Issue refunds and restock returned items'),
  ('expenses.read', 'View business expenses'),
  ('expenses.write', 'Create and manage expenses'),
  ('invoices.read', 'View business invoices'),
  ('invoices.write', 'Create and manage invoices'),
  ('invoices.payments', 'Record invoice payments'),
  ('reports.read', 'View business reports'),
  ('reports.export', 'Export business reports'),
  ('team.read', 'View business team and roles'),
  ('team.invite', 'Invite business team members'),
  ('team.manage', 'Manage business team, memberships and roles'),
  ('settings.read', 'View business settings'),
  ('settings.manage', 'Manage business settings'),
  ('subscriptions.read', 'View business subscription and billing history'),
  ('subscriptions.manage', 'Manage business subscription'),
  ('notifications.read', 'View business notifications'),
  ('notifications.manage', 'Manage business notifications'),
  ('support.read', 'View business support tickets'),
  ('support.write', 'Create and respond to business support tickets')
ON CONFLICT (code) DO NOTHING;

INSERT INTO role_permissions(role_id, permission_id)
SELECT role.id, permission.id
FROM roles role
CROSS JOIN permissions permission
WHERE role.business_id IS NULL AND role.is_system = true
  AND (
    role.name IN ('Owner', 'Admin')
    OR (role.name = 'Manager' AND permission.code IN (
      'dashboard.read', 'products.read', 'products.write', 'inventory.read', 'inventory.write',
      'customers.read', 'customers.write', 'suppliers.read', 'suppliers.write',
      'sales.read', 'sales.write', 'sales.refund', 'expenses.read', 'expenses.write',
      'invoices.read', 'invoices.write', 'invoices.payments', 'reports.read',
      'team.read', 'settings.read', 'subscriptions.read', 'notifications.read',
      'notifications.manage', 'support.read', 'support.write'
    ))
    OR (role.name = 'Cashier' AND permission.code IN (
      'dashboard.read', 'products.read', 'inventory.read', 'customers.read',
      'sales.read', 'sales.write', 'support.read', 'support.write'
    ))
    OR (role.name = 'Accountant' AND permission.code IN (
      'dashboard.read', 'customers.read', 'suppliers.read', 'sales.read',
      'expenses.read', 'expenses.write', 'invoices.read', 'invoices.write',
      'invoices.payments', 'reports.read', 'reports.export', 'subscriptions.read',
      'support.read', 'support.write'
    ))
    OR (role.name = 'Inventory Manager' AND permission.code IN (
      'dashboard.read', 'products.read', 'products.write', 'inventory.read',
      'inventory.write', 'suppliers.read', 'suppliers.write', 'support.read',
      'support.write'
    ))
  )
ON CONFLICT DO NOTHING;

ALTER TABLE business_invitations
  ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS delivery_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (delivery_status IN ('pending', 'sent', 'failed'));
