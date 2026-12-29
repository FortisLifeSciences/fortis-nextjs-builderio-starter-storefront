import type { CuAddress } from '@/lib/gql/types'

type AddressLocation = Pick<
  CuAddress,
  'cityOrTown' | 'stateOrProvince' | 'countryCode' | 'postalOrZipCode'
>

export const matchesValidatedAddress = (entered: AddressLocation, candidate: CuAddress) => {
  const normalize = (value?: string | null) =>
    (value ?? '').trim().replace(/\s+/g, ' ').toUpperCase()

  // Street lines may be normalized by the validator (for example, "Street" to "ST").
  return (
    candidate.isValidated === true &&
    normalize(entered.cityOrTown) === normalize(candidate.cityOrTown) &&
    normalize(entered.stateOrProvince) === normalize(candidate.stateOrProvince) &&
    normalize(entered.countryCode) === normalize(candidate.countryCode) &&
    normalize(entered.postalOrZipCode).slice(0, 5) ===
      normalize(candidate.postalOrZipCode).slice(0, 5)
  )
}
