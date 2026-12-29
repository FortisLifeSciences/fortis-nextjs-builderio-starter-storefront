import { format } from 'date-fns'

import { addressGetters } from './addressGetters'
import { cardGetters } from './cardGetters'
import { FulfillmentOptions, DateFormat, PaymentType } from '../constants'
import {
  ShippingDetails,
  BillingDetails,
  CheckoutDetails,
  OrderSummary,
  PaymentMethod,
} from '../types/OrderGettersTypes'

import type {
  CrOrderItem,
  CrOrder,
  CrPayment,
  CrAddress,
  CrContact,
  CrCartItem,
  CrCart,
  CrBillingInfo,
  CrPaymentCard,
  CrPackageObj,
  CustomerContact,
  CuAddress,
  Checkout,
} from '@/lib/gql/types'

const getCheckoutItemCount = (order: CrOrder) => order?.items?.length

const getEmail = (order: CrOrder) => order?.email

const getTotal = (order: CrOrder | CrCart | Checkout): number => (order?.total as number) || 0

const getShippingSubTotal = (order: CrOrder | CrCart | Checkout) => order?.shippingSubTotal || 0

const getShippingTotal = (order: CrOrder | CrCart) => order?.shippingTotal || 0
const getShippingTaxTotal = (order: CrOrder | CrCart | Checkout) => order?.shippingTaxTotal || 0
const getShippingDiscounts = (order: CrOrder) =>
  order?.shippingDiscounts?.map((discount) => {
    return {
      id: discount?.discount?.discount?.id,
      name: discount?.discount?.discount?.name,
      impact: (discount?.discount?.impact as number) * -1,
    }
  })
const getShippingMethod = (order: CrOrder) => {
  return {
    shippingMethodName: order?.fulfillmentInfo?.shippingMethodName,
    shippingMethodCode: order?.fulfillmentInfo?.shippingMethodCode,
  }
}
const getCustomerFedexAccountNumber = (order: CrOrder) => {
  if (!order || !order.attributes || !Array.isArray(order.attributes)) {
    return null // Return null if the order object or attributes are invalid
  }

  // Find the attribute object with fullyQualifiedName as "tenant~customerFedexAccountNumber"
  const fedexAccountAttribute = order.attributes.find(
    (attribute) => attribute?.fullyQualifiedName === 'tenant~customerFedexAccountNumber'
  )

  // Return the first value from the values array if the attribute is found
  return fedexAccountAttribute && Array.isArray(fedexAccountAttribute.values)
    ? fedexAccountAttribute.values[0]
    : null
}

const getCustomerUpsAccountNumber = (order: CrOrder) => {
  if (!order || !order.attributes || !Array.isArray(order.attributes)) {
    return null // Return null if the order object or attributes are invalid
  }

  // Find the attribute object with fullyQualifiedName as "tenant~customerUpsAccountNumber"
  const fedexAccountAttribute = order.attributes.find(
    (attribute) => attribute?.fullyQualifiedName === 'tenant~customerUpsAccountNumber'
  )

  // Return the first value from the values array if the attribute is found
  return fedexAccountAttribute && Array.isArray(fedexAccountAttribute.values)
    ? fedexAccountAttribute.values[0]
    : null
}

const getTotalDiscount = (order: any): any[] => {
  const handlingDiscounts = order?.handlingDiscounts || []
  const shippingDiscounts = order?.shippingDiscounts || []

  const result = shippingDiscounts.map((item: any, i: number) => {
    const shippingImpact = item?.discount?.impact || 0
    const couponCode = item?.discount?.couponCode || null
    const handlingImpact = handlingDiscounts[i]?.impact || 0

    return {
      couponCode,
      shippingDiscount: shippingImpact + handlingImpact,
    }
  })

  return result
}

const getHandlingTotal = (order: CrOrder | CrCart | Checkout) => order?.handlingTotal || 0

const getHandlingSubTotal = (order: CrOrder | CrCart | Checkout) => order?.handlingSubTotal || 0

const getHandlingTaxTotal = (order: CrOrder | CrCart | Checkout) => order?.handlingTaxTotal || 0
const getHandlingDiscounts = (order: CrOrder) =>
  order?.handlingDiscounts?.map((discount) => {
    return {
      id: discount?.discount?.id,
      name: discount?.discount?.name,
      impact: (discount?.impact as number) * -1,
    }
  })
