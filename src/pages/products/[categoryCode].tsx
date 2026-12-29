import React, { useState, useEffect, useRef, PropsWithChildren, useCallback } from 'react'

import { BuilderComponent, builder } from '@builder.io/react'
import { setPixelProperties } from '@builder.io/utils'
import { FilterList } from '@mui/icons-material'
import { Box, Button, IconButton, useMediaQuery } from '@mui/material'
import { useTheme } from '@mui/material/styles'
import { algoliasearch } from 'algoliasearch'
import getConfig from 'next/config'
import Head from 'next/head'
import { useRouter } from 'next/router'
import { useTranslation } from 'next-i18next'
import { serverSideTranslations } from 'next-i18next/serverSideTranslations'
import {
  InstantSearch,
  useInfiniteHits,
  useConfigure,
  DynamicWidgets,
  useClearRefinements,
  useCurrentRefinements,
  Hits,
  Pagination,
  useInstantSearch,
} from 'react-instantsearch-hooks-web'

import { FullWidthDivider } from '@/components/common'
import { PLPStyles } from '@/components/page-templates/ProductListingTemplate/ProductListingTemplate.styles'
import { ProductHitGridView, ProductViewSwitch, useProductView } from '@/components/product'
import CustomRefinementList from '@/components/product/AlgoliaFacets/CustomRefinementList'
import CustomSortBy from '@/components/product/AlgoliaFacets/CustomSortBy'
import DesktopRefinement from '@/components/product/AlgoliaFacets/DesktopRefinment'
import PLPSearchBox from '@/components/product/AlgoliaFacets/PLPSearchBox'
import useCategorySearchHistory from '@/components/product/AlgoliaFacets/useCategorySearchHistory'
import {
  getStaticSearchableFacets,
  productIndex,
  searchClient,
  instantSearchClient,
} from '@/lib/api/util/algolia'
import { hasAnalyticsConsent, onConsentChange } from '@/lib/consent/consent'
import { getFacetLabel } from '@/lib/helpers/facetMapping'
import type { MetaData, PageWithMetaData } from '@/lib/types'
import { extractBuilderSchema } from '@/lib/utils/extract-builder-schema'
import { renderSchemaMarkup } from '@/lib/utils/generate-schema-markup'

import type { BaseHit } from 'instantsearch.js'
import type {
  GetStaticPathsResult,
  GetStaticPropsContext,
  GetStaticPropsResult,
  NextPage,
} from 'next'

interface CategoryPageType extends PageWithMetaData {
  seoFriendlyUrl?: string
  categoryCode?: string
  section?: any
  schemaJson?: string
  facets: Record<string, any>
  searchableAttributes: any
}

interface RefinementListItem {
  label: string
  value: string
  count: number
  isRefined: boolean
}

const { publicRuntimeConfig } = getConfig()
const apiKey = publicRuntimeConfig?.builderIO?.apiKey

builder.init(apiKey)

type CategoryCombineMapping = Record<string, string[]>

const getLibraryCategoryCombineMapping = (): CategoryCombineMapping => {
  try {
    return JSON.parse(process.env.NEXT_PUBLIC_CATEGORY_COMBINE_MAPPING || '{}')
  } catch (error) {
    console.error('Invalid library category combine mapping:', error)
    return {}
  }
}

const getCategoryFacetFilters = (categoryCode: string): string[][] => {
  const normalizedCategory = categoryCode.toLowerCase()

  const mapping = getLibraryCategoryCombineMapping()
  const additionalCategories = mapping[normalizedCategory] || []

  const categories = [
    normalizedCategory,
    ...additionalCategories.map((category) => category.toLowerCase()),
  ]

  return [categories.map((category) => `category_pages:${category}`)]
}

