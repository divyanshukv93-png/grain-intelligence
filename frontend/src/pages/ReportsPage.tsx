import { useEffect, useState } from 'react'
import {
  FileText,
  Download,
  Clock3,
  Trash2,
  LoaderCircle,
} from 'lucide-react'
import { api } from '../services/api'

type ReportType =
  | 'overview'
  | 'disease'
  | 'environment'
  | 'storage'
  | 'marketplace'

type ReportDefinition = {
  id: ReportType
  title: string
  description: string
}

type HistoryItem = {
  id: string
  type: ReportType
  title: string
  generatedAt: string
  filename: string
}

const HISTORY_KEY = 'grain-intelligence-report-history'

const REPORTS: ReportDefinition[] = [
  {
    id: 'overview',
    title: 'Overall system summary',
    description:
      'A combined snapshot of disease inspections, environmental readings, storage screening, and marketplace activity.',
  },
  {
    id: 'disease',
    title: 'Disease inspection report',
    description:
      'A summary of your saved AI disease inspections, including recorded predictions and confidence values.',
  },
  {
    id: 'environment',
    title: 'Environmental monitoring report',
    description:
      'The latest stored sensor reading, its source, and the available environmental data.',
  },
  {
    id: 'storage',
    title: 'Storage assessment report',
    description:
      'A transparent rule-based screening of the latest stored sensor reading, when one is available.',
  },
  {
    id: 'marketplace',
    title: 'Marketplace activity report',
    description:
      'Actual listing, ordered-demand, order, and buyer-inquiry aggregates from the marketplace database.',
  },
]

function readHistory(): HistoryItem[] {
  try {
    const value = localStorage.getItem(HISTORY_KEY)
    if (!value) return []

    const parsed = JSON.parse(value)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function saveHistory(items: HistoryItem[]) {
  localStorage.setItem(HISTORY_KEY, JSON.stringify(items.slice(0, 30)))
}

function getFilename(disposition: string | undefined, fallback: string) {
  const match = disposition?.match(/filename="?([^"]+)"?/i)
  return match?.[1] || fallback
}

async function getErrorMessage(error: any): Promise<string> {
  const data = error?.response?.data

  if (data instanceof Blob) {
    try {
      const parsed = JSON.parse(await data.text())
      return parsed.detail || 'The report could not be generated.'
    } catch {
      return 'The report could not be generated.'
    }
  }

  return (
    data?.detail ||
    error?.message ||
    'Unable to reach the reports service.'
  )
}

export default function ReportsPage() {
  const [history, setHistory] = useState<HistoryItem[]>([])
  const [generating, setGenerating] = useState<ReportType | null>(null)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  useEffect(() => {
    setHistory(readHistory())
  }, [])

  async function generateReport(report: ReportDefinition) {
    if (generating) return

    setGenerating(report.id)
    setError('')
    setSuccess('')

    try {
      const response = await api.get(
        `/reports/${report.id}/pdf`,
        { responseType: 'blob' },
      )

      const fallback = `grain-intelligence-${report.id}.pdf`
      const filename = getFilename(
        response.headers?.['content-disposition'],
        fallback,
      )

      const url = window.URL.createObjectURL(
        new Blob([response.data], { type: 'application/pdf' }),
      )

      const link = document.createElement('a')
      link.href = url
      link.download = filename
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.URL.revokeObjectURL(url)

      const item: HistoryItem = {
        id: `${Date.now()}-${report.id}`,
        type: report.id,
        title: report.title,
        generatedAt: new Date().toISOString(),
        filename,
      }

      const updated = [item, ...history].slice(0, 30)
      setHistory(updated)
      saveHistory(updated)
      setSuccess(`${report.title} generated and downloaded.`)
    } catch (err) {
      setError(await getErrorMessage(err))
    } finally {
      setGenerating(null)
    }
  }

  function clearHistory() {
    setHistory([])
    saveHistory([])
    setSuccess('Browser report history cleared.')
    setError('')
  }

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-3">
          <FileText className="h-8 w-8 text-forest-900" />
          <h1 className="text-3xl font-semibold">Reports Centre</h1>
        </div>
        <p className="mt-2 max-w-3xl text-sm text-ink/60">
          Generate downloadable PDF reports from the records currently
          available in Grain Intelligence.
        </p>
      </div>

      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
        <strong>Data transparency:</strong> Reports use stored database
        records where available. Missing readings are identified as
        unavailable, not replaced with invented measurements. Simulated
        dashboard values are not presented as physical sensor readings.
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800"
        >
          {error}
        </div>
      )}

      {success && (
        <div
          role="status"
          className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800"
        >
          {success}
        </div>
      )}

      <section className="space-y-3">
        <div>
          <h2 className="text-xl font-semibold">Available reports</h2>
          <p className="text-sm text-ink/60">
            Select a report to generate and download its PDF.
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {REPORTS.map((report) => {
            const isGenerating = generating === report.id

            return (
              <div
                key={report.id}
                className="flex flex-col justify-between rounded-xl border border-sand-300 bg-white p-5 shadow-sm"
              >
                <div>
                  <div className="flex items-start gap-3">
                    <div className="rounded-lg bg-forest-900/10 p-2">
                      <FileText className="h-5 w-5 text-forest-900" />
                    </div>
                    <div>
                      <h3 className="font-semibold">{report.title}</h3>
                      <p className="mt-2 text-sm leading-6 text-ink/60">
                        {report.description}
                      </p>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={generating !== null}
                  onClick={() => generateReport(report)}
                  className="mt-5 inline-flex items-center justify-center gap-2 rounded-lg bg-forest-900 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-forest-800 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isGenerating ? (
                    <>
                      <LoaderCircle className="h-4 w-4 animate-spin" />
                      Generating...
                    </>
                  ) : (
                    <>
                      <Download className="h-4 w-4" />
                      Generate PDF
                    </>
                  )}
                </button>
              </div>
            )
          })}
        </div>
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Clock3 className="h-5 w-5 text-forest-900" />
              <h2 className="text-xl font-semibold">Report history</h2>
            </div>
            <p className="mt-1 text-sm text-ink/60">
              Recent reports generated in this browser.
            </p>
          </div>

          {history.length > 0 && (
            <button
              type="button"
              onClick={clearHistory}
              className="inline-flex items-center gap-2 rounded-lg border border-sand-300 px-3 py-2 text-sm hover:bg-sand-100"
            >
              <Trash2 className="h-4 w-4" />
              Clear history
            </button>
          )}
        </div>

        <div className="overflow-hidden rounded-xl border border-sand-300 bg-white">
          {history.length === 0 ? (
            <div className="p-8 text-center">
              <FileText className="mx-auto h-8 w-8 text-ink/30" />
              <p className="mt-3 font-medium">No reports generated yet</p>
              <p className="mt-1 text-sm text-ink/60">
                Generated PDFs will appear here.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-sand-300">
              {history.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-3 p-4"
                >
                  <div className="min-w-0">
                    <p className="font-medium">{item.title}</p>
                    <p className="mt-1 break-all text-xs text-ink/50">
                      {item.filename}
                    </p>
                    <p className="mt-1 text-xs text-ink/50">
                      {new Date(item.generatedAt).toLocaleString()}
                    </p>
                  </div>
                  <span className="rounded-full bg-green-50 px-3 py-1 text-xs font-medium text-green-800">
                    Generated
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <p className="text-xs text-ink/50">
          History is stored locally in this browser. It does not represent
          a server-side archive of PDF files.
        </p>
      </section>
    </div>
  )
}