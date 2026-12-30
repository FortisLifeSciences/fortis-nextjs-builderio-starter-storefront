import React, { useMemo, useState } from 'react'

import AddIcon from '@mui/icons-material/Add'
import { Box, Button, CircularProgress, NoSsr, Typography } from '@mui/material'
import { useTranslation } from 'next-i18next'

import SavedCardRow from './SavedCardRow'
import RecaptchaNotice from '@/components/common/RecaptchaNotice'
import { ConfirmationDialog } from '@/components/dialogs'
import { PaymentMethod } from '@/components/my-account'
import {
  AccountPageHeader,
  AccountSectionCard,
  accountActionButton,
  accountType,
} from '@/components/my-account/common'
import { useModalContext } from '@/context'
import {
  useDeleteCustomerCard,
  useDeleteCustomerAddress,
  useGetCustomerAccountContact,
  useUpdateCustomerCard,
} from '@/hooks'
import { DisplayMode } from '@/lib/constants'
import { cardGetters, userGetters } from '@/lib/getters'
import { actions, hasPermission } from '@/lib/helpers'
import type { BillingAddress, CardType, PaymentAndBilling, SavedCard } from '@/lib/types'

import type {
  CardCollection,
  CrContact,
  CustomerAccount,
  CustomerContactCollection,
} from '@/lib/gql/types'

interface PaymentTemplateProps {
  user: CustomerAccount
  cards: CardCollection
  contacts: CustomerContactCollection
  isRecaptchaEnabled: boolean
  onSave: (
    address: BillingAddress,
    card: CardType,
    isUpdatingAddress: boolean
  ) => Promise<void> | void
}

const styles = {
  addButton: accountActionButton,
  emptyState: {
    ...accountType.body,
    color: 'text.secondary',
  },
  formPanel: {
    border: '1px solid',
    borderColor: 'grey.300',
    borderRadius: '0.5rem',
    padding: '1.25rem',
    marginTop: '0.75rem',
  },
  formTitle: {
    ...accountType.cardTitle,
    fontWeight: 700,
    marginBottom: '1rem',
  },
}

