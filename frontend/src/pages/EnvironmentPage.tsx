import { useCallback, useEffect, useState } from 'react'
import {
  Activity, Clock, Thermometer, Droplets, Wind,
  CloudRain, Gauge, RefreshCw, Radio, Wifi, WifiOff,
} from 'lucide-react'
import {
  CartesianGrid, Line, LineChart, ResponsiveContainer,
  Tooltip, XAxis, YAxis,
} from 'recharts'
import { Card } from '../components/ui/Card'
import { api, errMsg } from '../services/api'

type LocationOption = {
  name: string
  latitude: number
  longitude: number
}

const LOCATIONS: LocationOption[] = [
  { name: 'Ghaziabad', latitude: 28.6692, longitude: 77.4538 },
  { name: 'New Delhi', latitude: 28.6139, longitude: 77.2090 },
  { name: 'Lucknow', latitude: 26.8467, longitude: 80.9462 },
  { name: 'Mumbai', latitude: 19.0760, longitude: 72.8777 },
  { name: 'Kolkata', latitude: 22.5726, longitude: 88.3639 },
  { name: 'Chennai', latitude: 13.0827, longitude: 80.2707 },
  { name: 'Bengaluru', latitude: 12.9716, longitude: 77.5946 },
]

type Weather = {
  source: string
  data_type: string
  observed_at: string | null
  fetched_at: string
  current: {
    temperature_c: number | null
    humidity_pct: number | null
    apparent_temperature_c: number | null
    precipitation_mm: number | null
    rain_mm: number | null
    wind_speed_kmh: number | null
    surface_pressure_hpa: number | null
  }
  history: {
    time: string
    temperature_c: number | null
    humidity_pct: number | null
    precipitation_mm: number | null
  }[]
}

type AirQuality = {
  source: string
  observed_at: string | null
  current: {
    pm2_5: number | null
    pm10: number | null
    carbon_monoxide: number | null
    nitrogen_dioxide: number | null
    ozone: number | null
    us_aqi: number | null
    european_aqi: number | null
  }
}

type Sensor = {
  device_id: string
  location: string
  temperature_c: number
  humidity_pct: number
  grain_moisture_pct: number | null
  recorded_at: string
  source: string
}

function Metric({
  label,
  value,
  unit,
  icon,
}: {
  label: string
  value: number | null | undefined
  unit: string
  icon: React.ReactNode
}) {
  return (
    <Card>
      <div className="flex items-center justify-between">
        <p className="text-sm text-ink/60">{label}</p>
        <span className="text-emerald-700">{icon}</span>
      </div>
      <p className="mt-2 text-2xl font-semibold text-forest-900">
        {value == null ? 'Unavailable' : `${value} ${unit}`}
      </p>
    </Card>
  )
}

