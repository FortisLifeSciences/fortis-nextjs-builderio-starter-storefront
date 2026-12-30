import { useEffect, useRef, useState } from 'react'

import { yupResolver } from '@hookform/resolvers/yup'
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined'
import { Typography, Box, MenuItem, Divider, Tooltip } from '@mui/material'
import { filter, find } from 'lodash'
import { useTranslation } from 'next-i18next'
import { Controller, useForm } from 'react-hook-form'
import * as yup from 'yup'

import { KiboRadio, KiboSelect, KiboTextBox, Price, ProductItemList } from '@/components/common'
import {
  useCreateOrderAttribute,
  useGetCurrentCustomer,
  useGetStoreLocations,
  useUpdateCustomerProfile,
  useUpdateOrderAttributes,
} from '@/hooks'
import { orderGetters, storeLocationGetters } from '@/lib/getters'

import type { Maybe, CrOrderItem, CrShippingRate, CustomerAccount, CrOrder } from '@/lib/gql/types'

export type ShippingMethodProps = {
  checkout?: CrOrder
  shipItems?: Maybe<CrOrderItem>[]
  pickupItems?: Maybe<CrOrderItem>[]
  handlingAmount?: number
  orderShipmentMethods?: Maybe<CrShippingRate>[]
  selectedShippingMethodCode?: string
  showTitle?: boolean
  onShippingMethodChange?: (value: string, name?: string) => void | Promise<void | boolean>
  onStoreLocatorClick?: () => void
}
export type ShipItemListProps = {
  checkout?: CrOrder
  shipItems: Maybe<CrOrderItem>[]
  handlingAmount?: number
  orderShipmentMethods?: Maybe<CrShippingRate>[]
  selectedShippingMethodCode?: string
  onShippingMethodChange?: (value: string, name?: string) => void | Promise<void | boolean>
}
export type PickupItemListProps = {
  isShipItemsPresent: boolean
  pickupItems: Maybe<CrOrderItem>[]
  onClickChangeStore?: () => void
}
const styles = {
  shippingType: {
    variant: 'subtitle1',
    component: 'span',
    fontWeight: '600',
    color: 'text.primary',
  },
}

// Card treatment for each shipping-method row: bordered/rounded, matching the checkout design.
const shippingMethodCardSx = {
  width: '100%',
  p: '16px',
  border: '1px solid #C9C9C9',
  borderRadius: '12px',
  backgroundColor: '#FFFFFF !important',
  transition: 'border-color 0.2s',
  '&:hover': { borderColor: 'primary.main' },
  '& .MuiFormControlLabel-root': { width: '100%', margin: 0 },
  '& .MuiFormControlLabel-label': { width: '100%' },
}

// Row label for the FedEx/UPS account options - text on the left, info icon pinned right.
const accountOptionLabelSx = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  width: '100%',
}

// "Where to find your account number" callout shown once a customer-account option is selected.
const accountNumberHintSx = {
  border: '1px solid #30299A',
  backgroundColor: '#EEF1FF',
  borderRadius: '8px',
  padding: '12px 16px',
  fontSize: '13px',
  lineHeight: '150%',
  color: '#30299A',
  '& strong': { fontWeight: 700 },
}

export const useFedExSchema = () => {
  const { t } = useTranslation('common')
  return yup.object().shape({
    fedExAccountNumber: yup
      .string()
      .matches(/^[0-9]+$/, t('this-field-is-min-max-length')) // Ensure only digits
      .required(t('this-field-is-min-max-length')) // Ensure it's not empty
      .test(
        'length-9',
        t('this-field-is-min-max-length'), // Error message
        (value) => value?.length === 9 // Allow only length 9
      ),
  })
}

const useUpsSchema = () => {
  const { t } = useTranslation('common')
  return yup.object().shape({
    upsAccountNumber: yup
      .string()
      .matches(/^[a-zA-Z0-9]+$/, t('this-field-is-min-max-length-6'))
      .required(t('this-field-is-min-max-length-6'))
      .test('length-6', t('this-field-is-min-max-length-6'), (value) => value?.length === 6),
  })
}

