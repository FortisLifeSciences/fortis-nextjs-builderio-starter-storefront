import React, { useEffect, useRef, useState } from 'react'

import Link from 'next/link'
import { useTranslation } from 'next-i18next'

import CitationWidget from './CitationWidget'
import styles from './Pdp.module.css'
import { getPdpBrandConfig } from './pdpBrandConfig'
import { getPdpBrandContent } from './pdpBrandContent'
import PdpGallery from './PdpGallery'
import { findProperty, getPropertyValues } from './pdpProperties'
import { getSpecGroups, hasMarkup } from './pdpSpecGroups'
import PdpVariantPicker, { PdpMobileSizePicker } from './PdpVariantPicker'
import ProductInventoryMessages from './ProductInventoryMessages'
import { usePdpViewModel } from './usePdpViewModel'
import { AddToCartDialog } from '@/components/dialogs'
import ColorSelector from '@/components/product/ColorSelector/ColorSelector'
import PDPValidationModal from '@/components/product/PDPValidationModal'
import ProductOptionCheckbox from '@/components/product/ProductOptionCheckbox/ProductOptionCheckbox'
import ProductOptionTextBox from '@/components/product/ProductOptionTextBox/ProductOptionTextBox'
import ProductVariantSizeSelector from '@/components/product/ProductVariantSizeSelector/ProductVariantSizeSelector'
import { useAuthContext, useModalContext } from '@/context'
import { brandImages, brandImagesWhite } from '@/lib/constants/brandLogos'
import { productGetters } from '@/lib/getters'
import type { ProductCustom, BreadCrumb } from '@/lib/types'
import { addToCartGTMPDP } from '@/lib/utils/google-tag-manager'

import type { PdpSectionId } from './pdpBrandConfig'
import type { PdpSupportIcon } from './pdpBrandContent'
import type { SpecRowConfig } from './pdpSpecGroups'
import type { PdpVariantOption } from './PdpVariantPicker'
import type {
  ProductImage,
  Product,
  FilteredProduct,
  ConfiguredProduct,
  ProductOption,
  ProductOptionValue,
} from '@/lib/gql/types'

type queryIdArr = {
  ProductCode: string | undefined
  queryId: string
}

const Arrow = () => (
  <svg viewBox="0 0 16 16" aria-hidden="true">
    <path d="M6 3.5 10.5 8 6 12.5" />
  </svg>
)

const CollapsibleHtml = ({ html }: { html: string }) => {
  const [expanded, setExpanded] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const [maxHeight, setMaxHeight] = useState<number | 'none'>()
  const [overflows, setOverflows] = useState(true)

  useEffect(() => {
    const element = ref.current
    if (!element) return
    const measure = () => {
      const lineHeight = parseFloat(getComputedStyle(element).lineHeight)
      setOverflows(element.scrollHeight > lineHeight * 4 + 1)
    }
    measure()
    document.fonts?.ready.then(measure)
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [html])

  const toggle = () => {
    const element = ref.current
    if (!element) return
    if (expanded) {
      element.style.maxHeight = `${element.scrollHeight}px`
      void element.offsetHeight
      setMaxHeight(undefined)
      setExpanded(false)
    } else {
      setMaxHeight(element.scrollHeight)
      setExpanded(true)
    }
  }

  return (
    <>
      <div
        ref={ref}
        className={`${styles.clamp} ${expanded || !overflows ? styles.clampExpanded : ''}`}
        style={maxHeight !== undefined ? { maxHeight } : undefined}
        onTransitionEnd={(event) => {
          if (event.propertyName === 'max-height' && expanded) setMaxHeight('none')
        }}
        dangerouslySetInnerHTML={{ __html: html }}
      />
      {overflows ? (
        <button
          type="button"
          className={`${styles.seeMore} ${expanded ? styles.seeMoreExpanded : ''}`}
          onClick={toggle}
        >
          <span>{expanded ? 'See less' : 'See more'}</span>
          <Arrow />
        </button>
      ) : null}
    </>
  )
}

const CheckIcon = () => (
  <svg viewBox="0 0 16 16" aria-hidden="true">
    <path d="M3.5 8.5L6.5 11.5L12.5 5" />
  </svg>
)

const DocIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
    <path d="M14 3v5h5" />
  </svg>
)

const TruckIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M3 6h11v9H3z" />
    <path d="M14 9h4l3 3v3h-7z" />
    <circle cx="7" cy="17.5" r="1.8" />
    <circle cx="17" cy="17.5" r="1.8" />
  </svg>
)

const ChatIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M5 4h14a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H10l-4 4v-4H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z" />
    <path d="M9 9h.01M12 9h.01M15 9h.01" />
  </svg>
)

const GlobeIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="12" r="9" />
    <path d="M3 12h18M12 3c2.5 2.7 3.5 5.7 3.5 9s-1 6.3-3.5 9c-2.5-2.7-3.5-5.7-3.5-9s1-6.3 3.5-9z" />
  </svg>
)

const SUPPORT_ICONS: Record<PdpSupportIcon, () => JSX.Element> = {
  truck: TruckIcon,
  chat: ChatIcon,
  globe: GlobeIcon,
}

const productHref = (data: any) => {
  const formattedCategoryCode =
    data?.categoryCode === 'antisera_igg_fractions'
      ? data.categoryCode.replace(/_/g, '-')
      : data?.categoryCode
  const url =
    data?.categoryCode !== undefined && data?.seoFriendlyUrl
      ? `/products/${formattedCategoryCode}/${data.seoFriendlyUrl}/${data.productCode}`
      : `/product/${data?.productCode}`
  return url.includes('libraries') ? url.toLowerCase() : url
}

interface PdpTemplateProps {
  product: ProductCustom
  sliceValue?: string
  selectedUrlVariant?: string
  productVariations?: Product[] | FilteredProduct[]
  breadcrumbs?: BreadCrumb[]
  isB2B?: boolean
  relatedProducts?: []
  pairingProducts?: any[]
  otherFormatProducts?: any[]
  getCurrentProduct?: (
    addToCartPayload: any,
    currentProduct: ProductCustom,
    isValidateAddToCart: boolean,
    isValidateAddToWishlist: boolean
  ) => void
  PDPCustomAndBulkDisplayContentSection?: any
  PDPCustomAndBulkDisplaySectionKey?: string
  digitalAssets?: any[]
  configuredVariant?: ConfiguredProduct | null
  themeCodeMapping?: any[]
  citationApiKey?: string | null
}