const getTaxTotal = (order: CrOrder | CrCart) => (order?.taxTotal as number) || 0

const getSubtotal = (order: CrOrder | CrCart | Checkout): number =>
  ((order as Checkout)?.subTotal as number) ||
  ((order as CrOrder | CrCart)?.subtotal as number) ||
  0

const getDiscountedSubtotal = (order: CrOrder | CrCart): number => {
  if (order?.discountedSubtotal && order?.discountedSubtotal != order?.subtotal)
    return order?.discountedSubtotal
  else return order?.total || 0
}

const getOrderDiscounts = (order: CrOrder) =>
  order?.orderDiscounts?.map((discount) => {
    return {
      id: discount?.discount?.id,
      name: discount?.discount?.name,
      impact: (discount?.impact as number) * -1,
    }
  })
const getLineItemSubtotal = (order: CrOrder | CrCart) =>
  (order?.lineItemSubtotalWithOrderAdjustments as number) || 0

const getItemTaxTotal = (order: CrOrder | CrCart) => (order?.itemTaxTotal as number) || 0

const getItemsByFulfillment = (order: CrOrder, fulfillmentMethod: string): CrOrderItem[] => {
  return (
    (order?.items?.filter(
      (lineItem) => lineItem?.fulfillmentMethod === fulfillmentMethod
    ) as CrOrderItem[]) || []
  )
}
const getPickupItems = (order: CrOrder): CrOrderItem[] => {
  return getItemsByFulfillment(order, FulfillmentOptions.PICKUP)
}
const getShipItems = (order: CrOrder): CrOrderItem[] =>
  getItemsByFulfillment(order, FulfillmentOptions.SHIP)

const getDigitalItems = (order: CrOrder): CrOrderItem[] =>
  getItemsByFulfillment(order, FulfillmentOptions.DIGITAL)

const getCartItemId = (item: CrOrderItem | CrCartItem): string => item?.id || ''

const getProductQuantity = (item: CrOrderItem | CrCartItem): number => item?.quantity || 0

const getPurchaseLocation = (item: CrOrderItem | CrCartItem): string => item?.purchaseLocation || ''

const getTotalCollected = (order: CrOrder): number => order.totalCollected || 0

const getShippingContact = (order: CrOrder): CrContact =>
  order?.fulfillmentInfo?.fulfillmentContact as CrContact

const getShippingContactCompany = (order: CrOrder): string =>
  order?.fulfillmentInfo?.fulfillmentContact?.companyOrOrganization as any

const getBillingContactCompany = (order: CrOrder): string =>
  order?.billingInfo?.billingContact?.companyOrOrganization as any

const getBillingContact = (order: CrOrder): CrContact =>
  order?.billingInfo?.billingContact as CrContact

const getShippingFirstName = (order: CrOrder): string =>
  addressGetters.getFirstName(order.fulfillmentInfo?.fulfillmentContact as CrContact)
const getShippingLastNameOrSurname = (order: CrOrder): string =>
  addressGetters.getLastNameOrSurname(order.fulfillmentInfo?.fulfillmentContact as CrContact)
const getCompanyOrOrganization = (order: CrOrder): string =>
  order.fulfillmentInfo?.fulfillmentContact?.companyOrOrganization || ''

const getShippingPhoneHome = (order: CrOrder): string =>
  addressGetters.getPhoneNumbers(order?.fulfillmentInfo?.fulfillmentContact as CrContact).home
const getShippingPhoneMobile = (order: CrOrder): string =>
  addressGetters.getPhoneNumbers(order?.fulfillmentInfo?.fulfillmentContact as CrContact).mobile
const getShippingPhoneWork = (order: CrOrder): string =>
  addressGetters.getPhoneNumbers(order?.fulfillmentInfo?.fulfillmentContact as CrContact).work
const getShippingAddress = (order: CrOrder) =>
  addressGetters.getAddress(order?.fulfillmentInfo?.fulfillmentContact?.address as CrAddress)
const getBillingAddress = (order: CrOrder) =>
  addressGetters.getAddress(order?.billingInfo?.billingContact?.address as CrAddress)

