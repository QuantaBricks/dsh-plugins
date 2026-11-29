/**
 * Serve this folder as a DSH plugin-market index source, for local listings.
 *
 *     node market/serve-index.mjs [port]
 *
 * Point Plugins → Discover → Manage sources at http://127.0.0.1:<port>/index.json
 * to see the bundle listed. This is a local stand-in for hosting index.json in a
 * public repository; the market only needs an http(s) URL.
 */

import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.dirname(fileURLToPath(import.meta.url))
const PORT = Number(process.argv[2] ?? 4599)

const TYPES = new Map([
  ['.json', 'application/json; charset=utf-8'],
  ['.md', 'text/markdown; charset=utf-8'],
])

createServer(async (request, response) => {
  const pathname = decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname)
  const file = path.resolve(ROOT, `.${pathname === '/' ? '/index.json' : pathname}`)
  if (!file.startsWith(ROOT + path.sep)) {
    response.writeHead(403).end('forbidden')
    return
  }
  try {
    const body = await readFile(file)
    response.writeHead(200, {
      'content-type': TYPES.get(path.extname(file)) ?? 'application/octet-stream',
      'cache-control': 'no-store',
      'access-control-allow-origin': '*',
    })
    response.end(body)
    console.log(`${new Date().toISOString()} ${request.method} ${pathname} 200 ${body.byteLength}B`)
  } catch {
    response.writeHead(404).end('not found')
    console.log(`${new Date().toISOString()} ${request.method} ${pathname} 404`)
  }
}).listen(PORT, '127.0.0.1', () => {
  console.log(`index source on http://127.0.0.1:${PORT}/index.json`)
})
