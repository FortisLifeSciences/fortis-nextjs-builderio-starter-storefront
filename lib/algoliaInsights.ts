'use client'

import aa from 'search-insights'

import { hasAnalyticsConsent } from './consent/consent'

import type { CrOrder } from '@/lib/gql/types'

declare global {
  interface Window {
    aa?: typeof aa
  }
}

export const initAlgoliaInsightsClient = () => {
  if (typeof window === 'undefined') return
  if (!hasAnalyticsConsent()) return
  if (!window.aa) {
    window.aa = aa
    // Initialize Algolia Insights with your app ID and API key
    aa('init', {
      appId: process.env.NEXT_PUBLIC_ALGOLIA_APP_ID || '',
      apiKey: process.env.NEXT_PUBLIC_ALGOLIA_SEARCH_KEY || '',
      useCookie: true,
    })
  }
}

interface StoredQueryId {
  ProductCode?: string
  queryId?: string
}

const PURCHASE_EVENT_MAX_OBJECTS = 20

export const sendAlgoliaPurchase = (order: CrOrder) => {
  if (typeof window === 'undefined' || !hasAnalyticsConsent()) return

  try {
    const storedQueryIds: StoredQueryId[] = JSON.parse(localStorage.getItem('queryIdArray') || '[]')

    const purchasedItems = (order?.items ?? []).flatMap((item) => {
      const objectID = item?.product?.variationProductCode
      if (!objectID) return []

      const queryID = storedQueryIds.find((stored) => stored?.ProductCode === objectID)?.queryId
      return [
        {
          objectID,
          objectData: {
            ...(queryID ? { queryID } : {}),
            price: item?.product?.price?.salePrice || item?.product?.price?.price || 0,
            quantity: item?.quantity ?? 1,
          },
        },
      ]
    })

    for (let i = 0; i < purchasedItems.length; i += PURCHASE_EVENT_MAX_OBJECTS) {
      const chunk = purchasedItems.slice(i, i + PURCHASE_EVENT_MAX_OBJECTS)
      aa('purchasedObjectIDsAfterSearch', {
        eventName: 'Algolia Purchase After Search',
        index: 'products',
        objectIDs: chunk.map(({ objectID }) => objectID),
        objectData: chunk.map(({ objectData }) => objectData),
        currency: 'USD',
        ...(i === 0 ? { value: order?.total || 0 } : {}),
      })
    }

    localStorage.removeItem('queryIdArray')
  } catch (error) {
    console.warn('Algolia purchase event failed:', error)
  }
}