const getFulfillmentLocationCodes = (cartItems: (CrCartItem | CrOrderItem)[]): string => {
  const locationCodes = Array.from(
    cartItems.reduce((set, item) => {
      if (item?.fulfillmentMethod === FulfillmentOptions.PICKUP) {
        set.add(`code eq ${item?.fulfillmentLocationCode}`)
      }
      return set
    }, new Set())
  )
  return locationCodes.join(' or ')
}

const INACTIVE_PAYMENT_STATUSES = ['voided', 'declined']

const getPaymentMethods = (order: CrOrder) => {
  const payments: CrPayment[] = (order?.payments as CrPayment[]) || []

  if (!payments) return []

  // Changing the card at checkout leaves the earlier payment on the order as Voided
  return payments
    .filter(
      (p: CrPayment) =>
        p?.billingInfo?.card && !INACTIVE_PAYMENT_STATUSES.includes(p?.status?.toLowerCase() ?? '')
    )
    .map((item: CrPayment) => {
      return {
        cardType: item?.billingInfo?.card?.paymentOrCardType,
        cardNumberPartOrMask: item?.billingInfo?.card?.cardNumberPartOrMask,
        expiry: item?.billingInfo?.card?.expireMonth + '/' + item?.billingInfo?.card?.expireYear,
      }
    }) as PaymentMethod[]
}

const getPurchaseOrderPaymentMethods = (order: CrOrder) => {
  const payments: CrPayment[] =
    (order?.payments?.filter(
      (payment) => payment?.status?.toLowerCase() === 'new'
    ) as CrPayment[]) || []
  if (!payments) return []

  return payments
    .filter((p: CrPayment) => p?.billingInfo?.purchaseOrder)
    .map((item: CrPayment) => {
      return {
        purchaseOrderNumber: item?.billingInfo?.purchaseOrder?.purchaseOrderNumber,
        paymentTerms: item?.billingInfo?.purchaseOrder?.paymentTerm?.code,
        customFields: item?.billingInfo?.purchaseOrder?.customFields,
      }
    })
}

const getPersonalDetails = (order: CrOrder): CrContact => {
  return {
    email: getEmail(order),
    firstName: getShippingFirstName(order),
    lastNameOrSurname: getShippingLastNameOrSurname(order),
  }
}

const getShippingDetails = (order: CrOrder): ShippingDetails => {
  return {
    detailType: 'shipping',
    firstName: getShippingFirstName(order),
    lastNameOrSurname: getShippingLastNameOrSurname(order),
    shippingPhoneHome: getShippingPhoneHome(order),
    shippingPhoneMobile: getShippingPhoneMobile(order),
    shippingPhoneWork: getShippingPhoneWork(order),
    companyOrOrganization: getCompanyOrOrganization(order),
    shippingAddress: getShippingAddress(order),
    shippingMethod: getShippingMethod(order),
    customerFedexAccountNumber: getCustomerFedexAccountNumber(order),
    customerUpsAccountNumber: getCustomerUpsAccountNumber(order),
  }
}

const getBillingDetails = (order: CrOrder): BillingDetails => {
  const activePayment = getSelectedPaymentType(order, PaymentType.CREDITCARD)
  const contact =
    order?.billingInfo?.billingContact || (activePayment?.billingInfo?.billingContact as CrContact)
  return {
    detailType: 'billing',
    firstName: addressGetters.getFirstName(contact),
    lastNameOrSurname: addressGetters.getLastNameOrSurname(contact),
    companyOrOrganization: getBillingContactCompany(order),
    billingAddress: addressGetters.getAddress(contact?.address as CrAddress),
    billingCompanyOrOrganization: contact?.companyOrOrganization || '',
    payment: getFinalOrderPayment(order),
  }
}

const getOrderSummary = (order: CrOrder): OrderSummary => {
  return {
    shippingTotal: getShippingTotal(order),
    subTotal: getSubtotal(order),
    taxTotal: getTaxTotal(order),
    total: getTotal(order),
    totalCollected: getTotalCollected(order),
    discountedSubtotal: getDiscountedSubtotal(order),
  }
}

const getCheckoutDetails = (order: CrOrder): CheckoutDetails => {
  return {
    shipItems: getShipItems(order),
    pickupItems: getPickupItems(order),
    digitalItems: getDigitalItems(order),
    orderSummary: getOrderSummary(order),
    personalDetails: getPersonalDetails(order),
    shippingDetails: getShippingDetails(order),
    billingDetails: getBillingDetails(order),
    paymentMethods: getPaymentMethods(order),
    purchaseOrderPaymentMethods: getPurchaseOrderPaymentMethods(order),
    shippingMethod: getShippingMethodName(order),
  }
}

