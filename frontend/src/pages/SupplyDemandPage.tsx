import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  RefreshCw,
  Wheat,
  Package,
  ShoppingCart,
  MessageCircle,
} from 'lucide-react'
import { api, errMsg } from '../services/api'
import {
  SkeletonBlock,
  SkeletonMetricGrid,
  SkeletonChart,
  SkeletonTable,
} from '../components/ui/Skeleton'

type GrainMetric = {
  grain: string
  listing_count: number
  listed_supply_tonnes: number
  average_asking_price_per_quintal: number | null
  ordered_demand_tonnes: number
  remaining_listed_tonnes: number
  buyer_inquiry_count: number
}

type SupplyDemandResponse = {
  source: string
  data_type: string
  demand_definition: string
  data: GrainMetric[]
}

const numberFormat = new Intl.NumberFormat('en-IN', {
  maximumFractionDigits: 2,
})

function number(value: number | null | undefined) {
  return numberFormat.format(Number(value ?? 0))
}

function currency(value: number | null) {
  return value == null ? '-' : `₹${number(value)}`
}

function MetricCard({
  title,
  value,
  description,
  icon,
}: {
  title: string
  value: string
  description: string
  icon: ReactNode
}) {
  return (
    <div className="rounded-2xl border border-sand-300 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-medium text-ink/60">{title}</p>
        <span className="rounded-xl bg-emerald-50 p-2 text-emerald-800">
          {icon}
        </span>
      </div>

      <p className="mt-3 text-2xl font-bold text-forest-900">
        {value}
      </p>

      <p className="mt-1 text-xs text-ink/50">
        {description}
      </p>
    </div>
  )
}

