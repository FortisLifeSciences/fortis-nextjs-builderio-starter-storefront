import { getOrderShippingAttributeUpdates } from '@/lib/helpers/orderShippingAttributes'

import { useCreateOrderAttribute } from '../../mutations/standardCheckout/useCreateOrderAttribute/useCreateOrderAttribute'
import { useUpdateOrderAttributes } from '../../mutations/standardCheckout/useUpdateOrderAttributes/useUpdateOrderAttributes'
import { useGetCurrentCustomer } from '../../queries/myAccount/useGetCurrentCustomer/useGetCurrentCustomer'

import type { CrOrder } from '@/lib/gql/types'

/**
 * Returns a function that makes sure an order carries the FedEx/UPS account number matching its
 * saved shipping method (and the B2B account name). The shipping step only writes these while it
 * is mounted, so this is called right before an order is submitted. Failures are logged and never
 * block the order.
 */
export const useSyncOrderShippingAttributes = () => {
  const { createOrderAttributes } = useCreateOrderAttribute()
  const { updateOrderAttributes } = useUpdateOrderAttributes()
  const { data: customerAccount } = useGetCurrentCustomer()

  const syncOrderShippingAttributes = async (order: CrOrder) => {
    try {
      const updates = await getOrderShippingAttributeUpdates({
        checkout: order,
        b2bAccountName: customerAccount?.companyOrOrganization,
        fetchCustomerAttribute: async (attributeFqn) => {
          if (!customerAccount?.id || !customerAccount?.userId) return undefined
          const response = await fetch('/api/user/getCustomerAttribute', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              payload: {
                userId: customerAccount.userId,
                accountId: customerAccount.id,
                attributeFqn,
              },
            }),
          })
          const details = await response.json()
          return details?.data?.values?.[0]
        },
      })

      for (const update of updates) {
        const orderAttributeInput: [{ fullyQualifiedName: string; values: string[] }] = [
          {
            fullyQualifiedName: update.fullyQualifiedName,
            values: update.value ? [update.value] : [],
          },
        ]
        if (update.existsOnOrder) {
          await updateOrderAttributes.mutateAsync({
            orderId: order.id as string,
            orderAttributeInput,
          })
        } else if (update.value) {
          await createOrderAttributes.mutateAsync({
            orderId: order.id as string,
            orderAttributeInput,
          })
        }
      }
    } catch (error) {
      console.error('Error: syncing shipping account attributes', error)
    }
  }

  return { syncOrderShippingAttributes }
}
