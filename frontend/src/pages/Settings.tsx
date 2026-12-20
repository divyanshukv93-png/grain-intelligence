import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  UserCircle, Globe, Bell, ShieldCheck, Server, RefreshCw,
  LogOut, Monitor, CheckCircle2, AlertCircle, Settings as SettingsIcon
} from 'lucide-react'
import { useAuth } from '../contexts/RoleContext'
import { api } from '../services/api'
import { LANGUAGES } from '../i18n'
import { getPageText as t } from '../i18n/pageTranslations'

type NotificationPreferences = {
  inApp: boolean
  marketUpdates: boolean
  storageAlerts: boolean
  diseaseAlerts: boolean
}

const STORAGE_KEY = 'grain-intelligence-notifications'
const DEFAULT_NOTIFICATIONS: NotificationPreferences = {
  inApp: true, marketUpdates: true, storageAlerts: true, diseaseAlerts: true,
}

function loadNotifications(): NotificationPreferences {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    return saved ? { ...DEFAULT_NOTIFICATIONS, ...JSON.parse(saved) } : DEFAULT_NOTIFICATIONS
  } catch { return DEFAULT_NOTIFICATIONS }
}

function Section({ title, description, icon: Icon, children }: {
  title: string
  description: string
  icon: React.ElementType
  children: React.ReactNode
}) {
  return (
    <section className="rounded-xl border border-sand-300 bg-white p-5 shadow-sm">
      <div className="mb-5 flex items-start gap-3">
        <div className="rounded-lg bg-forest-50 p-2 text-forest-800"><Icon size={21} /></div>
        <div><h2 className="text-lg font-semibold">{title}</h2><p className="mt-1 text-sm text-ink/60">{description}</p></div>
      </div>
      {children}
    </section>
  )
}

function PreferenceToggle({ title, description, checked, onChange }: {
  title: string
  description: string
  checked: boolean
  onChange: (value: boolean) => void
}) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4 border-b border-sand-100 py-3 last:border-0">
      <span><span className="block text-sm font-medium text-ink">{title}</span><span className="mt-1 block text-xs text-ink/60">{description}</span></span>
      <input type="checkbox" checked={checked} onChange={event => onChange(event.target.checked)} className="h-5 w-5 shrink-0 accent-[#2F6B4F]" />
    </label>
  )
}

