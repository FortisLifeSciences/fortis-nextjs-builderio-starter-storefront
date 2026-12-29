import React, { useState, PropsWithChildren, useEffect, useRef } from 'react'

import Add from '@mui/icons-material/Add'
import Apps from '@mui/icons-material/Apps'
import ReorderRounded from '@mui/icons-material/ReorderRounded'
import {
  Grid,
  MenuItem,
  Box,
  Button,
  Link,
  Typography,
  Breadcrumbs,
  Stack,
  useMediaQuery,
} from '@mui/material'
import getConfig from 'next/config'
import { useTranslation } from 'next-i18next'

import { PLPStyles } from './ProductListingTemplate.styles'
import { FilterTiles, FullWidthDivider, KiboPagination, KiboSelect } from '@/components/common'
import { KiboBreadcrumbs } from '@/components/core'
import { ProductCard } from '@/components/product'
import ResourceProductCardGridView from '@/components/product/ProductCard/ResourceProductCardGridView'
import ProductCardListView, {
  ProductCardListViewProps,
} from '@/components/product/ProductCardListView/ProductCardListView'
import ResourceProductCardListView from '@/components/product/ProductCardListView/ResourceProductCardListView'
import {
  CategoryFacet,
  CategoryFilterByMobile,
  FacetList,
  FacetSkeleton,
} from '@/components/product-listing'
import type { CategoryFacetData } from '@/components/product-listing/CategoryFacet/CategoryFacet'
import { useAuthContext } from '@/context/AuthContext'
import { useProductCardActions, useUpdateRoutes } from '@/hooks'
import { productGetters } from '@/lib/getters'
import { uiHelpers } from '@/lib/helpers'
import type {
  BreadCrumb as BreadCrumbType,
  CategorySearchParams,
  ProductCustom,
  ProductProperties,
} from '@/lib/types'
import { measureImpression } from '@/lib/utils/google-tag-manager'

import type { Facet as FacetType, FacetValue, Product } from '@/lib/gql/types'

interface SortingValues {
  value: string
  id: string
  selected: boolean
}

export interface ProductListingTemplateProps extends PropsWithChildren<any> {
  breadCrumbsList: BreadCrumbType[]
  productListingHeader?: string
  facetList?: FacetType[]
  products?: Product[]
  sortingValues?: { options: SortingValues[]; selected: string }
  categoryFacet: CategoryFacetData
  totalResults: number
  isLoading?: boolean
  appliedFilters: FacetValue[]
  pageSize: number
  pageCount: number
  startIndex: number
  showQuickViewButton?: boolean
  isQuickViewModal?: boolean
  onSortItemSelection: (value: string) => void
  onPaginationChange?: (params?: CategorySearchParams) => void
  onInfiniteScroll?: () => void
}

