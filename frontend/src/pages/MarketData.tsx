
import { useEffect, useMemo, useState } from 'react'
import { Card } from '../components/ui/Card'
import { ProvenanceBadge } from '../components/domain/ProvenanceBadge'
import { api, errMsg } from '../services/api'

type Price = {
  commodity: string
  state: string
  district: string
  market: string
  modal_price: number
  min_price: number | null
  max_price: number | null
  unit: string
  arrival_date: string
  source: string
  data_type: string
}

type CedaCommodity = {
  commodity_id: number
  commodity_name: string
}

type CedaPrice = {
  date?: string
  arrival_date?: string
  commodity_id?: number
  commodity_name?: string
  min_price?: number | null
  max_price?: number | null
  modal_price?: number
  state?: string
  district?: string
  market?: string
  source?: string
}

type CedaQuantity = {
  date?: string
  arrival_date?: string
  commodity_id?: number
  quantity?: number
  quantity_unit?: string | null
  source?: string
}

function extractRows<T>(response: any): T[] {
  const body = response?.data ?? response

  if (Array.isArray(body)) return body
  if (Array.isArray(body?.data)) return body.data
  if (Array.isArray(body?.items)) return body.items
  if (Array.isArray(body?.commodities)) return body.commodities
  if (Array.isArray(body?.output?.data)) return body.output.data

  return []
}

function formatDate(value?: string) {
  if (!value) return '—'
  return value.slice(0, 10)
}

function formatNumber(value?: number | null) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) {
    return '—'
  }

  return Number(value).toLocaleString('en-IN', {
    maximumFractionDigits: 2,
  })
}

function TrendChart({
  title,
  rows,
  valueKey,
  prefix = '',
  suffix = '',
}: {
  title: string
  rows: Array<{ date: string; value: number }>
  valueKey: string
  prefix?: string
  suffix?: string
}) {
  const valid = rows.filter(
    row => Number.isFinite(row.value) && row.value >= 0
  )

  if (!valid.length) {
    return (
      <Card title={title}>
        <p className="text-sm text-ink/60">No chart data available yet.</p>
      </Card>
    )
  }

  const max = Math.max(...valid.map(row => row.value), 1)
  const min = Math.min(...valid.map(row => row.value))
  const range = Math.max(max - min, 1)

  return (
    <Card title={title}>
      <div className="space-y-3">
        <div className="flex items-end gap-2 h-36 border-b border-sand-300 pb-2">
          {valid.map((row, index) => (
            <div
              key={`${row.date}-${index}`}
              className="flex-1 min-w-0 flex flex-col items-center justify-end h-full"
              title={`${row.date}: ${prefix}${formatNumber(row.value)}${suffix}`}
            >
              <div
                className="w-full max-w-10 rounded-t bg-emerald-600"
                style={{
                  height: `${Math.max(5, ((row.value - min) / range) * 75 + 20)}%`,
                }}
              />
            </div>
          ))}
        </div>

        <div className="flex justify-between gap-2 text-xs text-ink/60">
          <span>{valid[0].date}</span>
          <span>{valid[valid.length - 1].date}</span>
        </div>

        <div className="text-sm">
          Latest: <strong>{prefix}{formatNumber(valid[valid.length - 1].value)}{suffix}</strong>
        </div>
      </div>
    </Card>
  )
}

