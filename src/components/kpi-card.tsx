interface KpiCardProps {
  title: string
  value: string
  subtitle?: string
  trend?: { value: string; positive: boolean }
  icon?: React.ReactNode
  color?: 'blue' | 'green' | 'yellow' | 'red'
}

const colorMap = {
  blue: 'bg-accent-light text-accent',
  green: 'bg-success-light text-success',
  yellow: 'bg-warning-light text-warning',
  red: 'bg-danger-light text-danger',
}

export function KpiCard({ title, value, subtitle, trend, icon, color = 'blue' }: KpiCardProps) {
  return (
    <div className="bg-card-bg border border-card-border rounded-xl p-6">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm text-muted font-medium">{title}</p>
          <p className="text-2xl font-bold mt-1">{value}</p>
          {subtitle && <p className="text-sm text-muted mt-1">{subtitle}</p>}
          {trend && (
            <p className={`text-sm font-medium mt-2 ${trend.positive ? 'text-success' : 'text-danger'}`}>
              {trend.positive ? '+' : ''}{trend.value}
            </p>
          )}
        </div>
        {icon && (
          <div className={`p-3 rounded-lg ${colorMap[color]}`}>
            {icon}
          </div>
        )}
      </div>
    </div>
  )
}
