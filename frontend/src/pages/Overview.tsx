import { useTranslation } from 'react-i18next'
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

import { Card } from '../components/ui/Card'
import { ProvenanceBadge } from '../components/domain/ProvenanceBadge'
import { RiskPill } from '../components/domain/RiskPill'
import { demoOverview } from '../services/mock'

export default function Overview() {
  const { t } = useTranslation()
  const d = demoOverview

  const grainLabels: Record<string, string> = {
    Wheat: t('overviewPage.wheat'),
    Rice: t('overviewPage.rice'),
    Maize: t('overviewPage.maize'),
  }

  const statLabels: Record<string, string> = {
    'Batches monitored': t('overviewPage.batchesMonitored'),
    'High-risk batches': t('overviewPage.highRiskBatches'),
    'Avg humidity': t('overviewPage.avgHumidity'),
    'Active listings': t('overviewPage.activeListings'),
  }

  return (
    <div className="space-y-6 gi-overview">
      <div className="gi-overview-heading flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-3xl">{t('overviewPage.title')}</h1>
          <div className="gi-heading-accent" aria-hidden="true" />
        </div>
        <ProvenanceBadge source="demo" />
      </div>

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        {d.stats.map((stat, index) => (
          <Card
            key={stat.label}
            className="gi-stat-card"
          >
            <div
              className="gi-stat-content"
              style={{ animationDelay: `${index * 85}ms` }}
            >
              <p className="text-sm text-ink/70">
                {statLabels[stat.label] ?? stat.label}
              </p>
              <p className="gi-stat-value mt-2 font-display text-3xl text-forest-900">
                {stat.value}
              </p>
              <div className="gi-stat-accent" aria-hidden="true" />
            </div>
          </Card>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <Card
          title={t('overviewPage.humidityChart')}
          className="gi-chart-card xl:col-span-2"
        >
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={d.humidity}
                margin={{ top: 10, right: 8, left: -16, bottom: 0 }}
              >
                <defs>
                  <linearGradient
                    id="giHumidityGradient"
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop
                      offset="0%"
                      stopColor="#2F6B4F"
                      stopOpacity={0.25}
                    />
                    <stop
                      offset="95%"
                      stopColor="#2F6B4F"
                      stopOpacity={0.015}
                    />
                  </linearGradient>
                </defs>

                <CartesianGrid
                  stroke="#E2D9BF"
                  strokeDasharray="3 5"
                  vertical={false}
                />

                <XAxis
                  dataKey="t"
                  fontSize={12}
                  tickLine={false}
                  axisLine={false}
                  tick={{ fill: '#77766D' }}
                  tickMargin={10}
                />

                <YAxis
                  domain={[40, 90]}
                  fontSize={12}
                  tickLine={false}
                  axisLine={false}
                  tick={{ fill: '#77766D' }}
                />

                <Tooltip
                  contentStyle={{
                    background: '#fff',
                    border: '1px solid #E2D9BF',
                    borderRadius: '12px',
                    boxShadow: '0 8px 24px rgba(35,39,42,0.08)',
                    padding: '10px 14px',
                  }}
                  labelStyle={{
                    color: '#55584F',
                    fontWeight: 600,
                    marginBottom: 4,
                  }}
                  itemStyle={{
                    color: '#2F6B4F',
                    fontWeight: 600,
                  }}
                />

                <Area
                  type="monotone"
                  dataKey="rh"
                  name={t('overviewPage.avgHumidity')}
                  stroke="#2F6B4F"
                  fill="url(#giHumidityGradient)"
                  strokeWidth={2.5}
                  activeDot={{
                    r: 5,
                    stroke: '#fff',
                    strokeWidth: 2,
                    fill: '#2F6B4F',
                  }}
                  isAnimationActive={true}
                  animationDuration={1100}
                  animationEasing="ease-out"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card
          title={t('overviewPage.attention')}
          className="gi-attention-card"
        >
          <ul className="space-y-2">
            {d.batches.map((batch, index) => (
              <li
                key={batch.id}
                className="gi-attention-row flex items-center justify-between gap-3 rounded-lg px-3 py-3 text-sm"
                style={{ animationDelay: `${index * 65}ms` }}
              >
                <span className="min-w-0 truncate">
                  {batch.id} · {grainLabels[batch.grain] ?? batch.grain}
                </span>
                <RiskPill level={batch.risk} />
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  )
}