function getMetaData(data: unknown): MetaData {
  const d = (data || {}) as Record<string, unknown>
  const title = typeof d['title'] === 'string' ? (d['title'] as string) : null
  const description = typeof d['description'] === 'string' ? (d['description'] as string) : null
  const keywords =
    typeof d['metaTagKeywords'] === 'string' ? (d['metaTagKeywords'] as string) : null
  const canonicalUrl =
    typeof d['canonical'] === 'string'
      ? (d['canonical'] as string)
      : typeof d['canonicalUrl'] === 'string'
      ? (d['canonicalUrl'] as string)
      : null
  const robots = d['noIndex'] === true ? 'noindex,nofollow' : null

  return {
    title,
    description,
    keywords,
    canonicalUrl,
    robots,
  }
}
// function getMetaData(data: any): MetaData {
//   return {
//     title: data?.title || null,
//     description: data?.description || null,
//     keywords: data?.metaTagKeywords || null,
//     canonicalUrl: null,
//     robots: null,
//   }
// }

export async function getStaticPaths() {
  try {
    const response = await productIndex.search('', {
      facets: ['category_pages'],
    })

    // const categories = response?.facets?.category_pages
    //updated for alogia version update -WEB-1657
    const categories = (response?.facets as Record<string, Record<string, number>>)?.category_pages

    const paths = categories
      ? Object.keys(categories).map((categoryCode) => ({
          params: { categoryCode },
        }))
      : []

    return { paths, fallback: 'blocking' }
  } catch (error) {
    console.error('getStaticPaths error:', error)
    return { paths: [], fallback: 'blocking' }
  }
}
// updated start for WEB-1733
const CATEGORY_CACHE_TTL = 60 * 60 * 1000
let validCodes: Set<string> | null = null
let validCodesAt = 0

async function isValidCategory(code: string) {
  if (!validCodes || Date.now() - validCodesAt > CATEGORY_CACHE_TTL) {
    const res = await productIndex.search('', {
      hitsPerPage: 0,
      facets: ['category_pages'],
      maxValuesPerFacet: 1000,
    })
    const categoryFacets = (res?.facets as Record<string, Record<string, number>>)?.category_pages
    if (categoryFacets && Object.keys(categoryFacets).length) {
      validCodes = new Set(Object.keys(categoryFacets).map((c) => c.toLowerCase()))
      validCodesAt = Date.now()
    }
  }
  if (!validCodes) return true // facet fetch failed — don't 404 the whole site
  return validCodes.has(String(code || '').toLowerCase())
}
// updated end for WEB-1733

function resolveLocalizedDeep(node: any, locale = 'Default'): any {
  if (Array.isArray(node)) return node.map((n) => resolveLocalizedDeep(n, locale))
  if (node && typeof node === 'object') {
    if (typeof node['@type'] === 'string' && node['@type'].includes('LocalizedValue')) {
      return node[locale] ?? node['Default'] ?? ''
    }
    const out: Record<string, any> = {}
    for (const k of Object.keys(node)) out[k] = resolveLocalizedDeep(node[k], locale)
    return out
  }
  return node
}
export async function getStaticProps(
  context: GetStaticPropsContext
): Promise<GetStaticPropsResult<CategoryPageType>> {
  const { locale, params } = context
  const { publicRuntimeConfig } = getConfig()
  const { categoryCode } = params as { categoryCode: string }
  // Updated start for WEB-1733: reject unknown slugs before any Builder.io or Algolia request
  if (!(await isValidCategory(categoryCode))) {
    return { notFound: true, revalidate: 3600 }
  }
  // Updated end for WEB-1733
  const categoryTopSection = publicRuntimeConfig?.builderIO?.modelKeys?.categoryTopSection || ''
  const builderSection = await builder
    .get(categoryTopSection, {
      userAttributes: { slug: `category-${categoryCode}`, urlPath: `/products/${categoryCode}` },
    })
    .promise()

  const cleanSection = builderSection
    ? resolveLocalizedDeep(builderSection, locale || 'Default')
    : null
  if (cleanSection) setPixelProperties(cleanSection, { alt: '' })
  //updated for WEB-1657 - algolia version update
  //const { hits: products, facets } = await productIndex.search('', {
  //filters: `category_pages:${categoryCode}`,
  //facets: ['*'],
  //})

  const result = await productIndex.search('', {
    facetFilters: getCategoryFacetFilters(categoryCode),
    facets: ['*'],
  })
  // INVALID CATEGORY -> 404
  if (!result.hits || result.hits.length === 0) {
    return {
      notFound: true,
    }
  }
  const facets = (result.facets as Record<string, Record<string, number>>) || {}

  const searchableAttributes = getStaticSearchableFacets()

  const { schemaJson } = extractBuilderSchema(cleanSection)

  return {
    props: {
      categoryCode,
      schemaJson: schemaJson || '',
      metaData: getMetaData(cleanSection?.data),
      section: cleanSection || null,
      ...(await serverSideTranslations(locale as string, ['common'])),
      facets,
      searchableAttributes,
    } as CategoryPageType,
    revalidate: 60,
  }
}

