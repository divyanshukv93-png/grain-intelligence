import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Card } from '../components/ui/Card'
import { ProvenanceBadge } from '../components/domain/ProvenanceBadge'
import { api, errMsg } from '../services/api'
import { getPageText as t } from '../i18n/pageTranslations'

type Price = {
  commodity: string; state: string; district: string; market: string
  modal_price: number; min_price: number | null; max_price: number | null
  unit: string; arrival_date: string; source: string; data_type: string
}
type CedaCommodity = { commodity_id: number; commodity_name: string }
type CedaPrice = {
  date?: string; arrival_date?: string; commodity_id?: number; commodity_name?: string
  min_price?: number | null; max_price?: number | null; modal_price?: number
  state?: string; district?: string; market?: string; source?: string
}
type CedaQuantity = {
  date?: string; arrival_date?: string; commodity_id?: number
  quantity?: number; quantity_unit?: string | null; source?: string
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
function formatDate(value?: string) { return value ? value.slice(0, 10) : '—' }
function formatNumber(value?: number | null) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return '—'
  return Number(value).toLocaleString('en-IN', { maximumFractionDigits: 2 })
}

function TrendChart({ title, rows, prefix = '', suffix = '', language }: {
  title: string; rows: Array<{ date: string; value: number }>
  prefix?: string; suffix?: string; language: string
}) {
  const valid = rows.filter(row => Number.isFinite(row.value) && row.value >= 0)
  if (!valid.length) return <Card title={title}><p className="text-sm text-ink/60">{t(language, 'noChart')}</p></Card>
  const max = Math.max(...valid.map(row => row.value), 1)
  const min = Math.min(...valid.map(row => row.value))
  const range = Math.max(max - min, 1)
  return (
    <Card title={title}>
      <div className="space-y-3">
        <div className="flex h-36 items-end gap-2 border-b border-sand-300 pb-2">
          {valid.map((row, index) => <div key={`${row.date}-${index}`} title={`${row.date}: ${prefix}${formatNumber(row.value)}${suffix}`} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end"><div className="w-full max-w-10 rounded-t bg-emerald-600" style={{ height: `${Math.max(5, ((row.value - min) / range) * 75 + 20)}%` }} /></div>)}
        </div>
        <div className="flex justify-between gap-2 text-xs text-ink/60"><span>{valid[0].date}</span><span>{valid[valid.length - 1].date}</span></div>
        <div className="text-sm">{t(language, 'latest')}: <strong>{prefix}{formatNumber(valid[valid.length - 1].value)}{suffix}</strong></div>
      </div>
    </Card>
  )
}

export default function MarketData() {
  const { i18n } = useTranslation()
  const language = i18n.resolvedLanguage ?? i18n.language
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

  useEffect(() => {
    setLoadingMandi(true)
    api.get('/market-data/prices', { params: { commodity: commodity || undefined, state: state || undefined } })
      .then(response => { setRows(extractRows<Price>(response)); setError('') })
      .catch(error => setError(errMsg(error)))
      .finally(() => setLoadingMandi(false))
  }, [commodity, state])

  useEffect(() => {
    api.get('/market-data/ceda/commodities')
      .then(response => {
        const mapped = extractRows<any>(response).map(item => ({
          commodity_id: Number(item.commodity_id ?? item.id),
          commodity_name: String(item.commodity_name ?? item.name ?? ''),
        })).filter(item => Number.isFinite(item.commodity_id) && item.commodity_name)
        setCommodities(mapped)
        const wheat = mapped.find(item => item.commodity_name.toLowerCase() === 'wheat')
        if (wheat && commodityId === '1') setCommodityId(String(wheat.commodity_id))
      })
      .catch(error => setCedaError(errMsg(error)))
  }, [])

  useEffect(() => {
    if (!commodityId) return
    let active = true
    setLoadingCeda(true)
    setCedaError('')
    Promise.all([
      api.get('/market-data/ceda/prices', { params: { commodity_id: Number(commodityId), limit: 500 } }),
      api.get('/market-data/ceda/quantities', { params: { commodity_id: Number(commodityId), limit: 500 } }),
    ]).then(([priceResponse, quantityResponse]) => {
      if (!active) return
      setCedaPrices(extractRows<CedaPrice>(priceResponse))
      setCedaQuantities(extractRows<CedaQuantity>(quantityResponse))
    }).catch(error => {
      if (!active) return
      setCedaPrices([])
      setCedaQuantities([])
      setCedaError(errMsg(error))
    }).finally(() => { if (active) setLoadingCeda(false) })
    return () => { active = false }
  }, [commodityId])

  const filteredPrices = useMemo(() => cedaPrices.filter(row => {
    const date = formatDate(row.date ?? row.arrival_date)
    return (!fromDate || date >= fromDate) && (!toDate || date <= toDate)
  }).sort((a, b) => formatDate(a.date ?? a.arrival_date).localeCompare(formatDate(b.date ?? b.arrival_date))), [cedaPrices, fromDate, toDate])

  const filteredQuantities = useMemo(() => cedaQuantities.filter(row => {
    const date = formatDate(row.date ?? row.arrival_date)
    return (!fromDate || date >= fromDate) && (!toDate || date <= toDate)
  }).sort((a, b) => formatDate(a.date ?? a.arrival_date).localeCompare(formatDate(b.date ?? b.arrival_date))), [cedaQuantities, fromDate, toDate])

  const priceChart = filteredPrices.filter(row => Number.isFinite(Number(row.modal_price))).map(row => ({ date: formatDate(row.date ?? row.arrival_date), value: Number(row.modal_price) }))
  const quantityChart = filteredQuantities.filter(row => Number.isFinite(Number(row.quantity))).map(row => ({ date: formatDate(row.date ?? row.arrival_date), value: Number(row.quantity) }))
  const latestPrice = filteredPrices.length ? filteredPrices[filteredPrices.length - 1] : null
  const latestQuantity = filteredQuantities.length ? filteredQuantities[filteredQuantities.length - 1] : null

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h1 className="text-3xl">{t(language, 'marketTitle')}</h1><p className="text-sm text-ink/60">{t(language, 'marketDescription')}</p></div>
        <ProvenanceBadge source="historical" />
      </div>

      <Card title={t(language, 'marketFilters')}>
        <div className="grid gap-3 sm:grid-cols-2">
          <input aria-label={t(language, 'commodityFilter')} className="rounded-lg border border-sand-300 px-3 py-2 text-sm" placeholder={t(language, 'commodityFilter')} value={commodity} onChange={event => setCommodity(event.target.value)} />
          <input aria-label={t(language, 'stateFilter')} className="rounded-lg border border-sand-300 px-3 py-2 text-sm" placeholder={t(language, 'stateFilter')} value={state} onChange={event => setState(event.target.value)} />
        </div>
      </Card>

      <Card title={t(language, 'cedaTitle')}>
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div><label className="mb-1 block text-sm font-medium">{t(language, 'cedaCommodity')}</label><select className="w-full rounded-lg border border-sand-300 px-3 py-2 text-sm" value={commodityId} onChange={event => setCommodityId(event.target.value)}>{commodities.length === 0 && <option value="1">Wheat (ID 1)</option>}{commodities.map(item => <option key={item.commodity_id} value={item.commodity_id}>{item.commodity_name}</option>)}</select></div>
            <div><label className="mb-1 block text-sm font-medium">{t(language, 'fromDate')}</label><input type="date" className="w-full rounded-lg border border-sand-300 px-3 py-2 text-sm" value={fromDate} onChange={event => setFromDate(event.target.value)} /></div>
            <div><label className="mb-1 block text-sm font-medium">{t(language, 'toDate')}</label><input type="date" className="w-full rounded-lg border border-sand-300 px-3 py-2 text-sm" value={toDate} onChange={event => setToDate(event.target.value)} /></div>
          </div>
          <p className="text-xs text-ink/60">{t(language, 'cedaNote')}</p>
          {cedaError && <p role="alert" className="text-sm text-red-700">CEDA: {cedaError}</p>}
          {loadingCeda ? <p className="text-sm">{t(language, 'loadingCeda')}</p> : <>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-sand-300 p-4"><p className="text-sm text-ink/60">{t(language, 'latestPrice')}</p><p className="mt-1 text-2xl font-semibold">{latestPrice ? `₹${formatNumber(latestPrice.modal_price)}` : '—'}</p><p className="text-xs text-ink/60">{t(language, 'perQuintal')} · {formatDate(latestPrice?.date ?? latestPrice?.arrival_date)}</p></div>
              <div className="rounded-xl border border-sand-300 p-4"><p className="text-sm text-ink/60">{t(language, 'latestQuantity')}</p><p className="mt-1 text-2xl font-semibold">{latestQuantity ? formatNumber(latestQuantity.quantity) : '—'}</p><p className="text-xs text-ink/60">{t(language, 'unitUnverified')} · {formatDate(latestQuantity?.date ?? latestQuantity?.arrival_date)}</p></div>
            </div>
            <div className="grid gap-4 lg:grid-cols-2">
              <TrendChart title={t(language, 'nationalPriceTrend')} rows={priceChart} prefix="₹" suffix=" / quintal" language={language} />
              <TrendChart title={t(language, 'nationalQuantityTrend')} rows={quantityChart} language={language} />
            </div>
            <div><h3 className="mb-2 font-semibold">{t(language, 'priceObservations')}</h3>
              {filteredPrices.length === 0 ? <p className="text-sm text-ink/60">{t(language, 'noPriceRecords')}</p> : <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b border-sand-300"><th className="py-2">{t(language, 'date')}</th><th>{t(language, 'minimum')} ₹/q</th><th>{t(language, 'modal')} ₹/q</th><th>{t(language, 'maximum')} ₹/q</th><th>{t(language, 'level')}</th></tr></thead><tbody>{filteredPrices.map((row, index) => <tr key={`${row.date ?? row.arrival_date}-${index}`} className="border-b border-sand-100"><td className="py-2">{formatDate(row.date ?? row.arrival_date)}</td><td>{formatNumber(row.min_price)}</td><td className="font-medium">₹{formatNumber(row.modal_price)}</td><td>{formatNumber(row.max_price)}</td><td>{t(language, 'allIndia')}</td></tr>)}</tbody></table></div>}
            </div>
            <div><h3 className="mb-2 font-semibold">{t(language, 'quantityObservations')}</h3>
              {filteredQuantities.length === 0 ? <p className="text-sm text-ink/60">{t(language, 'noQuantityRecords')}</p> : <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b border-sand-300"><th className="py-2">{t(language, 'date')}</th><th>{t(language, 'quantity')}</th><th>{t(language, 'unit')}</th><th>{t(language, 'level')}</th></tr></thead><tbody>{filteredQuantities.map((row, index) => <tr key={`${row.date ?? row.arrival_date}-${index}`} className="border-b border-sand-100"><td className="py-2">{formatDate(row.date ?? row.arrival_date)}</td><td>{formatNumber(row.quantity)}</td><td>{row.quantity_unit || t(language, 'notVerified')}</td><td>{t(language, 'allIndia')}</td></tr>)}</tbody></table></div>}
            </div>
            <div className="border-t border-sand-300 pt-3 text-xs text-ink/60">{t(language, 'cedaSource')}<br />{t(language, 'cedaDisclaimer')}</div>
          </>}
        </div>
      </Card>

      <Card title={t(language, 'agmarknetTitle')}>
        {error && <p role="alert" className="mb-3 text-sm text-red-700">{error}</p>}
        {loadingMandi ? <p className="text-sm">{t(language, 'loadingMandi')}</p> : rows.length === 0 ? <p className="text-sm text-ink/60">{t(language, 'noMandi')}</p> : <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b border-sand-300"><th className="py-2">{t(language, 'cedaCommodity')}</th><th>{t(language, 'market')}</th><th>{t(language, 'stateFilter')}</th><th>{t(language, 'modal')} ₹/q</th><th>{t(language, 'date')}</th><th>{t(language, 'source')}</th></tr></thead><tbody>{rows.map((row, index) => <tr key={`${row.market}-${row.arrival_date}-${index}`} className="border-b border-sand-100"><td className="py-2">{row.commodity}</td><td>{row.market}</td><td>{row.state}</td><td>₹{formatNumber(row.modal_price)}</td><td>{row.arrival_date}</td><td>{row.source}</td></tr>)}</tbody></table></div>}
      </Card>
    </div>
  )
}