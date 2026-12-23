'use client'

export type ConsentCategory = 'Analytics' | 'Advertising' | 'Functional'

type SpConsentEntry = { ComplianceType?: string; ConsentGiven?: boolean }

const SP_CONSENT_KEY = 'sp_consent'
const SP_CONSENT_KEY_PREFIX = `${SP_CONSENT_KEY}:`
const SP_EXPIRY_KEY_PREFIX = 'sp_expiry:'

const SP_CONSENT_EVENTS = ['sp_cookie_banner_save', 'sp_privacy_banner_save', 'sp_init']

const CATEGORY_ALIASES: Record<ConsentCategory, string[]> = {
  Analytics: ['analytics', 'statistics', 'performance'],
  Advertising: ['advertising', 'marketing', 'targeting', 'ads'],
  Functional: ['functional', 'functionality', 'preferences'],
}

const isConsentKey = (key: string | null): boolean =>
  key === SP_CONSENT_KEY || (key?.startsWith(SP_CONSENT_KEY_PREFIX) ?? false)

function findConsentKey(storage: Storage): string | null {
  const siteKeys: string[] = []
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i)
    if (key?.startsWith(SP_CONSENT_KEY_PREFIX)) siteKeys.push(key)
  }
  if (siteKeys.length === 0) return storage.getItem(SP_CONSENT_KEY) ? SP_CONSENT_KEY : null

  const expiryOf = (key: string) =>
    Number(storage.getItem(SP_EXPIRY_KEY_PREFIX + key.slice(SP_CONSENT_KEY_PREFIX.length))) || 0
  return siteKeys.reduce((latest, key) => (expiryOf(key) > expiryOf(latest) ? key : latest))
}

function readEntries(): SpConsentEntry[] | null {
  try {
    const storage = window.localStorage
    const key = findConsentKey(storage)
    if (!key) return null
    const raw = storage.getItem(key)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : null
  } catch {
    return null
  }
}

export function getConsent(category: ConsentCategory): boolean {
  if (typeof window === 'undefined') return false
  const entries = readEntries()
  if (!entries) return false
  const aliases = CATEGORY_ALIASES[category]
  return entries.some(
    (c) => c?.ConsentGiven === true && aliases.includes(String(c?.ComplianceType).toLowerCase())
  )
}

export const hasAnalyticsConsent = (): boolean => getConsent('Analytics')
export const hasAdvertisingConsent = (): boolean => getConsent('Advertising')

export function onConsentChange(cb: () => void): () => void {
  if (typeof window === 'undefined') return () => undefined

  const handler = () => cb()
  const storageHandler = (e: StorageEvent) => {
    if (isConsentKey(e.key)) cb()
  }

  SP_CONSENT_EVENTS.forEach((evt) => window.addEventListener(evt, handler))
  window.addEventListener('storage', storageHandler)

  return () => {
    SP_CONSENT_EVENTS.forEach((evt) => window.removeEventListener(evt, handler))
    window.removeEventListener('storage', storageHandler)
  }
}