const getSelectedPaymentType = (order?: CrOrder | Checkout, paymentType?: string): CrPayment => {
  return order?.payments?.find((each) => {
    if (paymentType) {
      return each?.paymentType === paymentType && each?.status?.toLowerCase() === 'new'
    }

    return each?.status?.toLowerCase() === 'new'
  }) as CrPayment
}

const getId = (order: CrOrder) => order.id as string

const getOrderNumber = (order: CrOrder) => order?.orderNumber

const getOrderTotal = (order: CrOrder) => order?.total || 0

const capitalizeWord = (word?: string) =>
  word && word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()

const getSubmittedDate = (order: CrOrder, withTimestamp?: boolean) =>
  order?.submittedDate
    ? withTimestamp
      ? format(new Date(order?.submittedDate), DateFormat.DATE_FORMAT_WITH_TIME)
      : format(new Date(order?.submittedDate), DateFormat.DATE_FORMAT)
    : order?.submittedDate

const getExpectedDeliveryDate = (items: CrOrderItem[]) => {
  return items[0]?.expectedDeliveryDate
    ? format(new Date(items[0]?.expectedDeliveryDate), DateFormat.DATE_FORMAT_WITH_TIME)
    : items[0]?.expectedDeliveryDate
}

const getProductNames = (order: CrOrder) => {
  const items = order?.items as CrOrderItem[]
  const productNames = items.map((item) => item?.product?.name)
  return productNames.join(', ')
}

const getOrderStatus = (order: CrOrder) => order?.status || ''

const getOrderPaymentStatus = (order: CrOrder) => order?.paymentStatus || ''

const getOrderFulfillmentStatus = (order: CrOrder) => order?.fulfillmentStatus || ''

const getOrderPaymentCardDetails = (card: CrPaymentCard) => {
  return {
    paymentServiceCardId: cardGetters.getPaymentServiceCardId(card),
    cardNumberPartOrMask: cardGetters.getCardNumberPartOrMask(card),
    expireMonth: cardGetters.getExpireMonth(card),
    expireYear: cardGetters.getExpireYear(card),
    cardType: cardGetters.getCardType(card),
    isCardInfoSaved: card?.isCardInfoSaved,
  }
}

const getOrderPurchaseOrderDetails = (purchaseOrder: any) => {
  return {
    purchaseOrderNumber: purchaseOrder?.purchaseOrderNumber,
    paymentTerm: purchaseOrder?.paymentTerm,
  }
}

const getPaymentBillingDetails = (data?: CustomerContact | CrContact) => {
  return {
    firstName: addressGetters.getFirstName(data),
    lastNameOrSurname: addressGetters.getLastNameOrSurname(data),
    address: addressGetters.getAddress(data?.address as CuAddress | CrAddress | null),
    companyOrOrganization: data?.companyOrOrganization as string | null,
    phoneNumbers: addressGetters.getPhoneNumbers(data),
    email: addressGetters.getEmail(data),
    id: addressGetters.getContactId(data),
  }
}

const getOrderPaymentBillingInfo = (billingInfo: CrBillingInfo) => {
  return {
    ...billingInfo,
    card: getOrderPaymentCardDetails(billingInfo?.card as CrPaymentCard),
    billingContact: getPaymentBillingDetails(billingInfo?.billingContact as CrContact),
  }
}
const getNewOrderPayments = (order: CrOrder) => {
  const payments: CrPayment[] =
    (order?.payments?.filter(
      (payment) => payment?.status?.toLowerCase() === 'new'
    ) as CrPayment[]) || []
  return payments?.map((payment) => {
    return {
      ...payment,
      billingInfo: getOrderPaymentBillingInfo(payment?.billingInfo as CrBillingInfo),
    }
  })
}

const getFinalOrderPayment = (order: CrOrder) => {
  if (!order?.payments?.length) return

  const latestPayment = order?.payments && order?.payments[order?.payments?.length - 1]
  return {
    payment: latestPayment,
    billingInfo: getOrderPaymentBillingInfo(latestPayment?.billingInfo as CrBillingInfo),
  }
}

