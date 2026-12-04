import { useEffect, useState } from 'react'

type Filters = Record<string, string[]>
type SavedFilters = { query: string; filters: Filters }

const filtersByEntry = new Map<string, SavedFilters>()

export default function useSearchFiltersHistory(query: string) {
  const historyKey: unknown = typeof window === 'undefined' ? undefined : window.history.state?.key
  const key = typeof historyKey === 'string' ? historyKey : undefined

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
      filtersByEntry.set(key, { query, filters: state.filters })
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
