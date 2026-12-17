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

export function hasSavedSearchScroll(): boolean {
  if (typeof window === 'undefined') return false

  try {
    if (Router.pathname !== '/search') return false

    const key = getHistoryKey()
    if (!key) return false

    const rawQuery = Router.query.query ?? Router.query.search
    const currentQuery = Array.isArray(rawQuery) ? rawQuery.join(' ') : String(rawQuery ?? '')

    const saved = filtersByEntry.get(key)
    return !!saved && saved.query === currentQuery && (saved.scrollY ?? 0) > 0
  } catch {
    return false
  }
}

export function getSavedSearchView(
  query: string
): { sortIndex?: string; page?: number } | undefined {
  const key = getHistoryKey()
  const entry = key ? filtersByEntry.get(key) : undefined
  if (!entry || entry.query !== query) return undefined
  return { sortIndex: entry.sortIndex, page: entry.page }
}

export default function useSearchFiltersHistory(query: string) {
  const key = getHistoryKey()

  const getInitialState = () => {
    const saved = key ? filtersByEntry.get(key) : undefined
    return { key, query, filters: saved?.query === query ? saved.filters : {} }
  }

  const [state, setState] = useState(getInitialState)
  if (state.key !== key || state.query !== query) {
    setState(getInitialState())
  }

  useEffect(() => {
    if (key && state.key === key && state.query === query) {
      const existing = filtersByEntry.get(key)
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
    const entry = key ? filtersByEntry.get(key) : undefined
    return entry?.query === query ? entry : undefined
  })

  const latest = useRef({ query, sortIndex, page })
  useEffect(() => {
    latest.current = { query, sortIndex, page }
  })

  useEffect(() => {
    if (!key) return

    const saveScrollPosition = () => {
      const current = latest.current
      const existing = filtersByEntry.get(key)
      filtersByEntry.set(key, {
        query: current.query,
        filters: existing?.query === current.query ? existing.filters : {},
        scrollY: window.scrollY,
        sortIndex: current.sortIndex,
        page: current.page,
      })
    }

    Router.events.on('routeChangeStart', saveScrollPosition)
    return () => Router.events.off('routeChangeStart', saveScrollPosition)
  }, [key])

  const hasRestored = useRef(false)
  useEffect(() => {
    if (hasRestored.current || !ready) return

    const scrollY = saved?.scrollY
    if (!scrollY || saved?.sortIndex !== sortIndex || saved?.page !== page) {
      hasRestored.current = true
      return
    }

    let tries = 0
    let frame = 0

    const tryRestore = () => {
      const maxScroll = document.documentElement.scrollHeight - window.innerHeight
      if (maxScroll >= scrollY || tries >= 60) {
        window.scrollTo({ top: scrollY, behavior: 'auto' })
        hasRestored.current = true
        return
      }
      tries += 1
      frame = window.requestAnimationFrame(tryRestore)
    }

    frame = window.requestAnimationFrame(tryRestore)
    return () => window.cancelAnimationFrame(frame)
  }, [ready, saved, sortIndex, page])
}