const PaymentTemplate = (props: PaymentTemplateProps) => {
  const { user, cards, contacts, isRecaptchaEnabled, onSave } = props
  const { t } = useTranslation('common')

  const { showModal, closeModal } = useModalContext()
  const { deleteCustomerCard } = useDeleteCustomerCard()
  const { deleteCustomerAddress } = useDeleteCustomerAddress()
  const { updateCustomerCard } = useUpdateCustomerCard()

  const [isFormOpen, setIsFormOpen] = useState(false)
  const [editingCard, setEditingCard] = useState<PaymentAndBilling>()
  const editingCardId = cardGetters.getCardId(editingCard?.cardInfo)
  const editingRawCard = cards?.items?.find((card) => card?.id === editingCardId)
  const rawContactId =
    editingRawCard?.contactId ??
    editingCard?.cardInfo?.contactId ??
    editingCard?.billingAddressInfo?.contact?.id

  const contactId = rawContactId ?? undefined
  const {
    data: editingContact,
    isLoading: isEditingContactLoading,
    isError: isEditingContactError,
    isSuccess: isEditingContactSuccess,
  } = useGetCustomerAccountContact(user.id, contactId)

  const hydratedEditingCard = useMemo(() => {
    if (!editingCard || !editingContact) return editingCard

    const contact: CrContact = {
      id: editingContact.id,
      firstName: editingContact.firstName,
      middleNameOrInitial: editingContact.middleNameOrInitial,
      lastNameOrSurname: editingContact.lastNameOrSurname,
      companyOrOrganization: editingContact.companyOrOrganization,
      email: editingContact.email,
      phoneNumbers: editingContact.phoneNumbers
        ? {
            home: editingContact.phoneNumbers.home,
            mobile: editingContact.phoneNumbers.mobile,
            work: editingContact.phoneNumbers.work,
          }
        : undefined,
      address: editingContact.address
        ? {
            address1: editingContact.address.address1,
            address2: editingContact.address.address2,
            address3: editingContact.address.address3,
            address4: editingContact.address.address4,
            addressType: editingContact.address.addressType,
            cityOrTown: editingContact.address.cityOrTown,
            countryCode: editingContact.address.countryCode,
            isValidated: editingContact.address.isValidated,
            postalOrZipCode: editingContact.address.postalOrZipCode,
            stateOrProvince: editingContact.address.stateOrProvince,
          }
        : undefined,
    }

    return {
      ...editingCard,
      billingAddressInfo: {
        ...editingCard.billingAddressInfo,
        contact,
      },
    }
  }, [editingCard, editingContact])

  const openAddCardForm = () => {
    setEditingCard(undefined)
    setIsFormOpen(true)
  }

  const openEditCardForm = (paymentAndBilling: PaymentAndBilling) => {
    setEditingCard(paymentAndBilling)
    setIsFormOpen(true)
  }

  const closeCardForm = () => {
    setIsFormOpen(false)
    setEditingCard(undefined)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const savedCardsAndContacts = userGetters.getSavedCardsAndBillingDetails(cards, contacts)

  const handleDelete = async (card: SavedCard) => {
    try {
      if (card.contactId) {
        await deleteCustomerAddress.mutateAsync({
          accountId: user.id,
          contactId: card.contactId,
        })
      }
      await deleteCustomerCard.mutateAsync({ accountId: user.id, cardId: card.id as string })
      closeModal()
    } catch (error) {
      console.error('Error: delete saved card', error)
    }
  }

  const handleConfirmDelete = (card: SavedCard) => {
    showModal({
      Component: ConfirmationDialog,
      props: {
        onConfirm: () => handleDelete(card),
        contentText: t('delete-confirmation-text'),
        primaryButtonText: t('delete'),
      },
    })
  }

  const handleSetAsPrimary = async (paymentAndBilling: PaymentAndBilling) => {
    const { cardInfo, billingAddressInfo } = paymentAndBilling
    const cardId = cardGetters.getCardId(cardInfo)
    const rawCard = cards?.items?.find((card) => card?.id === cardId)
    const contactId = rawCard?.contactId ?? cardInfo?.contactId ?? billingAddressInfo?.contact?.id

    if (!contactId) {
      console.error('Error: set primary card - billing contact not found for card', cardId)
      return
    }

    try {
      await updateCustomerCard.mutateAsync({
        accountId: user.id,
        cardId,
        cardInput: {
          id: cardId,
          contactId: contactId as number,
          cardType: cardGetters.getCardType(cardInfo),
          cardNumberPart: cardGetters.getCardNumberPart(cardInfo),
          expireMonth: cardGetters.getExpireMonth(cardInfo),
          expireYear: cardGetters.getExpireYear(cardInfo),
          isDefaultPayMethod: true,
        },
      })
    } catch (error) {
      console.error('Error: set primary card', error)
    }
  }

  const handleSave = async (
    address: BillingAddress,
    card: CardType,
    isUpdatingAddress: boolean
  ) => {
    await onSave(address, card, isUpdatingAddress)
    closeCardForm()
  }

  const canEdit = hasPermission(actions.EDIT_PAYMENTS)
  const canDelete = hasPermission(actions.DELETE_PAYMENTS)

  return (
    <>
      <AccountPageHeader title={String(t('payment'))} />

      <AccountSectionCard
        title={String(t('saved-cards'))}
        action={
          !isFormOpen && (
            <Button
              variant="outlined"
              color="primary"
              startIcon={<AddIcon />}
              sx={{ ...styles.addButton }}
              onClick={openAddCardForm}
            >
              {t('add-new-card')}
            </Button>
          )
        }
      >
        <NoSsr>
          {!hasPermission(actions.VIEW_PAYMENTS) && (
            <Typography sx={{ ...styles.emptyState }}>
              {t('not-authorized-payment-information')}
            </Typography>
          )}

          {hasPermission(actions.VIEW_PAYMENTS) && (
            <>
              {!savedCardsAndContacts?.length && !isFormOpen && (
                <Typography sx={{ ...styles.emptyState }}>{t('no-saved-payments-yet')}</Typography>
              )}

              {savedCardsAndContacts?.map((each: PaymentAndBilling) => (
                <SavedCardRow
                  key={cardGetters.getCardId(each?.cardInfo)}
                  paymentAndBilling={each}
                  actions={[
                    {
                      id: 'edit',
                      label: String(t('edit')),
                      onClick: () => openEditCardForm(each),
                      disabled: !canEdit,
                    },
                    {
                      id: 'set-as-primary',
                      label: String(t('set-as-primary')),
                      onClick: () => handleSetAsPrimary(each),
                      disabled: !canEdit || cardGetters.getIsDefaultPayMethod(each?.cardInfo),
                    },
                    {
                      id: 'remove',
                      label: String(t('remove')),
                      onClick: () => handleConfirmDelete(each?.cardInfo as SavedCard),
                      destructive: true,
                      disabled: !canDelete,
                    },
                  ]}
                />
              ))}

              {isFormOpen && (
                <Box sx={{ ...styles.formPanel }}>
                  <Typography component="h3" sx={{ ...styles.formTitle }}>
                    {t('card-details')}
                  </Typography>
                  {contactId && isEditingContactLoading ? (
                    <CircularProgress role="status" />
                  ) : (
                    <>
                      {(isEditingContactError || (isEditingContactSuccess && !editingContact)) &&
                        !editingCard?.billingAddressInfo?.contact?.id && (
                          <Typography role="alert" color="error">
                            {t('something-went-wrong')}
                          </Typography>
                        )}
                      <PaymentMethod
                        key={cardGetters.getCardId(hydratedEditingCard?.cardInfo) || 'new-card'}
                        user={user}
                        cards={cards}
                        contacts={contacts}
                        displayMode={DisplayMode.ADDNEW}
                        initialCard={hydratedEditingCard}
                        onSave={handleSave}
                        onClose={closeCardForm}
                      />
                      {isRecaptchaEnabled && <RecaptchaNotice />}
                    </>
                  )}
                </Box>
              )}
            </>
          )}
        </NoSsr>
      </AccountSectionCard>
    </>
  )
}

export default PaymentTemplate
