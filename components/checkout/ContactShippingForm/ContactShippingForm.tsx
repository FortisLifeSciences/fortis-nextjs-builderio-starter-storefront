/* eslint-disable react-hooks/exhaustive-deps */
import React, { useEffect, useMemo, useRef, useState } from 'react'

import { yupResolver } from '@hookform/resolvers/yup'
import LocationOnOutlinedIcon from '@mui/icons-material/LocationOnOutlined'
import { LoadingButton } from '@mui/lab'
import { Box, Grid, Stack, Typography } from '@mui/material'
import MenuItem from '@mui/material/MenuItem'
import uniqBy from 'lodash/uniqBy'
import getConfig from 'next/config'
import { useTranslation } from 'next-i18next'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { isValidPhoneNumber } from 'react-phone-number-input'
import * as yup from 'yup'

import { ChoiceCard, ShippingMethod } from '@/components/checkout'
import { checkoutColors } from '@/components/checkout/checkoutStyles'
import {
  KiboPhoneInput,
  KiboSelect,
  KiboSkeleton,
  KiboStateSelect,
  KiboTextBox,
} from '@/components/common'
import { toE164PhoneNumber } from '@/components/common/KiboPhoneInput/KiboPhoneInput'
import {
  useUpdateOrderShippingInfo,
  useGetShippingMethods,
  useValidateCustomerAddress,
} from '@/hooks'
import { AddressType, CountryCode, DefaultId } from '@/lib/constants'
import { orderGetters, userGetters } from '@/lib/getters'
import { matchesValidatedAddress } from '@/lib/helpers/matchesValidatedAddress'
import {
  cityNamePattern,
  organizationNamePattern,
  personNamePattern,
  streetAddressPattern,
  nameMaxLength,
} from '@/lib/helpers/validations/validations'

import type {
  CrContact,
  CrOrder,
  CuAddress,
  CustomerContact,
  CustomerContactCollection,
  Maybe,
} from '@/lib/gql/types'

interface ContactShippingFormData {
  firstName: string
  lastNameOrSurname: string
  workEmail: string
  companyOrOrganization: string
  phoneNumbers: { home: string }
  address: {
    address1: string
    address2?: string
    countryCode: string
    stateOrProvince: string
    cityOrTown: string
    postalOrZipCode: string
  }
}

interface Country {
  name: string
  code: string
}

const useContactShippingSchema = () => {
  const { t } = useTranslation('common')

  const requiredText = (pattern: RegExp) =>
    yup
      .string()
      .trim()
      .required(t('this-field-is-required'))
      .matches(pattern, t('enter-valid-characters'))

  const lettersOnlyText = (pattern: RegExp) =>
    yup
      .string()
      .trim()
      .required(t('this-field-is-required'))
      .test('valid-letters-only', function (value) {
        if (!value) return true
        const hasNumbers = /\d/.test(value)
        const withoutDigits = value.replace(/\d/g, '').trim()
        const hasSpecialChars = withoutDigits.length > 0 && !pattern.test(withoutDigits)

        if (hasNumbers && hasSpecialChars) {
          return this.createError({ message: t('remove-numbers-and-special-characters') })
        }
        if (hasNumbers) return this.createError({ message: t('remove-numbers') })
        if (hasSpecialChars) return this.createError({ message: t('enter-valid-characters') })
        return true
      })

  return yup.object().shape({
    firstName: lettersOnlyText(personNamePattern).max(
      nameMaxLength,
      t('name-max-length', { max: nameMaxLength })
    ),
    lastNameOrSurname: lettersOnlyText(personNamePattern).max(
      nameMaxLength,
      t('name-max-length', { max: nameMaxLength })
    ),
    workEmail: yup
      .string()
      .email(t('please-enter-a-valid-email-address'))
      .required(t('this-field-is-required')),
    companyOrOrganization: requiredText(organizationNamePattern),
    phoneNumbers: yup.object().shape({
      home: yup
        .string()
        .required(t('this-field-is-required'))
        .test('is-valid-phone-number', t('enter-valid-phone-number'), (value) =>
          value ? isValidPhoneNumber(value) : false
        ),
    }),
    address: yup.object().shape({
      address1: requiredText(streetAddressPattern),
      address2: yup
        .string()
        .trim()
        .nullable(true)
        .notRequired()
        .matches(streetAddressPattern, {
          message: t('enter-valid-characters'),
          excludeEmptyString: true,
        }),
      cityOrTown: lettersOnlyText(cityNamePattern),
      stateOrProvince: yup.string().when('countryCode', {
        is: (value: string) => [CountryCode.US, CountryCode.CA].includes(value),
        then: yup.string().required(t('this-field-is-required')),
      }),
      postalOrZipCode: yup
        .string()
        .required(t('this-field-is-required'))
        .when('countryCode', {
          is: CountryCode.US,
          then: yup.string().matches(/^\d{5}(-\d{4})?$/, t('enter-valid-zip-code')),
        })
        .when('countryCode', {
          is: CountryCode.CA,
          then: yup
            .string()
            .matches(/^[A-Za-z]\d[A-Za-z] ?\d[A-Za-z]\d$/, t('enter-valid-zip-code')),
        }),
      countryCode: yup.string().required(t('this-field-is-required')),
    }),
  })
}

