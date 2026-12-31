import { get, list, put } from '@vercel/blob'

const memoryStore = new Map<string, string>()

function getCacheEnvironment(): string {
  const environment =
    process.env.SITEMAP_CACHE_ENV || process.env.VERCEL_ENV || process.env.NODE_ENV || 'development'

  return environment.replace(/[^a-zA-Z0-9_-]/g, '_')
}

function getBlobPathname(key: string): string {
  return `cache/${getCacheEnvironment()}/sitemaps/${encodeURIComponent(key)}.xml`
}

function getBlobConfiguration() {
  const hasReadWriteToken = Boolean(process.env.BLOB_READ_WRITE_TOKEN)
  const hasStoreId = Boolean(process.env.BLOB_STORE_ID)
  const hasOidcTokenInProcessEnv = Boolean(process.env.VERCEL_OIDC_TOKEN)

  return {
    configured: hasReadWriteToken || hasStoreId,
    hasReadWriteToken,
    hasStoreId,
    hasOidcTokenInProcessEnv,
  }
}

export async function getCachedSitemap(key: string): Promise<string | null> {
  const memoryValue = memoryStore.get(key)
  if (memoryValue !== undefined) {
    console.info('[Sitemap Cache] Memory hit', { key })
    return memoryValue
  }

  console.info('[Sitemap Cache] Memory miss', { key })

  const configuration = getBlobConfiguration()
  console.info('[Sitemap Cache] Read credential presence', {
    hasBLOB_STORE_ID: configuration.hasStoreId,
    hasBLOB_READ_WRITE_TOKEN: configuration.hasReadWriteToken,
    hasVERCEL_OIDC_TOKEN_in_process_env: configuration.hasOidcTokenInProcessEnv,
    environment: getCacheEnvironment(),
  })

  if (!configuration.configured) {
    console.warn(
      '[Sitemap Cache] Blob read skipped: missing BLOB_STORE_ID and BLOB_READ_WRITE_TOKEN'
    )
    return null
  }

  const pathname = getBlobPathname(key)
  try {
    const prefix = `cache/${getCacheEnvironment()}/sitemaps/`
    console.info('[Sitemap Cache] Blob lookup started', { pathname, prefix })

    let cursor: string | undefined
    let matchingBlob: Awaited<ReturnType<typeof list>>['blobs'][number] | undefined
    let listedCount = 0
    let hasMore = true

    while (hasMore && !matchingBlob) {
      const page = await list({ prefix, cursor })
      listedCount += page.blobs.length
      matchingBlob = page.blobs.find((blob) => blob.pathname === pathname)
      cursor = page.cursor
      hasMore = page.hasMore
    }

    if (!matchingBlob) {
      console.warn('[Sitemap Cache] Blob pathname not found', {
        pathname,
        prefix,
        listedCount,
      })
      return null
    }

    // Use the URL returned by Blob. Passing the percent-encoded pathname to
    // get() can make the SDK encode '%' again and miss the stored object.
    const blob = await get(matchingBlob.url, { access: 'public' })

    if (!blob || blob.statusCode !== 200 || !blob.stream) {
      console.warn('[Sitemap Cache] Blob read returned no usable stream', {
        pathname,
        statusCode: blob?.statusCode,
        hasStream: Boolean(blob?.stream),
      })
      return null
    }

    const sitemapXml = await new Response(blob.stream).text()
    if (!sitemapXml) {
      console.warn('[Sitemap Cache] Blob contained empty XML', { pathname })
      return null
    }

    memoryStore.set(key, sitemapXml)
    console.info('[Sitemap Cache] Blob read succeeded', { pathname, xmlLength: sitemapXml.length })
    return sitemapXml
  } catch (error) {
    const blobError = error as Error & { code?: string; statusCode?: number }
    console.error('[Sitemap Cache] Blob read failed', {
      pathname,
      name: blobError?.name,
      message: blobError?.message,
      code: blobError?.code,
      statusCode: blobError?.statusCode,
    })
    return null
  }
}

export async function setCachedSitemap(key: string, value: string): Promise<void> {
  if (!value) return

  memoryStore.set(key, value)

  const configuration = getBlobConfiguration()
  console.info('[Sitemap Cache] Write credential presence', {
    hasBLOB_STORE_ID: configuration.hasStoreId,
    hasBLOB_READ_WRITE_TOKEN: configuration.hasReadWriteToken,
    hasVERCEL_OIDC_TOKEN_in_process_env: configuration.hasOidcTokenInProcessEnv,
    environment: getCacheEnvironment(),
  })

  if (!configuration.configured) {
    console.warn(
      '[Sitemap Cache] Blob write skipped: missing BLOB_STORE_ID and BLOB_READ_WRITE_TOKEN'
    )
    return
  }

  const pathname = getBlobPathname(key)
  try {
    console.info('[Sitemap Cache] Blob write started', { pathname, xmlLength: value.length })
    await put(pathname, value, {
      access: 'public',
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: 'application/xml',
      cacheControlMaxAge: 60,
    })
    console.info('[Sitemap Cache] Blob write succeeded', { pathname })
  } catch (error) {
    const blobError = error as Error & { code?: string; statusCode?: number }
    console.error('[Sitemap Cache] Blob write failed', {
      pathname,
      name: blobError?.name,
      message: blobError?.message,
      code: blobError?.code,
      statusCode: blobError?.statusCode,
    })
  }
}
