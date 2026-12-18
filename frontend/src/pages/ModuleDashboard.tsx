import { useState } from 'react'
import { api, errMsg } from '../services/api'
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Card } from '../components/ui/Card'
import { ProvenanceBadge, Source } from '../components/domain/ProvenanceBadge'

export type Cfg = {
  source: Source
  note?: string
  upload?: boolean
  stats?: [string, string][]
  bullets?: { title: string; items: string[] }
  chart?: {
    title: string
    kind: 'line' | 'bar'
    x: string
    series: string[]
    data: Record<string, string | number>[]
  }
  table?: { title: string; cols: string[]; rows: string[][] }
}

type Prediction = {
  label: string
  crop: string
  score: number
}

type Inspection = {
  report_id: number
  mode: string
  status: string
  prediction: string | null
  predicted_crop?: string | null
  confidence: number | null
  message: string
  score_interpretation?: string
  top_predictions: Prediction[]
  image_checks: {
    width: number
    height: number
    sharpness: number
    brightness: number
    usable: boolean
  } | null
}

const COLORS = ['#2F6B4F', '#B7791F', '#7A8450']

export default function ModuleDashboard({
  title,
  cfg,
}: {
  title: string
  cfg: Cfg
}) {
  const [img, setImg] = useState<string>()
  const [inspection, setInspection] = useState<Inspection>()
  const [uploadError, setUploadError] = useState('')
  const [uploading, setUploading] = useState(false)
  const [grainType, setGrainType] = useState('Wheat')
  const [imageSubject, setImageSubject] = useState('plant_leaf')

  const c = cfg.chart

  async function handleUpload(file?: File) {
    if (!file) return

    if (!['image/jpeg', 'image/png'].includes(file.type)) {
      setUploadError('Please select a JPEG or PNG image.')
      return
    }

    if (file.size > 8 * 1024 * 1024) {
      setUploadError('Image must be 8 MB or smaller.')
      return
    }

    setImg(URL.createObjectURL(file))
    setInspection(undefined)
    setUploadError('')
    setUploading(true)

    const form = new FormData()
    form.append('file', file)
    form.append('grain_type', grainType)
    form.append('image_subject', imageSubject)

    try {
      const response = await api.post(
        '/disease-detection/analyze',
        form,
      )
      setInspection(response.data as Inspection)
    } catch (error) {
      setUploadError(errMsg(error))
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-3xl">{title}</h1>
        <ProvenanceBadge source={cfg.source} />
      </div>

      {cfg.note && (
        <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
          {cfg.note}
        </p>
      )}

      {cfg.stats && (
        <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
          {cfg.stats.map(([key, value]) => (
            <Card key={key}>
              <p className="text-sm text-ink/70">{key}</p>
              <p className="mt-1 font-display text-2xl text-forest-900">
                {value}
              </p>
            </Card>
          ))}
        </div>
      )}

      {cfg.upload && (
        <Card title="AI crop health screening">
          <div className="space-y-4">
            <div>
              <label
                htmlFor="crop-type"
                className="mb-1 block text-sm font-medium"
              >
                Crop
              </label>
              <select
                id="crop-type"
                value={grainType}
                onChange={event => setGrainType(event.target.value)}
                className="w-full rounded-lg border border-sand-300 bg-white p-2 text-sm"
              >
                <option value="Wheat">Wheat</option>
                <option value="Rice">Rice</option>
                <option value="Maize">Maize</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="image-subject"
                className="mb-1 block text-sm font-medium"
              >
                Image subject
              </label>
              <select
                id="image-subject"
                value={imageSubject}
                onChange={event => {
                  setImageSubject(event.target.value)
                  setInspection(undefined)
                  setUploadError('')
                }}
                className="w-full rounded-lg border border-sand-300 bg-white p-2 text-sm"
              >
                <option value="plant_leaf">Plant leaf</option>
                <option value="harvested_grain">Harvested grain</option>
              </select>
              <p className="mt-1 text-xs text-ink/60">
                CyberLeaf currently supports plant-leaf screening only.
                Harvested-grain inspection is not yet supported.
              </p>
            </div>

            <div>
              <label
                htmlFor="disease-image"
                className="mb-1 block text-sm font-medium"
              >
                Upload image (maximum 8 MB)
              </label>
              <input
                id="disease-image"
                type="file"
                accept="image/jpeg,image/png"
                onChange={event => handleUpload(event.target.files?.[0])}
                disabled={uploading}
                className="text-sm"
              />
            </div>

            {img && (
              <img
                src={img}
                alt="Uploaded crop inspection"
                className="max-h-64 rounded-lg object-contain"
              />
            )}

            {uploading && (
              <p className="text-sm text-ink/70">
                Running AI screening…
              </p>
            )}

            {uploadError && (
              <p role="alert" className="text-sm text-red-700">
                {uploadError}
              </p>
            )}

            {inspection && (
              <div className="space-y-3 rounded-lg border border-sand-200 p-4">
                <div>
                  <p className="font-semibold">
                    Screening result · {inspection.mode}
                  </p>
                  <p className="mt-1 text-sm">{inspection.message}</p>
                </div>

                {inspection.status === 'screened' && (
                  <div>
                    <p className="text-sm font-medium">
                      Highest-scoring class
                    </p>
                    <p className="text-lg font-semibold text-forest-900">
                      {inspection.prediction}
                    </p>
                    <p className="text-sm">
                      Raw model score: {inspection.confidence}%
                    </p>
                  </div>
                )}

                {inspection.status === 'crop_mismatch' && (
                  <p className="text-sm font-medium text-amber-800">
                    Crop mismatch: no diagnosis assigned.
                  </p>
                )}

                {inspection.status === 'unsupported' && (
                  <p className="text-sm font-medium text-amber-800">
                    This image subject is not supported by the current model.
                  </p>
                )}

                {inspection.top_predictions?.length > 0 && (
                  <div>
                    <p className="mb-2 text-sm font-medium">
                      Top model predictions
                    </p>
                    <ul className="space-y-1 text-sm">
                      {inspection.top_predictions.map(item => (
                        <li key={item.label} className="flex justify-between gap-4">
                          <span>
                            {item.label.replace(/_/g, ' ')}
                            {' '}({item.crop})
                          </span>
                          <span className="font-medium">
                            {item.score.toFixed(2)}%
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {inspection.image_checks && (
                  <div className="text-sm">
                    <p className="font-medium">Image quality checks</p>
                    <p>
                      Dimensions: {inspection.image_checks.width} ×{' '}
                      {inspection.image_checks.height}
                    </p>
                    <p>
                      Image quality heuristic:{' '}
                      {inspection.image_checks.usable
                        ? 'Passed'
                        : 'Warning'}
                    </p>
                  </div>
                )}

                {inspection.score_interpretation && (
                  <p className="text-xs text-ink/60">
                    {inspection.score_interpretation}
                  </p>
                )}

                <p className="text-xs text-ink/60">
                  Report ID: {inspection.report_id}
                </p>
              </div>
            )}
          </div>
        </Card>
      )}

      {c && (
        <Card title={c.title}>
          <div className="h-72">
            <ResponsiveContainer>
              {c.kind === 'line' ? (
                <LineChart data={c.data}>
                  <CartesianGrid stroke="#E2D9BF" strokeDasharray="3 3" />
                  <XAxis dataKey={c.x} fontSize={12} />
                  <YAxis fontSize={12} />
                  <Tooltip />
                  <Legend />
                  {c.series.map((series, i) => (
                    <Line
                      key={series}
                      dataKey={series}
                      stroke={COLORS[i]}
                      strokeWidth={2}
                      dot={false}
                    />
                  ))}
                </LineChart>
              ) : (
                <BarChart data={c.data}>
                  <CartesianGrid stroke="#E2D9BF" strokeDasharray="3 3" />
                  <XAxis dataKey={c.x} fontSize={12} />
                  <YAxis fontSize={12} />
                  <Tooltip />
                  <Legend />
                  {c.series.map((series, i) => (
                    <Bar
                      key={series}
                      dataKey={series}
                      fill={COLORS[i]}
                      radius={[4, 4, 0, 0]}
                    />
                  ))}
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>
        </Card>
      )}

      {cfg.table && (
        <Card title={cfg.table.title}>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-sand-300 text-ink/70">
                  {cfg.table.cols.map(header => (
                    <th key={header} className="py-2 pr-4 font-medium">
                      {header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {cfg.table.rows.map((row, i) => (
                  <tr key={i} className="border-b border-sand-100">
                    {row.map((value, j) => (
                      <td key={j} className="py-2 pr-4">
                        {value}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {cfg.bullets && (
        <Card title={cfg.bullets.title}>
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {cfg.bullets.items.map(item => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  )
}