interface DefaultContact {
  firstName?: string | null
  lastNameOrSurname?: string | null
  email?: string | null
  companyOrOrganization?: string | null
  phoneNumbers?: { home?: string | null } | null
  address?: {
    address1?: string | null
    address2?: string | null
    cityOrTown?: string | null
    stateOrProvince?: string | null
    postalOrZipCode?: string | null
    countryCode?: string | null
  } | null
}

export interface ContactShippingFormProps {
  checkout: CrOrder
  updateCheckoutPersonalInfo: (params: { email: Maybe<string> | undefined }) => Promise<void>
  onContinue: () => void | Promise<void>
  continueLabel?: string
  // A logged-in shopper's saved contact/address (e.g. their default shipping address) -
  // when present, the form hydrates from it instead of starting blank.
  defaultContact?: DefaultContact
  // The account's saved shipping addresses - lets a logged-in shopper pick one instead of
  // typing an address from scratch. Omitted (or empty) for guest checkout, which has none.
  addressCollection?: CustomerContactCollection
}

const NEW_ADDRESS_OPTION = 'new'

const isPrimaryShippingAddress = (contact: CustomerContact) =>
  contact?.types?.some(
    (type) => type?.name?.toLowerCase() === AddressType.SHIPPING.toLowerCase() && type?.isPrimary
  )

// The account API can return the same address under more than one contact id - dedupe by
// address content rather than id.
const getAddressDedupeKey = (contact?: Maybe<DefaultContact>) =>
  [
    contact?.companyOrOrganization,
    contact?.address?.address1,
    contact?.address?.address2,
    contact?.address?.cityOrTown,
    contact?.address?.stateOrProvince,
    contact?.address?.postalOrZipCode,
    contact?.address?.countryCode,
  ]
    .filter(Boolean)
    .join('|')
    .toLowerCase()

const isOk = (value: string | null | undefined, pattern: RegExp) =>
  !value?.trim() || pattern.test(value.trim())

const isWithinLimit = (value: string | null | undefined) =>
  (value?.trim().length ?? 0) <= nameMaxLength

const isContactInvalid = (contact?: Maybe<DefaultContact>) =>
  !!contact &&
  !(
    isOk(contact.firstName, personNamePattern) &&
    isWithinLimit(contact.firstName) &&
    isOk(contact.lastNameOrSurname, personNamePattern) &&
    isWithinLimit(contact.lastNameOrSurname) &&
    isOk(contact.companyOrOrganization, organizationNamePattern) &&
    isOk(contact.address?.address1, streetAddressPattern) &&
    isOk(contact.address?.address2, streetAddressPattern) &&
    isOk(contact.address?.cityOrTown, cityNamePattern)
  )
