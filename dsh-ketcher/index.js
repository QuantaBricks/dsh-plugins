/**
 * Host half of the Ketcher Draw bundle.
 *
 * The molecular editor itself is a prebuilt static bundle (`ketcher-embed.js`
 * plus its ESM chunks and the Indigo WASM worker). Those files must be served
 * over HTTP on this page's own origin, because the bundle resolves its chunks
 * and Worker through `import.meta.url` and a Worker may not cross origins.
 * This plugin claims one prefix route for that folder and nothing else: the
 * chemistry engine runs entirely in the browser, no request leaves the machine.
 */

import { readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

/** Public mount point; the Client half imports `${BASE}/ketcher-embed.js`. */
const BASE = '/ketcher-draw/embed'

/** Directory holding the released embed bundle, next to this module. */
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'embed')

const CONTENT_TYPES = new Map([
  ['.js', 'text/javascript; charset=utf-8'],
  ['.mjs', 'text/javascript; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8'],
  ['.json', 'application/json; charset=utf-8'],
  ['.wasm', 'application/wasm'],
  ['.map', 'application/json; charset=utf-8'],
  ['.svg', 'image/svg+xml'],
  ['.html', 'text/html; charset=utf-8'],
  ['.txt', 'text/plain; charset=utf-8'],
])

/**
 * Cache policy per file: content-hashed chunks and the worker may be cached for
 * good, while the entry module keeps its stable name across releases and must be
 * revalidated so an upgraded plugin is never served from a year-old cache.
 */
function cacheControlFor(file) {
  return /-[A-Za-z0-9_-]{8}\.(?:mjs|js)$/.test(file) ? 'public, max-age=31536000, immutable' : 'no-cache'
}

function notFound(status = 404, message = 'Not found') {
  return new Response(message, {
    status,
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
  })
}

/**
 * Resolve one request pathname to a file inside {@link ROOT}.
 * @param {string} pathname - Request pathname, already known to start with {@link BASE}.
 * @returns {string | null} Absolute file path, or null when the request escapes the folder.
 */
function resolveRequestedFile(pathname) {
  let relative
  try {
    relative = decodeURIComponent(pathname.slice(BASE.length + 1))
  } catch {
    return null
  }
  if (relative === '' || relative.includes('\0')) return null
  const file = path.resolve(ROOT, relative)
  if (file !== ROOT && !file.startsWith(ROOT + path.sep)) return null
  return file
}

/**
 * Answer one GET/HEAD request with a file from the embed folder.
 * @param {Request} request - The carrier's Fetch request.
 * @returns {Promise<Response>} The file, or a 404 for a missing or rejected path.
 */
async function serveEmbed(request) {
  const pathname = new URL(request.url, 'http://localhost').pathname
  if (!pathname.startsWith(BASE + '/')) return notFound()
  const file = resolveRequestedFile(pathname)
  if (file === null) return notFound()
  try {
    const info = await stat(file)
    if (!info.isFile()) return notFound()
    const body = await readFile(file)
    return new Response(body, {
      status: 200,
      headers: {
        'content-type': CONTENT_TYPES.get(path.extname(file).toLowerCase()) ?? 'application/octet-stream',
        'content-length': String(body.byteLength),
        'cache-control': cacheControlFor(file),
        'x-content-type-options': 'nosniff',
      },
    })
  } catch {
    return notFound()
  }
}

export const inject = ['webServer']

/**
 * Claim the embed folder's route for as long as this plugin is mounted.
 * @param {import('cordis').Context} ctx - Owning Context; the effect owns the route.
 */
export function apply(ctx) {
  ctx.effect(
    () => ctx.webServer.register({ kind: 'prefix', path: BASE, resource: serveEmbed }),
    'ketcher-draw: embed assets',
  )
}