// Component
const ProductListingTemplate = (props: ProductListingTemplateProps) => {
  const isMobile = useMediaQuery('(max-width:600px)')
  const {
    breadCrumbsList,
    productListingHeader,
    facetList,
    products,
    sortingValues,
    categoryFacet,
    totalResults,
    isLoading,
    appliedFilters,
    pageSize,
    pageCount,
    startIndex,
    onSortItemSelection,
    onPaginationChange,
    onInfiniteScroll,
    showQuickViewButton = true,
  } = props
  const { publicRuntimeConfig } = getConfig()
  const productsPerPageArray = publicRuntimeConfig.productListing.pageSize
  const productPerPage = pageSize || productsPerPageArray[0]

  const handleProductPerPage = (size: number) =>
    onPaginationChange?.({
      pageSize: Number(size),
    })

  const { getProductLink } = uiHelpers()
  const { updateRoute } = useUpdateRoutes()
  // const { addToCart } = useAddCartItem()

  const {
    checkProductInWishlist,
    handleAddToCart,
    handleWishList,
    isATCLoading,
    openProductQuickViewModal,
  } = useProductCardActions()

  const [showFilterBy, setFilterBy] = useState<boolean>(false)
  const [isListView, setIsListView] = useState<boolean>(!isMobile)
  const [enableIntObserver, setEnableIntObserver] = useState<boolean>(false)
  const { isAuthenticated, user } = useAuthContext()
  const { t } = useTranslation('common')
  // const { showModal } = useModalContext()

  useEffect(() => {
    setIsListView(!isMobile)
  }, [isMobile])

  const handleFilterBy = () => setFilterBy(!showFilterBy)

  const showCategoryFacet =
    categoryFacet.header ||
    (categoryFacet?.childrenCategories && categoryFacet?.childrenCategories?.length > 0)

  const handleClearAllFilters = () => {
    updateRoute('')
    window.scrollTo({
      top: window.scrollY,
      behavior: 'smooth',
    })
  }

  const handleSelectedTileRemoval = (selectedTile: string) => {
    updateRoute(selectedTile)
    window.scrollTo({
      top: window.scrollY,
      behavior: 'smooth',
    })
  }

  const productCardProps = (product: Product): ProductCardListViewProps => {
    const resourceType =
      product?.properties?.find((item: any) => item.attributeFQN === 'tenant~resourcetype')
        ?.values?.[0] ?? null
    const productProperties = product.properties as ProductProperties[]
    const properties = productGetters.getProperties(product) as ProductProperties[]
    const productCode = productGetters.getProductId(product)
    const sliceValue = product.sliceValue as string | undefined
    const resourceTypeName = productGetters.getResourceTypeName(properties)
    const productType = product?.productType as string | undefined
    const variationProductCode = productGetters.getVariationProductCode(product)
    const categoryCode = product?.categories?.[0]?.categoryCode as string | undefined
    const categoryName = product?.categories?.[0]?.content?.name as string | undefined
    const parentCategoryName = product?.categories?.[0]?.content?.name as string | undefined
    const seoFriendlyUrl = productGetters.getSeoFriendlyUrl(product)
    let listItemUrl =
      categoryCode !== undefined && seoFriendlyUrl
        ? `/products/${categoryCode}/${seoFriendlyUrl}/${productCode}`
        : `/product/${productCode}`
    listItemUrl = productType === 'Resources' ? `/product/${productCode}` : listItemUrl
    // Append query parameter if sliceValue is present
    if (product?.sliceValue) {
      const separator = listItemUrl.includes('?') ? '&' : '?' // Check if the URL already has query params
      listItemUrl += `${separator}sliceValue=${encodeURIComponent(product?.sliceValue)}`
    }
    return {
      productCode,
      properties,
      resourceTypeName,
      resourceType,
      categoryCode,
      categoryName,
      parentCategoryName,
      productType,
      variationProductCode,
      sliceValue,
      seoFriendlyUrl,
      productDescription: productGetters.getShortDescription(product),
      showQuickViewButton: showQuickViewButton,
      badge: productGetters.getBadgeAttribute(properties),
      productProperties,
      imageUrl:
        productGetters.getCoverImage(product) &&
        productGetters.handleProtocolRelativeUrl(productGetters.getCoverImage(product)),
      link: listItemUrl as string,
      kiboImagesData: product?.content?.productImages,
      price: t<string>('currency', {
        val: productGetters.getPrice(product).regular,
      }),
      ...(productGetters.getPrice(product).special && {
        salePrice: t<string>('currency', {
          val: productGetters.getPrice(product).special,
        }),
      }),
      priceRange: productGetters.getPriceRange(product),
      title: productGetters.getName(product),
      brand: productGetters.getBrandName(properties),
      newProduct: productGetters.getNewProductAttrName(properties),
      variantProductName: productGetters.getVariantProductAttributeName(properties),
      rating: productGetters.getRating(product),
      isInWishlist: checkProductInWishlist({
        productCode,
        variationProductCode,
      }),
      isShowWishlistIcon: !productGetters.isVariationProduct(product),
      isLoading: isLoading,
      isATCLoading,
      fulfillmentTypesSupported: product?.fulfillmentTypesSupported as string[],
      onAddOrRemoveWishlistItem: () => handleWishList(product as ProductCustom),
      onClickQuickViewModal: () => openProductQuickViewModal({ product: product as ProductCustom }),
      onClickAddToCart: (payload: any) => handleAddToCart(payload),
    }
  }

  const productRefs = useRef<(HTMLDivElement | null)[]>([])
  const [myParam, setMyParam] = useState<string | null>(null)

  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search)
    setMyParam(urlParams.get('startIndex'))
  }, [])

  useEffect(() => {
    if (products?.length === 0 || !enableIntObserver) return

    const pageType = window.location.pathname.includes('search')
      ? 'Search Page'
      : 'Product List Page'

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const productId = entry.target.getAttribute('data-id')
            let productPosition: any = entry.target.getAttribute('data-position')
            if (myParam !== null) {
              productPosition = parseInt(productPosition, 10) + parseInt(myParam, 10)
            }
            const product = products?.find((p) => p?.productCode === productId)

            if (product?.productCode) {
              const productCode = product?.productCode as string
              const categoryName = product?.categories?.[0]?.content?.name
                ? product?.categories?.[0]?.content?.name
                : 'NA'
              const productName = product?.content?.productName as string
              const brandValue = product?.properties?.find(
                (data: any) => data?.attributeFQN === 'tenant~brand'
              )
              const brandName = (brandValue?.values?.[0]?.stringValue as string) ?? null
              measureImpression(
                productCode,
                user?.userId,
                productName,
                categoryName,
                brandName,
                pageType,
                productPosition
              )
            }

            // Unobserve once it's viewed
            observer.unobserve(entry.target)
          }
        })
      },
      {
        threshold: 0.1, // When at least 50% of the product is visible in the viewport
      }
    )

    productRefs.current.forEach((el) => {
      if (el) observer.observe(el)
    })

    return () => {
      productRefs.current.forEach((el) => {
        if (el) observer.unobserve(el)
      })
    }
  }, [products, enableIntObserver])

  return (
    <>
      <Box sx={{ ...PLPStyles.breadcrumbsClass }}>
        <KiboBreadcrumbs breadcrumbs={breadCrumbsList} />
      </Box>
      {productListingHeader && !showFilterBy ? (
        <>
          <Typography variant="h1" sx={{ ...PLPStyles.categoryFacetHeader }}>
            {productListingHeader}
          </Typography>
          {/* <FullWidthDivider /> */}
        </>
      ) : null}
      {props.children}
      {!showFilterBy && (
        <Box>
          <Box sx={{ ...PLPStyles.mainSection }}>
            <Box sx={{ ...PLPStyles.sideBar }}>
              {showCategoryFacet && (
                <CategoryFacet categoryFacet={categoryFacet} breadcrumbs={breadCrumbsList} />
              )}
              {isLoading && (
                <Stack gap={0.5}>
                  {Array.from(Array(3)).map((_, index) => (
                    <FacetSkeleton key={index} />
                  ))}
                </Stack>
              )}
              {!isLoading && (
                <FacetList
                  facetList={facetList}
                  showSearchAndCount={false}
                  onFilterByClose={handleFilterBy}
                  appliedFilters={appliedFilters}
                  onSelectedTileRemoval={handleSelectedTileRemoval}
                />
              )}
              {/* As per WEB-1117, this code is being commented out. */}
              {/* <Box pt={4} textAlign={'center'}>
                <Button
                  variant="contained"
                  color="secondary"
                  sx={{
                    color: '#30299A',
                    fontFamily: 'Poppins',
                    fontSize: '16px',
                    fontStyle: 'normal',
                    fontWeight: '500',
                    lineHeight: '24px',
                    width: 'auto',
                    backgroundColor: '#fff',
                    textAlign: 'center',
                    borderRadius: '0px 26px',
                    border: '1px solid #30299A',
                    padding: '12px 18px',
                    '&:hover': {
                      backgroundColor: '#E3E2FF;',
                      border: '1px solid #E3E2FF',
                    },
                  }}
                  onClick={handleClearAllFilters}
                >
                  {t('reset-filters')}
                </Button>
              </Box> */}
            </Box>

            <Box id="product-listing-section" sx={{ ...PLPStyles.plpGrid }}>
              <Box sx={{ ...PLPStyles.navBar }}>
                <Box sx={{ ...PLPStyles.navBarMain }}>
                  <Box sx={{ ...PLPStyles.navBarView }}>
                    <Box
                      onClick={() => setIsListView(true)}
                      title="List View"
                      sx={{ cursor: 'pointer' }}
                      tabIndex={0}
                    >
                      <ReorderRounded fontSize="medium" {...(isListView && { color: 'primary' })} />
                    </Box>
                    <Box
                      onClick={() => setIsListView(false)}
                      title="Grid View"
                      sx={{ cursor: 'pointer' }}
                      tabIndex={0}
                    >
                      <Apps fontSize="medium" {...(!isListView && { color: 'primary' })} />
                    </Box>
                    {!isLoading && onPaginationChange && (
                      <Box display="flex" pr={4} ml="auto">
                        {/* <Typography
                          variant="body1"
                          color="text.primary"
                          sx={{ marginRight: '1rem' }}
                        >
                          {t('view')}
                        </Typography> */}
                        {productsPerPageArray.length > 1 && (
                          <Breadcrumbs separator={'|'}>
                            {productsPerPageArray?.map((item: number) => {
                              return (
                                <Typography
                                  key={item}
                                  variant="body2"
                                  color={item == productPerPage ? 'text.primary' : 'text.secondary'}
                                  fontWeight={item == productPerPage ? 'bold' : 'normal'}
                                  aria-label="breadcrumb-link"
                                  sx={{ cursor: 'pointer' }}
                                  onClick={() => handleProductPerPage(item)}
                                >
                                  {item}
                                </Typography>
                              )
                            })}
                          </Breadcrumbs>
                        )}
                      </Box>
                    )}
                  </Box>

                  <Box sx={{ ...PLPStyles.navBarSort }}>
                    <Box sx={{ ...PLPStyles.sorting }}>
                      <Typography component="span" sx={{ ...PLPStyles.navBarLabel }}>
                        {t('sort')}
                      </Typography>
                      <KiboSelect
                        name="sort-plp"
                        sx={{
                          color: '#2B2B2B',
                          fontFamily: 'Poppins',
                          fontSize: '14px',
                          fontStyle: 'normal',
                          fontWeight: '400',
                          lineHeight: '20px',
                        }}
                        value={sortingValues?.selected}
                        onChange={(_name, value) => onSortItemSelection(value)}
                      >
                        {sortingValues?.options?.map((sortingVal) => (
                          <MenuItem
                            sx={{
                              color: '#2B2B2B',
                              fontFamily: 'Poppins',
                              fontSize: '14px',
                              fontStyle: 'normal',
                              fontWeight: '400',
                              lineHeight: '20px',
                            }}
                            key={sortingVal?.id}
                            value={sortingVal?.id}
                          >
                            {sortingVal?.value}
                          </MenuItem>
                        ))}
                      </KiboSelect>
                    </Box>
                    <Box sx={{ ...PLPStyles.filterBy }}>
                      <Button
                        variant="outlined"
                        endIcon={<Add fontSize="small" />}
                        sx={{ ...PLPStyles.filterByButton }}
                        onClick={handleFilterBy}
                      >
                        {t('filter-by')}
                      </Button>
                    </Box>
                  </Box>
                </Box>
              </Box>
              {!isLoading && (
                <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                  <Box sx={{ display: 'flex', margin: '1rem 0 0 1rem' }}>
                    {appliedFilters?.length > 0 && (
                      <FilterTiles
                        appliedFilters={appliedFilters}
                        onSelectedTileRemoval={handleSelectedTileRemoval}
                      >
                        <Link sx={{ ...PLPStyles.clearAllButton }} onClick={handleClearAllFilters}>
                          {t('clear-all-filters')}
                        </Link>
                      </FilterTiles>
                    )}
                  </Box>
                  <Box sx={{ ...PLPStyles.totalResults }} pb={1}>
                    {t('no-of-products', { count: totalResults })}
                  </Box>
                </Box>
              )}

              <Grid container sx={{ flexWrap: 'wrap', rowGap: 2 }}>
                {isLoading &&
                  Array.from(Array(12)).map((_, ind) => {
                    return (
                      <Grid
                        key={ind}
                        display={'flex'}
                        justifyContent="center"
                        item
                        lg={4}
                        md={4}
                        sm={4}
                        xs={6}
                      >
                        <ProductCard isLoading={isLoading} link="#" />
                      </Grid>
                    )
                  })}
                {products?.map((product, index) => {
                  return (
                    <Grid
                      key={`${productGetters.getProductId(product)}-${index}`}
                      item
                      display={'flex'}
                      justifyContent={'center'}
                      lg={isListView ? 12 : 4}
                      md={isListView ? 12 : 4}
                      sm={isListView ? 12 : 4}
                      xs={isListView ? 12 : 6}
                    >
                      {isListView ? (
                        product?.productType === 'Resources' ? (
                          isMobile ? (
                            <ResourceProductCardGridView
                              {...productCardProps(product)}
                              data-id={product?.productCode}
                              data-position={index}
                            />
                          ) : (
                            <ResourceProductCardListView
                              {...productCardProps(product)}
                              data-id={product?.productCode}
                              data-position={index}
                              position={index}
                            />
                          )
                        ) : isMobile ? (
                          <ProductCard
                            {...productCardProps(product)}
                            ref={(el) => (productRefs.current[index] = el)}
                            data-id={product?.productCode}
                            data-position={index}
                            setEnableIntObserver={setEnableIntObserver}
                          />
                        ) : (
                          <ProductCardListView
                            {...productCardProps(product)}
                            ref={(el) => (productRefs.current[index] = el)}
                            data-id={product?.productCode}
                            data-position={index}
                            position={index}
                            setEnableIntObserver={setEnableIntObserver}
                          />
                        )
                      ) : product?.productType === 'Resources' ? (
                        <ResourceProductCardGridView
                          {...productCardProps(product)}
                          data-id={product?.productCode}
                          data-position={index}
                        />
                      ) : (
                        <ProductCard
                          {...productCardProps(product)}
                          ref={(el) => (productRefs.current[index] = el)}
                          data-id={product?.productCode}
                          data-position={index}
                          setEnableIntObserver={setEnableIntObserver}
                        />
                      )}
                    </Grid>
                  )
                })}
              </Grid>
              {!isLoading && (
                <Box>
                  <Box
                    sx={{ ...PLPStyles.productResults, color: 'grey.900', margin: '56px 0 12px 0' }}
                  >
                    {t('products-to-show', {
                      m: `${pageSize < totalResults ? pageSize : totalResults}`,
                      n: `${totalResults}`,
                    })}
                  </Box>
                  {pageSize < totalResults && onInfiniteScroll && (
                    <Box sx={{ ...PLPStyles.productResults }}>
                      <Button
                        id="show-more-button"
                        sx={{ ...PLPStyles.showMoreButton }}
                        variant="outlined"
                        onClick={onInfiniteScroll}
                      >
                        {t('show-more')}
                      </Button>
                    </Box>
                  )}

                  {!isLoading && onPaginationChange && (
                    <Box display={'flex'} justifyContent={'center'} width="100%" py={10}>
                      <KiboPagination
                        count={pageCount}
                        startIndex={startIndex}
                        pageSize={productPerPage}
                        onPaginationChange={onPaginationChange}
                      />
                    </Box>
                  )}
                </Box>
              )}
            </Box>
          </Box>
        </Box>
      )}

      {showFilterBy && (
        <Box sx={{ ...PLPStyles.filterByMobile }}>
          <CategoryFilterByMobile
            facetList={facetList}
            header={productListingHeader}
            totalResults={totalResults}
            isLoading={isLoading}
            appliedFilters={appliedFilters}
            onClearAllFilters={handleClearAllFilters}
            onFilterByClose={handleFilterBy}
            breadCrumbsList={breadCrumbsList}
            onSelectedTileRemoval={handleSelectedTileRemoval}
          />
        </Box>
      )}
    </>
  )
}

export default ProductListingTemplate
