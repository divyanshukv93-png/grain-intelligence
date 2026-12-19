
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Activity,
  Clock,
  Thermometer,
  Droplets,
  Wheat,
  Radio,
  RefreshCw,
  Wifi,
  WifiOff,
} from 'lucide-react'
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Card } from '../components/ui/Card'
import { ProvenanceBadge, Source } from '../components/domain/ProvenanceBadge'
import { api, errMsg } from '../services/api'

type Reading = {
  temperature_c: number
  humidity_pct: number
  grain_moisture_pct: number | null
  source: 'live' | 'simulated'
  recorded_at?: string
}

type TrendPoint = {
  time: string
  temperature: number
  humidity: number
  moisture: number
}

function StatusItem({
  label,
  value,
  detail,
  icon,
}: {
  label: string
  value: string
  detail: string
  icon: React.ReactNode
}) {
  return (
    <div className="flex items-start gap-3 rounded-xl border border-sand-200 bg-white p-4">
      <div className="rounded-lg bg-emerald-50 p-2 text-emerald-800">
        {icon}
      </div>
      <div className="min-w-0">
        <p className="text-xs text-ink/50">{label}</p>
        <p className="mt-1 font-semibold text-forest-900">{value}</p>
        <p className="mt-1 text-xs text-ink/50">{detail}</p>
      </div>
    </div>
  )
}