const MyHitsComponent = ({
  analyticsConsent,
  categoryCode,
  facets,
  searchableAttributes,
  savedScrollY,
}: {
  analyticsConsent: boolean
  categoryCode: string
  facets: any
  searchableAttributes: any
  savedScrollY?: number
}) => {
  const infiniteHits = useInfiniteHits<BaseHit>(),
    results = infiniteHits.results,
    theme = useTheme(),
    isMobile = useMediaQuery(theme.breakpoints.down('md'))
  const { t } = useTranslation('common')
  const { status } = useInstantSearch()

  const algoliaQueryId = localStorage.getItem('algoliaQueryId')
  if (algoliaQueryId || algoliaQueryId !== '') {
    localStorage.setItem('algoliaQueryId', '')
  }
  const [isFilterOpen, setIsFilterOpen] = useState(false)
  const [productView] = useProductView()
  const hasRestoredScroll = useRef(false)
  const isRestoringSavedScroll = useRef(savedScrollY !== undefined)
  const currentRefinements = useCurrentRefinements().items
  const refinementSignature = JSON.stringify(
    currentRefinements.map(({ attribute, refinements }) => [
      attribute,
      refinements.map(({ value }) => value),
    ])
  )
  const previousRefinementSignature = useRef(refinementSignature)

  const { publicRuntimeConfig } = getConfig()
  const algoliaFacets = facets
  const facetKeys = Object.keys(algoliaFacets || {})
  const categoryCodeVal = categoryCode
  useConfigure({
    hitsPerPage: 15,
    facetFilters: getCategoryFacetFilters(categoryCode),
    clickAnalytics: analyticsConsent,
  } as any)

  const shouldScrollToResults = useRef(false)

  useEffect(() => {
    if (hasRestoredScroll.current || savedScrollY === undefined) return
    if (status !== 'idle') return
    const hasHits = infiniteHits.hits.length > 0
    let tries = 0
    let frame = 0

    const tryRestore = () => {
      const maxScroll = document.documentElement.scrollHeight - window.innerHeight
      const pageIsTallEnough = maxScroll >= savedScrollY

      if (pageIsTallEnough || tries >= 60) {
        if (hasHits || pageIsTallEnough) {
          window.scrollTo({ top: savedScrollY, behavior: 'auto' })
        }
        hasRestoredScroll.current = true
        isRestoringSavedScroll.current = false
        return
      }
      tries += 1
      frame = window.requestAnimationFrame(tryRestore)
    }

    frame = window.requestAnimationFrame(tryRestore)
    return () => window.cancelAnimationFrame(frame)
  }, [infiniteHits.hits.length, savedScrollY, status])

  useEffect(() => {
    if (isFilterOpen || !shouldScrollToResults.current) return

    shouldScrollToResults.current = false
    document.getElementById('product-listing-section')?.scrollIntoView({
      behavior: 'smooth',
      block: 'start',
    })
  }, [isFilterOpen])

  useEffect(() => {
    if (isRestoringSavedScroll.current) {
      previousRefinementSignature.current = refinementSignature
      return
    }

    if (previousRefinementSignature.current === refinementSignature) return

    previousRefinementSignature.current = refinementSignature
    if (isMobile) return

    document.getElementById('product-listing-section')?.scrollIntoView({
      behavior: 'smooth',
      block: 'start',
    })
  }, [isMobile, refinementSignature])

  const onFilterByClose = () => {
    shouldScrollToResults.current = true
    setIsFilterOpen(false)
  }

  function FallbackComponent({ attribute }: { attribute: string }) {
    return (
      <Box
        className="ais-Panel"
        sx={{ ...PLPStyles.Facetpanel, borderBottom: '1px solid #EAEAF1' }}
      >
        <Box
          className="ais-Panel-header"
          style={{
            padding: '16px 0',
          }}
        >
          <span
            style={{
              fontFamily: 'Poppins',
              fontWeight: 800,
              fontSize: '12.5px',
              lineHeight: '20px',
              letterSpacing: '0.5px',
              textTransform: 'uppercase',
              verticalAlign: 'middle',
              color: '#1B1A24',
            }}
          >
            {getFacetLabel(attribute)}
          </span>
        </Box>

        <div className="ais-Panel-body" style={{ padding: '0px 0px 16px 0px' }}>
          <CustomRefinementList attribute={attribute} searchableAttributes={searchableAttributes} />
        </div>
      </Box>
    )
  }

  const handlePaginationClick = () => {
    const facetElement = document.querySelector('.FacetSection')
    if (facetElement) {
      facetElement.scrollIntoView({ behavior: 'smooth' })
    }
  }

  const sortingOptions = [
    { label: 'Relevance', value: 'products' },
    { label: 'Featured', value: 'products_relevance' },
    { label: 'Citation Count', value: 'products_citation_count' },
  ]

  return (
    <div style={{ display: isMobile ? 'block' : 'flex', fontSize: '16px', fontFamily: 'Poppins' }}>
      <Box
        sx={{
          display: {
            xs: 'block',
            md: 'none',
          },
        }}
      ></Box>
      {/* Left Column – Filters */}

      <Box
        className="FacetSection"
        id="facetView"
        sx={{
          display: 'flex',
          flexDirection: 'column', // Make vertical layout
          width: {
            xs: isFilterOpen ? '100%' : '0',
            md: '250px',
          },
          flexShrink: 0,
          padding: {
            xs: '0',
            md: '20px 0',
          },
          overflow: 'hidden',
          transition: 'all 0.3s ease',
          backgroundColor: {
            xs: '#fff',
            md: 'transparent',
          },
          position: {
            xs: 'absolute',
            md: 'static',
          },
          zIndex: {
            xs: 1200,
            md: 'auto',
          },
          height: {
            xs: 'auto',
            md: 'auto',
          },
          boxShadow: {
            xs: isFilterOpen ? 3 : 0,
            md: 0,
          },
          ...PLPStyles.FacetSection,
        }}
      >
        <Box
          sx={{ flex: 1, overflow: 'hidden', ...PLPStyles.FacetsContainer }}
          className="FacetsContainer"
        >
          {!isMobile && (
            <Box className="FacetsInnerContainer" sx={{ ...PLPStyles.FacetsInnerContainer }}>
              <Box sx={{ borderBottom: '1px solid #EAEAF1', paddingBottom: '16px' }}>
                <PLPSearchBox />
              </Box>
              <DynamicWidgets fallbackComponent={FallbackComponent} />
            </Box>
          )}
          {isMobile && (
            <Box sx={{ display: { md: 'none' } }}>
              <FullWidthDivider />
              <Box sx={{ ...PLPStyles.navBarMainMobile }}>
                <Button
                  variant="contained"
                  color="secondary"
                  sx={{ textTransform: 'capitalize' }}
                  onClick={onFilterByClose}
                >
                  Hide Filters
                </Button>
                <Box sx={{ ...PLPStyles.upperTotal }}>
                  {t('no-of-products', { count: results?.nbHits ?? 0 })}
                </Box>
              </Box>
              <FullWidthDivider />
              <Box sx={{ padding: '0 32px' }}>
                <PLPSearchBox />
              </Box>
              <DynamicWidgets fallbackComponent={FallbackComponent} />
              {isFilterOpen && (
                <Box sx={{ mt: 'auto', ...PLPStyles.filterByMobileButtons }}>
                  <FilterControls onClose={onFilterByClose} />
                </Box>
              )}
              <Box sx={{ ...PLPStyles.lowerTotal }}>
                {results?.nbHits && <Box>{t('results', { count: results?.nbHits ?? 0 })}</Box>}
              </Box>
            </Box>
          )}
        </Box>
      </Box>

      {/* Right Column – Results */}
      <Box
        sx={{
          flex: 1,
          display: {
            xs: isFilterOpen ? 'none' : 'block',
            md: 'block',
          },
          padding: { xs: '20px 16px 0', md: '20px 0 20px 34px' },
        }}
        id="productHitsView"
      >
        <Box id="product-listing-section" sx={{ ...PLPStyles.plpGrid }}>
          <Box sx={{ display: 'flex' }}>
            <DesktopRefinement />
          </Box>
          <Box
            sx={{
              display: 'flex',
              flexDirection: { xs: 'column', md: 'row' },
              justifyContent: 'space-between',
              alignItems: { xs: 'stretch', md: 'center' },
              gap: 1,
            }}
          >
            <Box sx={{ ...PLPStyles.totalResults, marginTop: 0 }}>
              {t('no-of-products', { count: results?.nbHits ?? 0 })}
            </Box>
            <Box
              sx={{
                display: 'flex',
                flexWrap: { xs: 'wrap', md: 'nowrap' },
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: { xs: '6px', md: 0 },
              }}
            >
              <Box sx={{ ...PLPStyles.filterBy, minWidth: 'auto', marginTop: 0 }}>
                <IconButton
                  onClick={() => setIsFilterOpen(!isFilterOpen)}
                  aria-label="Filter By"
                  title="Filter By"
                  sx={{
                    border: '1px solid #EAEAF1',
                    borderRadius: '9px',
                    width: '39px',
                    height: '39px',
                    color: '#1B1A24',
                    '&:hover': {
                      backgroundColor: '#F6F6FA',
                      borderColor: '#C9C7D6',
                    },
                  }}
                >
                  <FilterList fontSize="small" />
                </IconButton>
              </Box>
              <CustomSortBy items={sortingOptions} />
              <ProductViewSwitch sx={{ marginLeft: { xs: 'auto', md: '12px' } }} />
            </Box>
          </Box>
          <Box
            className={`product-grid-view${productView === 'list' ? ' is-list-view' : ''}`}
            sx={{ marginLeft: '0 !important', marginTop: '18px' }}
          >
            <Hits hitComponent={ProductHitGridView} />
          </Box>
        </Box>
        <Box className="AlgoliaPagination" sx={{ textAlign: 'center', marginTop: 2 }}>
          <Pagination onClick={handlePaginationClick} />
        </Box>
      </Box>
    </div>
  )
}

