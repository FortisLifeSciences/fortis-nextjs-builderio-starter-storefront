/* eslint-disable  @typescript-eslint/no-explicit-any */
/* eslint-disable  jsx-a11y/no-autofocus */
import React, { useState, useEffect } from 'react'

import { yupResolver } from '@hookform/resolvers/yup'
import { Box, Grid, FormControlLabel, Checkbox, Typography } from '@mui/material'
import MenuItem from '@mui/material/MenuItem'
import getConfig from 'next/config'
import { useTranslation } from 'next-i18next'
import { useForm, Controller } from 'react-hook-form'
import { isValidPhoneNumber } from 'react-phone-number-input'
import * as yup from 'yup'

import { KiboPhoneInput, KiboSelect, KiboStateSelect, KiboTextBox } from '@/components/common'
import { CountryCode } from '@/lib/constants'
import {
  cityNamePattern,
  organizationNamePattern,
  personNamePattern,
  streetAddressPattern,
  nameMaxLength,
} from '@/lib/helpers/validations/validations'
import type { Address, ContactForm } from '@/lib/types'

interface AddressFormProps {
  contact?: ContactForm
  countries?: string[]
  isUserLoggedIn: boolean
  saveAddressLabel?: string
  isAddressFormInDialog?: boolean
  setAutoFocus?: boolean
  validateForm: boolean
  showDefaultPaymentMethodCheckbox?: boolean
  internationalPhoneInput?: boolean
  onSaveAddress: (data: Address) => void
  onFormStatusChange?: (status: boolean) => void
  onDefaultPaymentChange?: (value: boolean) => void
}

interface Country {
  name: string
  code: string
}

export const useFormSchema = (internationalPhoneInput = false) => {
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
        if (hasNumbers) {
          return this.createError({ message: t('remove-numbers') })
        }
        if (hasSpecialChars) {
          return this.createError({ message: t('enter-valid-characters') })
        }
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
    companyOrOrganization: requiredText(organizationNamePattern),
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
      cityOrTown: requiredText(cityNamePattern),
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
    phoneNumbers: yup.object().shape({
      home: internationalPhoneInput
        ? yup
            .string()
            .required(t('this-field-is-required'))
            .test('is-valid-phone-number', t('enter-valid-phone-number'), (value) =>
              value ? isValidPhoneNumber(value) : false
            )
        : yup
            .string()
            .required(t('this-field-is-required'))
            .matches(/^[0-9\s\-()+]{10,}$/, t('enter-valid-phone-number')),
    }),
  })
}