const ShipItemList = (shipProps: ShipItemListProps) => {
  const { checkout, orderShipmentMethods, selectedShippingMethodCode, onShippingMethodChange } =
    shipProps
  const { t } = useTranslation('common')

  const getOrderAttributeValue = (fqn: string): string =>
    find(checkout?.attributes, (attribute) => attribute?.fullyQualifiedName === fqn)?.values?.[0] ||
    ''
  const orderShippingMethodName = checkout?.fulfillmentInfo?.shippingMethodName || ''
  const orderFedExAccountNumber = getOrderAttributeValue('tenant~customerFedexAccountNumber')
  const orderUpsAccountNumber = getOrderAttributeValue('tenant~customerUpsAccountNumber')
  const isOrderOnFedExAccount =
    orderShippingMethodName.includes('FedEx Account') && orderFedExAccountNumber.length === 9
  const isOrderOnUpsAccount =
    orderShippingMethodName.includes('UPS Account') && orderUpsAccountNumber.length === 6

  const [fedExAccountNumber, setFedExAccountNumber] = useState<string | undefined>(
    orderFedExAccountNumber || undefined
  )
  const [isFedExMethodSelected, setIsFedExMethodSelected] = useState<boolean>(isOrderOnFedExAccount)
  const [fedExAccountNumberInput, setFedExAccountNumberInput] = useState<string>()
  const [fedExAccountShippingMethod, setFedExAccountShippingMethod] = useState<CrShippingRate>()
  const [fedExAccountSelectedShippingMethodName, setFedExAccountSelectedShippingMethodName] =
    useState<string>()
  const [isFedExAccountUpdated, setIsFedExAccountUpdated] = useState<boolean>(false)
  const [isOtherShippingMethod, setIsOtherShippingMethod] = useState<boolean>(
    !isOrderOnFedExAccount && !isOrderOnUpsAccount
  )

  const [isFedexAccountMethodUpdated, setIsFedexAccountMethodUpdated] = useState<boolean>(false)
  const [localError, setLocalError] = useState('')

  const [isUpsMethodSelected, setIsUpsMethodSelected] = useState<boolean>(isOrderOnUpsAccount)
  const [upsAccountNumber, setUpsAccountNumber] = useState<string | undefined>(
    orderUpsAccountNumber || undefined
  )
  const [upsAccountNumberInput, setUpsAccountNumberInput] = useState<string>()
  const [upsAccountShippingMethod, setUpsAccountShippingMethod] = useState<CrShippingRate>()
  const [upsAccountSelectedShippingMethodName, setUpsAccountSelectedShippingMethodName] =
    useState<string>()
  const [isUpsAccountUpdated, setIsUpsAccountUpdated] = useState<boolean>(false)
  const [localUpsError, setLocalUpsError] = useState('')

  const [localSelectedShippingMethodCode, setLocalSelectedShippingMethodCode] = useState<
    string | undefined
  >(selectedShippingMethodCode)

  useEffect(() => {
    if (
      requestedShippingMethodCodeRef.current !== undefined &&
      (selectedShippingMethodCode || '') !== requestedShippingMethodCodeRef.current
    ) {
      return
    }
    setLocalSelectedShippingMethodCode(selectedShippingMethodCode)
  }, [selectedShippingMethodCode])

  const requestedShippingMethodCodeRef = useRef<string>()
  const lastOrderAttrsRef = useRef({
    b2bAccountName: '',
    fedEx: '',
    ups: '',
  })
  const appliedPreferredShippingMethodCodeRef = useRef<string | undefined>(undefined)
  const manualSelectionRef = useRef(false)

  const fedExSchema = useFedExSchema()

  const upsSchema = useUpsSchema()
  const {
    control: upsControl,
    formState: { errors: upsErrors },
  } = useForm({
    shouldUseNativeValidation: false,
    mode: 'onBlur',
    reValidateMode: 'onBlur',
    resolver: yupResolver(upsSchema),
    shouldFocusError: true,
  })

  const selectShippingMethodRef = useRef<HTMLInputElement | null>(null)
  // Define Variables and States
  const { control } = useForm({
    shouldUseNativeValidation: false,
    mode: 'onBlur',
    reValidateMode: 'onBlur',
    resolver: yupResolver(fedExSchema),
    shouldFocusError: true,
  })

  const { data: customerAccount } = useGetCurrentCustomer()
  const [fedexTrigger, setFedexTrigger] = useState(0)
  const [upsTrigger, setUpsTrigger] = useState(0)
  // `customerAccount.attributes` comes from the cached current-customer query, which can still
  // be serving a value from before the shopper's latest Shipping Preference save (the cache
  // invalidation on save doesn't guarantee the refetch has landed by the time this mounts).
  // Fetch the preference directly instead, same as the FedEx/UPS account numbers below, so the
  // very first auto-apply on a fresh checkout always sees the true current value.
  const [freshShippingMethodPreference, setFreshShippingMethodPreference] = useState<
    string | undefined
  >(undefined)

  useEffect(() => {
    const fetchShippingMethodPreference = async () => {
      if (!customerAccount?.id || !customerAccount?.userId) return
      const payload = {
        userId: customerAccount.userId,
        accountId: customerAccount.id,
        attributeFqn: 'tenant~shipping-method',
      }
      const entityResponse = await fetch('/api/user/getCustomerAttribute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ payload }),
      })
      const attributeDetails = await entityResponse.json()
      setFreshShippingMethodPreference(attributeDetails?.data?.values?.[0] ?? '')
    }
    fetchShippingMethodPreference()
  }, [customerAccount?.id, customerAccount?.userId])

  useEffect(() => {
    const fetchUpsSettings = async () => {
      const payload = {
        userId: customerAccount?.userId,
        accountId: customerAccount?.id,
        attributeFqn: 'tenant~customer-ups-account-number',
      }
      const entityResponse = await fetch('/api/user/getCustomerAttribute', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ payload }),
      })

      const attributeDetails = await entityResponse.json()
      localStorage.setItem(
        'upsAccountNumber',
        attributeDetails?.data?.values?.[0]
          ? attributeDetails?.data?.values?.[0]
          : orderUpsAccountNumber
      )
      setUpsAccountNumber(
        attributeDetails?.data?.values?.[0]
          ? attributeDetails?.data?.values?.[0]
          : orderUpsAccountNumber
      )
    }
    fetchUpsSettings()
  }, [customerAccount?.id || customerAccount?.userId, upsTrigger])

  useEffect(() => {
    const fetchFedExSettings = async () => {
      const payload = {
        userId: customerAccount?.userId,
        accountId: customerAccount?.id,
        attributeFqn: 'tenant~customer-fedex-account-number',
      }
      const entityResponse = await fetch('/api/user/getCustomerAttribute', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ payload }),
      })

      const attributeDetails = await entityResponse.json()
      localStorage.setItem(
        'fedExAccountNumber',
        attributeDetails?.data?.values?.[0]
          ? attributeDetails?.data?.values?.[0]
          : orderFedExAccountNumber
      )
      setFedExAccountNumber(
        attributeDetails?.data?.values?.[0]
          ? attributeDetails?.data?.values?.[0]
          : orderFedExAccountNumber
      )
    }
    fetchFedExSettings()
  }, [customerAccount?.id || customerAccount?.userId, fedexTrigger])

  useEffect(() => {
    const requestedShippingMethodCode = requestedShippingMethodCodeRef.current
    if (requestedShippingMethodCode !== undefined) {
      if ((selectedShippingMethodCode || '') !== requestedShippingMethodCode) return
      requestedShippingMethodCodeRef.current = undefined
    }

    const fortisShippings = getFortisShippingMethods()
    const selectedFortisMethod = find(
      fortisShippings,
      (fortisShip) => fortisShip?.shippingMethodCode === selectedShippingMethodCode
    )

    if (selectedFortisMethod) {
      handleShippingMethodSelectChange(
        selectedFortisMethod?.shippingMethodName as string,
        selectedFortisMethod?.shippingMethodCode as string,
        false
      )
      setIsFedExMethodSelected(false)
      setIsUpsMethodSelected(false)
      setIsOtherShippingMethod(true)
      return
    }

    const fedExShippings = getFedExShippingMethods()
    const upsShippings = getUPSShippingMethods()

    const selectedFedExMethod = find(
      fedExShippings,
      (fedExShip) => fedExShip?.shippingMethodCode === selectedShippingMethodCode
    )
    const selectedUpsMethod = find(
      upsShippings,
      (upsShip) => upsShip?.shippingMethodCode === selectedShippingMethodCode
    )

    if (
      fedExShippings &&
      selectedFedExMethod &&
      fedExAccountNumber &&
      fedExAccountNumber.length === 9
    ) {
      handleShippingMethodSelectChange(
        selectedFedExMethod?.shippingMethodName as string,
        selectedFedExMethod?.shippingMethodCode as string,
        false
      )
      setIsFedExMethodSelected(true)
      setIsUpsMethodSelected(false)
      setIsOtherShippingMethod(false)
    } else if (
      upsShippings &&
      selectedUpsMethod &&
      upsAccountNumber &&
      upsAccountNumber.length === 6
    ) {
      handleShippingMethodSelectChange(
        selectedUpsMethod?.shippingMethodName as string,
        selectedUpsMethod?.shippingMethodCode as string,
        false
      )
      setIsFedExMethodSelected(false)
      setIsUpsMethodSelected(true)
      setIsOtherShippingMethod(false)
    }
  }, [
    selectedShippingMethodCode,
    fedExAccountNumber,
    upsAccountNumber,
    customerAccount?.attributes,
    t,
  ])

  useEffect(() => {
    if (customerAccount?.attributes?.length && freshShippingMethodPreference !== undefined) {
      if (fedExAccountNumberInput) {
        setFedExAccountNumber(fedExAccountNumberInput)
      }

      if (upsAccountNumberInput) {
        setUpsAccountNumber(upsAccountNumberInput)
      }

      const shippingMethodName = freshShippingMethodPreference
      const fortisMethods = getFortisShippingMethods()
      const shippingMethod = (
        shippingMethodName.includes('FedEx Account')
          ? getFedExShippingMethods()?.[0]
          : shippingMethodName.includes('UPS Account')
          ? getUPSShippingMethods()?.[0]
          : shippingMethodName
          ? find(fortisMethods, (shipMethod) =>
              shipMethod?.shippingMethodName?.toLowerCase().includes('overnight')
            ) || fortisMethods?.[0]
          : undefined
      ) as CrShippingRate
      if (
        shippingMethod?.shippingMethodName &&
        shippingMethod?.shippingMethodName?.includes('FedEx Account')
      ) {
        setFedExAccountShippingMethod(shippingMethod)
      } else if (
        shippingMethod?.shippingMethodName &&
        shippingMethod?.shippingMethodName?.includes('UPS Account')
      ) {
        setUpsAccountShippingMethod(shippingMethod)
      }

      const isFedExAccountMethod = shippingMethod?.shippingMethodName?.includes('FedEx Account')
      const isUpsAccountMethod = shippingMethod?.shippingMethodName?.includes('UPS Account')
      const isAccountMethodReady =
        (isFedExAccountMethod && fedExAccountNumber?.length === 9) ||
        (isUpsAccountMethod && upsAccountNumber?.length === 6)
      const manualSelectionStorageKey = checkout?.id
        ? `preferenceApplied:${checkout.id}`
        : undefined
      const hasManuallySelectedForThisOrder =
        !!manualSelectionStorageKey && sessionStorage.getItem(manualSelectionStorageKey) === '1'
      if (
        selectedShippingMethodCode !== shippingMethod?.shippingMethodCode &&
        !hasManuallySelectedForThisOrder &&
        !manualSelectionRef.current &&
        shippingMethod?.shippingMethodCode &&
        `${checkout?.id ?? ''}:${shippingMethod.shippingMethodCode}` !==
          appliedPreferredShippingMethodCodeRef.current &&
        (isAccountMethodReady || (!isFedExAccountMethod && !isUpsAccountMethod))
      ) {
        const appliedPreferenceKey = `${checkout?.id ?? ''}:${shippingMethod.shippingMethodCode}`
        appliedPreferredShippingMethodCodeRef.current = appliedPreferenceKey
        const saveResult = handleShippingMethodSelectChange(
          shippingMethod.shippingMethodName as string,
          shippingMethod.shippingMethodCode as string
        )
        void saveResult?.then((saved) => {
          if (
            saved === false &&
            appliedPreferredShippingMethodCodeRef.current === appliedPreferenceKey
          ) {
            appliedPreferredShippingMethodCodeRef.current = undefined
          }
        })
        setIsFedExMethodSelected(!!isFedExAccountMethod)
        setIsUpsMethodSelected(!!isUpsAccountMethod)
        setIsOtherShippingMethod(!isFedExAccountMethod && !isUpsAccountMethod)
      }
    }
  }, [
    customerAccount?.attributes,
    freshShippingMethodPreference,
    orderShipmentMethods,
    selectedShippingMethodCode,
    fedExAccountNumber,
    upsAccountNumber,
    checkout?.id,
  ])

  // Prioritize input
  useEffect(() => {
    setFedExAccountNumber(fedExAccountNumberInput || fedExAccountNumber)
  }, [fedExAccountNumber, fedExAccountNumberInput])

  useEffect(() => {
    if (fedExAccountShippingMethod?.shippingMethodName) {
      setFedExAccountSelectedShippingMethodName(
        `${fedExAccountShippingMethod?.shippingMethodName}` +
          ' ' +
          t('currency', { val: fedExAccountShippingMethod?.price })
      )
    }
  }, [fedExAccountShippingMethod, t])

  useEffect(() => {
    if (upsAccountShippingMethod?.shippingMethodName) {
      setUpsAccountSelectedShippingMethodName(
        `${upsAccountShippingMethod?.shippingMethodName}` +
          ' ' +
          t('currency', { val: upsAccountShippingMethod?.price })
      )
    }
  }, [upsAccountShippingMethod])

  useEffect(() => {
    if (
      isFedExMethodSelected &&
      !isFedExAccountUpdated &&
      fedExAccountNumber &&
      fedExAccountNumber?.length === 9 &&
      fedExAccountSelectedShippingMethodName &&
      customerAccount?.id
    ) {
      setIsFedExAccountUpdated(true)
      handleFexExAccountShipping(
        customerAccount,
        fedExAccountNumber,
        fedExAccountSelectedShippingMethodName
      )
    }
  }, [
    customerAccount,
    fedExAccountNumber,
    fedExAccountSelectedShippingMethodName,
    isFedExAccountUpdated,
    isFedExMethodSelected,
  ])

  useEffect(() => {
    if (
      isUpsMethodSelected &&
      !isUpsAccountUpdated &&
      upsAccountNumber &&
      upsAccountNumber?.length === 6 &&
      customerAccount?.id &&
      upsAccountSelectedShippingMethodName
    ) {
      setIsUpsAccountUpdated(true)
      handleUPSAccountShipping(
        customerAccount,
        upsAccountNumber,
        upsAccountSelectedShippingMethodName
      )
    }
  }, [
    customerAccount,
    isUpsAccountUpdated,
    isUpsMethodSelected,
    upsAccountNumber,
    upsAccountSelectedShippingMethodName,
  ])

  const previousFedExAccountNumber = useRef('')
  const previousUpsAccountNumber = useRef('')

  const saveShippingMethod = (value: string, name?: string): Promise<void | boolean> => {
    requestedShippingMethodCodeRef.current = value
    setLocalSelectedShippingMethodCode(value)
    return Promise.resolve(onShippingMethodChange && onShippingMethodChange(value, name)).then(
      (saved) => {
        if (saved === false && requestedShippingMethodCodeRef.current === value) {
          requestedShippingMethodCodeRef.current = undefined
          setLocalSelectedShippingMethodCode(selectedShippingMethodCode)
        }
        return saved
      }
    )
  }
  const handleShippingMethodChange = (value: string, name?: string) => {
    saveShippingMethod(value, name)
    selectShippingMethodRef.current &&
      (selectShippingMethodRef.current as Element).scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      })
  }
  const handleShippingMethodSelectChange = (
    name: string,
    value: string,
    shouldSave = true
  ): Promise<void | boolean> | undefined => {
    if (!name && !value) {
      return shouldSave ? saveShippingMethod('', '') : undefined
    }

    const shippingMethod = find(
      orderShipmentMethods,
      (shipMethod) => value === shipMethod?.shippingMethodCode
    ) as CrShippingRate
    if (!shippingMethod) {
      return shouldSave ? saveShippingMethod('', '') : undefined
    }
    const saveResult = shouldSave ? saveShippingMethod(value, name) : undefined
    if (shippingMethod?.shippingMethodName?.includes('FedEx Account')) {
      setFedExAccountShippingMethod(shippingMethod)
    } else if (shippingMethod?.shippingMethodName?.includes('UPS Account')) {
      setUpsAccountShippingMethod(shippingMethod)
    }
    if (name !== '' && value !== '') {
      if (name.includes('FedEx Account')) {
        setIsFedexAccountMethodUpdated(true)
      } else if (name.includes('UPS Account')) {
        setIsUpsAccountUpdated(true)
      } else {
        setIsFedexAccountMethodUpdated(false)
        setIsUpsAccountUpdated(false)
      }
    } else {
      setIsFedexAccountMethodUpdated(false)
      setIsUpsAccountUpdated(false)
    }
    return saveResult
  }

  const getFortisShippingMethods = () => {
    const fortisShippingMethods = filter(orderShipmentMethods, (shippingMethod: CrShippingRate) => {
      return (
        shippingMethod?.shippingMethodName &&
        !shippingMethod.shippingMethodName.includes('FedEx Account') &&
        !shippingMethod.shippingMethodName.includes('UPS Account')
      )
    }) as CrShippingRate[]
    return fortisShippingMethods
  }
  const getFedExShippingMethods = () => {
    const fedExShippingMethods = filter(orderShipmentMethods, (shippingMethod: CrShippingRate) => {
      if (shippingMethod?.shippingMethodName?.includes('FedEx Account')) {
        return shippingMethod
      }
    }) as CrShippingRate[]
    return fedExShippingMethods
  }
  const getUPSShippingMethods = () => {
    const upsShippingMethods = filter(orderShipmentMethods, (shippingMethod: CrShippingRate) => {
      if (shippingMethod?.shippingMethodName?.includes('UPS Account')) {
        return shippingMethod
      }
    }) as CrShippingRate[]
    return upsShippingMethods
  }

  // Save FedEx/UPS account into customer attributes and Order Attributes
  const { updateUserData } = useUpdateCustomerProfile()
  const { createOrderAttributes } = useCreateOrderAttribute()
  const { updateOrderAttributes } = useUpdateOrderAttributes()

  // Always read the latest checkout (not the one captured by a stale render) and run attribute
  // writes one after another so they cannot overwrite each other.
  const checkoutRef = useRef(checkout)
  checkoutRef.current = checkout
  const attributeQueueRef = useRef<Promise<unknown>>(Promise.resolve())

  const upsertOrderAttribute = (orderId: string, fqn: string, value: string) => {
    const run = attributeQueueRef.current
      .catch(() => undefined)
      .then(() => writeOrderAttribute(orderId, fqn, value))
    attributeQueueRef.current = run.catch((error) => console.error(error))
    return run
  }

  // The checkout query refetches asynchronously after each mutation, so it lags behind what was
  // just written. Remember what we wrote so a later clear still updates (instead of skipping) an
  // attribute that was created moments ago.
  const writtenAttributesRef = useRef<Record<string, string>>({})

  const writeOrderAttribute = async (orderId: string, fqn: string, value: string) => {
    const attr = find(checkoutRef.current?.attributes, (a) => a?.fullyQualifiedName === fqn)
    const known = fqn in writtenAttributesRef.current
    const currentValue = known ? writtenAttributesRef.current[fqn] : attr?.values?.[0] || ''
    if (currentValue === value) return
    if (attr || known) {
      // Update if exists
      await updateOrderAttributes.mutateAsync({
        orderId,
        orderAttributeInput: [
          {
            fullyQualifiedName: fqn,
            values: value ? [value] : [],
          },
        ],
      })
      writtenAttributesRef.current[fqn] = value
    } else if (value) {
      // Create if not exists and value is not empty
      await createOrderAttributes.mutateAsync({
        orderId,
        orderAttributeInput: [
          {
            fullyQualifiedName: fqn,
            values: [value],
          },
        ],
      })
      writtenAttributesRef.current[fqn] = value
    }
  }
  useEffect(() => {
    if (!checkout) return

    // B2B Account Name
    if (
      customerAccount?.companyOrOrganization &&
      lastOrderAttrsRef.current.b2bAccountName !== customerAccount.companyOrOrganization
    ) {
      lastOrderAttrsRef.current.b2bAccountName = customerAccount.companyOrOrganization
      upsertOrderAttribute(
        checkout.id as string,
        'tenant~b2bAccountName',
        customerAccount.companyOrOrganization
      )
    }

    // Shipping method attributes
    // The method actually saved on the order is the source of truth, not transient UI flags
    // (which start as "other" and flip while the saved preference loads). An empty value is only
    // ever written when the order is on a non-account method.
    const savedMethodName = checkout.fulfillmentInfo?.shippingMethodName || ''
    const orderId = checkout.id as string
    if (savedMethodName.includes('FedEx Account')) {
      if (fedExAccountNumber?.length === 9) {
        upsertOrderAttribute(orderId, 'tenant~customerFedexAccountNumber', fedExAccountNumber)
        upsertOrderAttribute(orderId, 'tenant~customerUpsAccountNumber', '')
      }
    } else if (savedMethodName.includes('UPS Account')) {
      if (upsAccountNumber?.length === 6) {
        upsertOrderAttribute(orderId, 'tenant~customerUpsAccountNumber', upsAccountNumber)
        upsertOrderAttribute(orderId, 'tenant~customerFedexAccountNumber', '')
      }
    } else if (savedMethodName) {
      upsertOrderAttribute(orderId, 'tenant~customerFedexAccountNumber', '')
      upsertOrderAttribute(orderId, 'tenant~customerUpsAccountNumber', '')
    }
  }, [
    customerAccount?.companyOrOrganization,
    fedExAccountNumber,
    upsAccountNumber,
    isOtherShippingMethod,
    isFedExMethodSelected,
    isUpsMethodSelected,
    checkout,
  ])

  const handleFexExAccountShipping = async (
    customerAccount: CustomerAccount,
    fedExAccountNumber: string,
    fedExShippingMethodName: string
  ) => {
    try {
      // Remember the FedEx account number for next time - this must not touch
      // `tenant~shipping-method`, the shopper's permanent Shipping Preference. Choosing a
      // method during checkout only applies to this order.
      const updatedCustomerAccountAttributes = customerAccount?.attributes?.length
        ? customerAccount?.attributes?.map((attribute) => {
            if (attribute?.fullyQualifiedName === 'tenant~customer-fedex-account-number') {
              attribute.values = [fedExAccountNumber]
            }
            return attribute
          })
        : [
            {
              fullyQualifiedName: 'tenant~customer-fedex-account-number',
              values: [fedExAccountNumber],
            },
          ]

      if (
        !find(updatedCustomerAccountAttributes, {
          fullyQualifiedName: 'tenant~customer-fedex-account-number',
        }) &&
        fedExAccountNumber &&
        fedExAccountNumber.length === 9
      ) {
        updatedCustomerAccountAttributes.push({
          fullyQualifiedName: 'tenant~customer-fedex-account-number',
          values: [fedExAccountNumber],
        })
      }

      await updateUserData.mutateAsync({
        accountId: customerAccount.id,
        customerAccountInput: {
          ...customerAccount,
          attributes: updatedCustomerAccountAttributes,
        },
      })
    } catch (error) {
      console.error(error)
    }
  }

  const handleUPSAccountShipping = async (
    customerAccount: CustomerAccount,
    upsAccountNumber: string,
    upsShippingMethodName: string
  ) => {
    try {
      // Remember the UPS account number for next time - this must not touch
      // `tenant~shipping-method`, the shopper's permanent Shipping Preference. Choosing a
      // method during checkout only applies to this order.
      const updatedCustomerAccountAttributes = customerAccount?.attributes?.length
        ? customerAccount?.attributes?.map((attribute) => {
            if (attribute?.fullyQualifiedName === 'tenant~customer-ups-account-number') {
              attribute.values = [upsAccountNumber]
            }
            return attribute
          })
        : [
            {
              fullyQualifiedName: 'tenant~customer-ups-account-number',
              values: [upsAccountNumber],
            },
          ]

      if (
        !find(updatedCustomerAccountAttributes, {
          fullyQualifiedName: 'tenant~customer-ups-account-number',
        }) &&
        upsAccountNumber &&
        upsAccountNumber.length === 6
      ) {
        updatedCustomerAccountAttributes.push({
          fullyQualifiedName: 'tenant~customer-ups-account-number',
          values: [upsAccountNumber],
        })
      }

      await updateUserData.mutateAsync({
        accountId: customerAccount.id,
        customerAccountInput: {
          ...customerAccount,
          attributes: updatedCustomerAccountAttributes,
        },
      })
    } catch (error) {
      console.error(error)
    }
  }

  const selectShippingMethod = (method: 'fortis' | 'fedex' | 'ups') => {
    manualSelectionRef.current = true
    if (checkout?.id) sessionStorage.setItem(`preferenceApplied:${checkout.id}`, '1')
    localStorage.setItem('selectedShippingMethod', method)

    if (method === 'fortis') {
      setIsOtherShippingMethod(true)
      setIsFedExMethodSelected(false)
      setIsUpsMethodSelected(false)
      setIsFedExAccountUpdated(true)
      setIsUpsAccountUpdated(true)
    } else if (method === 'fedex') {
      setIsFedExMethodSelected(true)
      setIsOtherShippingMethod(false)
      setIsUpsMethodSelected(false)
      setIsFedExAccountUpdated(false)
      setIsUpsAccountUpdated(false)
      // Only select if valid
      if (fedExAccountNumber && fedExAccountNumber.length === 9) {
        const fedex = getFedExShippingMethods()?.[0]
        if (fedex) {
          handleShippingMethodSelectChange(
            fedex.shippingMethodName as string,
            fedex.shippingMethodCode as string
          )
        }
      } else {
        // Selecting this option with no (or an incomplete) account number already on file
        // wouldn't otherwise show an error until the shopper types into the field themselves -
        // surface it immediately so Continue doing nothing isn't a silent dead end.
        setLocalError(t('fedex-account-number-invalid'))
        handleShippingMethodSelectChange('', '')
      }
    } else if (method === 'ups') {
      setIsUpsMethodSelected(true)
      setIsFedExMethodSelected(false)
      setIsOtherShippingMethod(false)
      setIsUpsAccountUpdated(false)
      setIsFedExAccountUpdated(false)
      // Only select if valid
      if (upsAccountNumber && upsAccountNumber.length === 6) {
        const ups = getUPSShippingMethods()?.[0]
        if (ups) {
          handleShippingMethodSelectChange(
            ups.shippingMethodName as string,
            ups.shippingMethodCode as string
          )
        }
      } else {
        // Same as the FedEx case above - show the error immediately on selection, not only
        // after the shopper types into the account number field.
        setLocalUpsError(t('ups-account-number-invalid'))
        handleShippingMethodSelectChange('', '')
      }
    }
  }

  return (
    <Box data-testid="ship-items">
      <Box mt={2}>
        <Box m={0} sx={{ display: 'grid', gap: '12px', marginBottom: '12px' }}>
          {/* Normal Shipping method */}
          <KiboRadio
            radioOptions={
              getFortisShippingMethods()?.map((item) => ({
                value: item?.shippingMethodCode as string,
                name: item?.shippingMethodName as string,
                label: (
                  <MenuItem
                    key={item?.shippingMethodCode}
                    value={`${item?.shippingMethodCode}`}
                    sx={{ mt: 0.25, background: 'none', '&:hover': { background: 'none' }, p: 0 }}
                  >
                    <Price
                      variant="body2"
                      fontWeight="600"
                      color="rgba(0, 0, 0, 0.8)"
                      sx={{ fontFamily: 'Poppins', fontSize: '15px', letterSpacing: '-0.005em' }}
                      price={
                        item?.shippingMethodName?.toLowerCase().startsWith('fortis shipping')
                          ? item.shippingMethodName
                          : `${t('fortis-shipping')} (${item?.shippingMethodName})`
                      }
                    />
                  </MenuItem>
                ),
              })) ?? []
            }
            selected={
              isOtherShippingMethod && localSelectedShippingMethodCode
                ? localSelectedShippingMethodCode
                : ''
            }
            align="center"
            boxSx={{ ...shippingMethodCardSx, '&:not(:last-of-type)': { mb: '12px' } }}
            onChange={(value) => {
              selectShippingMethod('fortis')
              handleShippingMethodChange(value)
            }}
            sx={{
              width: '100%',
            }}
          />
        </Box>
        {/* Only show Customer FedEx Shipping method if there are FedEx shipping methods available */}
        {getFedExShippingMethods()?.length > 0 && (
          <Box m={0} mt={1.5} sx={{ ...shippingMethodCardSx, display: 'grid' }}>
            {/* Customer FedEx Shipping method */}
            <KiboRadio
              radioOptions={[
                {
                  value: 'fedExAccount',
                  name: 'Use Customer FedEx Account',
                  label: (
                    <MenuItem
                      key={'fedExAccount'}
                      value={'fedExAccount'}
                      sx={{
                        mt: 0.25,
                        width: '100%',
                        minHeight: 'auto',
                        backgroundColor: 'none',
                        p: 0,
                        '&:hover': { background: 'none' },
                      }}
                    >
                      <Box sx={accountOptionLabelSx}>
                        <Price
                          variant="body2"
                          fontWeight="600"
                          color="rgba(0, 0, 0, 0.8)"
                          sx={{
                            fontFamily: 'Poppins',
                            fontSize: '15px',
                            letterSpacing: '-0.005em',
                          }}
                          price={t('use-customer-fedex-account')}
                        />
                        <Tooltip title={t('fedex-account-number-hint').replace(/<\/?strong>/g, '')}>
                          <InfoOutlinedIcon
                            sx={{ color: '#30299A', fontSize: '20px' }}
                            aria-label={t('fedex-account-number-hint').replace(/<\/?strong>/g, '')}
                          />
                        </Tooltip>
                      </Box>
                    </MenuItem>
                  ),
                },
              ]}
              selected={isFedExMethodSelected ? 'fedExAccount' : ''}
              align="center"
              boxSx={{ border: 'none', borderRadius: 0, p: 0, backgroundColor: 'transparent' }}
              onChange={() => selectShippingMethod('fedex')}
            />
            {isFedExMethodSelected && (
              <Box mt={1.5} mb={0}>
                <Box
                  sx={{ ...accountNumberHintSx, mb: 1.5 }}
                  dangerouslySetInnerHTML={{ __html: t('fedex-account-number-hint') }}
                />
                <Controller
                  name="fedExAccountNumber"
                  control={control}
                  defaultValue={fedExAccountNumber}
                  render={({ field }) => (
                    <KiboTextBox
                      value={field.value ?? fedExAccountNumber}
                      label={'FedEx Account Number'}
                      ref={null}
                      error={fedExAccountNumber?.length !== 9 && !!localError}
                      helperText={fedExAccountNumber?.length !== 9 ? localError : ''}
                      onChange={(_name: string, value: string) => {
                        // Allow only digits and ensure the length doesn't exceed 9 characters
                        const sanitizedValue = value.replace(/[^0-9]/g, '').slice(0, 9)
                        field.onChange(sanitizedValue)
                        setFedExAccountNumberInput(sanitizedValue)
                        setFedExAccountNumber(sanitizedValue)
                        localStorage.setItem('fedExAccountNumber', sanitizedValue ?? '')
                        if (
                          sanitizedValue == '' ||
                          sanitizedValue.length === 0 ||
                          sanitizedValue.length < 9
                        ) {
                          setLocalError(t('fedex-account-number-invalid')) // error message
                          if (isFedexAccountMethodUpdated) {
                            handleShippingMethodSelectChange('', '')
                          }
                        } else {
                          setLocalError('') // Clear error message if valid
                          handleShippingMethodSelectChange(
                            getFedExShippingMethods()?.[0]?.shippingMethodName as string,
                            getFedExShippingMethods()?.[0]?.shippingMethodCode as string
                          )
                        }
                        setIsFedExAccountUpdated(false)
                      }}
                      onBlur={field.onBlur}
                      required={true}
                      sx={{ background: '#ffffff' }}
                    />
                  )}
                />
                {/* <KiboSelect ... */}
              </Box>
            )}
          </Box>
        )}

        {/* Only show Customer UPS Shipping method if there are UPS shipping methods available */}
        {getUPSShippingMethods()?.length > 0 && (
          <Box m={0} mt={1.5} sx={{ ...shippingMethodCardSx, display: 'grid' }}>
            {/* Customer UPS Shipping method */}
            <KiboRadio
              radioOptions={[
                {
                  value: 'upsAccount',
                  name: 'Use Customer UPS Account',
                  label: (
                    <MenuItem
                      key={'upsAccount'}
                      value={'upsAccount'}
                      sx={{
                        mt: 0.25,
                        width: '100%',
                        minHeight: 'auto',
                        backgroundColor: 'none',
                        p: 0,
                        '&:hover': { background: 'none' },
                      }}
                    >
                      <Box sx={accountOptionLabelSx}>
                        <Price
                          variant="body2"
                          fontWeight="600"
                          color="rgba(0, 0, 0, 0.8)"
                          sx={{
                            fontFamily: 'Poppins',
                            fontSize: '15px',
                            letterSpacing: '-0.005em',
                          }}
                          price={t('use-customer-ups-account')}
                        />
                        <Tooltip title={t('ups-account-number-hint').replace(/<\/?strong>/g, '')}>
                          <InfoOutlinedIcon
                            sx={{ color: '#30299A', fontSize: '20px' }}
                            aria-label={t('ups-account-number-hint').replace(/<\/?strong>/g, '')}
                          />
                        </Tooltip>
                      </Box>
                    </MenuItem>
                  ),
                },
              ]}
              selected={isUpsMethodSelected ? 'upsAccount' : ''}
              align="center"
              boxSx={{ border: 'none', borderRadius: 0, p: 0, backgroundColor: 'transparent' }}
              onChange={() => selectShippingMethod('ups')}
            />
            {isUpsMethodSelected && (
              <Box mt={1.5} mb={0}>
                <Box
                  sx={{ ...accountNumberHintSx, mb: 1.5 }}
                  dangerouslySetInnerHTML={{ __html: t('ups-account-number-hint') }}
                />
                <Controller
                  name="upsAccountNumber"
                  control={upsControl}
                  defaultValue={upsAccountNumber}
                  render={({ field }) => (
                    <KiboTextBox
                      value={field.value ?? upsAccountNumber}
                      label={'UPS Account Number'}
                      ref={null}
                      error={upsAccountNumber?.length !== 6 && !!localUpsError}
                      helperText={upsAccountNumber?.length !== 6 ? localUpsError : ''}
                      onChange={(_name: string, value: string) => {
                        // Allow only alphanumeric and max 6 chars
                        const sanitizedValue = value.replace(/[^a-zA-Z0-9]/g, '').slice(0, 6)
                        field.onChange(sanitizedValue)
                        setUpsAccountNumberInput(sanitizedValue)
                        setUpsAccountNumber(sanitizedValue)
                        localStorage.setItem('upsAccountNumber', sanitizedValue ?? '')
                        if (!sanitizedValue || sanitizedValue.length < 6) {
                          setLocalUpsError(t('ups-account-number-invalid'))
                          // If the previous value was valid and now it's not, clear the shipping method
                          if (previousUpsAccountNumber.current.length === 6) {
                            handleShippingMethodSelectChange('', '')
                          }
                        } else {
                          setLocalUpsError('')
                          handleShippingMethodSelectChange(
                            getUPSShippingMethods()?.[0]?.shippingMethodName as string,
                            getUPSShippingMethods()?.[0]?.shippingMethodCode as string
                          )
                        }
                        setIsUpsAccountUpdated(false)
                        previousUpsAccountNumber.current = sanitizedValue
                      }}
                      onBlur={field.onBlur}
                      required={true}
                      sx={{ background: '#ffffff' }}
                    />
                  )}
                />
              </Box>
            )}
          </Box>
        )}
      </Box>
    </Box>
  )
}
const PickupItemList = (pickupProps: PickupItemListProps) => {
  const { isShipItemsPresent, pickupItems, onClickChangeStore } = pickupProps
  const { t } = useTranslation('common')
  const expectedDeliveryDate = orderGetters.getExpectedDeliveryDate(pickupItems as CrOrderItem[])
  const isPickupItem = pickupItems.length > 0

  const fulfillmentLocationCodes = orderGetters.getFulfillmentLocationCodes(
    pickupItems as CrOrderItem[]
  )
  const { data: locations } = useGetStoreLocations({ filter: fulfillmentLocationCodes })
  const storePickupAddress = storeLocationGetters.getLocations(locations)

  return (
    <Box data-testid="pickup-items">
      {isShipItemsPresent && (
        <>
          <Divider orientation="horizontal" flexItem />
          <Box pt={2} pb={3}>
            <Typography sx={styles.shippingType} py={2} data-testid="pickup-title">
              {t('pickup')}
            </Typography>
          </Box>
        </>
      )}

      <Box>
        <ProductItemList
          items={pickupItems}
          storePickupAddresses={storePickupAddress}
          isPickupItem={isPickupItem}
          expectedDeliveryDate={expectedDeliveryDate}
          showChangeStoreLink={false}
          onClickChangeStore={onClickChangeStore}
        />
      </Box>
    </Box>
  )
}
const ShippingMethod = (props: ShippingMethodProps) => {
  const {
    checkout,
    shipItems,
    pickupItems,
    orderShipmentMethods,
    showTitle = true,
    selectedShippingMethodCode,
    onShippingMethodChange,
    onStoreLocatorClick,
  } = props

  const { t } = useTranslation('common')
  const shippingMethodRef = useRef()

  // useEffect(() => {
  //   shippingMethodRef.current &&
  //     !selectedShippingMethodCode &&
  //     (shippingMethodRef.current as Element).scrollIntoView({
  //       behavior: 'smooth',
  //       block: 'center',
  //     })
  // }, [selectedShippingMethodCode])

  return (
    <Box data-testid="shipping-method" ref={shippingMethodRef}>
      {showTitle && (
        <Typography variant="h2" component="h2" pt={2} color="primary.main">
          {t('shipping-method')}
        </Typography>
      )}
      {shipItems?.length ? (
        <ShipItemList
          {...(onShippingMethodChange && { onShippingMethodChange })}
          {...(orderShipmentMethods && { orderShipmentMethods })}
          selectedShippingMethodCode={selectedShippingMethodCode}
          shipItems={shipItems}
          checkout={checkout}
        />
      ) : null}
      {pickupItems?.length ? (
        <PickupItemList
          isShipItemsPresent={Boolean(shipItems?.length)}
          pickupItems={pickupItems}
          onClickChangeStore={onStoreLocatorClick}
        />
      ) : null}
    </Box>
  )
}
export default ShippingMethod
