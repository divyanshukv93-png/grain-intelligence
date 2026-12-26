import type { CSSProperties } from 'react'
import './Skeleton.css'

export function SkeletonBlock({
  className = '',
  style,
}: {
  className?: string
  style?: CSSProperties
}) {
  return (
    <div
      aria-hidden="true"
      className={`gi-skeleton rounded-lg ${className}`}
      style={style}
    />
  )
}

export function SkeletonMetricGrid({
  count = 4,
}: {
  count?: number
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {Array.from({ length: count }, (_, index) => (
        <div
          key={index}
          className="rounded-xl border border-sand-300 bg-white p-5"
        >
          <SkeletonBlock className="h-3 w-2/5" />
          <SkeletonBlock className="mt-4 h-8 w-3/5" />
          <SkeletonBlock className="mt-3 h-3 w-4/5" />
        </div>
      ))}
    </div>
  )
}

export function SkeletonTable({
  rows = 5,
  columns = 5,
}: {
  rows?: number
  columns?: number
}) {
  const gridStyle: CSSProperties = {
    gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
  }

  return (
    <div className="space-y-3 overflow-hidden">
      <div
        className="grid gap-4 border-b border-sand-300 pb-3"
        style={gridStyle}
      >
        {Array.from({ length: columns }, (_, index) => (
          <SkeletonBlock key={index} className="h-3 w-4/5" />
        ))}
      </div>

      {Array.from({ length: rows }, (_, row) => (
        <div
          key={row}
          className="grid gap-4 border-b border-sand-100 py-2"
          style={gridStyle}
        >
          {Array.from({ length: columns }, (_, column) => (
            <SkeletonBlock
              key={column}
              className={`h-4 ${column === 0 ? 'w-4/5' : 'w-3/5'}`}
            />
          ))}
        </div>
      ))}
    </div>
  )
}

export function SkeletonChart() {
  const heights = [45, 70, 55, 90, 65, 80, 48, 72]

  return (
    <div className="rounded-xl border border-sand-300 bg-white p-5">
      <SkeletonBlock className="mb-5 h-4 w-2/5" />

      <div className="flex h-40 items-end gap-3">
        {heights.map((height, index) => (
          <SkeletonBlock
            key={index}
            className="flex-1 rounded-t-md"
            style={{ height: `${height}%` }}
          />
        ))}
      </div>

      <SkeletonBlock className="mt-4 h-3 w-1/3" />
    </div>
  )
}

export function SkeletonPage() {
  return (
    <div
      className="space-y-6 p-1"
      aria-label="Loading content"
      role="status"
    >
      <div className="space-y-3">
        <SkeletonBlock className="h-8 w-2/5" />
        <SkeletonBlock className="h-4 w-3/5" />
      </div>

      <SkeletonMetricGrid />
      <SkeletonChart />
      <SkeletonTable />
    </div>
  )
}