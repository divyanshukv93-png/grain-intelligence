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
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-3xl">{t('overviewPage.title')}</h1>
        <ProvenanceBadge source="demo" />
      </div>

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        {d.stats.map((stat) => (
          <Card key={stat.label}>
            <p className="text-sm text-ink/70">
              {statLabels[stat.label] ?? stat.label}
            </p>
            <p className="mt-1 font-display text-3xl text-forest-900">
              {stat.value}
            </p>
          </Card>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <Card
          title={t('overviewPage.humidityChart')}
          className="xl:col-span-2"
        >
          <div className="h-64">
            <ResponsiveContainer>
              <AreaChart data={d.humidity}>
                <CartesianGrid
                  stroke="#E2D9BF"
                  strokeDasharray="3 3"
                />
                <XAxis dataKey="t" fontSize={12} />
                <YAxis domain={[40, 90]} fontSize={12} />
                <Tooltip />
                <Area
                  dataKey="rh"
                  name={t('overviewPage.avgHumidity')}
                  stroke="#2F6B4F"
                  fill="#D6E5DB"
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card title={t('overviewPage.attention')}>
          <ul className="space-y-3">
            {d.batches.map((batch) => (
              <li
                key={batch.id}
                className="flex items-center justify-between text-sm"
              >
                <span>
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