function TrendChart({
  title,
  data,
  dataKey,
  unit,
}: {
  title: string
  data: Weather['history']
  dataKey: 'temperature_c' | 'humidity_pct'
  unit: string
}) {
  const chartData = data
    .filter(item => item[dataKey] != null)
    .map(item => ({
      time: new Date(item.time).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      }),
      value: item[dataKey],
    }))

  return (
    <Card>
      <h3 className="mb-3 font-semibold text-forest-900">{title}</h3>
      {chartData.length === 0 ? (
        <p className="text-sm text-ink/60">Historical observations unavailable.</p>
      ) : (
        <div className="h-60">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="time" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} domain={['auto', 'auto']} />
              <Tooltip formatter={(value) => [`${value} ${unit}`, title]} />
              <Line
                type="monotone"
                dataKey="value"
                stroke="#287D52"
                strokeWidth={2.5}
                dot={false}
                activeDot={{ r: 5 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
      <p className="mt-2 text-xs text-ink/50">
        Hourly weather-model data supplied by Open-Meteo.
      </p>
    </Card>
  )
}

export default function EnvironmentPage() {
  const [location, setLocation] = useState(LOCATIONS[0])
  const [weather, setWeather] = useState<Weather>()
  const [air, setAir] = useState<AirQuality>()
  const [sensors, setSensors] = useState<Sensor[]>([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [lastChecked, setLastChecked] = useState<Date>()

  const loadData = useCallback(async () => {
    setLoading(true)
    setError('')

    const params = {
      latitude: location.latitude,
      longitude: location.longitude,
    }

    const [weatherResult, airResult, sensorResult] = await Promise.allSettled([
      api.get('/environment/weather', { params }),
      api.get('/environment/air-quality', { params }),
      api.get('/iot/readings', { params: { limit: 5 } }),
    ])

    if (weatherResult.status === 'fulfilled') {
      setWeather(weatherResult.value.data)
    } else {
      setWeather(undefined)
      setError(errMsg(weatherResult.reason))
    }

    if (airResult.status === 'fulfilled') {
      setAir(airResult.value.data)
    } else {
      setAir(undefined)
    }

    if (sensorResult.status === 'fulfilled') {
      setSensors(sensorResult.value.data ?? [])
    } else {
      setSensors([])
    }

    if (weatherResult.status === 'fulfilled' || airResult.status === 'fulfilled') {
      setLastChecked(new Date())
    }

    setLoading(false)
  }, [location])

  useEffect(() => {
    void loadData()
    const timer = window.setInterval(() => void loadData(), 15 * 60 * 1000)
    return () => window.clearInterval(timer)
  }, [loadData])

  const current = weather?.current
  const quality = air?.current

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Activity className="text-emerald-700" size={25} />
            <h1 className="text-3xl font-bold text-forest-900">
              Environmental Intelligence
            </h1>
          </div>
          <p className="mt-2 text-sm text-ink/60">
            Weather, air quality and physical storage sensor monitoring.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadData()}
          disabled={loading}
          className="flex items-center gap-2 rounded-xl border border-sand-300 bg-white px-3 py-2 text-sm font-medium hover:bg-sand-100 disabled:opacity-50"
        >
          <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
          Refresh
        </button>
      </div>

      <Card>
        <label htmlFor="environment-location" className="mb-2 block text-sm font-medium">
          Monitoring location
        </label>
        <select
          id="environment-location"
          value={location.name}
          onChange={event => {
            const selected = LOCATIONS.find(item => item.name === event.target.value)
            if (selected) setLocation(selected)
          }}
          className="w-full rounded-lg border border-sand-300 bg-white p-3 text-sm"
        >
          {LOCATIONS.map(item => (
            <option key={item.name} value={item.name}>{item.name}</option>
          ))}
        </select>
        <p className="mt-2 text-xs text-ink/50">
          Weather and air-quality estimates for {location.name}, India.
        </p>
      </Card>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          Weather data unavailable: {error}
        </div>
      )}

      {loading && !weather && (
        <div className="flex items-center gap-3 py-8 text-sm text-ink/60">
          <RefreshCw className="animate-spin" size={20} />
          Retrieving environmental observations...
        </div>
      )}

      {current && (
        <>
          <section className="space-y-3">
            <div>
              <h2 className="text-xl font-bold text-forest-900">Current weather</h2>
              <p className="text-xs text-ink/50">
                Source: {weather?.source} · Model-derived environmental data
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              <Metric label="Temperature" value={current.temperature_c} unit="°C" icon={<Thermometer size={20} />} />
              <Metric label="Relative humidity" value={current.humidity_pct} unit="%" icon={<Droplets size={20} />} />
              <Metric label="Feels like" value={current.apparent_temperature_c} unit="°C" icon={<Thermometer size={20} />} />
              <Metric label="Wind speed" value={current.wind_speed_kmh} unit="km/h" icon={<Wind size={20} />} />
              <Metric label="Precipitation" value={current.precipitation_mm} unit="mm" icon={<CloudRain size={20} />} />
              <Metric label="Surface pressure" value={current.surface_pressure_hpa} unit="hPa" icon={<Gauge size={20} />} />
            </div>
            <p className="text-xs text-ink/50">
              Weather timestamp: {weather?.observed_at ?? 'Not supplied'}
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-bold text-forest-900">Weather trends</h2>
            <div className="grid gap-4 lg:grid-cols-2">
              <TrendChart title="Temperature · last 24 hours" data={weather?.history ?? []} dataKey="temperature_c" unit="°C" />
              <TrendChart title="Humidity · last 24 hours" data={weather?.history ?? []} dataKey="humidity_pct" unit="%" />
            </div>
          </section>
        </>
      )}

      {quality && (
        <section className="space-y-3">
          <div>
            <h2 className="text-xl font-bold text-forest-900">Air quality</h2>
            <p className="text-xs text-ink/50">
              Source: {air?.source} · Model-derived estimates, not local sensor measurements
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <Metric label="US AQI" value={quality.us_aqi} unit="" icon={<Activity size={20} />} />
            <Metric label="PM2.5" value={quality.pm2_5} unit="µg/m³" icon={<Activity size={20} />} />
            <Metric label="PM10" value={quality.pm10} unit="µg/m³" icon={<Activity size={20} />} />
            <Metric label="Carbon monoxide" value={quality.carbon_monoxide} unit="µg/m³" icon={<Activity size={20} />} />
            <Metric label="Nitrogen dioxide" value={quality.nitrogen_dioxide} unit="µg/m³" icon={<Activity size={20} />} />
            <Metric label="Ozone" value={quality.ozone} unit="µg/m³" icon={<Activity size={20} />} />
          </div>
          <p className="text-xs text-ink/50">
            Air-quality timestamp: {air?.observed_at ?? 'Not supplied'}
          </p>
        </section>
      )}

      <section className="space-y-3">
        <div>
          <h2 className="text-xl font-bold text-forest-900">Physical storage sensors</h2>
          <p className="text-sm text-ink/60">
            These are actual device submissions, separate from external weather estimates.
          </p>
        </div>

        {sensors.length === 0 ? (
          <Card>
            <div className="flex items-center gap-3">
              <WifiOff className="text-ink/50" size={22} />
              <div>
                <p className="font-semibold">No physical sensor readings stored</p>
                <p className="text-sm text-ink/60">
                  ESP32 readings will appear here after authenticated device ingestion.
                </p>
              </div>
            </div>
          </Card>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {sensors.map(sensor => (
              <Card key={`${sensor.device_id}-${sensor.recorded_at}`}>
                <div className="flex items-center gap-2">
                  <Wifi className="text-emerald-700" size={18} />
                  <p className="font-semibold">{sensor.device_id}</p>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
                  <p>Temperature: <strong>{sensor.temperature_c} °C</strong></p>
                  <p>Humidity: <strong>{sensor.humidity_pct} %</strong></p>
                  <p>Grain moisture: <strong>{sensor.grain_moisture_pct == null ? 'Not supplied' : `${sensor.grain_moisture_pct} %`}</strong></p>
                  <p>Location: <strong>{sensor.location || 'Not specified'}</strong></p>
                </div>
                <p className="mt-3 text-xs text-ink/50">
                  Device timestamp: {new Date(sensor.recorded_at).toLocaleString()}
                </p>
              </Card>
            ))}
          </div>
        )}
      </section>

      <Card>
        <div className="flex items-center gap-2 text-sm">
          <Radio size={18} className="text-emerald-700" />
          <strong>Data provenance</strong>
        </div>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-ink/70">
          <li>Weather: Open-Meteo weather model.</li>
          <li>Air quality: Open-Meteo air-quality model.</li>
          <li>Storage readings: authenticated physical device submissions.</li>
          <li>Weather and air-quality values are not grain moisture measurements.</li>
        </ul>
        <p className="mt-3 text-xs text-ink/50">
          Last successful dashboard check: {lastChecked?.toLocaleString() ?? 'Unavailable'}
        </p>
        <p className="mt-2 text-xs text-ink/50">
          API documentation: open-meteo.com
        </p>
      </Card>
    </div>
  )
}