export default function MarketData() {
  const [rows, setRows] = useState<Price[]>([])
  const [commodities, setCommodities] = useState<CedaCommodity[]>([])
  const [cedaPrices, setCedaPrices] = useState<CedaPrice[]>([])
  const [cedaQuantities, setCedaQuantities] = useState<CedaQuantity[]>([])

  const [commodity, setCommodity] = useState('')
  const [state, setState] = useState('')
  const [commodityId, setCommodityId] = useState('1')

  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')

  const [loadingMandi, setLoadingMandi] = useState(true)
  const [loadingCeda, setLoadingCeda] = useState(true)
  const [error, setError] = useState('')
  const [cedaError, setCedaError] = useState('')

  // Load the existing AGMARKNET mandi observations.
  useEffect(() => {
    setLoadingMandi(true)

    api.get('/market-data/prices', {
      params: {
        commodity: commodity || undefined,
        state: state || undefined,
      },
    })
      .then(response => {
        setRows(extractRows<Price>(response))
        setError('')
      })
      .catch(error => setError(errMsg(error)))
      .finally(() => setLoadingMandi(false))
  }, [commodity, state])

  // Load CEDA's commodity catalogue.
  useEffect(() => {
    api.get('/market-data/ceda/commodities')
      .then(response => {
        const items = extractRows<any>(response)

        const mapped = items.map(item => ({
          commodity_id: Number(item.commodity_id ?? item.id),
          commodity_name: String(item.commodity_name ?? item.name ?? ''),
        })).filter(item =>
          Number.isFinite(item.commodity_id) && item.commodity_name
        )

        setCommodities(mapped)

        const wheat = mapped.find(
          item => item.commodity_name.toLowerCase() === 'wheat'
        )

        if (wheat && commodityId === '1') {
          setCommodityId(String(wheat.commodity_id))
        }
      })
      .catch(error => {
        setCedaError(errMsg(error))
      })
  }, [])

  // Load national CEDA prices and quantities for the selected commodity.
  useEffect(() => {
    if (!commodityId) return

    let active = true
    setLoadingCeda(true)
    setCedaError('')

    Promise.all([
      api.get('/market-data/ceda/prices', {
        params: {
          commodity_id: Number(commodityId),
          limit: 500,
        },
      }),
      api.get('/market-data/ceda/quantities', {
        params: {
          commodity_id: Number(commodityId),
          limit: 500,
        },
      }),
    ])
      .then(([priceResponse, quantityResponse]) => {
        if (!active) return

        setCedaPrices(extractRows<CedaPrice>(priceResponse))
        setCedaQuantities(extractRows<CedaQuantity>(quantityResponse))
      })
      .catch(error => {
        if (!active) return

        setCedaPrices([])
        setCedaQuantities([])
        setCedaError(errMsg(error))
      })
      .finally(() => {
        if (active) setLoadingCeda(false)
      })

    return () => {
      active = false
    }
  }, [commodityId])

  const selectedCommodity = commodities.find(
    item => String(item.commodity_id) === commodityId
  )

  const filteredPrices = useMemo(() => {
    return cedaPrices.filter(row => {
      const date = formatDate(row.date ?? row.arrival_date)

      if (fromDate && date < fromDate) return false
      if (toDate && date > toDate) return false

      return true
    }).sort((a, b) =>
      formatDate(a.date ?? a.arrival_date).localeCompare(
        formatDate(b.date ?? b.arrival_date)
      )
    )
  }, [cedaPrices, fromDate, toDate])

  const filteredQuantities = useMemo(() => {
    return cedaQuantities.filter(row => {
      const date = formatDate(row.date ?? row.arrival_date)

      if (fromDate && date < fromDate) return false
      if (toDate && date > toDate) return false

      return true
    }).sort((a, b) =>
      formatDate(a.date ?? a.arrival_date).localeCompare(
        formatDate(b.date ?? b.arrival_date)
      )
    )
  }, [cedaQuantities, fromDate, toDate])

  const priceChart = filteredPrices
    .filter(row => Number.isFinite(Number(row.modal_price)))
    .map(row => ({
      date: formatDate(row.date ?? row.arrival_date),
      value: Number(row.modal_price),
    }))

  const quantityChart = filteredQuantities
    .filter(row => Number.isFinite(Number(row.quantity)))
    .map(row => ({
      date: formatDate(row.date ?? row.arrival_date),
      value: Number(row.quantity),
    }))

  const latestPrice = filteredPrices.length
    ? filteredPrices[filteredPrices.length - 1]
    : null

  const latestQuantity = filteredQuantities.length
    ? filteredQuantities[filteredQuantities.length - 1]
    : null

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl">Market intelligence</h1>
          <p className="text-sm text-ink/60">
            Historical agricultural market observations. These are not live
            quotes or forecasts.
          </p>
        </div>
        <ProvenanceBadge source="historical" />
      </div>

      <Card title="Market filters">
        <div className="grid gap-3 sm:grid-cols-2">
          <input
            className="rounded-lg border border-sand-300 px-3 py-2 text-sm"
            placeholder="Commodity filter for mandi data"
            value={commodity}
            onChange={event => setCommodity(event.target.value)}
          />

          <input
            className="rounded-lg border border-sand-300 px-3 py-2 text-sm"
            placeholder="State filter for mandi data"
            value={state}
            onChange={event => setState(event.target.value)}
          />
        </div>
      </Card>

      <Card title="CEDA national market data">
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-sm font-medium">
                CEDA commodity
              </label>
              <select
                className="w-full rounded-lg border border-sand-300 px-3 py-2 text-sm"
                value={commodityId}
                onChange={event => setCommodityId(event.target.value)}
              >
                {commodities.length === 0 && (
                  <option value="1">Wheat (ID 1)</option>
                )}

                {commodities.map(item => (
                  <option
                    key={item.commodity_id}
                    value={item.commodity_id}
                  >
                    {item.commodity_name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium">
                From date
              </label>
              <input
                type="date"
                className="w-full rounded-lg border border-sand-300 px-3 py-2 text-sm"
                value={fromDate}
                onChange={event => setFromDate(event.target.value)}
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium">
                To date
              </label>
              <input
                type="date"
                className="w-full rounded-lg border border-sand-300 px-3 py-2 text-sm"
                value={toDate}
                onChange={event => setToDate(event.target.value)}
              />
            </div>
          </div>

          <p className="text-xs text-ink/60">
            CEDA observations are national aggregates. The date filters apply
            to the records already imported into your database; they do not
            trigger a new import.
          </p>

          {cedaError && (
            <p role="alert" className="text-sm text-red-700">
              CEDA: {cedaError}
            </p>
          )}

          {loadingCeda ? (
            <p className="text-sm">Loading CEDA data…</p>
          ) : (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-sand-300 p-4">
                  <p className="text-sm text-ink/60">Latest modal price</p>
                  <p className="mt-1 text-2xl font-semibold">
                    {latestPrice
                      ? `₹${formatNumber(latestPrice.modal_price)}`
                      : '—'}
                  </p>
                  <p className="text-xs text-ink/60">
                    Per quintal · {formatDate(latestPrice?.date ?? latestPrice?.arrival_date)}
                  </p>
                </div>

                <div className="rounded-xl border border-sand-300 p-4">
                  <p className="text-sm text-ink/60">Latest reported quantity</p>
                  <p className="mt-1 text-2xl font-semibold">
                    {latestQuantity
                      ? formatNumber(latestQuantity.quantity)
                      : '—'}
                  </p>
                  <p className="text-xs text-ink/60">
                    Unit not verified · {formatDate(latestQuantity?.date ?? latestQuantity?.arrival_date)}
                  </p>
                </div>
              </div>

              <div className="grid gap-4 lg:grid-cols-2">
                <TrendChart
                  title="National modal price trend"
                  rows={priceChart}
                  valueKey="modal_price"
                  prefix="₹"
                  suffix=" / quintal"
                />

                <TrendChart
                  title="National quantity trend"
                  rows={quantityChart}
                  valueKey="quantity"
                />
              </div>

              <div>
                <h3 className="mb-2 font-semibold">
                  CEDA national price observations
                </h3>

                {filteredPrices.length === 0 ? (
                  <p className="text-sm text-ink/60">
                    No CEDA price observations for this commodity and date
                    range. An administrator may need to import the required
                    period.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr className="border-b border-sand-300">
                          <th className="py-2">Date</th>
                          <th>Min ₹/q</th>
                          <th>Modal ₹/q</th>
                          <th>Max ₹/q</th>
                          <th>Level</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredPrices.map((row, index) => (
                          <tr
                            key={`${row.date ?? row.arrival_date}-${index}`}
                            className="border-b border-sand-100"
                          >
                            <td className="py-2">
                              {formatDate(row.date ?? row.arrival_date)}
                            </td>
                            <td>{formatNumber(row.min_price)}</td>
                            <td className="font-medium">
                              ₹{formatNumber(row.modal_price)}
                            </td>
                            <td>{formatNumber(row.max_price)}</td>
                            <td>All India</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div>
                <h3 className="mb-2 font-semibold">
                  CEDA national quantity observations
                </h3>

                {filteredQuantities.length === 0 ? (
                  <p className="text-sm text-ink/60">
                    No quantity observations available for this selection.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr className="border-b border-sand-300">
                          <th className="py-2">Date</th>
                          <th>Quantity</th>
                          <th>Unit</th>
                          <th>Level</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredQuantities.map((row, index) => (
                          <tr
                            key={`${row.date ?? row.arrival_date}-${index}`}
                            className="border-b border-sand-100"
                          >
                            <td className="py-2">
                              {formatDate(row.date ?? row.arrival_date)}
                            </td>
                            <td>{formatNumber(row.quantity)}</td>
                            <td>{row.quantity_unit || 'Not verified'}</td>
                            <td>All India</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="border-t border-sand-300 pt-3 text-xs text-ink/60">
                Source: CEDA Agri Market Data (CEDA-AMD), 2000–2023.
                Centre for Economic Data & Analysis, Ashoka University.
                <br />
                Data is historical and subject to the coverage and update
                frequency of the source. CEDA does not endorse this project.
              </div>
            </>
          )}
        </div>
      </Card>

      <Card title="AGMARKNET mandi observations">
        {error && (
          <p role="alert" className="mb-3 text-sm text-red-700">
            {error}
          </p>
        )}

        {loadingMandi ? (
          <p className="text-sm">Loading mandi observations…</p>
        ) : rows.length === 0 ? (
          <p className="text-sm text-ink/60">
            No imported mandi observations. An administrator must configure
            the data.gov.in resource and import records.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-sand-300">
                  <th className="py-2">Commodity</th>
                  <th>Market</th>
                  <th>State</th>
                  <th>Modal ₹/q</th>
                  <th>Date</th>
                  <th>Source</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row, index) => (
                  <tr
                    key={`${row.market}-${row.arrival_date}-${index}`}
                    className="border-b border-sand-100"
                  >
                    <td className="py-2">{row.commodity}</td>
                    <td>{row.market}</td>
                    <td>{row.state}</td>
                    <td>₹{formatNumber(row.modal_price)}</td>
                    <td>{row.arrival_date}</td>
                    <td>{row.source}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  )
}