// Component
const AddressForm = (props: AddressFormProps) => {
  const { publicRuntimeConfig } = getConfig()

  const {
    contact,
    countries = publicRuntimeConfig.countries,
    isUserLoggedIn = false,
    saveAddressLabel,
    isAddressFormInDialog = false,
    setAutoFocus = false,
    validateForm = false,
    showDefaultPaymentMethodCheckbox = false,
    internationalPhoneInput = false,
    onSaveAddress,
    onFormStatusChange,
    onDefaultPaymentChange,
  } = props

  const provinces = publicRuntimeConfig.provinces

  const addressSchema = useFormSchema(internationalPhoneInput)
  // Define Variables and States
  const {
    control,
    formState: { errors, isValid },
    reset,
    handleSubmit,
  } = useForm({
    mode: 'onTouched',
    reValidateMode: 'onBlur',
    defaultValues: contact ? contact : undefined,
    resolver: yupResolver(addressSchema),
    shouldFocusError: true,
  })

  const [_, setSaveAddress] = useState<boolean>(false)

  const { t } = useTranslation('common')

  const generateSelectOptions = () => {
    return countries?.map((country: Country) => {
      return (
        <MenuItem key={country?.name} value={country?.code}>
          {country?.name}
        </MenuItem>
      )
    })
  }

  const onValid = async (formData: ContactForm) =>
    onSaveAddress({ contact: formData, isDataUpdated: true })

  useEffect(() => {
    if (onFormStatusChange) onFormStatusChange(isValid)
    if (validateForm) handleSubmit(onValid)()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isValid, validateForm])

  useEffect(() => {
    reset(contact)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contact])

  return (
    <Box
      component="form"
      sx={{
        my: 1,
        mx: 0,
        maxWidth: '872px',
      }}
      noValidate
      autoComplete="off"
      data-testid="address-form"
    >
      <Grid container rowSpacing={0} columnGap={2.5}>
        <Grid item xs={12} md={isAddressFormInDialog ? 12 : 5.85}>
          <Controller
            name="firstName"
            control={control}
            defaultValue={contact?.firstName}
            render={({ field }) => (
              <KiboTextBox
                {...field}
                value={field.value || ''}
                label={t('first-name')}
                ref={null}
                error={!!errors?.firstName}
                helperText={errors?.firstName?.message}
                onChange={(_name: string, value: string) => field.onChange(value)}
                onBlur={field.onBlur}
                autoFocus={setAutoFocus}
                required={true}
                inputProps={{ maxLength: nameMaxLength }}
              />
            )}
          />
        </Grid>

        <Grid item xs={12} md={isAddressFormInDialog ? 12 : 5.85}>
          <Controller
            name="lastNameOrSurname"
            control={control}
            defaultValue={contact?.lastNameOrSurname}
            render={({ field }) => (
              <KiboTextBox
                {...field}
                value={field.value || ''}
                label={t('last-name-or-sur-name')}
                ref={null}
                error={!!errors?.lastNameOrSurname}
                helperText={errors?.lastNameOrSurname?.message}
                onChange={(_name: string, value: string) => field.onChange(value)}
                onBlur={field.onBlur}
                required={true}
                inputProps={{ maxLength: nameMaxLength }}
              />
            )}
          />
        </Grid>

        <Grid item xs={12}>
          <Controller
            name="companyOrOrganization"
            control={control}
            defaultValue={contact?.companyOrOrganization}
            render={({ field }) => (
              <KiboTextBox
                {...field}
                value={field.value || ''}
                label={t('company-or-organization')}
                ref={null}
                error={!!errors?.companyOrOrganization}
                helperText={errors?.companyOrOrganization?.message}
                onChange={(_name: string, value: string) => field.onChange(value)}
                onBlur={field.onBlur}
                required={true}
              />
            )}
          />
        </Grid>

        <Grid item xs={12} md={isAddressFormInDialog ? 12 : 5.85}>
          <Controller
            name="phoneNumbers.home"
            control={control}
            defaultValue={contact?.phoneNumbers?.home}
            render={({ field }) =>
              internationalPhoneInput ? (
                <KiboPhoneInput
                  {...field}
                  value={field.value || ''}
                  label={t('phone-number-home')}
                  ref={null}
                  error={!!errors?.phoneNumbers?.home}
                  helperText={errors?.phoneNumbers?.home?.message}
                  onChange={(_name: string, value: string) => field.onChange(value)}
                  onBlur={field.onBlur}
                  required={true}
                />
              ) : (
                <KiboTextBox
                  {...field}
                  value={field.value || ''}
                  label={t('phone-number-home')}
                  ref={null}
                  error={!!errors?.phoneNumbers?.home}
                  helperText={errors?.phoneNumbers?.home?.message}
                  onChange={(_name: string, value: string) => {
                    const filteredValue = value.replace(/[^0-9]/g, '')
                    field.onChange(filteredValue)
                  }}
                  onBlur={field.onBlur}
                  required={true}
                  inputProps={{
                    maxLength: 10,
                  }}
                />
              )
            }
          />
        </Grid>

        <Grid item xs={12} md={isAddressFormInDialog ? 12 : 5.85}>
          <Controller
            name="address.countryCode"
            control={control}
            defaultValue={contact?.address?.countryCode || countries[0]?.code}
            render={({ field }) => (
              <Box>
                <KiboSelect
                  name="country-code"
                  label={t('country-code')}
                  value={field.value}
                  error={!!errors?.address?.countryCode}
                  helperText={errors?.address?.countryCode?.message}
                  onChange={(_name: string, value: string) => field.onChange(value)}
                  onBlur={field.onBlur}
                  required={true}
                >
                  {generateSelectOptions()}
                </KiboSelect>
              </Box>
            )}
          />
        </Grid>

        <Grid item xs={12}>
          <Controller
            name="address.address1"
            control={control}
            defaultValue={contact?.address?.address1}
            render={({ field }) => (
              <KiboTextBox
                {...field}
                value={field.value || ''}
                label={t('address1')}
                ref={null}
                error={!!errors?.address?.address1}
                helperText={errors?.address?.address1?.message}
                onChange={(_name: string, value: string) => field.onChange(value)}
                onBlur={field.onBlur}
                required={true}
              />
            )}
          />
        </Grid>

        <Grid item xs={12}>
          <Controller
            name="address.address2"
            control={control}
            defaultValue={contact?.address?.address2}
            render={({ field }) => (
              <KiboTextBox
                {...field}
                value={field.value || ''}
                label={t('address2')}
                ref={null}
                error={!!errors?.address?.address2}
                helperText={errors?.address?.address2?.message}
                onChange={(_name: string, value: string) => field.onChange(value)}
                onBlur={field.onBlur}
              />
            )}
          />
        </Grid>

        <Grid item xs={12}>
          <Controller
            name="address.cityOrTown"
            control={control}
            defaultValue={contact?.address?.cityOrTown}
            render={({ field }) => (
              <KiboTextBox
                {...field}
                value={field.value || ''}
                label={t('city-or-town')}
                ref={null}
                error={!!errors?.address?.cityOrTown}
                helperText={errors?.address?.cityOrTown?.message}
                onChange={(_name: string, value: string) => field.onChange(value)}
                onBlur={field.onBlur}
                required={true}
              />
            )}
          />
        </Grid>

        <Grid item xs={12} md={isAddressFormInDialog ? 8 : 5.85}>
          <Controller
            name="address.stateOrProvince"
            control={control}
            defaultValue={contact?.address?.stateOrProvince}
            render={({ field }) => (
              <Box>
                <KiboStateSelect
                  name="state-or-province"
                  label={t('state-or-province')}
                  value={field.value}
                  options={provinces}
                  error={!!errors?.address?.stateOrProvince}
                  helperText={errors?.address?.stateOrProvince?.message}
                  onChange={(_name: string, value: string) => field.onChange(value)}
                  onBlur={field.onBlur}
                  required={true}
                />
              </Box>
            )}
          />
        </Grid>

        <Grid item xs={12} md={isAddressFormInDialog ? 3 : 5.85}>
          <Controller
            name="address.postalOrZipCode"
            control={control}
            defaultValue={contact?.address?.postalOrZipCode}
            render={({ field }) => (
              <KiboTextBox
                {...field}
                value={field.value || ''}
                label={t('postal-or-zip-code')}
                ref={null}
                error={!!errors?.address?.postalOrZipCode}
                helperText={errors?.address?.postalOrZipCode?.message}
                onChange={(_name: string, value: string) => {
                  const filteredValue = value.replace(/[^A-Za-z0-9-]/g, '')
                  field.onChange(filteredValue)
                }}
                onBlur={field.onBlur}
                required={true}
                inputProps={{
                  minLength: 5,
                  maxLength: 10,
                }}
              />
            )}
          />
        </Grid>

        {isUserLoggedIn && saveAddressLabel && (
          <Grid item md={12}>
            <FormControlLabel
              control={<Checkbox onChange={() => setSaveAddress((prevState) => !prevState)} />}
              label={<Typography variant="body2">{saveAddressLabel}</Typography>}
            />
          </Grid>
        )}

        {showDefaultPaymentMethodCheckbox && (
          <Grid item md={12}>
            <FormControlLabel
              control={
                <Checkbox
                  onChange={(_, checked) =>
                    onDefaultPaymentChange && onDefaultPaymentChange(checked)
                  }
                />
              }
              label={t('make-this-my-default-payment')}
            />
          </Grid>
        )}
      </Grid>
    </Box>
  )
}

export default AddressForm
