import { Search, Users } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { RelationshipStatus } from '../../customers/types/customer'

export function RelationshipMetric({ label, value, detail, icon: Icon, tone }: { label: string; value: string; detail: string; icon: LucideIcon; tone: string }) {
  return <article className="metric-card relationship-metric-card"><span className={`metric-icon ${tone}`}><Icon size={17} /></span><p className="metric-label">{label}</p><div className="metric-value">{value}</div><small>{detail}</small></article>
}

export function RelationshipStatusBadge({ status }: { status: RelationshipStatus }) {
  return <span className={`relationship-status ${status.toLowerCase()}`}><span />{status}</span>
}

export function RelationshipEmpty({ title, description, onAdd, addLabel = 'Add customer' }: { title: string; description: string; onAdd?: () => void; addLabel?: string }) {
  return <div className="relationship-empty"><span className="empty-icon"><Search size={19} /></span><strong>{title}</strong><p>{description}</p>{onAdd && <button className="button button-primary" onClick={onAdd}><Users size={15} />{addLabel}</button>}</div>
}
