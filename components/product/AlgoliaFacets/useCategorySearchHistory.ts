import { useCallback, useMemo } from 'react'

import type { InstantSearchProps } from 'react-instantsearch-hooks-web'

type UiState = NonNullable<InstantSearchProps['initialUiState']>

const searchStates = new Map<string, { categoryCode: string; uiState: UiState }>()

export default function useCategorySearchHistory(
  categoryCode: string
): Pick<InstantSearchProps, 'initialUiState' | 'onStateChange'> {
  const historyKey: unknown = typeof window === 'undefined' ? undefined : window.history.state?.key
  const key = typeof historyKey === 'string' ? historyKey : undefined

  const initialUiState = useMemo(() => {
    const saved = key ? searchStates.get(key) : undefined
    return saved?.categoryCode === categoryCode ? saved.uiState : undefined
  }, [categoryCode, key])

  const onStateChange = useCallback<NonNullable<InstantSearchProps['onStateChange']>>(
    ({ uiState, setUiState }) => {
      if (key) searchStates.set(key, { categoryCode, uiState })
      setUiState(uiState)
    },
    [categoryCode, key]
  )

  return { initialUiState, onStateChange }
}
