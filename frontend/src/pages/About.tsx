import { useEffect, useState } from 'react'
import { Card } from '../components/ui/Card'
import { api, errMsg } from '../services/api'

export default function About() {
  const [content, setContent] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api.get('/about')
      .then(response => setContent(response.data.content || ''))
      .catch(error => setError(errMsg(error)))
      .finally(() => setLoading(false))
  }, [])

  return <div className="mx-auto max-w-4xl space-y-5">
    <div><h1 className="text-3xl">About Grain Intelligence</h1><p className="mt-1 text-sm text-ink/60">Learn about the platform and its capabilities.</p></div>
    <Card>
      {loading && <p className="text-sm text-ink/60">Loading About content…</p>}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {!loading && !error && <article className="space-y-4 text-sm leading-7 text-ink">
        {content.split(/\r?\n/).map((line, index) => {
          const value = line.trim()
          if (!value) return <div key={index} className="h-1" />
          if (value.startsWith('# ')) return <h2 key={index} className="text-2xl">{value.slice(2)}</h2>
          if (value.startsWith('## ')) return <h3 key={index} className="pt-2 text-lg">{value.slice(3)}</h3>
          if (value.startsWith('- ')) return <p key={index} className="pl-4">• {value.slice(2).replace(/\*\*/g, '')}</p>
          return <p key={index}>{value.replace(/\*\*/g, '').replace(/`/g, '')}</p>
        })}
      </article>}
    </Card>
  </div>
}