function TrendChart({
  title,
  unit,
  data,
  dataKey,
  description,
}: {
  title: string
  unit: string
  data: TrendPoint[]
  dataKey: 'temperature' | 'humidity' | 'moisture'
  description: string
}) {
  return (
    <Card>
      <div className="mb-4">
        <h3 className="font-semibold text-forest-900">{title}</h3>
        <p className="mt-1 text-xs text-ink/50">{description}</p>
      </div>

      <div className="h-56 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={data}
            margin={{ top: 8, right: 12, left: 0, bottom: 4 }}
          >
            <CartesianGrid strokeDasharray="3 3" vertical={false} />
            <XAxis
              dataKey="time"
              tick={{ fontSize: 11 }}
              tickLine={false}
            />
            <YAxis
              width={42}
              tick={{ fontSize: 11 }}
              tickLine={false}
              domain={['auto', 'auto']}
            />
            <Tooltip
              formatter={(value) => [`${value} ${unit}`, title]}
            />
            <Line
              type="monotone"
              dataKey={dataKey}
              stroke="#287D52"
              strokeWidth={2.5}
              dot={{ r: 3 }}
              activeDot={{ r: 5 }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>

      <p className="mt-2 text-xs text-amber-800">
        Illustrative simulated trend — not recorded sensor history.
      </p>
    </Card>
  )
}

export default function EnvironmentPage() {
  const [reading, setReading] = useState<Reading>()
  const [source, setSource] = useState<Source>('simulated')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [lastChecked, setLastChecked] = useState<Date>()

  const loadReadings = useCallback(async () => {
    setLoading(true)

    try {
      const [live, simulated] = await Promise.all([
        api.get('/iot/readings', { params: { limit: 1 } }),
        api.get('/environment/simulated'),
      ])

      const latest = live.data?.[0]

      if (latest) {
        setReading(latest)
        setSource('live')
      } else {
        setReading(simulated.data)
        setSource('simulated')
      }

      setLastChecked(new Date())
      setError('')
    } catch (err) {
      setError(errMsg(err))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadReadings()
  }, [loadReadings])

  const trendData = useMemo(() => {
    if (!reading || source !== 'simulated') return []

    const temperatureOffsets = [-1.4, -0.8, -1.1, -0.3, 0.4, 0.1, 0.8, 0]
    const humidityOffsets = [4, 2, 3, 1, -2, -1, -3, 0]
    const moistureOffsets = [-0.4, -0.2, 0.1, 0.2, -0.1, 0.3, 0.1, 0]

    return temperatureOffsets.map((offset, index) => ({
      time: `${index * 2}h`,
      temperature: Number((reading.temperature_c + offset).toFixed(1)),
      humidity: Number((reading.humidity_pct + humidityOffsets[index]).toFixed(1)),
      moisture: Number(
        ((reading.grain_moisture_pct ?? 0) + moistureOffsets[index]).toFixed(1),
      ),
    }))
  }, [reading, source])

  if (loading) {
    return (
      <div className="flex min-h-64 items-center justify-center">
        <RefreshCw className="animate-spin text-emerald-700" size={28} />
        <span className="ml-3 text-sm text-ink/60">
          Loading environmental data...
        </span>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Activity className="text-emerald-700" size={25} />
            <h1 className="text-3xl font-bold text-forest-900">
              Environment monitoring
            </h1>
          </div>
          <p className="mt-2 text-sm text-ink/60">
            Monitor environmental conditions affecting grain storage.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <ProvenanceBadge source={source} />
          <button
            type="button"
            onClick={() => void loadReadings()}
            className="flex items-center gap-2 rounded-xl border border-sand-300 bg-white px-3 py-2 text-sm font-medium hover:bg-sand-100"
          >
            <RefreshCw size={15} />
            Refresh
          </button>
        </div>
      </div>

      {source === 'simulated' && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <p className="font-semibold">Demonstration mode — simulated readings</p>
          <p className="mt-1">
            No physical device readings are stored yet. The displayed values
            and trend charts are illustrative simulations, not actual sensor
            measurements or historical records.
          </p>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error}
        </div>
      )}

      {reading && (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <Card>
              <div className="flex items-center justify-between">
                <p className="text-sm text-ink/60">Temperature</p>
                <Thermometer className="text-emerald-700" size={20} />
              </div>
              <p className="mt-2 text-2xl font-semibold">
                {reading.temperature_c} °C
              </p>
              <p className="mt-1 text-xs text-ink/50">Source: {source}</p>
            </Card>

            <Card>
              <div className="flex items-center justify-between">
                <p className="text-sm text-ink/60">Humidity</p>
                <Droplets className="text-emerald-700" size={20} />
              </div>
              <p className="mt-2 text-2xl font-semibold">
                {reading.humidity_pct} %
              </p>
              <p className="mt-1 text-xs text-ink/50">Source: {source}</p>
            </Card>

            <Card>
              <div className="flex items-center justify-between">
                <p className="text-sm text-ink/60">Grain moisture</p>
                <Wheat className="text-emerald-700" size={20} />
              </div>
              <p className="mt-2 text-2xl font-semibold">
                {reading.grain_moisture_pct == null
                  ? 'Not supplied'
                  : `${reading.grain_moisture_pct} %`}
              </p>
              <p className="mt-1 text-xs text-ink/50">Source: {source}</p>
            </Card>
          </div>

          <section className="space-y-4">
            <div>
              <h2 className="text-xl font-bold text-forest-900">
                Environmental trends
              </h2>
              <p className="mt-1 text-sm text-ink/60">
                Temperature, humidity and grain moisture variation.
              </p>
            </div>

            {source === 'simulated' ? (
              <div className="grid gap-4 lg:grid-cols-2">
                <TrendChart
                  title="Temperature trend"
                  unit="°C"
                  data={trendData}
                  dataKey="temperature"
                  description="Illustrative temperature variation"
                />
                <TrendChart
                  title="Humidity trend"
                  unit="%"
                  data={trendData}
                  dataKey="humidity"
                  description="Illustrative relative humidity variation"
                />
                <TrendChart
                  title="Grain moisture trend"
                  unit="%"
                  data={trendData}
                  dataKey="moisture"
                  description="Illustrative grain moisture variation"
                />
              </div>
            ) : (
              <Card>
                <p className="font-semibold text-forest-900">
                  Historical trend unavailable
                </p>
                <p className="mt-1 text-sm text-ink/60">
                  Only the latest physical device reading is available.
                  Historical charts will appear when timestamped readings
                  are collected.
                </p>
              </Card>
            )}
          </section>

          <section>
            <div className="mb-4">
              <h2 className="text-xl font-bold text-forest-900">
                Sensor status
              </h2>
              <p className="mt-1 text-sm text-ink/60">
                Data collection and connection information.
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <StatusItem
                label="Data source"
                value={source === 'live' ? 'Physical device' : 'Simulation'}
                detail={
                  source === 'live'
                    ? 'A device reading was retrieved'
                    : 'Demonstration data is being displayed'
                }
                icon={<Radio size={19} />}
              />

              <StatusItem
                label="Device connection"
                value={source === 'live' ? 'Reading received' : 'Not connected'}
                detail={
                  source === 'live'
                    ? 'A physical device has submitted data'
                    : 'No physical sensor readings stored'
                }
                icon={
                  source === 'live'
                    ? <Wifi size={19} />
                    : <WifiOff size={19} />
                }
              />

              <StatusItem
                label="Last dashboard check"
                value={lastChecked ? lastChecked.toLocaleTimeString() : 'Unavailable'}
                detail={
                  lastChecked
                    ? lastChecked.toLocaleDateString()
                    : 'No successful refresh'
                }
                icon={<Clock size={19} />}
              />
            </div>

            {reading.recorded_at && (
              <p className="mt-3 text-xs text-ink/50">
                Device timestamp: {new Date(reading.recorded_at).toLocaleString()}
              </p>
            )}
          </section>
        </>
      )}
    </div>
  )
}
