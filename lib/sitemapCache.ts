import { get, put } from '@vercel/blob'
const memoryStore = new Map<string, string>()

function getCacheEnvironment(): string {
  const environment =
    process.env.SITEMAP_CACHE_ENV || process.env.VERCEL_ENV || process.env.NODE_ENV || 'development'

  return environment.replace(/[^a-zA-Z0-9_-]/g, '_')
}

// Convert a logical sitemap key into a Blob pathname.
function getBlobPathname(key: string): string {
  const safeKey = encodeURIComponent(key)

  return `cache/${getCacheEnvironment()}/sitemaps/${safeKey}.xml`
}

// Check whether Blob credentials are available.
// Vercel supports OIDC as well as read-write tokens.
function isBlobConfigured(): boolean {
  const hasReadWriteToken = Boolean(process.env.BLOB_READ_WRITE_TOKEN)

  const hasOidcCredentials = Boolean(process.env.VERCEL_OIDC_TOKEN && process.env.BLOB_STORE_ID)

  return hasReadWriteToken || hasOidcCredentials
}

// L1 -> L2: Check memory first, then Vercel Blob.
export async function getCachedSitemap(key: string): Promise<string | null> {
  console.log('[Sitemap Cache] Checking memory:', key)

  // 1. Check in-memory cache first.
  const memoryValue = memoryStore.get(key)

  if (memoryValue !== undefined) {
    console.log('[Sitemap Cache] HIT - Memory cache')
    return memoryValue
  }

  console.log('[Sitemap Cache] Memory MISS')

  // 2. Check whether Blob credentials are configured.
  if (!isBlobConfigured()) {
    console.log('[Sitemap Cache] Blob is not configured')
    return null
  }

  try {
    const pathname = getBlobPathname(key)

    // 3. Retrieve the file directly by its deterministic pathname.
    const blob = await get(pathname, {
      access: 'public',
    })

    if (!blob || blob.statusCode !== 200 || !blob.stream) {
      console.log('[Sitemap Cache] Blob read failed')
      return null
    }
    // 5. Convert Blob stream into XML text.
    const sitemapXml = await new Response(blob.stream).text()

    if (!sitemapXml) {
      console.log('[Sitemap Cache] Retrieved XML is empty')
      return null
    }

    // 6. Store in memory for subsequent requests.
    memoryStore.set(key, sitemapXml)

    console.log('[Sitemap Cache] HIT - XML retrieved from Blob')
    console.log('[Sitemap Cache] XML size:', sitemapXml.length)

    return sitemapXml
  } catch (error) {
    console.error(`[Sitemap Cache] Failed to read Blob for key "${key}":`, error)

    return null
  }
}

// L1 + L2: Update memory immediately, then persist to Blob.
export async function setCachedSitemap(key: string, value: string): Promise<void> {
  if (!value) {
    return
  }
  memoryStore.set(key, value)

  if (!isBlobConfigured()) {
    return
  }

  try {
    await put(getBlobPathname(key), value, {
      access: 'public',
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: 'application/xml',
      cacheControlMaxAge: 60,
    })
  } catch (error) {
    console.error(`[Sitemap Cache] Failed to write Blob for key "${key}":`, error)
  }
}