const getShippedTo = (order: CrOrder) =>
  order?.fulfillmentInfo?.fulfillmentContact
    ? capitalizeWord(order?.fulfillmentInfo?.fulfillmentContact?.firstName as string) +
      ' ' +
      capitalizeWord(order?.fulfillmentInfo?.fulfillmentContact?.lastNameOrSurname as string)
    : ''

// Order History Template
const getOrderHistoryDetails = (order: CrOrder) => {
  const id = getId(order)
  const orderNumber = getOrderNumber(order)
  const submittedDate = getSubmittedDate(order)
  const productNames = getProductNames(order)
  const orderTotal = getOrderTotal(order)
  const orderStatus = getOrderStatus(order)
  const orderPayments = getNewOrderPayments(order)
  const shipTo = getShippedTo(order)
  const shippingAddress = getShippingAddress(order)
  const items = order?.items as CrOrderItem[]

  return {
    id,
    items,
    orderNumber,
    submittedDate,
    productNames,
    orderTotal,
    orderStatus,
    orderPayments,
    shipTo,
    shippingAddress,
  }
}

const getShippingMethodCode = (checkout: CrOrder): string =>
  checkout.fulfillmentInfo?.shippingMethodCode || ''

const getShippingMethodName = (checkout: CrOrder): string =>
  checkout.fulfillmentInfo?.shippingMethodName || ''

const getLocationCode = (order: CrOrder) => order?.locationCode

const getAllOrderItems = (order: CrOrder | CrCart): CrOrderItem[] =>
  (order?.items as CrOrderItem[]) || []

const getFulfillmentStatus = (order: CrOrder): string => order?.fulfillmentStatus || ''

const getPackages = (order: CrOrder): CrPackageObj[] => (order?.packages as CrPackageObj[]) || []

// First package's carrier/tracking info - orders currently ship as a single package.
const getTrackingInfo = (order: CrOrder) => {
  const trackingPackage = getPackages(order)?.[0]
  return {
    carrier: trackingPackage?.carrier || '',
    trackingNumber: trackingPackage?.trackingNumber || trackingPackage?.trackingNumbers?.[0] || '',
    trackingUrl: trackingPackage?.trackings?.[0]?.url || '',
    fulfillmentDate: trackingPackage?.fulfillmentDate,
  }
}

// Real discount name per coupon code, straight off the order/cart/checkout.
const getCouponDiscountDescriptions = (order: any): Record<string, string> =>
  (order?.orderDiscounts || []).reduce((descriptions: Record<string, string>, item: any) => {
    if (item?.couponCode && item?.discount?.name) {
      descriptions[item.couponCode] = item.discount.name
    }
    return descriptions
  }, {})

export const orderGetters = {
  getId,
  getCheckoutItemCount,
  getSubmittedDate,
  getProductNames,
  getExpectedDeliveryDate,
  getNewOrderPayments,
  getShippedTo,
  getShippingAddress,
  getBillingAddress,
  getOrderHistoryDetails,
  getOrderPaymentCardDetails,
  getOrderNumber,
  getEmail,
  getTotal,
  getShippingTotal,
  getShippingSubTotal,
  getShippingTaxTotal,
  getTaxTotal,
  getSubtotal,
  getDiscountedSubtotal,
  getOrderDiscounts,
  getPickupItems,
  getShippingDetails,
  getBillingDetails,
  getShipItems,
  getCartItemId,
  getProductQuantity,
  getPurchaseLocation,
  getFulfillmentLocationCodes,
  getCheckoutDetails,
  getShippingContact,
  getBillingContact,
  getSelectedPaymentType,
  getShippingMethodCode,
  getLocationCode,
  getPaymentMethods,
  getOrderStatus,
  getOrderTotal,
  getOrderPaymentStatus,
  getOrderFulfillmentStatus,
  getFinalOrderPayment,
  getOrderPurchaseOrderDetails,
  getHandlingTotal,
  getHandlingSubTotal,
  getHandlingTaxTotal,
  getHandlingDiscounts,
  getLineItemSubtotal,
  getShippingDiscounts,
  getItemTaxTotal,
  getDigitalItems,
  getShippingMethodName,
  getAllOrderItems,
  getTotalDiscount,
  getFulfillmentStatus,
  getPackages,
  getTrackingInfo,
  getCouponDiscountDescriptions,
}
