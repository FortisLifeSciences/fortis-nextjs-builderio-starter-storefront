import { useCallback, useEffect, useMemo } from 'react'

import Router from 'next/router'

import type { InstantSearchProps } from 'react-instantsearch-hooks-web'

type UiState = NonNullable<InstantSearchProps['initialUiState']>
type SavedSearchState = { categoryCode: string; uiState: UiState; scrollY?: number }
const searchStates = new Map<string, SavedSearchState>()

const getScrollEls = (): HTMLElement[] =>
  [
    document.documentElement,
    document.body,
    document.getElementById('__next'),
    document.getElementById('main-content'),
  ].filter((el): el is HTMLElement => el !== null)

export const getMaxScrollY = () =>
  Math.max(
    document.documentElement.scrollHeight - window.innerHeight,
    ...getScrollEls().map((el) => el.scrollHeight - el.clientHeight)
  )

export const restoreScrollY = (y: number) => {
  const els = getScrollEls()
  const prev = els.map((el) => el.style.scrollBehavior)
  els.forEach((el) => (el.style.scrollBehavior = 'auto'))
  window.scrollTo(0, y)
  els.forEach((el) => (el.scrollTop = y))
  els.forEach((el, i) => (el.style.scrollBehavior = prev[i]))
}

export function hasSavedCategoryScroll(): boolean {
  if (typeof window === 'undefined') return false
  const k: unknown = window.history.state?.key
  return typeof k === 'string' && (searchStates.get(k)?.scrollY ?? 0) > 0
}

export default function useCategorySearchHistory(
  categoryCode: string
): Pick<InstantSearchProps, 'initialUiState' | 'onStateChange'> & { savedScrollY?: number } {
  const historyKey: unknown = typeof window === 'undefined' ? undefined : window.history.state?.key
  const key = typeof historyKey === 'string' ? historyKey : undefined

  const initialUiState = useMemo(() => {
    const saved = key ? searchStates.get(key) : undefined
    return saved?.categoryCode === categoryCode ? saved.uiState : undefined
  }, [categoryCode, key])

  const savedScrollY = useMemo(() => {
    const saved = key ? searchStates.get(key) : undefined
    return saved?.categoryCode === categoryCode ? saved.scrollY : undefined
  }, [categoryCode, key])

  const onStateChange = useCallback<NonNullable<InstantSearchProps['onStateChange']>>(
    ({ uiState, setUiState }) => {
      if (key) {
        const saved = searchStates.get(key)
        searchStates.set(key, {
          categoryCode,
          uiState,
          scrollY: saved?.categoryCode === categoryCode ? saved.scrollY : undefined,
        })
      }
      setUiState(uiState)
    },
    [categoryCode, key]
  )

  useEffect(() => {
    if (!key) return

    const saveScrollPosition = () => {
      const saved = searchStates.get(key)
      searchStates.set(key, {
        categoryCode,
        uiState: saved?.categoryCode === categoryCode ? saved.uiState : {},
        scrollY: Math.max(window.scrollY, ...getScrollEls().map((el) => el.scrollTop)),
      })
    }

    Router.events.on('routeChangeStart', saveScrollPosition)
    return () => Router.events.off('routeChangeStart', saveScrollPosition)
  }, [categoryCode, key])

  return { initialUiState, onStateChange, savedScrollY }
}
