'use client'

interface PricePoint {
  date: string
  prix: number
}

interface PriceChartProps {
  data: PricePoint[]
  height?: number
}

export function PriceChart({ data, height = 200 }: PriceChartProps) {
  if (data.length < 2) {
    return (
      <div className="flex items-center justify-center text-muted text-sm" style={{ height }}>
        Pas assez de données pour afficher le graphique
      </div>
    )
  }

  const width = 600
  const padding = { top: 20, right: 20, bottom: 30, left: 50 }
  const chartW = width - padding.left - padding.right
  const chartH = height - padding.top - padding.bottom

  const prices = data.map(d => d.prix)
  const minPrice = Math.min(...prices) * 0.95
  const maxPrice = Math.max(...prices) * 1.05
  const priceRange = maxPrice - minPrice || 1

  const points = data.map((d, i) => ({
    x: padding.left + (i / (data.length - 1)) * chartW,
    y: padding.top + chartH - ((d.prix - minPrice) / priceRange) * chartH,
    ...d,
  }))

  const linePath = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ')
  const areaPath = `${linePath} L ${points[points.length - 1].x} ${padding.top + chartH} L ${points[0].x} ${padding.top + chartH} Z`

  // Y axis ticks
  const yTicks = 4
  const yTickValues = Array.from({ length: yTicks + 1 }, (_, i) => minPrice + (priceRange * i) / yTicks)

  // Trend color
  const firstPrice = data[0].prix
  const lastPrice = data[data.length - 1].prix
  const isUp = lastPrice > firstPrice
  const color = isUp ? '#ef4444' : '#22c55e' // red if price went up (bad), green if down (good)

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full" style={{ maxHeight: height }}>
      {/* Grid lines */}
      {yTickValues.map((val, i) => {
        const y = padding.top + chartH - ((val - minPrice) / priceRange) * chartH
        return (
          <g key={i}>
            <line x1={padding.left} x2={width - padding.right} y1={y} y2={y} stroke="#e2e8f0" strokeWidth="1" />
            <text x={padding.left - 8} y={y + 4} textAnchor="end" fill="#64748b" fontSize="11">
              {val.toFixed(2)}€
            </text>
          </g>
        )
      })}

      {/* Area fill */}
      <path d={areaPath} fill={color} opacity="0.08" />

      {/* Line */}
      <path d={linePath} fill="none" stroke={color} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />

      {/* Data points */}
      {points.map((p, i) => (
        <g key={i}>
          <circle cx={p.x} cy={p.y} r="4" fill="white" stroke={color} strokeWidth="2" />
          {/* X axis label - show first, last, and some middle ones */}
          {(i === 0 || i === points.length - 1 || i % Math.max(1, Math.floor(points.length / 4)) === 0) && (
            <text x={p.x} y={height - 5} textAnchor="middle" fill="#64748b" fontSize="10">
              {new Date(p.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}
            </text>
          )}
        </g>
      ))}
    </svg>
  )
}
