import { useTranslation } from 'react-i18next'
import { getBadgeText } from '../../i18n/badgeTranslations'

type RiskLevel = 'low' | 'mid' | 'high'

const styles: Record<RiskLevel, string> = {
  low: 'bg-forest-100 text-forest-700',
  mid: 'bg-amber-100 text-amber-800',
  high: 'bg-red-100 text-red-800',
}

const labels: Record<RiskLevel, string> = {
  low: 'riskLow',
  mid: 'riskWatch',
  high: 'riskHigh',
}

export const RiskPill = ({ level }: { level: RiskLevel }) => {
  const { i18n } = useTranslation()
  const language = i18n.resolvedLanguage ?? i18n.language

  return (
    <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${styles[level]}`}>
      {getBadgeText(language, labels[level])}
    </span>
  )
}
