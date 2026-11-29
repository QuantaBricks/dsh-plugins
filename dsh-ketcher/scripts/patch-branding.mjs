/**
 * Re-apply the EverRouter branding to the vendored Ketcher embed bundle.
 *
 * `embed/` is the upstream release QuantaBricks/ketcher-draw v1.0.1, unmodified
 * except for one surgical edit made here: the editor's bottom-right attribution
 * link reads "More Computation, / Try EverRouter" and points at the EverRouter
 * hub. Upstream ships "Modified by / QuantaBricks" → https://www.quantabricks.xyz.
 *
 * Replacing `embed/` on an upgrade undoes that edit, so run this afterwards:
 *
 *     node scripts/patch-branding.mjs            # patch in place
 *     node scripts/patch-branding.mjs --revert   # restore the upstream text
 *
 * Idempotent: a second run reports the current state instead of stacking edits.
 * Only the four string values change; the anchor's markup and spacing stay put.
 */

import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const BUNDLE = path.join(HERE, '..', 'embed', 'ketcher-embed.js')

/** The attribution anchor, matched on its unique CSS-module class. */
const ANCHOR = /\(0, Q\.jsxs\)\("a", \{\s*className: N9\.branding,[\s\S]*?children: \[[\s\S]*?\]\s*\}\)/

const PATCHED = {
  href: 'https://everrouter.quantabricks.xyz/',
  title: 'More Computation, Try EverRouter',
  lines: ['More Computation,', 'Try EverRouter'],
}

const UPSTREAM = {
  href: 'https://www.quantabricks.xyz',
  title: 'QuantaBricks',
  lines: ['Modified by', 'QuantaBricks'],
}

const revert = process.argv.includes('--revert')
const target = revert ? UPSTREAM : PATCHED

const source = readFileSync(BUNDLE, 'utf8')
const match = ANCHOR.exec(source)
if (match === null) {
  console.error(`branding anchor not found in ${BUNDLE}; the embed layout changed — inspect it by hand`)
  process.exit(1)
}

const current = match[0]
if (current.includes(`children: "${target.lines[0]}"`)) {
  console.log(`already ${revert ? 'reverted' : 'patched'}: ${BUNDLE}`)
  process.exit(0)
}

let index = 0
const next = current
  .replace(/href: "[^"]*"/, `href: "${target.href}"`)
  .replace(/title: "[^"]*"/, `title: "${target.title}"`)
  .replace(/children: "[^"]*"/g, () => `children: "${target.lines[index++]}"`)

if (index !== 2) {
  console.error(`expected two child labels in the branding anchor, rewrote ${index}; inspect ${BUNDLE}`)
  process.exit(1)
}

writeFileSync(BUNDLE, source.slice(0, match.index) + next + source.slice(match.index + current.length))
console.log(`${revert ? 'reverted' : 'patched'} ${BUNDLE}`)
