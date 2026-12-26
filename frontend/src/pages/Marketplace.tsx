import { useCallback, useEffect, useState } from 'react'
import { MapPin, Search } from 'lucide-react'
import { Card } from '../components/ui/Card'
import { CertBadge } from '../components/domain/CertBadge'
import { useAuth } from '../contexts/RoleContext'
import { api, errMsg } from '../services/api'
import type { CertSource } from '../services/mock'
import OrdersPanel from '../components/domain/OrdersPanel'
import { SkeletonBlock } from '../components/ui/Skeleton'

type L = {
  id: number
  seller_id: number
  grain: string
  quantity_tonnes: number
  price_per_quintal: number
  location: string
  certificate_source: CertSource | null
}

const input = 'rounded-lg border border-sand-300 bg-white px-3 py-2 text-sm'

export default function Marketplace() {
  const { role } = useAuth()

  const [rows, setRows] = useState<L[]>([])
  const [err, setErr] = useState('')
  const [loading, setLoading] = useState(true)

  const [loc, setLoc] = useState('')
  const [grain, setGrain] = useState('All')
  const [max, setMax] = useState('')
  const [sent, setSent] = useState<number[]>([])

  const [d, setD] = useState({
    grain: 'Wheat',
    qty: '',
    price: '',
    location: '',
  })

  const [formErr, setFormErr] = useState('')

  const canSell = role === 'seller' || role === 'farmer'

  const load = useCallback(() => {
    setLoading(true)

    api.get('/marketplace/listings', {
      params: {
        grain: grain === 'All' ? undefined : grain,
        max_price: max || undefined,
        location: loc || undefined,
      },
    })
      .then(response => {
        setRows(response.data)
        setErr('')
      })
      .catch(error => setErr(errMsg(error)))
      .finally(() => setLoading(false))
  }, [grain, max, loc])

  useEffect(() => {
    const timer = setTimeout(load, 300)
    return () => clearTimeout(timer)
  }, [load])

  const add = async () => {
    setFormErr('')

    try {
      await api.post('/marketplace/listings', {
        grain: d.grain,
        quantity_tonnes: +d.qty,
        price_per_quintal: +d.price,
        location: d.location,
      })

      setD({
        grain: 'Wheat',
        qty: '',
        price: '',
        location: '',
      })

      load()
    } catch (error) {
      setFormErr(errMsg(error))
    }
  }

  const inquire = async (id: number) => {
    try {
      await api.post('/orders', {
        listing_id: id,
        quantity_tonnes: 1,
      })

      setSent(current => [...current, id])
    } catch (error) {
      setErr(errMsg(error))
    }
  }

  return (
    <div className="space-y-6">
      <h1 className="text-3xl">Marketplace</h1>

      {canSell && (
        <Card title="Add a grain listing">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <select
              aria-label="Grain"
              className={input}
              value={d.grain}
              onChange={event =>
                setD({ ...d, grain: event.target.value })
              }
            >
              {['Wheat', 'Rice', 'Maize'].map(grain => (
                <option key={grain}>{grain}</option>
              ))}
            </select>

            <input
              className={input}
              placeholder="Quantity (tonnes)"
              inputMode="decimal"
              value={d.qty}
              onChange={event =>
                setD({ ...d, qty: event.target.value })
              }
            />

            <input
              className={input}
              placeholder="Price (₹/quintal)"
              inputMode="numeric"
              value={d.price}
              onChange={event =>
                setD({ ...d, price: event.target.value })
              }
            />

            <input
              className={input}
              placeholder="Location"
              value={d.location}
              onChange={event =>
                setD({ ...d, location: event.target.value })
              }
            />

            <button
              onClick={add}
              className="rounded-lg bg-forest-700 px-4 py-2 text-sm font-medium text-white hover:bg-forest-900"
            >
              Publish listing
            </button>
          </div>

          {formErr && (
            <p role="alert" className="mt-2 text-sm text-red-700">
              {formErr}
            </p>
          )}
        </Card>
      )}

      <Card>
        <div className="flex flex-wrap gap-3">
          <div className="relative min-w-[200px] flex-1">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-ink/50" />

            <input
              className={`${input} w-full pl-9`}
              placeholder="Search by location"
              value={loc}
              onChange={event => setLoc(event.target.value)}
            />
          </div>

          <select
            aria-label="Grain filter"
            className={input}
            value={grain}
            onChange={event => setGrain(event.target.value)}
          >
            {['All', 'Wheat', 'Rice', 'Maize'].map(grain => (
              <option key={grain}>{grain}</option>
            ))}
          </select>

          <input
            className={`${input} w-40`}
            placeholder="Max ₹/quintal"
            inputMode="numeric"
            value={max}
            onChange={event =>
              setMax(event.target.value.replace(/\D/g, ''))
            }
          />
        </div>
      </Card>

      {err && (
        <p role="alert" className="text-sm text-red-700">
          {err}
        </p>
      )}

      {loading ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }, (_, index) => (
            <Card key={index}>
              <SkeletonBlock className="h-5 w-2/3" />
              <SkeletonBlock className="mt-5 h-8 w-1/2" />
              <SkeletonBlock className="mt-4 h-4 w-3/4" />
              <SkeletonBlock className="mt-3 h-3 w-1/3" />
              <SkeletonBlock className="mt-5 h-9 w-2/5" />
            </Card>
          ))}
        </div>
      ) : rows.length === 0 ? (
        <Card>
          <p className="text-sm">
            No listings yet
            {canSell
              ? '. Publish the first one above.'
              : ' match these filters.'}
          </p>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {rows.map(listing => (
            <Card key={listing.id}>
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-lg">
                  {listing.grain} · {listing.quantity_tonnes} t
                </h3>

                <CertBadge
                  source={listing.certificate_source ?? undefined}
                />
              </div>

              <p className="mt-1 text-xl font-semibold text-forest-700">
                ₹{listing.price_per_quintal.toLocaleString('en-IN')}
                <span className="text-sm font-normal text-ink/60">
                  {' '}/ quintal
                </span>
              </p>

              <p className="mt-2 flex items-center gap-1 text-sm text-ink/70">
                <MapPin className="h-3.5 w-3.5" />
                {listing.location}
              </p>

              <p className="text-xs text-ink/60">
                Seller #{listing.seller_id}
              </p>

              {role === 'buyer' && (
                <button
                  disabled={sent.includes(listing.id)}
                  onClick={() => inquire(listing.id)}
                  className="mt-4 rounded-lg bg-forest-700 px-3 py-1.5 text-sm text-white disabled:bg-sand-300 disabled:text-ink"
                >
                  {sent.includes(listing.id)
                    ? 'Request sent'
                    : 'Request 1 tonne'}
                </button>
              )}
            </Card>
          ))}
        </div>
      )}

      <OrdersPanel key={sent.length} />
    </div>
  )
}