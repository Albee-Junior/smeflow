interface SMEFlowMarkProps {
  className?: string
}

export function SMEFlowMark({ className = '' }: SMEFlowMarkProps) {
  return <span className={`smeflow-logo-mark ${className}`.trim()} aria-hidden="true"><span /><span /><span /></span>
}
