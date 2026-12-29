import { GetServerSideProps } from 'next'

import { apiAuthClient } from '@/lib/api/util/api-auth-client'
import { getCachedSitemap, setCachedSitemap } from '@/lib/sitemapCache'

import { ProductSearchRandomAccessCursor } from '@/lib/gql/types'

const CACHE_KEY = 'sitemap:index'
const KIBO_REQUEST_TIMEOUT_MS = 10_000

async function fetchCursorsData(): Promise<ProductSearchRandomAccessCursor | null> {
  try {
    const authToken = await apiAuthClient.getAccessToken()
    const baseUrl = process.env.KIBO_API_HOST

    if (!baseUrl) {
      throw new Error('KIBO_API_HOST is missing')
    }

    const normalizedHost = baseUrl.replace(/^https?:\/\//, '').replace(/\/+$/, '')

    const url = `https://${normalizedHost}/api/commerce/catalog/storefront/productsearch/randomAccessCursor?pageSize=50`
    const controller = new AbortController()

    const timeout = setTimeout(() => {
      controller.abort()
    }, KIBO_REQUEST_TIMEOUT_MS)

    try {
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          accept: 'application/json',
          authorization: `Bearer ${authToken}`,
        },
        signal: controller.signal,
      })

      if (!response.ok) {
        console.error(`[Sitemap Index] Cursor API returned ${response.status}`)
        return null
      }

      const data = await response.json()

      if (!data || !Array.isArray(data.cursorMarks)) {
        console.error('[Sitemap Index] Invalid cursor API response')
        return null
      }

      return data as ProductSearchRandomAccessCursor
    } finally {
      clearTimeout(timeout)
    }
  } catch (error) {
    console.error('[Sitemap Index] Error fetching cursors:', error)
    return null
  }
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function generateSiteMap(cursors: ProductSearchRandomAccessCursor) {
  const base = process.env.NEXT_PUBLIC_URL

  if (!base) {
    throw new Error('NEXT_PUBLIC_URL is missing')
  }

  const normalizedBase = base.endsWith('/') ? base : `${base}/`

  const productSitemaps =
    cursors.cursorMarks
      ?.map((id: string) => {
        const url = new URL(
          `sitemap.xml/productBatch/${encodeURIComponent(id)}`,
          normalizedBase
        ).toString()

        return `<sitemap><loc>${escapeXml(url)}</loc></sitemap>`
      })
      .join('') ?? ''

  const categoriesUrl = new URL('sitemap.xml/categories', normalizedBase).toString()
  const builderUrl = new URL('sitemap.xml/builderUrls', normalizedBase).toString()

  return `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <sitemap><loc>${escapeXml(categoriesUrl)}</loc></sitemap>
  ${productSitemaps}
  <sitemap><loc>${escapeXml(builderUrl)}</loc></sitemap>
</sitemapindex>`
}

export const getServerSideProps: GetServerSideProps = async ({ res }) => {
  res.setHeader('Content-Type', 'application/xml; charset=utf-8')

  const cursors = await fetchCursorsData()

  if (cursors) {
    try {
      const sitemap = generateSiteMap(cursors)

      await setCachedSitemap(CACHE_KEY, sitemap)

      res.setHeader(
        'Cache-Control',
        'public, s-maxage=86400, stale-while-revalidate=604800, stale-if-error=604800'
      )

      res.write(sitemap)
      res.end()

      return { props: {} }
    } catch (error) {
      console.error('[Sitemap Index] Generation failed:', error)
    }
  }

  const cached = await getCachedSitemap(CACHE_KEY)

  if (cached) {
    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=3600')

    res.write(cached)
    res.end()

    return { props: {} }
  }

  res.statusCode = 503
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('Retry-After', '60')
  res.end('Sitemap temporarily unavailable')

  return { props: {} }
}

export default function SiteMap() {
  return null
}
