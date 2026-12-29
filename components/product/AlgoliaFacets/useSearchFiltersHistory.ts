import { useEffect, useRef, useState } from 'react'

import Router from 'next/router'

type Filters = Record<string, string[]>
type SavedFilters = {
  query: string
  filters: Filters
  scrollY?: number
  sortIndex?: string
  page?: number
}

const filtersByEntry = new Map<string, SavedFilters>()

const getHistoryKey = (): string | undefined => {
  if (typeof window === 'undefined') return undefined
  const key: unknown = window.history.state?.key
  return typeof key === 'string' ? key : undefined
}

const urlStorageKey = () => `search-view:${window.location.pathname}${window.location.search}`

const isSavedFilters = (value: unknown): value is SavedFilters => {
  if (typeof value !== 'object' || value === null) return false
  const saved = value as Partial<SavedFilters>
  return (
    typeof saved.query === 'string' &&
    typeof saved.filters === 'object' &&
    saved.filters !== null &&
    (saved.scrollY === undefined ||
      (typeof saved.scrollY === 'number' && Number.isFinite(saved.scrollY))) &&
    (saved.sortIndex === undefined || typeof saved.sortIndex === 'string') &&
    (saved.page === undefined || (typeof saved.page === 'number' && Number.isFinite(saved.page)))
  )
}

const readSessionEntry = (): SavedFilters | undefined => {
  try {
    const stored = window.sessionStorage.getItem(urlStorageKey())
    if (!stored) return undefined
    const parsed: unknown = JSON.parse(stored)
    return isSavedFilters(parsed) ? parsed : undefined
  } catch {
    return undefined
  }
}

const writeSessionEntry = (entry: SavedFilters) => {
  try {
    window.sessionStorage.setItem(urlStorageKey(), JSON.stringify(entry))
  } catch {
    // Session storage may be unavailable or full.
  }
}

const getPageScrollElements = (): HTMLElement[] =>
  [
    document.documentElement,
    document.body,
    document.getElementById('__next'),
    document.getElementById('main-content'),
  ].filter((element): element is HTMLElement => element !== null)

const getCurrentScrollY = () =>
  Math.max(window.scrollY, ...getPageScrollElements().map((element) => element.scrollTop))

const getMaxScrollY = () =>
  Math.max(
    document.documentElement.scrollHeight - window.innerHeight,
    ...getPageScrollElements().map((element) => element.scrollHeight - element.clientHeight)
  )

const restoreScrollY = (scrollY: number) => {
  window.scrollTo({ top: scrollY, behavior: 'auto' })
  getPageScrollElements().forEach((element) => {
    element.scrollTop = scrollY
  })
}

const isBackForwardDocumentLoad = (): boolean => {
  try {
    const nav = performance.getEntriesByType('navigation')[0] as
      | PerformanceNavigationTiming
      | undefined
    return nav?.type === 'back_forward'
  } catch {
    return false
  }
}

let reloadedEntry: SavedFilters | undefined =
  typeof window !== 'undefined' && isBackForwardDocumentLoad() ? readSessionEntry() : undefined

const getSavedEntry = (key: string | undefined): SavedFilters | undefined => {
  const saved = key ? filtersByEntry.get(key) : undefined
  if (saved) return saved
  if (!key || !reloadedEntry) return undefined

  filtersByEntry.set(key, reloadedEntry)
  const restoredEntry = reloadedEntry
  reloadedEntry = undefined
  return restoredEntry
}

export function hasSavedSearchScroll(): boolean {
  if (typeof window === 'undefined') return false

  try {
    if (Router.pathname !== '/search') return false

    const key = getHistoryKey()
    const rawQuery = Router.query.query ?? Router.query.search
    const currentQuery = Array.isArray(rawQuery) ? rawQuery.join(' ') : String(rawQuery ?? '')

    const saved = getSavedEntry(key)
    return !!saved && saved.query === currentQuery && (saved.scrollY ?? 0) > 0
  } catch {
    return false
  }
}

export function getSavedSearchView(
  query: string
): { sortIndex?: string; page?: number } | undefined {
  const key = getHistoryKey()
  const entry = getSavedEntry(key)
  if (!entry || entry.query !== query) return undefined
  return { sortIndex: entry.sortIndex, page: entry.page }
}

export default function useSearchFiltersHistory(query: string) {
  const key = getHistoryKey()

  const getInitialState = () => {
    const saved = getSavedEntry(key)
    return { key, query, filters: saved?.query === query ? saved.filters : {} }
  }

  const [state, setState] = useState(getInitialState)
  if (state.key !== key || state.query !== query) {
    setState(getInitialState())
  }

  useEffect(() => {
    if (key && state.key === key && state.query === query) {
      const existing = getSavedEntry(key)
      filtersByEntry.set(key, {
        ...(existing?.query === query ? existing : {}),
        query,
        filters: state.filters,
      })
    }
  }, [key, query, state])

  const setFilters: React.Dispatch<React.SetStateAction<Filters>> = (value) => {
    setState((previous) => ({
      ...previous,
      filters: typeof value === 'function' ? value(previous.filters) : value,
    }))
  }

  return [state.filters, setFilters] as const
}

export function useSearchScrollRestoration({
  query,
  sortIndex,
  page,
  ready,
}: {
  query: string
  sortIndex: string
  page: number
  ready: boolean
}) {
  const key = getHistoryKey()

  const [saved] = useState(() => {
    const entry = getSavedEntry(key)
    return entry?.query === query ? entry : undefined
  })

  const latest = useRef({ query, sortIndex, page })
  useEffect(() => {
    latest.current = { query, sortIndex, page }
  })

  useEffect(() => {
    const saveScrollPosition = () => {
      const entryKey = getHistoryKey() ?? key
      const current = latest.current
      const existing = getSavedEntry(entryKey)
      const entry: SavedFilters = {
        query: current.query,
        filters: existing?.query === current.query ? existing.filters : {},
        scrollY: getCurrentScrollY(),
        sortIndex: current.sortIndex,
        page: current.page,
      }
      if (entryKey) filtersByEntry.set(entryKey, entry)
      writeSessionEntry(entry)
    }

    Router.events.on('routeChangeStart', saveScrollPosition)
    window.addEventListener('pagehide', saveScrollPosition)
    return () => {
      Router.events.off('routeChangeStart', saveScrollPosition)
      window.removeEventListener('pagehide', saveScrollPosition)
    }
  }, [key])

  const hasRestored = useRef(false)
  useEffect(() => {
    if (hasRestored.current || !ready) return

    const scrollY = saved?.scrollY
    if (!scrollY || saved?.sortIndex !== sortIndex || saved?.page !== page) {
      hasRestored.current = true
      return
    }

    let frame = 0
    const startedAt = performance.now()
    const tryRestore = () => {
      if (getMaxScrollY() >= scrollY || performance.now() - startedAt > 3000) {
        restoreScrollY(scrollY)
        hasRestored.current = true
        return
      }
      frame = window.requestAnimationFrame(tryRestore)
    }

    frame = window.requestAnimationFrame(tryRestore)
    return () => window.cancelAnimationFrame(frame)
  }, [ready, saved, sortIndex, page])
}