export default function SupplyDemandPage() {
  const [data, setData] = useState<GrainMetric[]>([])
  const [source, setSource] = useState('')
  const [definition, setDefinition] = useState('')
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')

  const loadData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true)
    else setLoading(true)

    try {
      const response = await api.get('/marketplace/supply-demand')
      const body: SupplyDemandResponse = response.data

      setData(Array.isArray(body?.data) ? body.data : [])
      setSource(body?.source ?? 'Marketplace database')
      setDefinition(body?.demand_definition ?? '')
      setError('')
    } catch (err) {
      setError(errMsg(err))
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    void loadData()
  }, [loadData])

  const totals = useMemo(() => ({
    listings: data.reduce(
      (sum, item) => sum + item.listing_count,
      0,
    ),
    supply: data.reduce(
      (sum, item) => sum + item.listed_supply_tonnes,
      0,
    ),
    demand: data.reduce(
      (sum, item) => sum + item.ordered_demand_tonnes,
      0,
    ),
    inquiries: data.reduce(
      (sum, item) => sum + item.buyer_inquiry_count,
      0,
    ),
    remaining: data.reduce(
      (sum, item) => sum + item.remaining_listed_tonnes,
      0,
    ),
  }), [data])

  const chartData = data.map(item => ({
    grain: item.grain,
    Supply: item.listed_supply_tonnes,
    'Ordered demand': item.ordered_demand_tonnes,
  }))

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div className="w-full space-y-3">
            <SkeletonBlock className="h-8 w-2/5" />
            <SkeletonBlock className="h-4 w-3/5" />
          </div>

          <SkeletonBlock className="h-10 w-32 shrink-0" />
        </div>

        <SkeletonMetricGrid />

        <SkeletonChart />

        <div className="rounded-2xl border border-sand-300 bg-white p-5">
          <SkeletonBlock className="mb-5 h-5 w-1/3" />
          <SkeletonTable rows={4} columns={7} />
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Wheat className="text-emerald-700" size={25} />

            <h1 className="text-2xl font-bold text-forest-900">
              Supply &amp; Demand Intelligence
            </h1>
          </div>

          <p className="mt-2 max-w-2xl text-sm text-ink/60">
            Marketplace supply, order demand and buyer interest across
            wheat, rice and maize.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadData(true)}
          disabled={refreshing}
          className="inline-flex items-center gap-2 rounded-xl border border-sand-300 bg-white px-4 py-2 text-sm font-semibold text-forest-900 hover:bg-sand-100 disabled:opacity-50"
        >
          <RefreshCw
            size={16}
            className={refreshing ? 'animate-spin' : ''}
          />

          {refreshing ? 'Refreshing...' : 'Refresh data'}
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <p className="font-semibold">
            Unable to load supply and demand data.
          </p>

          <p className="mt-1">{error}</p>

          <button
            type="button"
            onClick={() => void loadData()}
            className="mt-3 font-semibold underline"
          >
            Try again
          </button>
        </div>
      )}

      {!error && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-900">
              Live database aggregate
            </span>

            <span className="text-xs text-ink/50">
              Source: {source}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <MetricCard
              title="Listed supply"
              value={`${number(totals.supply)} t`}
              description={`${number(totals.listings)} marketplace listings`}
              icon={<Package size={19} />}
            />

            <MetricCard
              title="Ordered demand"
              value={`${number(totals.demand)} t`}
              description="Requested, accepted and completed orders"
              icon={<ShoppingCart size={19} />}
            />

            <MetricCard
              title="Remaining listed stock"
              value={`${number(totals.remaining)} t`}
              description="Listed supply minus counted orders, floored at zero per crop"
              icon={<Wheat size={19} />}
            />

            <MetricCard
              title="Buyer inquiries"
              value={number(totals.inquiries)}
              description="Expressions of interest, not measured tonnes"
              icon={<MessageCircle size={19} />}
            />
          </div>

          <section className="rounded-2xl border border-sand-300 bg-white p-5 shadow-sm">
            <h2 className="text-lg font-bold text-forest-900">
              Crop-wise supply and demand
            </h2>

            <p className="mb-5 mt-1 text-sm text-ink/60">
              Quantities are shown in metric tonnes.
            </p>

            {chartData.length > 0 ? (
              <div className="h-80 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={chartData}
                    margin={{
                      top: 10,
                      right: 12,
                      left: 4,
                      bottom: 5,
                    }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                    />

                    <XAxis dataKey="grain" />
                    <YAxis />

                    <Tooltip
                      formatter={value => [
                        `${number(Number(value))} tonnes`,
                      ]}
                    />

                    <Legend />

                    <Bar
                      dataKey="Supply"
                      fill="#287D52"
                      radius={[5, 5, 0, 0]}
                    />

                    <Bar
                      dataKey="Ordered demand"
                      fill="#D69E36"
                      radius={[5, 5, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="py-12 text-center text-sm text-ink/50">
                No crop records are available yet.
              </p>
            )}
          </section>

          <section className="rounded-2xl border border-sand-300 bg-white p-5 shadow-sm">
            <h2 className="mb-4 text-lg font-bold text-forest-900">
              Crop breakdown
            </h2>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead>
                  <tr className="border-b border-sand-300 text-xs uppercase text-ink/50">
                    <th className="px-3 py-3">Crop</th>
                    <th className="px-3 py-3 text-right">Listings</th>
                    <th className="px-3 py-3 text-right">Supply (t)</th>
                    <th className="px-3 py-3 text-right">Demand (t)</th>
                    <th className="px-3 py-3 text-right">Remaining (t)</th>
                    <th className="px-3 py-3 text-right">Avg. asking price</th>
                    <th className="px-3 py-3 text-right">Inquiries</th>
                  </tr>
                </thead>

                <tbody>
                  {data.map(item => (
                    <tr
                      key={item.grain}
                      className="border-b border-sand-200 last:border-0"
                    >
                      <td className="px-3 py-4 font-semibold text-forest-900">
                        {item.grain}
                      </td>

                      <td className="px-3 py-4 text-right">
                        {number(item.listing_count)}
                      </td>

                      <td className="px-3 py-4 text-right">
                        {number(item.listed_supply_tonnes)}
                      </td>

                      <td className="px-3 py-4 text-right">
                        {number(item.ordered_demand_tonnes)}
                      </td>

                      <td className="px-3 py-4 text-right font-semibold">
                        {number(item.remaining_listed_tonnes)}
                      </td>

                      <td className="px-3 py-4 text-right">
                        {currency(item.average_asking_price_per_quintal)}

                        {item.average_asking_price_per_quintal != null && (
                          <span className="text-xs text-ink/50">
                            {' '}/ quintal
                          </span>
                        )}
                      </td>

                      <td className="px-3 py-4 text-right">
                        {number(item.buyer_inquiry_count)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {data.length === 0 && (
              <p className="py-8 text-center text-sm text-ink/50">
                No marketplace listings or orders have been recorded yet.
              </p>
            )}
          </section>

          <section className="rounded-2xl border border-sand-300 bg-sand-100/60 p-5">
            <h2 className="font-semibold text-forest-900">
              How to interpret these figures
            </h2>

            <p className="mt-2 text-sm leading-6 text-ink/70">
              {definition ||
                'Ordered demand is calculated from marketplace orders. Buyer inquiries are counted separately.'}
            </p>

            <p className="mt-2 text-sm leading-6 text-ink/70">
              These figures represent activity recorded inside Grain
              Intelligence, not total regional or national grain supply and
              demand. Average asking prices are listing averages, not verified
              transaction prices.
            </p>
          </section>
        </>
      )}
    </div>
  )
}