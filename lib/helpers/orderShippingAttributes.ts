import type { CrOrder } from '@/lib/gql/types'

export const FEDEX_ORDER_ATTRIBUTE = 'tenant~customerFedexAccountNumber'
export const UPS_ORDER_ATTRIBUTE = 'tenant~customerUpsAccountNumber'
export const B2B_ORDER_ATTRIBUTE = 'tenant~b2bAccountName'
const FEDEX_ACCOUNT_LENGTH = 9
const UPS_ACCOUNT_LENGTH = 6

export type OrderAttributeUpdate = {
  fullyQualifiedName: string
  value: string
  existsOnOrder: boolean
}

type SyncParams = {
  checkout: CrOrder
  b2bAccountName?: string | null
  // Resolves the customer's saved account number for a customer attribute FQN
  fetchCustomerAttribute: (attributeFqn: string) => Promise<string | undefined>
}

const findAttribute = (checkout: CrOrder, fqn: string) =>
  checkout.attributes?.find((attribute) => attribute?.fullyQualifiedName === fqn)

/**
 * Works out which order attributes still have to be written so the order carries the FedEx/UPS
 * account number matching the shipping method saved on it. The saved method is the source of
 * truth, so this is safe to run at order submission even if the shipping step never ran.
 */
export const getOrderShippingAttributeUpdates = async ({
  checkout,
  b2bAccountName,
  fetchCustomerAttribute,
}: SyncParams): Promise<OrderAttributeUpdate[]> => {
  const updates: OrderAttributeUpdate[] = []
  const currentValue = (fqn: string) => findAttribute(checkout, fqn)?.values?.[0] || ''
  const addUpdate = (fqn: string, value: string) => {
    if (currentValue(fqn) === value) return
    updates.push({
      fullyQualifiedName: fqn,
      value,
      existsOnOrder: Boolean(findAttribute(checkout, fqn)),
    })
  }

  if (b2bAccountName) addUpdate(B2B_ORDER_ATTRIBUTE, b2bAccountName)

  const methodName = checkout.fulfillmentInfo?.shippingMethodName || ''
  if (!methodName) return updates

  const resolveNumber = async (
    orderFqn: string,
    customerFqn: string,
    requiredLength: number
  ): Promise<string> => {
    const onOrder = currentValue(orderFqn)
    if (onOrder.length === requiredLength) return onOrder
    const saved = (await fetchCustomerAttribute(customerFqn)) || ''
    return saved.length === requiredLength ? saved : ''
  }

  if (methodName.includes('FedEx Account')) {
    const fedExNumber = await resolveNumber(
      FEDEX_ORDER_ATTRIBUTE,
      'tenant~customer-fedex-account-number',
      FEDEX_ACCOUNT_LENGTH
    )
    if (fedExNumber) {
      addUpdate(FEDEX_ORDER_ATTRIBUTE, fedExNumber)
      addUpdate(UPS_ORDER_ATTRIBUTE, '')
    }
  } else if (methodName.includes('UPS Account')) {
    const upsNumber = await resolveNumber(
      UPS_ORDER_ATTRIBUTE,
      'tenant~customer-ups-account-number',
      UPS_ACCOUNT_LENGTH
    )
    if (upsNumber) {
      addUpdate(UPS_ORDER_ATTRIBUTE, upsNumber)
      addUpdate(FEDEX_ORDER_ATTRIBUTE, '')
    }
  } else {
    addUpdate(FEDEX_ORDER_ATTRIBUTE, '')
    addUpdate(UPS_ORDER_ATTRIBUTE, '')
  }

  return updates
}
