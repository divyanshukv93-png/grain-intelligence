import { useTranslation } from 'react-i18next'
import type { CertSource } from '../../services/mock'
import { getBadgeText } from '../../i18n/badgeTranslations'

const styles: Record<CertSource | 'none', string> = {
  lab_certified: 'bg-forest-100 text-forest-700',
  human_verified: 'bg-olive-100 text-olive-700',
  ai_assessment: 'bg-amber-100 text-amber-800',
  none: 'bg-sand-100 text-ink',
}

const labels: Record<CertSource | 'none', string> = {
  lab_certified: 'certLabCertified',
  human_verified: 'certHumanVerified',
  ai_assessment: 'certAiUnverified',
  none: 'certNone',
}

export const CertBadge = ({ source }: { source?: CertSource }) => {
  const { i18n } = useTranslation()
  const language = i18n.resolvedLanguage ?? i18n.language
  const key = source ?? 'none'

  return (
    <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${styles[key]}`}>
      {getBadgeText(language, labels[key])}
    </span>
  )
}
