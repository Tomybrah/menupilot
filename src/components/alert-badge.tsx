interface AlertBadgeProps {
  type: 'hausse' | 'baisse' | 'stable' | 'info'
  label: string
}

const styles = {
  hausse: 'bg-danger-light text-danger',
  baisse: 'bg-success-light text-success',
  stable: 'bg-gray-100 text-gray-600',
  info: 'bg-accent-light text-accent',
}

export function AlertBadge({ type, label }: AlertBadgeProps) {
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${styles[type]}`}>
      {type === 'hausse' && '↑ '}
      {type === 'baisse' && '↓ '}
      {label}
    </span>
  )
}
