import React, { useSyncExternalStore } from 'react'

import { ArrowForwardIos } from '@mui/icons-material'
import { Box, Button, Typography, Card, CardMedia, SxProps, Theme } from '@mui/material'
import Link from 'next/link'

import { KiboImage } from '@/components/common'
import ProductCardBuyBox from '@/components/product/ProductHit/ProductCardBuyBox'
import { ProductCardLayoutStyles as CardLayout } from '@/components/product/ProductHit/ProductCardLayout.styles'
import {
  hasCardData,
  type ProductCardRecord,
} from '@/components/product/ProductHit/productCardState'
import { ProductHitGridViewStyles as ProductCardStyles } from '@/components/product/ProductHit/ProductHitGridView.styles'
import abcore from '@/public/Brand_Logo/abcore-logo.png'
import arista from '@/public/Brand_Logo/arista-logo.png'
import bethyl from '@/public/Brand_Logo/bethyl-logo.png'
import empirical from '@/public/Brand_Logo/empirical-logo.png'
import fortis from '@/public/Brand_Logo/fortis-logo.png'
import ipoc from '@/public/Brand_Logo/ipoc-logo.png'
import nanocomposix from '@/public/Brand_Logo/nanocomposix-logo.png'
import vector from '@/public/Brand_Logo/vector-logo.png'
import abcoreLogo from '@/public/BrandLogos/abcore_logo.png'
import aristaLogo from '@/public/BrandLogos/arista_logo.png'
import bethylLogo from '@/public/BrandLogos/bethyl_logo.png'
import empiricalLogo from '@/public/BrandLogos/empirical_logo.png'
import nanocomposixLogo from '@/public/BrandLogos/nanocomposix_logo.png'
import vectorLogo from '@/public/BrandLogos/vector_logo.png'
import DefaultImage from '@/public/noImage.png'

type Product = ProductCardRecord & {
  category_labels?: string | string[]
  __position: any
  __queryID: any
  formulation: any
  plp_citation_count: any
  validation_text: any
  trial_size_available: any
  format: any
  reactivity: any
  host: any
  conjugate: any
  applications: any
  product_name_variant: any
  brand: any
  slice_product: any
  parent_id: string
  product_images: any
  brand_code: string
  new_product: string
  plp_catalog_number: string
  new_variant_plp: string
  product_url: string
  objectID: string
  product_name: string
  sku: string
}

const brandImages: Record<string, string> = {
  arista: arista.src,
  bethyl: bethyl.src,
  abcore: abcore.src,
  empirical: empirical.src,
  nanocomposix: nanocomposix.src,
  vector: vector.src,
  ipoc: ipoc.src,
  fortis: fortis.src,
}

const pdpBrandLogos: Record<string, string> = {
  arista: aristaLogo.src,
  bethyl: bethylLogo.src,
  abcore: abcoreLogo.src,
  empirical: empiricalLogo.src,
  nanocomposix: nanocomposixLogo.src,
  vector: vectorLogo.src,
  ipoc: ipoc.src,
  fortis: fortis.src,
}

export type ProductView = 'grid' | 'list'

const DEFAULT_PRODUCT_VIEW: ProductView = 'grid'

let currentProductView: ProductView = DEFAULT_PRODUCT_VIEW
const productViewListeners = new Set<() => void>()

const getProductView = (): ProductView => currentProductView

const subscribeToProductView = (listener: () => void) => {
  productViewListeners.add(listener)
  return () => {
    productViewListeners.delete(listener)
  }
}

const setProductView = (view: ProductView) => {
  if (view === currentProductView) return
  currentProductView = view
  productViewListeners.forEach((listener) => listener())
}

export const useProductView = (): [ProductView, (view: ProductView) => void] => {
  const view = useSyncExternalStore(subscribeToProductView, getProductView, getProductView)
  return [view, setProductView]
}

const PRODUCT_VIEW_OPTIONS: { view: ProductView; label: string; icon: JSX.Element }[] = [
  {
    view: 'grid',
    label: 'Grid view',
    icon: (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="3" y="3" width="7" height="7" />
        <rect x="14" y="3" width="7" height="7" />
        <rect x="3" y="14" width="7" height="7" />
        <rect x="14" y="14" width="7" height="7" />
      </svg>
    ),
  },
  {
    view: 'list',
    label: 'List view',
    icon: (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M4 6h2M10 6h10M4 12h2M10 12h10M4 18h2M10 18h10" />
      </svg>
    ),
  },
]