const CategoryPage: NextPage<CategoryPageType> = (props) => {
  const { section } = props
  const router = useRouter()
  const { publicRuntimeConfig } = getConfig()
  const categoryCode = (props.categoryCode as string) || (router.query.categoryCode as string)
  const { initialUiState, onStateChange, savedScrollY } = useCategorySearchHistory(categoryCode)
  const facets = props.facets
  const searchableAttributes = props.searchableAttributes
  const [analyticsConsent, setAnalyticsConsent] = useState(false)

  useEffect(() => {
    const syncConsent = () => setAnalyticsConsent(hasAnalyticsConsent())
    syncConsent()
    return onConsentChange(syncConsent)
  }, [])

  // Server-side metadata: prefer explicit metaData prop, fall back to builder page/section data
  const metaSource = props.metaData || section?.data || {}
  const metaTitle =
    metaSource?.title || section?.data?.title || publicRuntimeConfig?.metaData?.defaultTitle || null
  const metaDescription =
    metaSource?.description ||
    section?.data?.description ||
    publicRuntimeConfig?.metaData?.defaultDescription ||
    null
  const metaImage = metaSource?.image || section?.data?.image || null
  const metaKeywords = metaSource?.keywords || section?.data?.metaTagKeywords || null
  const canonicalUrl =
    metaSource?.canonicalUrl ||
    section?.data?.canonicalUrl ||
    `${publicRuntimeConfig?.baseUrl || ''}products/${categoryCode}`

  useEffect(() => {
    window.dataLayer = window.dataLayer || []

    // Pushing a clean 'Algolia Filter View' event to GTM
    window.dataLayer.push({
      event: 'Algolia Filter View',
      algoliaFilters: [],
    })
  }, [])

  return (
    <>
      <Head>
        {/* marker to indicate server-side page meta is present */}
        {metaTitle && <meta name="ssr-meta" data-ssr-meta="true" content="true" />}
        {metaTitle && <title>{metaTitle}</title>}
        {metaDescription && <meta name="description" content={metaDescription} />}
        {metaKeywords && <meta name="keywords" content={metaKeywords} />}
        {metaImage && <meta property="og:image" content={metaImage} />}
        {metaTitle && <meta property="og:title" content={metaTitle} />}
        {metaDescription && <meta property="og:description" content={metaDescription} />}
        {canonicalUrl && <link rel="canonical" href={canonicalUrl} />}
        {props.schemaJson && renderSchemaMarkup(props.schemaJson)}
      </Head>
      <BuilderComponent
        model={publicRuntimeConfig?.builderIO?.modelKeys?.categoryTopSection}
        content={props.section}
      />

      <InstantSearch
        key={categoryCode}
        searchClient={instantSearchClient}
        indexName="products"
        initialUiState={initialUiState}
        onStateChange={onStateChange}
        insights={
          analyticsConsent
            ? {
                onEvent(event) {
                  const { widgetType, eventType, payload, hits } = event
                  const objectIDs = hits?.map((hit) => hit.objectID)
                  if (widgetType === 'ais.hits' && eventType === 'view') {
                    if ((window as any).dataLayer) {
                      window.dataLayer.push({
                        event: 'Hits Viewed',
                        algoliaObjectIds: objectIDs,
                        algoliaIndex: 'products',
                      })
                    }
                  }
                },
              }
            : false
        }
      >
        <MyHitsComponent
          analyticsConsent={analyticsConsent}
          categoryCode={categoryCode}
          facets={facets}
          searchableAttributes={searchableAttributes}
          savedScrollY={savedScrollY}
        />
      </InstantSearch>
    </>
  )
}
// Create a subcomponent that uses the hooks
const FilterControls = ({ onClose }: { onClose: () => void }) => {
  const { t } = useTranslation('common')
  const { refine: clearFilters } = useClearRefinements()
  const { items: appliedFilters } = useCurrentRefinements()

  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'row',
        justifyContent: 'space-around',
        padding: '0 1rem 1rem 1rem',
        //borderTop: '1px solid #ddd',
        backgroundColor: '#fff',
      }}
    >
      <Button
        variant="contained"
        color="secondary"
        sx={{ textTransform: 'capitalize' }}
        disabled={appliedFilters.length === 0}
        onClick={() => clearFilters()}
      >
        {t('clear-all')}
      </Button>
      <Button
        variant="contained"
        color="primary"
        sx={{ textTransform: 'capitalize', backgroundColor: 'rgb(76, 71, 196)' }}
        onClick={onClose}
      >
        {t('view-results')}
      </Button>
    </Box>
  )
}

export default CategoryPage
