/**
 * @module useGetCustomerOrders
 */
import { useQuery } from '@tanstack/react-query'

import { makeGraphQLClient } from '@/lib/gql/client'
import { getOrdersQuery } from '@/lib/gql/queries'
import { buildOrdersFilterParams } from '@/lib/helpers'
import { ordersKeys } from '@/lib/react-query/queryKeys'

import type { OrderCollection } from '@/lib/gql/types'

interface UseUserOrder {
  orderNumber?: string
  billingEmail?: string
  searchTerm?: string
  filters?: string | string[]
  status?: string
  sortBy?: string
  startIndex?: number
  pageSize?: number
  isRefetching: boolean
}

/**
 * @hidden
 */
export interface UseUserOrderType {
  data: OrderCollection
  isLoading: boolean
  isSuccess: boolean
  isFetching: boolean
}

const FETCH_PAGE_SIZE = 200 // orders per Kibo request
const MAX_FETCH_PAGES = 5 // safety limit: up to 1000 orders

const matchesSearch = (order: any, term: string) => {
  const text = term.toLowerCase()
  const words = text.split(/\s+/).filter(Boolean)

  // Order number: exact match
  if (String(order?.orderNumber ?? '') === text) return true

  return (order?.items ?? []).some((item: any) => {
    const product = item?.product
    const productCode = (product?.productCode ?? '').toLowerCase()
    const variationCode = (product?.variationProductCode ?? '').toLowerCase()
    const productName = (product?.name ?? '').toLowerCase()
    const optionValues = (product?.options ?? []).map((option: any) =>
      String(option?.value ?? '').toLowerCase()
    )

    return (
      productCode.includes(text) ||
      variationCode.includes(text) ||
      words.every((word) => productName.includes(word)) ||
      optionValues.some((value: any) => words.every((word) => value.includes(word)))
    )
  })
}

const getOrders = async (params: UseUserOrder) => {
  const client = makeGraphQLClient()
  const searchText = params.searchTerm?.trim()

  // No search text: normal paged request
  if (!searchText) {
    const response = await client.request({
      document: getOrdersQuery,
      variables: buildOrdersFilterParams(params),
    })
    return response?.orders
  }

  // Search text: fetch server-side with the time/status filters still applied, then
  // apply the client-side text match on top so both conditions AND together. The
  // searchTerm itself is excluded from the server filter because the client matcher
  // covers product name / variation code / option values, which the server-side
  // `items.productCode cont` filter would otherwise exclude.
  const fetchVars = buildOrdersFilterParams({
    ...params,
    searchTerm: undefined,
    startIndex: 0,
    pageSize: FETCH_PAGE_SIZE,
  })

  let allOrders: any[] = []
  let totalPages = 1

  for (let page = 0; page < Math.min(totalPages, MAX_FETCH_PAGES); page++) {
    const response = await client.request({
      document: getOrdersQuery,
      variables: { ...fetchVars, startIndex: page * FETCH_PAGE_SIZE },
    })
    const data = response?.orders
    allOrders = allOrders.concat(data?.items ?? [])
    totalPages = data?.pageCount ?? 1
  }

  const matched = allOrders.filter((order) => matchesSearch(order, searchText))
  const start = params.startIndex ?? 0
  const size = params.pageSize || 5

  return {
    totalCount: matched.length,
    pageCount: Math.ceil(matched.length / size),
    items: matched.slice(start, start + size),
  }
}
/**
 * [Query hook] useGetCustomerOrders uses the graphQL query
 *
 * <b>orders(startIndex: Int, pageSize: Int, sortBy: String, filter: String): OrderCollection</b>
 *
 * Description : Fetches the orders based on filter provided and non abandoned orders.
 *
 * Parameters passed to function getOrders(params: UseUserOrder) => expects UseUserOrder containing filters or order number and billing email.
 *
 * On success, returns the list of orders
 *
 * @param param Accepts a UseUserOrder value as filters (duration like M-1, M-6, Y-2022 etc) or order number and billing email including status (ABANDONED)
 *
 * @returns 'response?.orders', which contains orders list.
 */

export const useGetCustomerOrders = (param: UseUserOrder): UseUserOrderType => {
  const {
    data = {},
    isLoading,
    isSuccess,
    isFetching,
  } = useQuery({
    queryKey: [
      ...ordersKeys.all,
      param.filters,
      param.status,
      param.sortBy,
      param.startIndex,
      param.pageSize,
      param.orderNumber,
      param.billingEmail,
      param.searchTerm,
    ],
    queryFn: () => {
      if (param.orderNumber === '' && param.billingEmail === '') return []
      return getOrders(param)
    },
    enabled: param?.isRefetching,
    refetchOnWindowFocus: false,
  })

  return { data, isLoading, isSuccess, isFetching }
}