export const ProductViewSwitch = ({ sx }: { sx?: SxProps<Theme> }): JSX.Element => {
  const [view, setView] = useProductView()

  return (
    <Box
      role="group"
      aria-label="Product view"
      data-testid="product-view-switch"
      sx={[ProductCardStyles.viewSwitch, ...(Array.isArray(sx) ? sx : [sx])]}
    >
      {PRODUCT_VIEW_OPTIONS.map((option) => (
        <Box
          key={option.view}
          component="button"
          type="button"
          aria-label={option.label}
          aria-pressed={view === option.view}
          onClick={() => setView(option.view)}
          sx={ProductCardStyles.viewSwitchButton}
        >
          {option.icon}
        </Box>
      ))}
    </Box>
  )
}

type ProductHitGridViewProps = {
  hit: Product
  algoliaIndex?: string
  position?: number
  dataInsideMethod?: string
  queryId?: string
}

const ProductHitGridView = ({
  hit,
  position,
  algoliaIndex,
  queryId,
  dataInsideMethod,
}: ProductHitGridViewProps): JSX.Element => {
  const isListView = useProductView()[0] === 'list'
  const placeholderImageUrl = DefaultImage,
    kiboImagesData = hit?.product_images,
    variationProductCode = hit?.sku,
    productCode = hit?.parent_id,
    title = hit?.product_name,
    variantProductName = hit?.product_name_variant,
    sliceValue = hit?.slice_product,
    ProductCatalogNumber = hit?.plp_catalog_number,
    brandLabel = hit?.brand,
    brand = hit?.brand_code,
    applications = hit?.applications,
    host = hit?.host,
    conjugate = hit?.conjugate,
    trialSizeAvailable = hit?.trial_size_available,
    validated = hit?.validation_text,
    formulation = hit?.formulation,
    citation = hit?.plp_citation_count,
    newProduct = hit?.new_product,
    newVariantProduct = hit?.new_variant_plp
  position = position ?? hit.__position

  const tags = [
    Array.isArray(applications) ? applications.join(', ') : applications,
    host,
    conjugate,
  ].filter(Boolean)

  const firstImage = hit?.product_images?.[0]
    ? `https://cdn-tp1.mozu.com/31165-m1/cms/files/${kiboImagesData[0]}`
    : typeof brand === 'string' && brand
    ? pdpBrandLogos[brand.toLowerCase()]
    : undefined

  let truncatedTitle = title && title.length > 30 ? `${title.substring(0, 30)}` : title
  const uniqueVal = `${
    sliceValue
      ? variationProductCode
      : ProductCatalogNumber !== undefined
      ? ProductCatalogNumber
      : brandLabel
  }`
  truncatedTitle = truncatedTitle + `${uniqueVal}`

  // Ensure Next.js <Link> gets a relative path — absolute URLs trigger a full page reload
  const productHref = (() => {
    const formatProductUrl = hit?.product_url.includes('libraries')
      ? hit?.product_url.toLowerCase()
      : hit?.product_url
    const url = formatProductUrl || '#'
    if (!url.startsWith('http')) return url
    try {
      return new URL(url).pathname + new URL(url).search + new URL(url).hash
    } catch {
      return url
    }
  })()

  const showBuyBox = hasCardData(hit)
  const catalogNumber = sliceValue ? variationProductCode : ProductCatalogNumber

  return (
    <>
      <Box
        sx={[
          ProductCardStyles.main,
          CardLayout.main,
          isListView ? ProductCardStyles.listMain : null,
        ]}
        data-id={hit.plp_catalog_number}
        className="product-card"
        data-index={algoliaIndex || 'products'}
      >
        <Card
          sx={[
            ProductCardStyles.cardRoot,
            CardLayout.cardRoot,
            isListView ? ProductCardStyles.listCardRoot : ProductCardStyles.gridCardRoot,
          ]}
          data-testid="product-card"
        >
          <Link
            href={`/product/${productCode}`}
            as={productHref}
            passHref
            data-testid="product-card-link"
            aria-label={title ? `View details for ${title}` : 'Product details'}
            data-insights-object-id={hit.objectID}
            data-insights-position={position !== undefined ? position : '1'}
            data-insights-query-id={queryId || hit.__queryID}
            data-insights-index={algoliaIndex || 'products'}
            data-insights-method={
              dataInsideMethod ||
              (queryId || hit.__queryID ? 'clickedObjectIDsAfterSearch' : 'clickedObjectIDs')
            }
            className={
              dataInsideMethod === 'clickedObjectIDsAfterSearch'
                ? 'product-card-search'
                : 'product-card'
            }
          >
            <Box className="product-card-body" sx={CardLayout.cardLinkBody}>
              <Box>
                {newProduct ? (
                  <Box sx={ProductCardStyles.newTag}>NEW!</Box>
                ) : newVariantProduct ? (
                  <Box
                    sx={ProductCardStyles.newVariantTag}
                    style={{
                      backgroundImage: `url('/NewVariantLogo.png')`,
                    }}
                  />
                ) : null}
              </Box>
              <CardMedia
                className="product-image"
                sx={[ProductCardStyles.cardMedia, CardLayout.cardMedia]}
              >
                <KiboImage
                  src={firstImage || placeholderImageUrl}
                  alt={truncatedTitle || 'no-image-alt'}
                  objectFit={firstImage ? 'contain' : 'none'}
                  data-testid="product-image"
                />
              </CardMedia>
              <Box
                sx={[
                  ProductCardStyles.cardContent,
                  CardLayout.cardContent,
                  newVariantProduct ? CardLayout.cardContentWithNewVariantTag : null,
                ]}
                className="product-info"
              >
                <Box sx={CardLayout.eyebrow}>
                  {brandLabel && (
                    <Typography
                      component="span"
                      className="product-brand"
                      sx={[ProductCardStyles.brandLabel, CardLayout.brandLabel]}
                    >
                      {brandLabel}
                    </Typography>
                  )}
                  {brandLabel && catalogNumber && (
                    <Box
                      component="span"
                      aria-hidden="true"
                      className="product-brand-separator"
                      sx={CardLayout.eyebrowSeparator}
                    >
                      ·
                    </Box>
                  )}
                  {catalogNumber && (
                    <Typography
                      component="span"
                      sx={[ProductCardStyles.catalogNum, CardLayout.catalogNum]}
                    >
                      {catalogNumber}
                    </Typography>
                  )}
                  {newProduct && (
                    <Box component="span" sx={ProductCardStyles.newTagInline}>
                      NEW!
                    </Box>
                  )}
                </Box>
                <Typography
                  component="p"
                  className="productNameStyle"
                  sx={[ProductCardStyles.productNameStyle, CardLayout.productNameStyle]}
                  tabIndex={0}
                >
                  {sliceValue ? variantProductName : title}
                </Typography>
                {tags.length > 0 && (
                  <Box
                    className="product-tags"
                    sx={[ProductCardStyles.tagsRow, CardLayout.tagsRow]}
                  >
                    {tags.map((tag, idx) => (
                      <Box
                        key={idx}
                        component="span"
                        sx={[ProductCardStyles.tagPill, CardLayout.tagPill]}
                      >
                        {tag}
                      </Box>
                    ))}
                  </Box>
                )}
                {(validated || trialSizeAvailable || citation || formulation) && (
                  <Box sx={[ProductCardStyles.badgeRow, CardLayout.badgeRow]}>
                    {validated && (
                      <Box sx={ProductCardStyles.badgeItem}>
                        <Typography
                          component="span"
                          sx={[
                            ProductCardStyles.badgeText,
                            { color: '#348345' },
                            CardLayout.badgeText,
                          ]}
                        >
                          Validated
                        </Typography>
                      </Box>
                    )}
                    {trialSizeAvailable && (
                      <Box sx={ProductCardStyles.badgeItem}>
                        <Typography
                          component="span"
                          sx={[
                            ProductCardStyles.badgeText,
                            { color: '#1468C8' },
                            CardLayout.badgeText,
                          ]}
                        >
                          Trial Size Available
                        </Typography>
                      </Box>
                    )}
                    {formulation && (
                      <Box sx={ProductCardStyles.badgeItem}>
                        <Typography
                          component="span"
                          sx={[
                            ProductCardStyles.badgeText,
                            { color: '#9E6C00' },
                            CardLayout.badgeText,
                          ]}
                        >
                          {formulation}
                        </Typography>
                      </Box>
                    )}
                    {citation && (
                      <Box sx={ProductCardStyles.badgeItem}>
                        <Typography
                          component="span"
                          sx={[
                            ProductCardStyles.badgeText,
                            { color: '#30299A' },
                            CardLayout.badgeText,
                          ]}
                        >
                          Citations ({citation})
                        </Typography>
                      </Box>
                    )}
                  </Box>
                )}
                {!showBuyBox && (
                  <Box
                    className="product-cta"
                    sx={[ProductCardStyles.ctaButton, CardLayout.ctaButton]}
                  >
                    <Button
                      component="span"
                      endIcon={<ArrowForwardIos sx={{ fontSize: '12px !important' }} />}
                      title="View product details"
                      aria-label="View product details"
                    >
                      View Details
                    </Button>
                  </Box>
                )}
              </Box>
            </Box>
          </Link>
          {showBuyBox && (
            <ProductCardBuyBox
              hit={hit}
              productHref={productHref}
              queryId={queryId || hit.__queryID}
              position={position}
              algoliaIndex={algoliaIndex}
            />
          )}
        </Card>
      </Box>
    </>
  )
}

export default ProductHitGridView