export default function Settings() {
  const { user, role, logout } = useAuth()
  const { i18n } = useTranslation()
  const language = i18n.resolvedLanguage ?? i18n.language
  const [notifications, setNotifications] = useState<NotificationPreferences>(loadNotifications)
  const [backendStatus, setBackendStatus] = useState<'checking' | 'online' | 'offline'>('checking')
  const [lastChecked, setLastChecked] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const checkBackend = useCallback(async () => {
    setBackendStatus('checking')
    try { await api.get('/health'); setBackendStatus('online') }
    catch { setBackendStatus('offline') }
    setLastChecked(new Date().toLocaleTimeString())
  }, [])

  useEffect(() => { void checkBackend() }, [checkBackend])

  function updateNotification(key: keyof NotificationPreferences, value: boolean) {
    setNotifications(previous => {
      const updated = { ...previous, [key]: value }
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(updated)) } catch { /* Keep in-memory state. */ }
      return updated
    })
  }

  async function changeLanguage(nextLanguage: string) {
    setSaving(true)
    try {
      await i18n.changeLanguage(nextLanguage)
      localStorage.setItem('lang', nextLanguage)
    } finally { setSaving(false) }
  }

  const statusColor = backendStatus === 'online'
    ? 'text-green-700 bg-green-50'
    : backendStatus === 'offline'
      ? 'text-red-700 bg-red-50'
      : 'text-amber-700 bg-amber-50'

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex items-center gap-3">
        <div className="rounded-xl bg-forest-100 p-3 text-forest-900"><SettingsIcon size={25} /></div>
        <div><h1 className="text-3xl">{t(language, 'settingsTitle')}</h1><p className="mt-1 text-sm text-ink/60">{t(language, 'settingsDescription')}</p></div>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Section title={t(language, 'account')} description={t(language, 'accountDescription')} icon={UserCircle}>
          <div className="space-y-4">
            <div><p className="text-xs text-ink/50">{t(language, 'email')}</p><p className="mt-1 break-all text-sm font-medium">{user?.email ?? t(language, 'unavailable')}</p></div>
            <div className="grid grid-cols-2 gap-4">
              <div><p className="text-xs text-ink/50">{t(language, 'accountId')}</p><p className="mt-1 text-sm font-medium">{user?.id ?? t(language, 'unavailable')}</p></div>
              <div><p className="text-xs text-ink/50">{t(language, 'accountRole')}</p><span className="mt-1 inline-block rounded-full bg-forest-50 px-3 py-1 text-xs font-semibold capitalize text-forest-900">{role}</span></div>
            </div>
            <div className="rounded-lg bg-sand-50 p-3 text-xs text-ink/60">{t(language, 'accountNote')}</div>
          </div>
        </Section>

        <Section title={t(language, 'language')} description={t(language, 'languageDescription')} icon={Globe}>
          <label className="block text-sm font-medium" htmlFor="settings-language">{t(language, 'applicationLanguage')}</label>
          <select id="settings-language" value={language} disabled={saving} onChange={event => void changeLanguage(event.target.value)} className="mt-2 w-full rounded-lg border border-sand-300 bg-white p-3 text-sm">
            {LANGUAGES.map(item => <option key={item.code} value={item.code}>{item.nativeName} · {item.name}</option>)}
          </select>
          <p className="mt-3 text-xs text-ink/60">{t(language, 'languageSaved')}</p>
        </Section>

        <Section title={t(language, 'notifications')} description={t(language, 'notificationsDescription')} icon={Bell}>
          <div>
            <PreferenceToggle title={t(language, 'enableNotifications')} description={t(language, 'masterNotifications')} checked={notifications.inApp} onChange={value => updateNotification('inApp', value)} />
            <PreferenceToggle title={t(language, 'marketUpdates')} description={t(language, 'marketUpdatesDescription')} checked={notifications.marketUpdates} onChange={value => updateNotification('marketUpdates', value)} />
            <PreferenceToggle title={t(language, 'storageAlerts')} description={t(language, 'storageAlertsDescription')} checked={notifications.storageAlerts} onChange={value => updateNotification('storageAlerts', value)} />
            <PreferenceToggle title={t(language, 'diseaseAlerts')} description={t(language, 'diseaseAlertsDescription')} checked={notifications.diseaseAlerts} onChange={value => updateNotification('diseaseAlerts', value)} />
          </div>
          <p className="mt-3 rounded-lg bg-amber-50 p-3 text-xs text-amber-900">{t(language, 'notificationNote')}</p>
        </Section>

        <Section title={t(language, 'appearance')} description={t(language, 'appearanceDescription')} icon={Monitor}>
          <div className="flex items-center justify-between rounded-lg bg-sand-50 p-4">
            <div><p className="text-sm font-medium">{t(language, 'lightTheme')}</p><p className="mt-1 text-xs text-ink/60">{t(language, 'themeDescription')}</p></div>
            <span className="rounded-full bg-forest-100 px-3 py-1 text-xs font-semibold text-forest-900">{t(language, 'active')}</span>
          </div>
          <p className="mt-3 text-xs text-ink/60">{t(language, 'themesUnavailable')}</p>
        </Section>

        <Section title={t(language, 'security')} description={t(language, 'securityDescription')} icon={ShieldCheck}>
          <div className="flex items-center gap-3 rounded-lg bg-green-50 p-3">
            <CheckCircle2 className="shrink-0 text-green-700" size={20} />
            <div><p className="text-sm font-medium text-green-800">{t(language, 'authenticated')}</p><p className="text-xs text-green-700">{t(language, 'signedIn')}</p></div>
          </div>
          <button onClick={logout} className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg border border-red-200 px-4 py-3 text-sm font-medium text-red-700 transition hover:bg-red-50"><LogOut size={17} />{t(language, 'logout')}</button>
        </Section>

        <Section title={t(language, 'systemStatus')} description={t(language, 'systemDescription')} icon={Server}>
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              {backendStatus === 'online' ? <CheckCircle2 size={20} className="text-green-700" /> : <AlertCircle size={20} className={backendStatus === 'offline' ? 'text-red-700' : 'text-amber-600'} />}
              <span className={`rounded-full px-3 py-1 text-xs font-semibold ${statusColor}`}>{backendStatus === 'online' ? t(language, 'backendOnline') : backendStatus === 'offline' ? t(language, 'backendOffline') : t(language, 'checking')}</span>
            </div>
            <button onClick={() => void checkBackend()} disabled={backendStatus === 'checking'} aria-label={t(language, 'refreshStatus')} className="rounded-lg border border-sand-300 p-2 transition hover:bg-sand-50 disabled:opacity-50"><RefreshCw size={17} className={backendStatus === 'checking' ? 'animate-spin' : ''} /></button>
          </div>
          <p className="mt-3 text-xs text-ink/60">API endpoint: /api/health</p>
          <p className="mt-1 text-xs text-ink/60">{t(language, 'lastChecked')}: {lastChecked ?? t(language, 'notChecked')}</p>
        </Section>
      </div>

      <div className="rounded-xl border border-sand-200 bg-sand-50 p-4 text-xs text-ink/60">{t(language, 'footer')}</div>
    </div>
  )
}