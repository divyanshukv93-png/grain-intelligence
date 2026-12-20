import { useTranslation } from 'react-i18next'
import { getBadgeText } from '../../i18n/badgeTranslations'

export type Source = 'live' | 'historical' | 'simulated' | 'predicted' | 'demo'

const styles: Record<Source, string> = {
  live: 'bg-forest-100 text-forest-700',
  historical: 'bg-sand-100 text-ink',
  simulated: 'bg-olive-100 text-olive-700',
  predicted: 'bg-sky-100 text-sky-800',
  demo: 'bg-amber-100 text-amber-800',
}

const labels: Record<Source, string> = {
  live: 'sourceLive',
  historical: 'sourceHistorical',
  simulated: 'sourceSimulated',
  predicted: 'sourcePredicted',
  demo: 'sourceDemo',
}

export const ProvenanceBadge = ({ source }: { source: Source }) => {
  const { i18n } = useTranslation()
  const language = i18n.resolvedLanguage ?? i18n.language

  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${styles[source]}`}>
      {getBadgeText(language, labels[source])}
    </span>
  )
}
