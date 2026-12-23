/* eslint-disable react-hooks/exhaustive-deps */
import React, { useMemo, useRef, useState } from 'react'

import CreditCardIcon from '@mui/icons-material/CreditCard'
import RequestQuoteOutlinedIcon from '@mui/icons-material/RequestQuoteOutlined'
import { LoadingButton } from '@mui/lab'
import {
  Box,
  Checkbox,
  Divider,
  FormControlLabel,
  Link as MuiLink,
  Stack,
  Typography,
} from '@mui/material'
import getConfig from 'next/config'
import { useRouter } from 'next/router'
import { useTranslation } from 'next-i18next'

import {
  CardDetailsForm,
  ContactShippingForm,
  ContactShippingSummary,
  PaymentOptionCard,
  scrollToFirstFieldError,
} from '@/components/checkout'
import {
  checkoutColors,
  checkoutCheckboxLabelSx,
  checkoutPrimaryButtonSx,
} from '@/components/checkout/checkoutStyles'
import { AddressForm, KiboTextBox } from '@/components/common'
import RecaptchaNotice from '@/components/common/RecaptchaNotice'
import { ExistingUserDialog, LoginDialog } from '@/components/layout'
import { useModalContext } from '@/context'
import {
  useB2BAccountRequest,
  useInitiateOrder,
  useUpdateOrder,
  useValidateCustomerAddress,
} from '@/hooks'
import { CountryCode, CurrencyCode, PaymentType, PaymentWorkflow } from '@/lib/constants'
import { orderGetters } from '@/lib/getters'
import { makeGraphQLClient } from '@/lib/gql/client'
import { getCartQuery } from '@/lib/gql/queries'
import { buildCardPaymentActionForCheckoutParams, tokenizeCreditCardPayment } from '@/lib/helpers'
import { matchesValidatedAddress } from '@/lib/helpers/matchesValidatedAddress'
import {
  CARDHOLDER_NAME_MAX_LENGTH,
  isCardholderNameValid,
} from '@/lib/helpers/validations/validations'
import type { CardForm, CardTypeForCheckout, TokenizedCard } from '@/lib/types'

import type { AccountAtCheckoutResult } from '@/hooks'
import type { CrContact, CrOrder, CuAddress, Maybe, PaymentActionInput } from '@/lib/gql/types'

interface GuestCheckoutStepProps {
  checkout: CrOrder
  updateCheckoutPersonalInfo: (params: { email: Maybe<string> | undefined }) => Promise<void>
  onVoidPayment: (id: string, paymentId: string, paymentAction: PaymentActionInput) => Promise<void>
  onAddPayment: (id: string, paymentAction: PaymentActionInput) => Promise<CrOrder | void>
  onCreateOrder: (checkout: CrOrder) => Promise<void>
}

const specialInstructionMaxLength = 500