// Contact & shipping collection form shared by guest checkout and the logged-in
// checkout - identical fields/validation/mutations, only what happens on a valid
// "Continue" differs per caller.
const ContactShippingForm = (props: ContactShippingFormProps) => {
  const {
    checkout,
    updateCheckoutPersonalInfo,
    onContinue,
    continueLabel,
    defaultContact,
    addressCollection,
  } = props
  const { t } = useTranslation('common')
  const { publicRuntimeConfig } = getConfig()
  const countries = publicRuntimeConfig.countries
  const provinces = publicRuntimeConfig.provinces

  const [isNewAddressAdded, setIsNewAddressAdded] = useState(false)
  const [shippingMethodError, setShippingMethodError] = useState('')
  const [contactSaveError, setContactSaveError] = useState('')
  const [addressValidationError, setAddressValidationError] = useState('')
  const [isValidatingShipping, setIsValidatingShipping] = useState(false)
  // Signature of the contact fields last successfully saved - lets a re-selected saved address
  // (valid before and after, so `isValid` never flips) still trigger a fresh save.
  const lastSavedContactSignatureRef = useRef<string | null>(null)
  const contactSaveQueueRef = useRef<Promise<void | boolean>>(Promise.resolve())
  const shippingMethodSaveQueueRef = contactSaveQueueRef
  const shippingMethodSectionRef = useRef<HTMLDivElement>(null)

  // Primary sorted first, deduped by address content.
  const savedShippingAddresses = uniqBy(
    userGetters.getUserShippingAddress(
      (addressCollection?.items as CustomerContact[]) || []
    ) as CustomerContact[],
    getAddressDedupeKey
  )

  const orderShippingContact = checkout?.fulfillmentInfo?.fulfillmentContact
  const hasOrderShippingAddress = Boolean(orderShippingContact?.address?.address1)
  const orderAddress = orderShippingContact?.address
  const hasCompleteOrderAddress = Boolean(
    orderAddress?.address1?.trim() &&
      orderAddress?.cityOrTown?.trim() &&
      orderAddress?.postalOrZipCode?.trim() &&
      orderAddress?.countryCode?.trim() &&
      (![CountryCode.US, CountryCode.CA].includes(orderAddress.countryCode) ||
        orderAddress.stateOrProvince?.trim())
  )
  const matchedSavedAddress = hasOrderShippingAddress
    ? savedShippingAddresses.find(
        (address) => getAddressDedupeKey(address) === getAddressDedupeKey(orderShippingContact)
      )
    : undefined
  const initialContact = useMemo(
    () =>
      hasOrderShippingAddress
        ? {
            ...orderShippingContact,
            phoneNumbers: {
              home:
                orderShippingContact?.phoneNumbers?.home || matchedSavedAddress?.phoneNumbers?.home,
            },
          }
        : defaultContact,
    [hasOrderShippingAddress, orderShippingContact, matchedSavedAddress]
  )
  const [invalidSavedNotice, setInvalidSavedNotice] = useState(false)

  const getInitialAddressId = () => {
    if (hasOrderShippingAddress) {
      return matchedSavedAddress ? String(matchedSavedAddress.id) : NEW_ADDRESS_OPTION
    }
    return savedShippingAddresses?.length
      ? String(savedShippingAddresses[0].id)
      : NEW_ADDRESS_OPTION
  }
  const [selectedAddressId, setSelectedAddressId] = useState<string>(getInitialAddressId)

  const shipItems = orderGetters.getShipItems(checkout)
  const pickupItems = orderGetters.getPickupItems(checkout)
  const checkoutShippingMethodCode = orderGetters.getShippingMethodCode(checkout)
  const checkoutShippingMethodName = orderGetters.getShippingMethodName(checkout)
  const [lastSavedShippingMethod, setLastSavedShippingMethod] = useState<{
    code?: string
    name?: string
  }>({ code: checkoutShippingMethodCode, name: checkoutShippingMethodName })

  // A destination address may already be on the checkout from an earlier visit or an
  // auto-applied saved address - don't wait on `isNewAddressAdded`, a purely local flag.
  const hasDestinationAddress = isNewAddressAdded || hasCompleteOrderAddress

  const { updateOrderShippingInfo } = useUpdateOrderShippingInfo({ suppressErrorSnackbar: true })
  const { validateCustomerAddress } = useValidateCustomerAddress()
  const { data: shippingMethods, isLoading: isLoadingShippingMethods } = useGetShippingMethods(
    checkout?.id,
    hasDestinationAddress,
    hasDestinationAddress ? DefaultId.ADDRESSID : undefined
  )

  const contactShippingSchema = useContactShippingSchema()
  const {
    control,
    handleSubmit,
    trigger,
    reset,
    setValue,
    getValues,
    setFocus,
    formState: { errors, isValid, isDirty },
  } = useForm<ContactShippingFormData>({
    mode: 'onChange',
    reValidateMode: 'onBlur',
    defaultValues: {
      workEmail: checkout?.email ?? '',
      address: { countryCode: countries?.[0]?.code },
    },
    resolver: yupResolver(contactShippingSchema),
    shouldFocusError: true,
  })

  const watchedContactFields = useWatch({ control })
  const contactSignature = JSON.stringify(watchedContactFields)
  const addressSignature = JSON.stringify(watchedContactFields?.address)

  useEffect(() => {
    setAddressValidationError('')
  }, [addressSignature])

  useEffect(() => {
    // The contact already on the order (or else `defaultContact`) can arrive after this form has
    // already mounted and rendered with blank defaults - hydrate it in once it shows up.
    // Skip once the shopper has actually started editing, so this can't clobber their input.
    if (!initialContact || isDirty) return
    reset({
      firstName: initialContact.firstName || '',
      lastNameOrSurname: initialContact.lastNameOrSurname || '',
      workEmail: initialContact.email || checkout?.email || '',
      companyOrOrganization: initialContact.companyOrOrganization || '',
      phoneNumbers: { home: toE164PhoneNumber(initialContact.phoneNumbers?.home) },
      address: {
        address1: initialContact.address?.address1 || '',
        address2: initialContact.address?.address2 || '',
        countryCode: initialContact.address?.countryCode || countries?.[0]?.code,
        stateOrProvince: initialContact.address?.stateOrProvince || '',
        cityOrTown: initialContact.address?.cityOrTown || '',
        postalOrZipCode: initialContact.address?.postalOrZipCode || '',
      },
    })
    if (hasOrderShippingAddress && isContactInvalid(initialContact)) {
      setTimeout(() => trigger(), 0)
    }
  }, [initialContact])

  const applySavedAddress = (address: CustomerContact) => {
    setValue('firstName', address.firstName || getValues('firstName') || '', {
      shouldValidate: true,
    })
    setValue(
      'lastNameOrSurname',
      address.lastNameOrSurname || getValues('lastNameOrSurname') || '',
      { shouldValidate: true }
    )
    setValue('workEmail', getValues('workEmail') || address.email || '', {
      shouldValidate: true,
    })
    setValue(
      'phoneNumbers.home',
      toE164PhoneNumber(address.phoneNumbers?.home) || getValues('phoneNumbers.home') || '',
      { shouldValidate: true }
    )
    setValue('companyOrOrganization', address.companyOrOrganization || '', {
      shouldValidate: true,
    })
    setValue('address.address1', address.address?.address1 || '', { shouldValidate: true })
    setValue('address.address2', address.address?.address2 || '', { shouldValidate: true })
    setValue('address.countryCode', address.address?.countryCode || countries?.[0]?.code, {
      shouldValidate: true,
    })
    setValue('address.stateOrProvince', address.address?.stateOrProvince || '', {
      shouldValidate: true,
    })
    setValue('address.cityOrTown', address.address?.cityOrTown || '', { shouldValidate: true })
    setValue('address.postalOrZipCode', address.address?.postalOrZipCode || '', {
      shouldValidate: true,
    })
  }

  useEffect(() => {
    // Saved addresses load asynchronously - once they show up, select the one already on the
    // order, or else select and apply the primary one (the shopper can still pick a different
    // saved address, or "Add New").
    if (!savedShippingAddresses?.length) return
    setSelectedAddressId(getInitialAddressId())
    if (!hasOrderShippingAddress) applySavedAddress(savedShippingAddresses[0])
  }, [savedShippingAddresses?.length])

  const handleSelectSavedAddress = (address: CustomerContact) => {
    applySavedAddress(address)
    if (isContactInvalid(address)) {
      // keep the values, but open the form so the errors are visible
      setSelectedAddressId(NEW_ADDRESS_OPTION)
      setInvalidSavedNotice(true)
    } else {
      setSelectedAddressId(String(address.id))
      setInvalidSavedNotice(false)
    }
  }

  const handleSelectNewAddress = () => {
    setSelectedAddressId(NEW_ADDRESS_OPTION)
    setValue('companyOrOrganization', '')
    setValue('address.address1', '')
    setValue('address.address2', '')
    setValue('address.countryCode', countries?.[0]?.code)
    setValue('address.stateOrProvince', '')
    setValue('address.cityOrTown', '')
    setValue('address.postalOrZipCode', '')
  }

  const buildContact = (formData: ContactShippingFormData): CrContact => ({
    firstName: formData.firstName,
    lastNameOrSurname: formData.lastNameOrSurname,
    email: formData.workEmail,
    companyOrOrganization: formData.companyOrOrganization,
    address: { ...formData.address, addressType: 'Commercial' },
    phoneNumbers: { home: formData.phoneNumbers.home, work: formData.phoneNumbers.home },
  })

  const onValidContact = async (formData: ContactShippingFormData, signature: string) => {
    try {
      setContactSaveError('')
      await updateCheckoutPersonalInfo({ email: formData.workEmail })
      await updateOrderShippingInfo.mutateAsync({
        checkout,
        contact: buildContact(formData),
        email: formData.workEmail,
        shippingMethodCode: lastSavedShippingMethod.code,
        shippingMethodName: lastSavedShippingMethod.name,
      })
      lastSavedContactSignatureRef.current = signature
      setIsNewAddressAdded(true)
    } catch (error) {
      console.error(error)
      setContactSaveError(t('unable-to-save-shipping-address'))
    }
  }

  useEffect(() => {
    if (contactSignature === lastSavedContactSignatureRef.current) return
    contactSaveQueueRef.current = contactSaveQueueRef.current.then(async () => {
      const currentValues = getValues()
      const currentSignature = JSON.stringify(currentValues)
      if (currentSignature === lastSavedContactSignatureRef.current) return
      const isCurrentlyValid = await contactShippingSchema.isValid(currentValues)
      if (!isCurrentlyValid) return
      if (JSON.stringify(getValues()) !== currentSignature) return
      await handleSubmit((formData) => onValidContact(formData, currentSignature))()
    })
  }, [isValid, contactSignature])

  useEffect(() => {
    if (checkoutShippingMethodCode) setShippingMethodError('')
  }, [checkoutShippingMethodCode])

  const handleSaveShippingMethod = (shippingMethodCode: string) => {
    const shippingMethodName =
      shippingMethods.find((method) => method.shippingMethodCode === shippingMethodCode)
        ?.shippingMethodName ?? ''

    shippingMethodSaveQueueRef.current = shippingMethodSaveQueueRef.current.then(async () => {
      try {
        await updateOrderShippingInfo.mutateAsync({
          checkout,
          contact: buildContact(getValues()),
          email: checkout?.email as string,
          shippingMethodCode,
          shippingMethodName,
        })
        setLastSavedShippingMethod({ code: shippingMethodCode, name: shippingMethodName })
        setShippingMethodError('')
        return true
      } catch (error) {
        console.error(error)
        setShippingMethodError(t('unable-to-save-shipping-method'))
        return false
      }
    })
    return shippingMethodSaveQueueRef.current
  }

  // A shipping method is only choosable (and thus only required) when the order actually has
  // ship items - a pickup-only order has nothing to select and shouldn't be blocked on it.
  const needsShippingMethod = shipItems.length > 0
  const hasShippingMethod = !needsShippingMethod || !!checkoutShippingMethodCode
  // `checkoutShippingMethodCode` only updates once the shipping-info save round-trips to the
  // server - while that save is in flight (e.g. right after switching methods), it still holds
  // the previous method's code, which would otherwise let Continue through on a stale value.
  const isSavingShippingInfo = updateOrderShippingInfo.isPending
  const canContinue =
    isValid &&
    !contactSaveError &&
    !addressValidationError &&
    hasShippingMethod &&
    !isSavingShippingInfo

  const handleContinue = async () => {
    if (isValidatingShipping || isSavingShippingInfo) return
    setIsValidatingShipping(true)
    setAddressValidationError('')
    try {
      const signature = JSON.stringify(getValues())
      const fieldsToValidate = [
        'firstName',
        'lastNameOrSurname',
        'workEmail',
        'phoneNumbers.home',
        'companyOrOrganization',
        'address.address1',
        'address.address2',
        'address.cityOrTown',
        'address.stateOrProvince',
        'address.postalOrZipCode',
        'address.countryCode',
      ] as const
      const isFormValid = await trigger(fieldsToValidate as any)

      setShippingMethodError(hasShippingMethod ? '' : t('please-select-shipping-method'))

      if (!isFormValid) {
        if (selectedAddressId !== NEW_ADDRESS_OPTION) {
          setSelectedAddressId(NEW_ADDRESS_OPTION) // reveal the hidden fields
          setInvalidSavedNotice(true)
        }
        for (const name of fieldsToValidate) {
          // eslint-disable-next-line no-await-in-loop
          const fieldIsValid = await trigger(name as any)
          if (!fieldIsValid) {
            setFocus(name as any)
            break
          }
        }
        return
      }

      if (!hasShippingMethod) {
        shippingMethodSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
        return
      }

      await contactSaveQueueRef.current
      if (JSON.stringify(getValues()) !== signature) {
        setAddressValidationError(t('unable-to-save-shipping-address'))
        return
      }
      const currentContact = getValues()
      if (lastSavedContactSignatureRef.current !== signature) {
        await onValidContact(currentContact, signature)
        if (lastSavedContactSignatureRef.current !== signature) return
      }
      if (
        !publicRuntimeConfig.allowInvalidAddresses &&
        currentContact.address.countryCode === CountryCode.US
      ) {
        const candidates: Maybe<CuAddress>[] | undefined | null =
          await validateCustomerAddress.mutateAsync({
            addressValidationRequestInput: { address: currentContact.address },
          })
        if (
          !candidates?.some(
            (candidate) => candidate && matchesValidatedAddress(currentContact.address, candidate)
          )
        ) {
          setAddressValidationError(t('unable-to-save-shipping-address'))
          if (selectedAddressId !== NEW_ADDRESS_OPTION) {
            setSelectedAddressId(NEW_ADDRESS_OPTION)
          }
          return
        }
      }

      if (JSON.stringify(getValues()) !== signature) {
        setAddressValidationError(t('unable-to-save-shipping-address'))
        return
      }
      onContinue()
    } catch (error) {
      console.error(error)
      setAddressValidationError(t('unable-to-save-shipping-address'))
    } finally {
      setIsValidatingShipping(false)
    }
  }

  return (
    <Stack gap={4}>
      <Stack gap={0.5}>
        <Typography sx={{ fontWeight: 700, fontSize: '28px', color: checkoutColors.heading }}>
          {t('contact-and-shipping')}
        </Typography>
        <Typography sx={{ fontSize: '15px', color: checkoutColors.body }}>
          {t('contact-and-shipping-description')}
        </Typography>
      </Stack>

      <Stack gap={2}>
        <Typography sx={{ fontWeight: 600, fontSize: '18px', color: checkoutColors.subtitle }}>
          {t('contact-information')}
        </Typography>
        <Grid container spacing={2}>
          <Grid item xs={12} sm={6}>
            <Controller
              name="firstName"
              control={control}
              render={({ field }) => (
                <KiboTextBox
                  {...field}
                  value={field.value || ''}
                  label={t('first-name')}
                  error={!!errors?.firstName}
                  helperText={errors?.firstName?.message}
                  onChange={(_name: string, value: string) => field.onChange(value)}
                  onBlur={field.onBlur}
                  required
                  autoComplete="new-first-name"
                  inputProps={{ maxLength: nameMaxLength }}
                />
              )}
            />
          </Grid>
          <Grid item xs={12} sm={6}>
            <Controller
              name="lastNameOrSurname"
              control={control}
              render={({ field }) => (
                <KiboTextBox
                  {...field}
                  value={field.value || ''}
                  label={t('last-name-or-sur-name')}
                  error={!!errors?.lastNameOrSurname}
                  helperText={errors?.lastNameOrSurname?.message}
                  onChange={(_name: string, value: string) => field.onChange(value)}
                  onBlur={field.onBlur}
                  required
                  autoComplete="new-last-name"
                  inputProps={{ maxLength: nameMaxLength }}
                />
              )}
            />
          </Grid>
          <Grid item xs={12}>
            <Controller
              name="workEmail"
              control={control}
              render={({ field }) => (
                <KiboTextBox
                  {...field}
                  value={field.value || ''}
                  label={t('work-email')}
                  error={!!errors?.workEmail}
                  helperText={errors?.workEmail?.message}
                  onChange={(_name: string, value: string) => field.onChange(value)}
                  onBlur={field.onBlur}
                  required
                  autoComplete="new-work-email"
                />
              )}
            />
          </Grid>
          <Grid item xs={12}>
            <Controller
              name="phoneNumbers.home"
              control={control}
              render={({ field }) => (
                <KiboPhoneInput
                  {...field}
                  value={field.value || ''}
                  label={t('phone-number-home')}
                  error={!!errors?.phoneNumbers?.home}
                  helperText={errors?.phoneNumbers?.home?.message}
                  onChange={(_name: string, value: string) => field.onChange(value)}
                  onBlur={field.onBlur}
                  required
                />
              )}
            />
          </Grid>
        </Grid>
      </Stack>

      <Stack gap={2}>
        <Typography sx={{ fontWeight: 600, fontSize: '18px', color: checkoutColors.subtitle }}>
          {savedShippingAddresses?.length ? t('shipping-address') : t('shipping-information')}
        </Typography>

        {savedShippingAddresses?.length > 0 && (
          <Stack gap={1.5}>
            {savedShippingAddresses.map((address) => (
              <ChoiceCard
                key={address.id}
                icon={<LocationOnOutlinedIcon />}
                selected={selectedAddressId === String(address.id)}
                onClick={() => handleSelectSavedAddress(address)}
                primary={isPrimaryShippingAddress(address)}
                title={[address.companyOrOrganization, address.address?.address1]
                  .filter(Boolean)
                  .join(' - ')}
                subtitle={[
                  [
                    address.address?.cityOrTown,
                    address.address?.stateOrProvince,
                    address.address?.countryCode,
                  ]
                    .filter(Boolean)
                    .join(', '),
                  address.address?.postalOrZipCode,
                ]
                  .filter(Boolean)
                  .join(' ')}
              />
            ))}
            <ChoiceCard
              selected={selectedAddressId === NEW_ADDRESS_OPTION}
              onClick={handleSelectNewAddress}
              addNew
            />
          </Stack>
        )}

        {contactSaveError && (
          <Typography sx={{ fontSize: '13px', color: 'error.main' }}>{contactSaveError}</Typography>
        )}
        {addressValidationError && (
          <Typography sx={{ fontSize: '13px', color: 'error.main' }}>
            {addressValidationError}
          </Typography>
        )}

        {selectedAddressId === NEW_ADDRESS_OPTION && (
          <Grid container spacing={2}>
            <Grid item xs={12}>
              <Controller
                name="companyOrOrganization"
                control={control}
                render={({ field }) => (
                  <KiboTextBox
                    {...field}
                    value={field.value || ''}
                    label={t('company-or-organization')}
                    error={!!errors?.companyOrOrganization}
                    helperText={errors?.companyOrOrganization?.message}
                    onChange={(_name: string, value: string) => field.onChange(value)}
                    onBlur={field.onBlur}
                    required
                    autoComplete="new-company"
                  />
                )}
              />
            </Grid>
            <Grid item xs={12}>
              <Controller
                name="address.address1"
                control={control}
                render={({ field }) => (
                  <KiboTextBox
                    {...field}
                    value={field.value || ''}
                    label={t('street-address-1')}
                    error={!!errors?.address?.address1}
                    helperText={errors?.address?.address1?.message}
                    onChange={(_name: string, value: string) => field.onChange(value)}
                    onBlur={field.onBlur}
                    required
                    autoComplete="new-address1"
                  />
                )}
              />
            </Grid>
            <Grid item xs={12}>
              <Controller
                name="address.address2"
                control={control}
                render={({ field }) => (
                  <KiboTextBox
                    {...field}
                    value={field.value || ''}
                    label={t('street-address-2')}
                    error={!!errors?.address?.address2}
                    helperText={errors?.address?.address2?.message}
                    onChange={(_name: string, value: string) => field.onChange(value)}
                    onBlur={field.onBlur}
                    autoComplete="new-address2"
                  />
                )}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <Controller
                name="address.countryCode"
                control={control}
                render={({ field }) => (
                  <KiboSelect
                    name="country-code"
                    label={t('country-code')}
                    value={field.value}
                    error={!!errors?.address?.countryCode}
                    helperText={errors?.address?.countryCode?.message}
                    onChange={(_name: string, value: string) => field.onChange(value)}
                    onBlur={field.onBlur}
                    required
                  >
                    {countries?.map((country: Country) => (
                      <MenuItem key={country.code} value={country.code}>
                        {country.name}
                      </MenuItem>
                    ))}
                  </KiboSelect>
                )}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <Controller
                name="address.stateOrProvince"
                control={control}
                render={({ field }) => (
                  <KiboStateSelect
                    name="state-or-province"
                    label={t('state-or-province')}
                    value={field.value}
                    options={provinces}
                    error={!!errors?.address?.stateOrProvince}
                    helperText={errors?.address?.stateOrProvince?.message}
                    onChange={(_name: string, value: string) => field.onChange(value)}
                    onBlur={field.onBlur}
                    required
                  />
                )}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <Controller
                name="address.cityOrTown"
                control={control}
                render={({ field }) => (
                  <KiboTextBox
                    {...field}
                    value={field.value || ''}
                    label={t('city-or-town')}
                    error={!!errors?.address?.cityOrTown}
                    helperText={errors?.address?.cityOrTown?.message}
                    onChange={(_name: string, value: string) => field.onChange(value)}
                    onBlur={field.onBlur}
                    required
                    autoComplete="new-city"
                  />
                )}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <Controller
                name="address.postalOrZipCode"
                control={control}
                render={({ field }) => (
                  <KiboTextBox
                    {...field}
                    value={field.value || ''}
                    label={t('postal-or-zip-code')}
                    error={!!errors?.address?.postalOrZipCode}
                    helperText={errors?.address?.postalOrZipCode?.message}
                    onChange={(_name: string, value: string) => {
                      field.onChange(value.replace(/[^A-Za-z0-9-]/g, ''))
                    }}
                    onBlur={field.onBlur}
                    required
                    autoComplete="new-postal-code"
                    inputProps={{ minLength: 5, maxLength: 10 }}
                  />
                )}
              />
            </Grid>
          </Grid>
        )}
      </Stack>

      {shipItems.length > 0 && hasDestinationAddress && (
        <Stack gap={1.5} ref={shippingMethodSectionRef}>
          <Typography sx={{ fontWeight: 600, fontSize: '18px', color: checkoutColors.subtitle }}>
            {t('shipping-method')}
          </Typography>
          {isLoadingShippingMethods ? (
            <KiboSkeleton variant="rounded" height={64} count={2} gap={1.5} />
          ) : shippingMethods?.length > 0 ? (
            <ShippingMethod
              checkout={checkout}
              shipItems={shipItems}
              pickupItems={pickupItems}
              orderShipmentMethods={[...shippingMethods]}
              selectedShippingMethodCode={checkoutShippingMethodCode}
              onShippingMethodChange={handleSaveShippingMethod}
              showTitle={false}
            />
          ) : (
            <Typography sx={{ fontSize: '14px', color: 'error.main' }}>
              {t('no-shipping-methods-available')}
            </Typography>
          )}
          {shippingMethodError && (
            <Typography sx={{ fontSize: '13px', color: 'error.main' }}>
              {shippingMethodError}
            </Typography>
          )}
        </Stack>
      )}

      {!isValid && isDirty && (
        <Typography sx={{ fontSize: '13px', color: 'error.main' }}>
          {t('address-changes-not-saved')}
        </Typography>
      )}

      <Box>
        <LoadingButton
          variant="contained"
          color="primary"
          loading={isValidatingShipping || isSavingShippingInfo}
          onClick={handleContinue}
          aria-disabled={!canContinue}
          sx={{
            borderRadius: '0px 26px',
            padding: '12px 30px',
            boxShadow: 'none',
            fontFamily: 'Poppins',
            fontWeight: 600,
            fontSize: '16px',
            lineHeight: '100%',
            letterSpacing: 'normal',
            textTransform: 'capitalize',
            cursor: 'pointer',
            opacity: canContinue ? 1 : 0.5,
            '&.Mui-disabled': { cursor: 'not-allowed' },
          }}
        >
          {continueLabel ?? t('continue-to-payment')}
        </LoadingButton>
      </Box>
    </Stack>
  )
}

export default ContactShippingForm