const MAX_INITIAL_DOCUMENTS = 6

const scrollToSection = (id: string) => {
  const element = document.getElementById(id)
  if (!element) return
  const headerHeight = document.getElementById('fixed-header-wrapper')?.offsetHeight || 125
  element.style.scrollMarginTop = `${headerHeight}px`
  element.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

const PdpTemplate = (props: PdpTemplateProps) => {
  const {
    product,
    sliceValue,
    selectedUrlVariant,
    productVariations,
    breadcrumbs = [],
    isB2B = false,
    relatedProducts,
    pairingProducts = [],
    otherFormatProducts = [],
    PDPCustomAndBulkDisplayContentSection,
    digitalAssets,
    configuredVariant,
    themeCodeMapping = [],
    citationApiKey = null,
    getCurrentProduct,
  } = props

  const { t } = useTranslation('common')
  const { showModal } = useModalContext()
  const { user } = useAuthContext()

  const [copied, setCopied] = useState(false)
  const [showAllDocs, setShowAllDocs] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [formatsOpen, setFormatsOpen] = useState(true)
  const [validationOpen, setValidationOpen] = useState(false)
  const [isMounted, setIsMounted] = useState(false)
  const [relatedExpanded, setRelatedExpanded] = useState(false)
  const [relatedHeights, setRelatedHeights] = useState<{ collapsed: number; full: number } | null>(
    null
  )
  const relatedGridRef = useRef<HTMLDivElement>(null)

  const {
    updatedProduct,
    currentProduct,
    sectionTargetUrl,
    variationProductCode,
    description,
    shortDescription,
    productGallery,
    factoredProductData,
    productPrice,
    brand,
    brandName,
    newProduct,
    isNewVariant,
    variantProductName,
    productOptions,
    optionsVisibility,
    quantity,
    setQuantity,
    minQuantity,
    maxQuantity,
    stockAvailable,
    minimumStock,
    stockBehaviour,
    skuStatusText,
    showPrices,
    availabilityMessageArr,
    selectProductOption,
    customCTALabel,
    ctaHref,
    countryCode,
    ousShowDistributorBtn,
    ousShowPrices,
    citationCountVariant,
    citeabProductCode,
    digitalDocumentData,
    addToCartPayload,
    addToCart,
    setProductsQueryIdArr,
    algoliaQueryId,
    algoliaObjectData,
    addtocartvalue,
    variationCodeDynamic,
    currentlocationInventory,
    brandKey,
    catalogNumber,
    heroTitle,
    heroFacts,
  } = usePdpViewModel({
    product,
    sliceValue,
    selectedUrlVariant,
    productVariations,
    isB2B,
    digitalAssets,
    configuredVariant,
    citationApiKey,
    PDPCustomAndBulkDisplayContentSection,
    getCurrentProduct,
  })

  useEffect(() => {
    setIsMounted(true)
  }, [])

  useEffect(() => {
    const grid = relatedGridRef.current
    if (!grid) return

    const measure = () => {
      const cards = Array.from(grid.children) as HTMLElement[]
      const first = cards[0]
      const nextRow = first && cards.find((card) => card.offsetTop > first.offsetTop)
      setRelatedHeights(
        nextRow
          ? { collapsed: nextRow.offsetTop - first.offsetTop + 56, full: grid.scrollHeight }
          : null
      )
    }

    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(grid)
    return () => observer.disconnect()
  }, [relatedProducts])

  const handleAddToCart = async () => {
    try {
      const storedQueryId = localStorage.getItem('algoliaQueryId')

      if (storedQueryId) {
        const newProductQuery: queryIdArr = {
          ProductCode: variationProductCode || undefined,
          queryId: storedQueryId,
        }

        setProductsQueryIdArr((prevProducts) => {
          const existingIndex = prevProducts.findIndex(
            (p) => p.ProductCode === newProductQuery.ProductCode
          )

          if (existingIndex !== -1) {
            const updatedProducts = [...prevProducts]
            updatedProducts[existingIndex] = {
              ...updatedProducts[existingIndex],
              queryId: storedQueryId,
            }
            return updatedProducts
          }

          return [...prevProducts, newProductQuery]
        })
      }
      const cartResponse = await addToCart.mutateAsync(addToCartPayload)
      if (cartResponse.id && !isB2B) {
        showModal({
          Component: AddToCartDialog,
          props: {
            cartItem: cartResponse,
          },
        })
      }

      if (product?.productCode && cartResponse && product?.categories?.[0]?.content?.name) {
        addToCartGTMPDP(
          cartResponse?.total,
          user?.userId,
          product?.productCode,
          productGetters.getName(product).replace(/[^a-zA-Z0-9 -]/g, ''),
          product?.categories?.[0]?.content?.name,
          brandName,
          variationProductCode,
          cartResponse?.product?.price?.price,
          quantity
        )
      }
    } catch (err) {
      console.log(err)
    }
  }

  const minQty = Number(minQuantity) > 0 ? Number(minQuantity) : 1
  const shownQty = Number(quantity) > 0 ? Number(quantity) : minQty

  const isUsVisitor =
    !isMounted ||
    (countryCode && countryCode === 'US') ||
    !countryCode ||
    (typeof countryCode === 'string' && countryCode.trim() === '')

  const showAddToCart =
    skuStatusText === 'Active' &&
    stockBehaviour &&
    (stockBehaviour !== 'DenyBackorder' ||
      (stockBehaviour === 'DenyBackorder' && stockAvailable >= minimumStock))

  const priceVisible = isUsVisitor
    ? skuStatusText === 'CustomCTA'
      ? Boolean(showPrices)
      : true
    : Boolean(ousShowPrices)

  const discountPercent =
    priceVisible &&
    productPrice?.special &&
    productPrice?.regular &&
    productPrice.special < productPrice.regular
      ? Math.round(((productPrice.regular - productPrice.special) / productPrice.regular) * 100)
      : null

  const brandContent = getPdpBrandContent(brandKey, product?.productCode)
  const bulkQuoteCode = variationCodeDynamic || variationProductCode
  const bulkFormHref =
    sectionTargetUrl && bulkQuoteCode
      ? `/${String(sectionTargetUrl).replace(/^\//, '')}?Catalog_Num=${encodeURIComponent(
          bulkQuoteCode
        )}`
      : null
  const bulkQuoteHref = !brandContent.secondaryCtas.length ? bulkFormHref : null
  const bulkTrackingClass = algoliaQueryId
    ? 'bulk-and-custom-button-search'
    : 'bulk-and-custom-button'
  const brandConfig = getPdpBrandConfig(brandKey)

  const validationText = getPropertyValues(
    findProperty(updatedProduct, 'tenant~validation-text')
  )[0]

  const allDocuments = (digitalDocumentData ?? []).filter((doc: any) => {
    const type = doc?.properties?.assettype
    return Boolean(type) && type !== 'ProductImage'
  })
  const featuredDocuments = allDocuments.filter(
    (doc: any) => doc?.properties?.displayonpdp === 'True'
  )
  const orderedDocuments = [
    ...featuredDocuments,
    ...allDocuments.filter((doc: any) => doc?.properties?.displayonpdp !== 'True'),
  ]
  const initialDocuments = orderedDocuments.slice(0, MAX_INITIAL_DOCUMENTS)
  const documents = showAllDocs ? orderedDocuments : initialDocuments
  const hasHiddenDocs = orderedDocuments.length > initialDocuments.length
  const hasDocuments = orderedDocuments.length > 0
  const currentLot = getPropertyValues(
    findProperty(currentProduct, 'tenant~current-lot-variant')
  )[0]

  const chips: { label: string; variant: 'primary' | 'outline'; onClick?: () => void }[] = []
  if (validationText) {
    chips.push({
      label: 'Validated: See How >',
      variant: 'primary',
      onClick: () => setValidationOpen(true),
    })
  }
  const categoryLabel = getPropertyValues(
    findProperty(updatedProduct, 'tenant~web-category-list')
  )[0]
  if (categoryLabel) chips.push({ label: categoryLabel, variant: 'outline' })

  const manufacturingChipLabel = (fqn: string, expectedValue: string) => {
    const entry = findProperty(updatedProduct, fqn)?.values?.[0]
    if (entry?.value !== expectedValue) return null
    return entry?.stringValue || null
  }

  const manufacturingMarks = [
    manufacturingChipLabel('tenant~mfgcertification', 'ISO13485'),
    manufacturingChipLabel('tenant~mfgavailability', 'gmp_ready'),
    manufacturingChipLabel('tenant~mfgavailability', 'lyo_ready'),
  ]
  manufacturingMarks.forEach((label) => {
    if (label) chips.push({ label, variant: 'outline' })
  })

  const formatVariantPrice = (price: any): string | null => {
    const amount = price?.salePrice ?? price?.price
    return amount != null ? `$${amount.toFixed(2)}` : null
  }

  const formatVariantOriginalPrice = (price: any): string | null =>
    price?.salePrice != null && price?.price != null && price.salePrice < price.price
      ? `$${price.price.toFixed(2)}`
      : null

  const toVariantOptions = (option: any): PdpVariantOption[] =>
    (option?.values ?? []).map((value: any) => ({
      value: value?.value,
      label: value?.stringValue || value?.value,
      sku: value?.variationProductCode,
      price: formatVariantPrice(value?.price),
      originalPrice: formatVariantOriginalPrice(value?.price),
      disabled: !value?.isEnabled,
      isNew:
        value?.isNewVariant ??
        (isNewVariant &&
          Boolean(value?.variationProductCode) &&
          value?.variationProductCode === variationProductCode),
    }))

  const handleSelectOptionChange = async (option: any, value: string) => {
    await selectProductOption(
      option?.attributeFQN as string,
      value,
      undefined,
      option?.values?.find((entry: any) => entry?.value === value)?.isEnabled as boolean
    )
  }

  const selectOption = factoredProductData?.selectOptions?.[0]
  const variantOptions: PdpVariantOption[] = toVariantOptions(selectOption)
  const selectedVariant = productGetters.getOptionSelectedValue(selectOption as any)

  const additionalSelectOptions = (factoredProductData?.selectOptions ?? []).slice(1)

  const descriptionHtml =
    shortDescription ||
    getPropertyValues(findProperty(currentProduct, 'tenant~description-variant'))[0] ||
    getPropertyValues(findProperty(updatedProduct, 'tenant~target-sentence'))[0]

  const handleCopy = async () => {
    if (!catalogNumber) return
    try {
      await navigator.clipboard.writeText(catalogNumber)
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    } catch (error) {
      console.error('Unable to copy catalog number', error)
    }
  }

  const hasContentsVariant =
    getPropertyValues(findProperty(updatedProduct, 'tenant~contents-variant')).length > 0
  const seenSpecLabels = new Set<string>()
  const specGroups = getSpecGroups(brandKey).map((group) => {
    const rows: {
      key: string
      label: string
      value: string
      items: string[]
      config: SpecRowConfig
    }[] = []
    for (const config of group.rows) {
      if (config.fqn === 'tenant~contents' && hasContentsVariant) continue
      const property = findProperty(updatedProduct, config.fqn)
      const values = getPropertyValues(property)
      const value = values.join(', ')
      if (!value) continue
      const label =
        config.labelOverride ||
        brandConfig.specLabelOverrides[config.fqn] ||
        property?.attributeDetail?.name ||
        ''
      if (!label || seenSpecLabels.has(label)) continue
      seenSpecLabels.add(label)
      const items = config.separator
        ? values.flatMap((entry) => entry.split(config.separator as string))
        : values
      rows.push({
        key: config.fqn,
        label,
        value,
        items: items.map((item) => item.trim()).filter(Boolean),
        config,
      })
    }
    return { ...group, resolvedRows: rows }
  })
  const hasSpecs = specGroups.some((group) => group.resolvedRows.length > 0)

  const applicationText = getPropertyValues(
    findProperty(updatedProduct, 'tenant~application-text')
  )[0]
  const applicationTextVariant = getPropertyValues(
    findProperty(currentProduct, 'tenant~application-text-variant')
  )[0]
  let dilutionRows: { Application: string; ApplicationDilutionRange: string }[] = []
  try {
    const parsedDilutionRows = JSON.parse(
      getPropertyValues(findProperty(currentProduct, 'tenant~application-dilution-range'))[0] ||
        '[]'
    )
    dilutionRows = Array.isArray(parsedDilutionRows) ? parsedDilutionRows : []
  } catch (error) {
    dilutionRows = []
  }
  dilutionRows = dilutionRows.map((row) => {
    const matched = themeCodeMapping.find(
      (item: any) => row?.Application?.toLowerCase() === item?.applId?.toLowerCase()
    )
    return matched
      ? { Application: matched.longName, ApplicationDilutionRange: row.ApplicationDilutionRange }
      : row
  })
  const hasApplications =
    Boolean(applicationText) || Boolean(applicationTextVariant) || dilutionRows.length > 0

  const productionText =
    getPropertyValues(findProperty(updatedProduct, 'tenant~production-epitope'))[0] ||
    getPropertyValues(findProperty(updatedProduct, 'tenant~prodprocedures-1'))[0]

  const hasCitations = citationCountVariant > 0 && product?.productType === 'Antibody-Configurable'

  const distributorNote = ousShowDistributorBtn
    ? t('distributorMessage')
    : t('nonDistributorMessage')

  const conjugateLabels = otherFormatProducts.map((data: any) => data?.conjugate || '')
  const currentConjugate = (
    getPropertyValues(findProperty(updatedProduct, 'tenant~conjugate-type-variant'))[0] ||
    getPropertyValues(findProperty(updatedProduct, 'tenant~conjugate-type'))[0] ||
    ''
  )
    .trim()
    .toLowerCase()
  const allConjugates = [currentConjugate, ...conjugateLabels].map((value: string) =>
    value.trim().toLowerCase()
  )
  const useConjugateLabels =
    allConjugates.every(Boolean) &&
    !allConjugates.includes('unconjugated') &&
    new Set(allConjugates).size === allConjugates.length

  const otherFormatsCard =
    otherFormatProducts.length > 0 ? (
      <div className={styles.formatsCard}>
        <button
          type="button"
          className={styles.formatsHeader}
          onClick={() => setFormatsOpen(!formatsOpen)}
          aria-expanded={formatsOpen}
        >
          <span className={styles.formatsIcon}>
            <CheckIcon />
          </span>
          <span className={styles.formatsTitle}>
            {useConjugateLabels ? 'Available Conjugates' : 'Other Formats'}
          </span>
          <span
            className={`${styles.formatsChevron} ${formatsOpen ? styles.formatsChevronOpen : ''}`}
          >
            <Arrow />
          </span>
        </button>
        {formatsOpen ? (
          <ul className={styles.formatsList}>
            {otherFormatProducts.map((data: any, index: number) => (
              <li key={data?.productCode}>
                <Link
                  className={`${styles.formatsLink} ${
                    useConjugateLabels ? styles.formatsLinkUpper : ''
                  }`}
                  href={productHref(data)}
                >
                  {useConjugateLabels
                    ? conjugateLabels[index]
                    : data?.code || data?.plpCatalogNumber || data?.productCode}
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    ) : null

  const supportRows = (
    <>
      {otherFormatsCard}
      {brandContent.supportRows.map((row) => {
        const RowIcon = SUPPORT_ICONS[row.icon]
        const rowContent = (
          <>
            <span className={styles.supportIcon}>
              <RowIcon />
            </span>
            <span>
              <span className={styles.supportTitle}>{row.title}</span>
              <span className={styles.supportSub}>{row.subtitle}</span>
            </span>
            <span className={styles.supportArrow}>
              <Arrow />
            </span>
          </>
        )

        return row.href ? (
          <Link className={styles.supportRow} key={row.id} href={row.href}>
            {rowContent}
          </Link>
        ) : (
          <div className={styles.supportRow} key={row.id} style={{ cursor: 'default' }}>
            {rowContent}
          </div>
        )
      })}
    </>
  )

  const hasExtraOptions =
    additionalSelectOptions.length > 0 ||
    Boolean(optionsVisibility?.color) ||
    Boolean(optionsVisibility?.size) ||
    Boolean(optionsVisibility?.checkbox && productOptions?.yesNoOptions?.length) ||
    Boolean(optionsVisibility?.textbox && productOptions?.textBoxOptions?.length)

  const extraOptionControls = (
    <>
      {additionalSelectOptions.map((option: any) => (
        <PdpVariantPicker
          key={option?.attributeFQN}
          options={toVariantOptions(option)}
          selected={productGetters.getOptionSelectedValue(option)}
          showPrices={priceVisible}
          onChange={(value) => handleSelectOptionChange(option, value)}
        />
      ))}

      {optionsVisibility?.color ? (
        <ColorSelector
          attributeFQN={productOptions?.colourOptions?.attributeFQN as string}
          values={productOptions?.colourOptions?.values as ProductOptionValue[]}
          onColorChange={selectProductOption}
        />
      ) : null}

      {optionsVisibility?.size ? (
        <ProductVariantSizeSelector
          values={productOptions?.sizeOptions?.values as ProductOptionValue[]}
          attributeFQN={productOptions?.sizeOptions?.attributeFQN as string}
          onSizeChange={selectProductOption}
        />
      ) : null}

      {optionsVisibility?.checkbox
        ? productOptions?.yesNoOptions?.map((option: ProductOption | null) => (
            <ProductOptionCheckbox
              key={option?.attributeDetail?.name}
              label={option?.attributeDetail?.name as string}
              attributeFQN={option?.attributeFQN as string}
              checked={Boolean(productGetters.getOptionSelectedValue(option as ProductOption))}
              onCheckboxChange={selectProductOption}
            />
          ))
        : null}

      {optionsVisibility?.textbox
        ? productOptions?.textBoxOptions?.map((option: ProductOption | null) => (
            <ProductOptionTextBox
              key={option?.attributeDetail?.name}
              option={option as ProductOption}
              onBlur={selectProductOption}
            />
          ))
        : null}
    </>
  )

  const sampleCtas = brandContent.secondaryCtas.filter((cta) => !cta.bulk)
  const bulkCtas = brandContent.secondaryCtas.filter((cta) => cta.bulk)
  const hasBulkButtons = bulkCtas.length > 0 || Boolean(bulkQuoteHref)
  const showMobileSample = brandConfig.mobileBarVariant === 'sample' && sampleCtas.length > 0

  const sampleButtons = sampleCtas.map((cta) => (
    <Link
      key={cta.label}
      href={cta.href}
      className={cta.variant === 'filled' ? styles.sampleBtn : styles.bulkBtn}
    >
      {cta.label}
    </Link>
  ))

  const bulkButtons = (
    <>
      {bulkCtas.map((cta) => (
        <Link
          key={cta.label}
          href={bulkFormHref ?? cta.href}
          className={`${styles.bulkBtn} ${bulkTrackingClass}`}
          data-insights-object-id={variationProductCode}
          data-insights-query-id={algoliaQueryId ? algoliaQueryId : undefined}
          data-insights-index="products"
        >
          {cta.label}
        </Link>
      ))}

      {bulkQuoteHref ? (
        <Link
          href={bulkQuoteHref}
          className={`${styles.bulkBtn} ${bulkTrackingClass}`}
          data-insights-object-id={variationProductCode}
          data-insights-query-id={algoliaQueryId ? algoliaQueryId : undefined}
          data-insights-index="products"
        >
          Custom &amp; Bulk Quote
        </Link>
      ) : null}
    </>
  )

  const secondaryButtons = (
    <>
      {sampleButtons}
      {bulkButtons}
    </>
  )

  const inventoryMessages = (
    <ProductInventoryMessages
      product={currentProduct}
      inventoryInfo={currentlocationInventory}
      stockAvailable={stockAvailable}
      availabilityMessageArr={availabilityMessageArr}
      countryCode={'US'}
    />
  )

  const buyPanel = (
    <div className={styles.buyPanel}>
      <PdpVariantPicker
        options={variantOptions}
        selected={selectedVariant}
        showPrices={priceVisible}
        onChange={(value) => handleSelectOptionChange(selectOption, value)}
      />

      {extraOptionControls}

      {isUsVisitor ? (
        <>
          <div style={{ marginTop: '14px' }}>{inventoryMessages}</div>

          {skuStatusText === 'CustomCTA' ? (
            <Link
              href={ctaHref}
              className={`${styles.buyBtn} ${
                algoliaQueryId ? 'custom-CTA-button-search' : 'custom-CTA-button'
              }`}
              style={{ marginTop: '12px', width: '100%' }}
              {...(algoliaQueryId && { 'data-insights-query-id': algoliaQueryId })}
              data-insights-object-id={variationProductCode}
              data-insights-index="products"
            >
              {ousShowDistributorBtn ? t('distributors') : customCTALabel}
            </Link>
          ) : null}

          {showAddToCart ? (
            <div className={`${styles.buyRow} ${styles.buyRowActive}`}>
              <button
                type="button"
                className={`${styles.buyBtn} ${
                  algoliaQueryId ? 'add-to-cart-button-search' : 'add-to-cart-button'
                }`}
                onClick={() => handleAddToCart()}
                disabled={addToCart.isPending}
                data-insights-object-id={variationProductCode}
                data-insights-query-id={algoliaQueryId ? algoliaQueryId : undefined}
                data-insights-object-data={
                  algoliaObjectData ? JSON.stringify(algoliaObjectData) : undefined
                }
                data-insights-product-price={JSON.stringify(addtocartvalue)}
                data-insights-currency={JSON.stringify('USD')}
                data-insights-index="products"
              >
                {t('add-to-cart')}
              </button>
              <div className={styles.qty}>
                <button
                  type="button"
                  onClick={() => setQuantity(() => Math.max(minQty, shownQty - 1))}
                  aria-label="Decrease quantity"
                >
                  −
                </button>
                <span>{shownQty}</span>
                <button
                  type="button"
                  onClick={() =>
                    setQuantity(() =>
                      maxQuantity ? Math.min(maxQuantity, shownQty + 1) : shownQty + 1
                    )
                  }
                  aria-label="Increase quantity"
                >
                  +
                </button>
              </div>
            </div>
          ) : null}
        </>
      ) : (
        <>
          <p className={styles.buyNote} style={{ marginTop: '14px' }}>
            {distributorNote}
          </p>
          {!(skuStatusText !== 'CustomCTA' && !ousShowDistributorBtn) ? (
            <Link
              href={ctaHref}
              className={`${styles.buyBtn} ${
                algoliaQueryId ? 'custom-CTA-button-search' : 'custom-CTA-button'
              }`}
              style={{ marginTop: '12px', width: '100%' }}
              data-insights-object-id={variationProductCode}
              data-insights-query-id={algoliaQueryId ? algoliaQueryId : undefined}
              data-insights-index="products"
            >
              {ousShowDistributorBtn && t('distributors')}
              {!ousShowDistributorBtn && skuStatusText === 'CustomCTA' && customCTALabel}
            </Link>
          ) : null}
        </>
      )}

      {secondaryButtons}
    </div>
  )

  const gallery = (
    <PdpGallery
      digitalAssets={digitalDocumentData}
      kiboImages={productGallery as ProductImage[]}
      brandImage={brand && typeof brand === 'string' ? brandImages[brand.toLowerCase()] : null}
      title={heroTitle}
    />
  )

  const mediaCodeRow = catalogNumber ? (
    <div className={styles.mediaCodeRow}>
      <span className={styles.mediaSku}>{catalogNumber}</span>
      <button type="button" className={styles.copyChip} onClick={handleCopy}>
        {copied ? 'Copied' : 'Copy'}
      </button>
    </div>
  ) : null

  const mediaLinkRow =
    hasDocuments || hasCitations ? (
      <div className={styles.mediaLinkRow}>
        {hasDocuments ? (
          <a
            href="#document-section"
            onClick={(event) => {
              event.preventDefault()
              scrollToSection('document-section')
            }}
          >
            <DocIcon />
            <span>
              {brandConfig.documentsLinkWithCode && catalogNumber
                ? `Documents (${catalogNumber})`
                : 'Product Documents'}
            </span>
          </a>
        ) : null}
        {hasCitations ? (
          <a
            href="#citation-document-section"
            onClick={(event) => {
              event.preventDefault()
              scrollToSection('citation-document-section')
            }}
          >
            <DocIcon />
            <span>Citations ({citationCountVariant})</span>
          </a>
        ) : null}
      </div>
    ) : null

  const mediaCardInner = (
    <>
      <div className={styles.mediaTop}>
        {gallery}
        {mediaCodeRow}
        {mediaLinkRow}
      </div>
      {buyPanel}
      <div className={styles.supportPanel}>{supportRows}</div>
    </>
  )

  const brandLogoSrc =
    typeof brand === 'string' && brand ? brandImagesWhite[brand.toLowerCase()] : undefined

  const brandCardInner = brandContent.brandCard ? (
    <>
      {brandContent.brandCard.stars ? (
        <p className={styles.stars} aria-hidden="true">
          ★★★★★
        </p>
      ) : null}
      {brandLogoSrc && brandConfig.brandCardLogoVariant === 'fortisPlusBrand' ? (
        <div className={styles.brandLogosRow}>
          <img className={styles.brandLogoFortis} src={brandImagesWhite.fortis} alt="Fortis" />
          <img
            className={styles.brandLogoBrand}
            src={brandLogoSrc}
            alt={brandName || `${brand} logo`}
          />
        </div>
      ) : null}
      {brandLogoSrc && brandConfig.brandCardLogoVariant === 'brandOnly' ? (
        <img
          className={styles.brandLogoSolo}
          src={brandLogoSrc}
          alt={brandName || `${brand} logo`}
        />
      ) : null}
      {brandContent.brandCard.benefits.map((benefit) => (
        <div className={styles.benefit} key={benefit}>
          <span className={styles.check}>
            <CheckIcon />
          </span>
          <span>{benefit}</span>
        </div>
      ))}
    </>
  ) : null

  const brandCard = brandCardInner ? (
    brandContent.brandCard?.href ? (
      <Link className={styles.brandCard} href={brandContent.brandCard.href}>
        {brandCardInner}
      </Link>
    ) : (
      <div className={styles.brandCard}>{brandCardInner}</div>
    )
  ) : null

  const sectionNodes: Record<PdpSectionId, React.ReactNode> = {
    description: (
      <>
        {descriptionHtml ? (
          <section className={styles.description}>
            <h2 className={styles.heading}>Product Description</h2>
            <CollapsibleHtml html={descriptionHtml} />
          </section>
        ) : null}

        {description ? (
          <section className={styles.section}>
            <h2 className={styles.heading}>{t('product-details')}</h2>
            <CollapsibleHtml html={description} />
          </section>
        ) : null}
      </>
    ),
    pairing:
      pairingProducts.length > 0 ? (
        <section className={styles.section}>
          <h2 className={styles.heading}>Pairing</h2>
          <div className={styles.pairingTrack}>
            {pairingProducts.map((data: any) => (
              <Link className={styles.pairingCard} href={productHref(data)} key={data?.productCode}>
                <span>
                  <strong>{data?.plpCatalogNumber || data?.productCode}</strong> {data?.title}
                </span>
                <Arrow />
              </Link>
            ))}
          </div>
        </section>
      ) : null,
    specs: hasSpecs ? (
      <section className={styles.section}>
        <h2 className={styles.heading}>Specifications</h2>
        <div className={styles.specTable}>
          {specGroups.map((group) =>
            group.resolvedRows.length === 0 ? null : (
              <div key={group.id}>
                {group.label ? <div className={styles.specGroup}>{group.label}</div> : null}
                {group.resolvedRows.map((row) => (
                  <div className={styles.specRow} key={row.key}>
                    <span
                      className={`${styles.specLabel} ${
                        row.config.render === 'list' ||
                        row.config.render === 'html' ||
                        hasMarkup(row.value)
                          ? styles.specLabelTop
                          : ''
                      }`}
                    >
                      {row.label}
                    </span>
                    {row.config.render === 'link' && row.config.href ? (
                      <a
                        className={styles.specLink}
                        href={row.config.href(row.value)}
                        {...(row.config.external && { target: '_blank', rel: 'noreferrer' })}
                      >
                        <span>{row.value}</span>
                        <Arrow />
                      </a>
                    ) : row.config.render === 'list' ? (
                      <div className={`${styles.specValue} ${styles.specRowAlt}`}>
                        <span>
                          {row.config.href
                            ? row.items.map((item, index) => (
                                <React.Fragment key={`${item}-${index}`}>
                                  {index > 0 ? '  •  ' : null}
                                  <a href={row.config.href?.(item)}>{item}</a>
                                </React.Fragment>
                              ))
                            : row.items.join('  •  ')}
                        </span>
                      </div>
                    ) : row.config.render === 'html' || hasMarkup(row.value) ? (
                      <div
                        className={`${styles.specValue} ${styles.specRowAlt}`}
                        dangerouslySetInnerHTML={{ __html: row.value }}
                      />
                    ) : (
                      <div className={styles.specValue}>{row.value}</div>
                    )}
                  </div>
                ))}
              </div>
            )
          )}
        </div>
      </section>
    ) : null,
    production: productionText ? (
      <section className={styles.section}>
        <h2 className={styles.heading}>{brandConfig.productionHeading}</h2>
        <p className={styles.copy} dangerouslySetInnerHTML={{ __html: productionText }} />
      </section>
    ) : null,
    applications: hasApplications ? (
      <section className={styles.section}>
        <h2 className={styles.heading}>Applications</h2>
        {applicationText ? (
          <p className={styles.copy} dangerouslySetInnerHTML={{ __html: applicationText }} />
        ) : null}
        {applicationTextVariant ? (
          <p className={styles.copy} dangerouslySetInnerHTML={{ __html: applicationTextVariant }} />
        ) : null}
        {dilutionRows.length > 0 ? (
          <div className={styles.applicationTable}>
            {dilutionRows.map((row) => (
              <div className={styles.applicationRow} key={row.Application}>
                <span className={styles.applicationLabel}>{row.Application}</span>
                <span className={styles.applicationValue}>{row.ApplicationDilutionRange}</span>
              </div>
            ))}
          </div>
        ) : null}
      </section>
    ) : null,
    documents: hasDocuments ? (
      <section className={styles.documents} id="document-section">
        <h2 className={styles.heading}>Documents</h2>
        {documents.length > 0 ? (
          <div className={styles.documentGrid}>
            {documents.map((doc: any) => {
              const lot = doc?.properties?.assetlotnumber
              const lotLabel = lot ? `${lot}${lot === currentLot ? ' (current lot)' : ''}` : null
              return (
                <a
                  className={styles.documentLink}
                  key={doc.id}
                  href={`/cms/files/${doc.properties.salsifyname}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  <div className={styles.documentRow}>
                    <span className={styles.docIcon}>
                      <DocIcon />
                    </span>
                    <span>
                      <span className={styles.docTitle}>
                        {doc?.properties?.assettype === 'Datasheet'
                          ? 'Product Datasheet'
                          : 'Safety Data Sheet'}
                      </span>
                      <span className={styles.docSub}>
                        PDF{catalogNumber ? ` · ${catalogNumber}` : ''}
                        {lotLabel ? ` · Lot ${lotLabel}` : ''}
                      </span>
                    </span>
                    <span className={styles.docAction}>
                      <span>Open</span>
                      <Arrow />
                    </span>
                  </div>
                </a>
              )
            })}
          </div>
        ) : null}
        {hasHiddenDocs ? (
          <button
            type="button"
            className={styles.seeMore}
            onClick={() => setShowAllDocs(!showAllDocs)}
          >
            <span>{showAllDocs ? 'Show fewer documents' : 'Show all documents'}</span>
            <Arrow />
          </button>
        ) : null}
      </section>
    ) : null,
    citations: hasCitations ? (
      <section
        className={styles.citations}
        id="citation-document-section"
        key={citeabProductCode ?? 'citations'}
      >
        <h2 className={styles.heading}>Citations / Publications</h2>
        <div className={styles.citationTrack}>
          <CitationWidget
            citeabProductCode={citeabProductCode}
            variantProductName={variantProductName}
            citationApiKey={citationApiKey}
          />
        </div>
      </section>
    ) : null,
    publicationCta: brandContent.publicationCta ? (
      <section className={styles.publicationCta}>
        <span className={styles.ctaCopy}>
          <strong>{brandContent.publicationCta.title}</strong>
          <span>{brandContent.publicationCta.copy}</span>
        </span>
        <Link className={styles.ctaLink} href={brandContent.publicationCta.href}>
          <span>{brandContent.publicationCta.ctaLabel}</span>
          <Arrow />
        </Link>
      </section>
    ) : null,
    related:
      relatedProducts && relatedProducts.length > 0 ? (
        <section className={styles.section}>
          <h2 className={styles.heading}>Related Products</h2>
          <div
            ref={relatedGridRef}
            className={`${styles.relatedGrid} ${relatedHeights ? styles.relatedClamp : ''} ${
              relatedHeights && relatedExpanded ? styles.relatedClampExpanded : ''
            }`}
            style={
              relatedHeights
                ? {
                    maxHeight: relatedExpanded ? relatedHeights.full : relatedHeights.collapsed,
                  }
                : undefined
            }
          >
            {relatedProducts.map((data: any, index: number) => {
              return (
                <article className={styles.relatedCard} key={data?.productCode ?? index}>
                  <div>
                    {brandConfig.relatedCardVariant === 'branded' && data?.brand?.stringValue ? (
                      <div className={styles.relatedBrand}>{data.brand.stringValue}</div>
                    ) : null}
                    <h3>{data?.title}</h3>
                    <div className={styles.relatedSku}>
                      {data?.plpCatalogNumber ||
                        String(data?.productCode ?? '').replace(/^[A-Z]+-/, '')}
                    </div>
                  </div>
                  <Link href={productHref(data)} data-testid="product-card-link">
                    <span>{brandContent.relatedCtaLabel}</span>
                    <Arrow />
                  </Link>
                </article>
              )
            })}
          </div>
          {relatedHeights ? (
            <button
              type="button"
              className={`${styles.seeMore} ${relatedExpanded ? styles.seeMoreExpanded : ''}`}
              onClick={() => setRelatedExpanded(!relatedExpanded)}
            >
              <span>{relatedExpanded ? 'See less' : 'See more'}</span>
              <Arrow />
            </button>
          ) : null}
        </section>
      ) : null,
    services:
      brandContent.services.length > 0 ? (
        <section className={styles.section}>
          <h2 className={styles.heading}>Services</h2>
          <div className={styles.servicesGrid}>
            {brandContent.services.map((service) => (
              <Link className={styles.serviceCard} href={service.href} key={service.id}>
                <h3 className={styles.formatTitle}>{service.title}</h3>
                <p>{service.copy}</p>
                <span className={styles.formatLink}>
                  <span>{service.ctaLabel}</span>
                  <Arrow />
                </span>
                {service.art ? (
                  <span className={styles.antibodyArt} aria-hidden="true">
                    <img src={service.art} alt="" />
                  </span>
                ) : null}
              </Link>
            ))}
          </div>
        </section>
      ) : null,
    resources:
      brandContent.resources.length > 0 ? (
        <section className={styles.section}>
          <h2 className={styles.heading}>Resources</h2>
          <div className={styles.resourcesGrid}>
            {brandContent.resources.map((resource) => (
              <article className={styles.resourceCard} key={resource.id}>
                <img className={styles.resourceIcon} src={resource.icon} alt="" />
                <h3>{resource.title}</h3>
                <Link href={resource.href} target={resource.newTab ? '_blank' : undefined}>
                  <span>{resource.ctaLabel}</span>
                  <Arrow />
                </Link>
              </article>
            ))}
          </div>
        </section>
      ) : null,
  }

  return (
    <div className={styles.page} data-brand={brandKey}>
      <div className={styles.container}>
        {breadcrumbs.length > 0 ? (
          <nav className={styles.breadcrumbs} aria-label="Breadcrumb">
            {breadcrumbs.map((crumb, index) => (
              <span key={`${crumb?.link}-${index}`}>
                {crumb?.link ? <Link href={crumb.link}>{crumb.text}</Link> : crumb?.text}
                <span aria-hidden="true"> / </span>
              </span>
            ))}
            <span aria-current="page">{heroTitle}</span>
          </nav>
        ) : null}

        <div className={styles.heroGrid}>
          <aside className={styles.rail}>
            <div className={styles.mediaCard}>{mediaCardInner}</div>
            {brandCard}
          </aside>

          <div className={styles.heroCopy}>
            {brandName ? <div className={styles.eyebrow}>{brandName}</div> : null}
            <div className={styles.titleLine}>
              <h1 className={styles.title}>
                {heroTitle}
                {newProduct ? (
                  <>
                    {' '}
                    <span className={styles.titleNew}>{t('new')}</span>
                  </>
                ) : null}
                {discountPercent ? (
                  <>
                    {' '}
                    <span className={styles.titleDiscount}>−{discountPercent}%</span>
                  </>
                ) : null}
              </h1>
            </div>

            {chips.length > 0 ? (
              <div className={styles.chips}>
                {chips.map((chip) =>
                  chip.onClick ? (
                    <button
                      type="button"
                      key={chip.label}
                      onClick={chip.onClick}
                      className={`${styles.chip} ${
                        chip.variant === 'primary' ? styles.chipPrimary : styles.chipOutline
                      }`}
                    >
                      {chip.label}
                    </button>
                  ) : (
                    <span
                      key={chip.label}
                      className={`${styles.chip} ${
                        chip.variant === 'primary' ? styles.chipPrimary : styles.chipOutline
                      }`}
                    >
                      {chip.label}
                    </span>
                  )
                )}
              </div>
            ) : null}

            {heroFacts.length > 0 || catalogNumber ? (
              <div className={styles.heroFacts}>
                {catalogNumber ? (
                  <div className={styles.heroFact}>
                    <span>Catalog #</span>
                    <strong>{catalogNumber}</strong>
                  </div>
                ) : null}
                {heroFacts.map((fact) => (
                  <div className={styles.heroFact} key={fact.fqn}>
                    <span>{fact.label}</span>
                    <strong>{fact.value}</strong>
                  </div>
                ))}
              </div>
            ) : null}

            <div className={styles.mobileGalleryMount}>
              {brandConfig.mobileMediaDetails ? (
                <div className={`${styles.mediaTop} ${styles.mobileMediaDetails}`}>
                  {mediaCodeRow}
                  {gallery}
                  {mediaLinkRow}
                </div>
              ) : (
                <div className={styles.mediaTop}>{gallery}</div>
              )}
              {isUsVisitor ? (
                <div className={styles.mobileInventoryMessages}>{inventoryMessages}</div>
              ) : null}
              {hasExtraOptions ? (
                <div className={styles.mobileExtraOptions}>{extraOptionControls}</div>
              ) : null}
            </div>

            {brandConfig.leftSections.map((id) => (
              <React.Fragment key={id}>{sectionNodes[id]}</React.Fragment>
            ))}
          </div>
        </div>

        {brandConfig.belowSections.map((id) => (
          <React.Fragment key={id}>{sectionNodes[id]}</React.Fragment>
        ))}
      </div>

      <div className={`${styles.mobilePurchase} ${drawerOpen ? styles.mobileOpen : ''}`}>
        <div className={styles.mobileDrawer}>
          <button
            type="button"
            className={`${styles.mobileDrawerToggle} ${styles.mobileDrawerClose}`}
            onClick={() => setDrawerOpen(false)}
            aria-expanded={drawerOpen}
            tabIndex={drawerOpen ? 0 : -1}
          >
            <span className={styles.mobileSupportLabel}>See more</span>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 15l6-6 6 6" />
            </svg>
          </button>
          <div className={styles.mobileDrawerScroll}>
            {!isUsVisitor ? <p className={styles.mobileDrawerNote}>{distributorNote}</p> : null}
            {hasBulkButtons ? <div className={styles.mobileDrawerCtas}>{bulkButtons}</div> : null}
            <div className={styles.mobileSupportWrap}>
              <div className={styles.supportPanel}>{supportRows}</div>
            </div>
            <div className={styles.mobileBrandWrap}>{brandCard}</div>
          </div>
        </div>
        <div
          className={`${styles.mobileBar} ${styles.mobileBarActive} ${
            showMobileSample ? styles.mobileBarWithSample : ''
          }`}
        >
          <button
            type="button"
            className={`${styles.mobileDrawerToggle} ${styles.mobileBarToggle}`}
            onClick={() => setDrawerOpen(!drawerOpen)}
            aria-expanded={drawerOpen}
          >
            <span className={styles.mobileSupportLabel}>See more</span>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 15l6-6 6 6" />
            </svg>
          </button>

          {showMobileSample
            ? sampleCtas.map((cta) => (
                <Link key={cta.label} href={cta.href} className={styles.mobileSampleBtn}>
                  {cta.label}
                </Link>
              ))
            : null}

          <PdpMobileSizePicker
            options={variantOptions}
            selected={selectedVariant}
            showPrices={priceVisible}
            onChange={(value) => handleSelectOptionChange(selectOption, value)}
          />

          {isUsVisitor && showAddToCart ? (
            <>
              <button
                type="button"
                className={`${styles.mobileCartBtn} ${
                  algoliaQueryId ? 'add-to-cart-button-search' : 'add-to-cart-button'
                }`}
                onClick={() => handleAddToCart()}
                disabled={addToCart.isPending}
                data-insights-object-id={variationProductCode}
                data-insights-query-id={algoliaQueryId ? algoliaQueryId : undefined}
                data-insights-object-data={
                  algoliaObjectData ? JSON.stringify(algoliaObjectData) : undefined
                }
                data-insights-product-price={JSON.stringify(addtocartvalue)}
                data-insights-currency={JSON.stringify('USD')}
                data-insights-index="products"
              >
                {t('add-to-cart')}
              </button>
              <div className={styles.mobileFixedQty}>
                <button
                  type="button"
                  onClick={() => setQuantity(() => Math.max(minQty, shownQty - 1))}
                  aria-label="Decrease quantity"
                >
                  −
                </button>
                <span>{shownQty}</span>
                <button
                  type="button"
                  onClick={() =>
                    setQuantity(() =>
                      maxQuantity ? Math.min(maxQuantity, shownQty + 1) : shownQty + 1
                    )
                  }
                  aria-label="Increase quantity"
                >
                  +
                </button>
              </div>
            </>
          ) : skuStatusText === 'CustomCTA' || ousShowDistributorBtn ? (
            <Link
              href={ctaHref}
              className={`${styles.mobileCartBtn} ${
                algoliaQueryId ? 'custom-CTA-button-search' : 'custom-CTA-button'
              }`}
              data-insights-object-id={variationProductCode}
              data-insights-query-id={algoliaQueryId ? algoliaQueryId : undefined}
              data-insights-index="products"
            >
              {ousShowDistributorBtn ? t('distributors') : customCTALabel}
            </Link>
          ) : null}
        </div>
      </div>

      {validationOpen ? (
        <PDPValidationModal product={updatedProduct} onClose={() => setValidationOpen(false)} />
      ) : null}
    </div>
  )
}

export default PdpTemplate