const GuestCheckoutStep = (props: GuestCheckoutStepProps) => {
  const { checkout, updateCheckoutPersonalInfo, onVoidPayment, onAddPayment, onCreateOrder } = props
  const { t } = useTranslation('common')
  const { publicRuntimeConfig } = getConfig()
  const pciHost = publicRuntimeConfig?.pciHost
  const apiHost = publicRuntimeConfig?.apiHost as string
  const allowInvalidAddresses = publicRuntimeConfig?.allowInvalidAddresses
  const { showModal, closeModal } = useModalContext()
  const { updateOrder } = useUpdateOrder()
  const { validateCustomerAddress } = useValidateCustomerAddress()
  const { createAccountAtCheckout, hasExistingAccountAtCheckout } = useB2BAccountRequest()
  const { initiateOrder } = useInitiateOrder()
  const router = useRouter()
  const accountResultRef = useRef<AccountAtCheckoutResult>()
  // Payment is the last step of guest checkout (no separate Review step) - it places
  // the order itself, so its state lives here rather than behind the shared step context.
  const [phase, setPhase] = useState<'shipping' | 'payment'>('shipping')
  const [cardFormData, setCardFormData] = useState<CardForm>({})
  const [isCardFormValid, setIsCardFormValid] = useState(false)
  const [cardholderName, setCardholderName] = useState('')
  const [isCardholderNameTouched, setIsCardholderNameTouched] = useState(false)
  const [billingSameAsShipping, setBillingSameAsShipping] = useState(true)
  const [billingContactForm, setBillingContactForm] = useState<CrContact | undefined>()
  const [isBillingFormValid, setIsBillingFormValid] = useState(false)
  const [quoteReferenceValue, setQuoteReferenceValue] = useState('')
  const [instructionsValue, setInstructionsValue] = useState('')
  const [agreeWithTerms, setAgreeWithTerms] = useState(false)
  const [isPlacingOrder, setIsPlacingOrder] = useState(false)
  const [placeOrderError, setPlaceOrderError] = useState('')
  const [showPlaceOrderIssues, setShowPlaceOrderIssues] = useState(false)
  const stepRef = React.useRef<HTMLDivElement>(null)
  const [cardValidationRequest, setCardValidationRequest] = useState(0)
  const [wantsAccount, setWantsAccount] = useState(false)
  const [existingAccountError, setExistingAccountError] = useState('')

  const isCardholderNameMissing = !cardholderName.trim()
  const isCardholderNameInvalid = !isCardholderNameMissing && !isCardholderNameValid(cardholderName)
  const placeOrderIssues = [
    !agreeWithTerms && t('please-agree-to-terms'),
    (isCardholderNameMissing || isCardholderNameInvalid || !isCardFormValid) &&
      t('please-complete-card-details'),
    !billingSameAsShipping && !isBillingFormValid && t('please-complete-billing-information'),
  ].filter(Boolean) as string[]

  // Purchase Order is a login-required option - opening the login dialog from here (rather
  // than a plain link) lets the shopper come straight back into checkout once they're signed
  // in. `checkoutPaymentIntent` tells the post-login PO checkout to default to the PO tab.
  const getSignedInCartId = async (attemptsLeft = 3): Promise<string | undefined> => {
    try {
      const response = await makeGraphQLClient().request({ document: getCartQuery, variables: {} })
      return response?.currentCart?.id
    } catch (error) {
      if (attemptsLeft <= 1) throw error
      await new Promise((resolve) => setTimeout(resolve, 1000))
      return getSignedInCartId(attemptsLeft - 1)
    }
  }

  const moveToCheckoutForSignedInUser = async () => {
    try {
      const cartId = await getSignedInCartId()
      if (!cartId) return
      const userCheckout = await initiateOrder.mutateAsync({ cartId })
      if (userCheckout?.id && userCheckout.id !== checkout.id) {
        router.replace(`/checkout/${userCheckout.id}`)
      }
    } catch (error) {
      console.error(error)
    }
  }

  const continueCheckoutAfterLogin = (paymentIntent?: PaymentType) => async () => {
    if (paymentIntent) sessionStorage.setItem('checkoutPaymentIntent', paymentIntent)
    closeModal()
    await moveToCheckoutForSignedInUser()
  }

  const openLoginModal = (paymentIntent?: PaymentType) =>
    showModal({
      Component: LoginDialog,
      props: { onLoginSuccess: continueCheckoutAfterLogin(paymentIntent) },
    })

  const openExistingAccountModal = () =>
    showModal({
      Component: ExistingUserDialog,
      props: { onLoginSuccess: continueCheckoutAfterLogin() },
    })

  const continueToPayment = async () => {
    setExistingAccountError('')
    if (await hasExistingAccountAtCheckout(checkout.id as string)) {
      setExistingAccountError(t('account-already-exists-for-email'))
      openExistingAccountModal()
      return
    }
    setPhase('payment')
  }

  const isShippingLocked = phase !== 'shipping'

  // Read-only mirror of handlePlaceOrder's gate checks, so the button can show it's not ready
  // before the shopper clicks - clicking still runs the real checks and surfaces the specific
  // reason via placeOrderError, so an incomplete click is never silent.
  const canPlaceOrder = useMemo(() => {
    if (!agreeWithTerms) return false
    if (isCardholderNameMissing || isCardholderNameInvalid || !isCardFormValid) return false
    if (!billingSameAsShipping && !isBillingFormValid) return false
    return true
  }, [
    agreeWithTerms,
    isCardholderNameMissing,
    isCardholderNameInvalid,
    isCardFormValid,
    billingSameAsShipping,
    isBillingFormValid,
  ])

  const handlePlaceOrder = async () => {
    if (isPlacingOrder) return

    // The button used to be `disabled` until every condition was met, which silently ate the
    // click and never told the shopper why - surface every missing piece at once instead.
    if (placeOrderIssues.length) {
      setShowPlaceOrderIssues(true)
      setCardValidationRequest((count) => count + 1)
      scrollToFirstFieldError(stepRef.current)
      setPlaceOrderError('')
      return
    }

    setIsPlacingOrder(true)
    setPlaceOrderError('')
    try {
      const billingAddress = !billingSameAsShipping
        ? (billingContactForm?.address as CuAddress | undefined)
        : undefined
      if (!allowInvalidAddresses && billingAddress?.countryCode === CountryCode.US) {
        let candidates: Maybe<CuAddress>[] | undefined | null
        try {
          candidates = await validateCustomerAddress.mutateAsync({
            addressValidationRequestInput: { address: billingAddress },
          })
        } catch (error) {
          console.error('Error: validate billing address', error)
          setPlaceOrderError(t('unable-to-validate-billing-address'))
          return
        }

        if (
          !candidates?.some(
            (candidate: Maybe<CuAddress>) =>
              candidate && matchesValidatedAddress(billingAddress, candidate)
          )
        ) {
          setPlaceOrderError(t('unable-to-validate-billing-address'))
          return
        }
      }

      let activeCheckout = checkout
      let accountStatus: AccountAtCheckoutResult['status'] | undefined
      if (wantsAccount) {
        const accountResult =
          accountResultRef.current ?? (await createAccountAtCheckout(checkout.id as string))
        if (accountResult.status === 'failed') {
          throw new Error('Account creation at checkout failed')
        }
        if (accountResult.status === 'exists') {
          setPlaceOrderError(t('account-already-exists-for-email'))
          openExistingAccountModal()
          return
        }
        accountResultRef.current = accountResult
        accountStatus = accountResult.status
        if (accountResult.checkout) {
          activeCheckout = accountResult.checkout
          if (accountResult.status === 'guest' && activeCheckout.id !== checkout.id) {
            router.replace(
              {
                pathname: router.pathname,
                query: { ...router.query, checkoutId: activeCheckout.id },
              },
              undefined,
              { shallow: true }
            )
          }
        }
      }

      const billingContact = billingSameAsShipping
        ? orderGetters.getShippingContact(checkout)
        : (billingContactForm as CrContact)

      const tokenizedCardResponse: TokenizedCard | undefined = await tokenizeCreditCardPayment(
        { ...cardFormData, cardholderName },
        pciHost,
        apiHost
      )
      if (!tokenizedCardResponse) {
        throw new Error('Card tokenization failed')
      }

      const cardDetails: CardTypeForCheckout = {
        cardType: cardFormData.cardType as string,
        expireMonth: cardFormData.expireMonth as number,
        expireYear: cardFormData.expireYear as number,
        isCardInfoSaved: false,
        paymentType: PaymentType.CREDITCARD,
        paymentWorkflow: PaymentWorkflow.MOZU,
      }
      const tokenizedData: TokenizedCard = {
        id: tokenizedCardResponse.id,
        numberPart: tokenizedCardResponse.numberPart,
      }

      const paymentAction = buildCardPaymentActionForCheckoutParams(
        CurrencyCode.US,
        activeCheckout,
        cardDetails,
        tokenizedData,
        billingContact,
        billingSameAsShipping
      )
      await onAddPayment(activeCheckout.id as string, paymentAction)

      const comments = [
        quoteReferenceValue ? `${t('quote-reference-number')}: ${quoteReferenceValue}` : '',
        instructionsValue,
      ]
        .filter(Boolean)
        .join('\n')
      if (comments) {
        activeCheckout.shopperNotes = activeCheckout.shopperNotes || {}
        activeCheckout.shopperNotes.comments = comments
        await updateOrder.mutateAsync(activeCheckout)
      }

      if (accountStatus) {
        const shippingContact = orderGetters.getShippingContact(checkout)
        localStorage.setItem(
          'accountCreationResult',
          JSON.stringify({
            status: accountStatus === 'guest' ? 'failed' : accountStatus,
            firstName: shippingContact?.firstName || '',
            lastName: shippingContact?.lastNameOrSurname || '',
            company: shippingContact?.companyOrOrganization || '',
            email: checkout?.email || '',
          })
        )
      } else {
        localStorage.removeItem('accountCreationResult')
      }

      await onCreateOrder(activeCheckout)
    } catch (error) {
      console.error(error)
      setPlaceOrderError(t('something-went-wrong'))
    } finally {
      setIsPlacingOrder(false)
    }
  }

  return (
    <Stack ref={stepRef} gap={5} data-testid="guest-checkout-step">
      <Stack gap={1.5}>
        <Typography sx={{ fontWeight: 600, fontSize: '18px', color: checkoutColors.subtitle }}>
          {t('options')}
        </Typography>
        <Stack direction={{ xs: 'column', sm: 'row' }} gap={2}>
          <PaymentOptionCard
            icon={<CreditCardIcon />}
            title={t('credit-card')}
            description={t('credit-card-option-description')}
            selected
          />
          <PaymentOptionCard
            icon={<RequestQuoteOutlinedIcon />}
            title={t('purchase-order')}
            description={t('purchase-order-option-description')}
            disabled
            onClick={() => openLoginModal(PaymentType.PURCHASEORDER)}
          />
        </Stack>
      </Stack>

      {isShippingLocked ? (
        <ContactShippingSummary checkout={checkout} onEdit={() => setPhase('shipping')} />
      ) : (
        <>
          <ContactShippingForm
            checkout={checkout}
            updateCheckoutPersonalInfo={updateCheckoutPersonalInfo}
            onContinue={continueToPayment}
          />
          {existingAccountError && (
            <Typography sx={{ color: 'error.main', fontSize: '14px' }}>
              {existingAccountError}
            </Typography>
          )}
        </>
      )}

      <Stack gap={2} sx={phase !== 'payment' ? { opacity: 0.5, pointerEvents: 'none' } : undefined}>
        <Divider />
        <Typography sx={{ fontWeight: 700, fontSize: '28px', color: checkoutColors.heading }}>
          {t('payment-information')}
        </Typography>
        <Divider />
        {phase === 'payment' && (
          <Stack gap={4}>
            <Typography sx={{ fontSize: '15px', color: checkoutColors.body }}>
              {t('enter-your-card-information-to-complete-your-order')}
            </Typography>

            <Stack gap={2}>
              <Typography
                sx={{ fontWeight: 600, fontSize: '18px', color: checkoutColors.subtitle }}
              >
                {t('card-details')}
              </Typography>
              <KiboTextBox
                value={cardholderName}
                label={t('cardholder-name')}
                required
                error={
                  (showPlaceOrderIssues || isCardholderNameTouched) &&
                  (isCardholderNameMissing || isCardholderNameInvalid)
                }
                helperText={
                  (showPlaceOrderIssues || isCardholderNameTouched) && isCardholderNameMissing
                    ? t('cardholder-name-required')
                    : (showPlaceOrderIssues || isCardholderNameTouched) && isCardholderNameInvalid
                    ? t('cardholder-name-invalid')
                    : ''
                }
                inputProps={{ maxLength: CARDHOLDER_NAME_MAX_LENGTH }}
                onChange={(_name, value) =>
                  setCardholderName(value.slice(0, CARDHOLDER_NAME_MAX_LENGTH))
                }
                onBlur={() => setIsCardholderNameTouched(true)}
              />
              <CardDetailsForm
                validateForm={false}
                fullWidth
                showCardTypeIcon={false}
                validationRequest={cardValidationRequest}
                onSaveCardData={(cardData) => setCardFormData(cardData)}
                onFormStatusChange={(isValid, cardData) => {
                  setIsCardFormValid(isValid)
                  if (isValid) setPlaceOrderError('')
                  if (cardData) setCardFormData(cardData)
                }}
              />
            </Stack>

            <Stack gap={2}>
              <Stack direction="row" alignItems="center" justifyContent="space-between">
                <Typography
                  sx={{ fontWeight: 600, fontSize: '18px', color: checkoutColors.subtitle }}
                >
                  {t('billing-information')}
                </Typography>
                <FormControlLabel
                  control={
                    <Checkbox
                      checked={billingSameAsShipping}
                      onChange={(_e, checked) => {
                        setBillingSameAsShipping(checked)
                        if (checked) setPlaceOrderError('')
                      }}
                      inputProps={{ 'aria-label': t('same-as-shipping') }}
                    />
                  }
                  label={t('same-as-shipping')}
                  sx={{
                    '& .MuiFormControlLabel-label': {
                      fontFamily: 'Poppins',
                      fontWeight: 400,
                      fontSize: '13px',
                      lineHeight: '150%',
                      letterSpacing: '-0.065px',
                    },
                  }}
                />
              </Stack>

              {billingSameAsShipping ? (
                (() => {
                  const shippingContact = orderGetters.getShippingContact(checkout)
                  const shippingAddress = shippingContact?.address
                  return (
                    <Stack gap={0.25}>
                      <Typography
                        sx={{ fontWeight: 600, fontSize: '15px', color: checkoutColors.subtitle }}
                      >
                        {shippingContact?.firstName} {shippingContact?.lastNameOrSurname}
                      </Typography>
                      {shippingContact?.companyOrOrganization && (
                        <Typography sx={{ fontSize: '14px', color: checkoutColors.body }}>
                          {shippingContact.companyOrOrganization}
                        </Typography>
                      )}
                      {shippingAddress?.address1 && (
                        <Typography sx={{ fontSize: '14px', color: checkoutColors.body }}>
                          {shippingAddress.address1}
                        </Typography>
                      )}
                      {(shippingAddress?.cityOrTown ||
                        shippingAddress?.stateOrProvince ||
                        shippingAddress?.postalOrZipCode) && (
                        <Typography sx={{ fontSize: '14px', color: checkoutColors.placeholder }}>
                          {[
                            shippingAddress?.cityOrTown,
                            shippingAddress?.stateOrProvince,
                            shippingAddress?.countryCode,
                          ]
                            .filter(Boolean)
                            .join(', ')}{' '}
                          {shippingAddress?.postalOrZipCode}
                        </Typography>
                      )}
                    </Stack>
                  )
                })()
              ) : (
                <AddressForm
                  isUserLoggedIn={false}
                  setAutoFocus={false}
                  validateForm={true}
                  internationalPhoneInput
                  onSaveAddress={({ contact }) => setBillingContactForm(contact as CrContact)}
                  onFormStatusChange={(isValid) => {
                    setIsBillingFormValid(isValid)
                    if (isValid) setPlaceOrderError('')
                  }}
                />
              )}
            </Stack>

            <Divider />

            <Stack gap={1.5}>
              <Typography
                sx={{ fontWeight: 600, fontSize: '18px', color: checkoutColors.subtitle }}
              >
                {t('do-you-have-a-quote')}
              </Typography>
              <KiboTextBox
                value={quoteReferenceValue}
                label={t('quote-reference-number')}
                onChange={(_name, value) => setQuoteReferenceValue(value)}
              />
            </Stack>

            <Stack gap={1.5}>
              <Typography
                sx={{ fontWeight: 600, fontSize: '18px', color: checkoutColors.subtitle }}
              >
                {t('special-instructions')}
              </Typography>
              <KiboTextBox
                value={instructionsValue}
                multiline
                rows={4}
                inputProps={{ maxLength: specialInstructionMaxLength }}
                onChange={(_name, value) =>
                  setInstructionsValue(value.slice(0, specialInstructionMaxLength))
                }
                helperText={`${instructionsValue.length}/${specialInstructionMaxLength}`}
              />
            </Stack>

            <Stack gap={1}>
              <FormControlLabel
                control={
                  <Checkbox
                    checked={agreeWithTerms}
                    onChange={(_e, checked) => {
                      setAgreeWithTerms(checked)
                      setPlaceOrderError('')
                    }}
                    inputProps={{ 'aria-label': 'termsConditions' }}
                  />
                }
                label={
                  <>
                    {t("I agree to Fortis'")}{' '}
                    <MuiLink
                      href="/sales-terms"
                      target="_blank"
                      sx={{ textDecoration: 'underline', color: checkoutColors.selectedBorder }}
                    >
                      {t('Sales Terms & Conditions.')}
                    </MuiLink>
                    *
                  </>
                }
                sx={{ ...checkoutCheckboxLabelSx }}
              />
              <FormControlLabel
                control={
                  <Checkbox
                    checked={wantsAccount}
                    onChange={(_e, checked) => setWantsAccount(checked)}
                    inputProps={{ 'aria-label': 'saveInformation' }}
                  />
                }
                label={
                  <>
                    {t('save-info-for-next-time')}{' '}
                    <Typography component="span" sx={{ fontWeight: 700, fontSize: 'inherit' }}>
                      {t('i-want-to-create-an-account')}
                    </Typography>
                  </>
                }
                sx={{ ...checkoutCheckboxLabelSx }}
              />
              {wantsAccount && (
                <Box
                  sx={{
                    paddingLeft: '32px',
                    '& .recaptcha-disclosure': {
                      marginTop: '0px',
                    },
                  }}
                >
                  <RecaptchaNotice />
                </Box>
              )}
            </Stack>

            {showPlaceOrderIssues &&
              placeOrderIssues.map((issue) => (
                <Typography key={issue} sx={{ color: 'error.main', fontSize: '14px' }}>
                  {issue}
                </Typography>
              ))}
            {placeOrderError && (
              <Typography sx={{ color: 'error.main', fontSize: '14px' }}>
                {placeOrderError}
              </Typography>
            )}

            <Box>
              <LoadingButton
                variant="contained"
                color="primary"
                loading={isPlacingOrder}
                onClick={handlePlaceOrder}
                disabled={!canPlaceOrder}
                sx={{ ...checkoutPrimaryButtonSx, opacity: canPlaceOrder ? 1 : 0.5 }}
              >
                {t('Place Order')}
              </LoadingButton>
            </Box>
          </Stack>
        )}
      </Stack>
    </Stack>
  )
}

export default GuestCheckoutStep
