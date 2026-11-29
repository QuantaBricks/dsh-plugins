/**
 * Build the DSH plugin-market index for this library repository.
 *
 * The market has no central registry: each configured index is a JSON document
 * (format 1) naming plugins and, per version, where to install them from. ONE
 * index lists any number of plugins, so this whole repository is described by a
 * single `index.json`.
 *
 * The manifest `plugins.json` at the repository root drives it — one entry per
 * project, each with its own install source:
 *
 *     {
 *       "title": { "en": "QuantaBricks DSH plugins", "zh": "QuantaBricks 插件库" },
 *       "description": { "en": "...", "zh": "..." },
 *       "plugins": [
 *         { "dir": "dsh-ketcher", "git": "<40-hex commit>", "subdir": "dsh-ketcher" },
 *         { "dir": "dsh-other", "npm": true },
 *         { "dir": "packages/third", "git": "<40-hex commit>", "subdir": "packages/third" }
 *       ]
 *     }
 *
 * `dir` is the package directory relative to the manifest; `subdir` is the same
 * directory as the repository records it (the index installs from a commit, so it
 * needs the path inside that commit); `npm: true` installs the published package
 * by name instead.
 *
 * Usage: node scripts/build-index.mjs [--out index.json] [--manifest plugins.json]
 *                                    [--timestamp <unix seconds>] [--registry <url>]
 *
 * Output is validated by the DSH installation's own parser when DSH_INSTALL_DIR
 * is set, and a malformed or duplicate listing fails the build.
 */

import { createRequire } from 'node:module'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, isAbsolute, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const LIB_DIR = join(HERE, '..')

const args = process.argv.slice(2)
const flag = (name) => {
  const at = args.indexOf(`--${name}`)
  return at === -1 ? undefined : args[at + 1]
}

/** Absolute repository page: the market rejects credentials, queries, and fragments. */
function repositoryPage(url) {
  return url.replace(/^git\+/, '').replace(/\.git$/, '').replace(/[?#].*$/, '')
}

/** One localized field from a package's exported locale dictionaries. */
function localeText(dir, field) {
  const read = (file) => {
    const full = join(dir, 'locale', file)
    return existsSync(full) ? JSON.parse(readFileSync(full, 'utf8'))?.meta?.[field] : undefined
  }
  const en = read('en.json')
  const zh = read('zh.json')
  if (en === undefined && zh === undefined) return undefined
  if (zh === undefined) return en
  if (en === undefined) return zh
  return { en, zh }
}

/**
 * Describe one plugin entry from its package directory.
 * @param dir - absolute package directory.
 * @param entry - manifest entry carrying the install source.
 * @param timestamp - publish time in Unix seconds.
 */
function describePlugin(dir, entry, timestamp) {
  const manifestPath = join(dir, 'package.json')
  if (!existsSync(manifestPath)) throw new Error(`${manifestPath} not found`)
  const pkg = JSON.parse(readFileSync(manifestPath, 'utf8'))
  if (typeof pkg.name !== 'string' || typeof pkg.version !== 'string') {
    throw new Error(`${manifestPath} needs a name and a version`)
  }

  let source
  if (typeof entry.git === 'string') {
    if (!/^[0-9a-f]{40}$/u.test(entry.git)) throw new Error(`${pkg.name}: "git" must be a 40-hex commit`)
    const url = typeof entry.url === 'string' ? entry.url : pkg.repository?.url
    if (typeof url !== 'string') throw new Error(`${pkg.name}: a git source needs "url" or a repository field`)
    source = { type: 'git', url: repositoryPage(url), commit: entry.git }
    if (typeof entry.subdir === 'string' && entry.subdir !== '') source.path = entry.subdir
  } else {
    source = { type: 'npm' }
    const registry = entry.registry ?? flag('registry')
    if (registry !== undefined) source.registry = registry
  }

  const iconPath = join(dir, 'icon.svg')
  const title = localeText(dir, 'title')
  const description = localeText(dir, 'description')
  return {
    name: pkg.name,
    ...(title === undefined ? {} : { title }),
    ...(description === undefined ? {} : { description }),
    ...(existsSync(iconPath) ? { icon: `data:image/svg+xml;base64,${readFileSync(iconPath).toString('base64')}` } : {}),
    ...(typeof pkg.author === 'string' ? { author: pkg.author } : {}),
    ...(typeof pkg.homepage === 'string' ? { homepage: pkg.homepage } : {}),
    ...(pkg.repository?.url === undefined ? {} : { repository: { url: repositoryPage(pkg.repository.url) } }),
    metadata: { keywords: pkg.keywords ?? [], labels: [], sortKeys: {} },
    versions: [{ version: pkg.version, publishTimestamp: timestamp, source, engines: {} }],
  }
}

function main() {
  const timestamp = flag('timestamp') === undefined ? Math.floor(Date.now() / 1000) : Number(flag('timestamp'))
  const out = resolve(flag('out') ?? join(LIB_DIR, 'index.json'))
  const manifestPath = resolve(flag('manifest') ?? join(LIB_DIR, 'plugins.json'))

  if (!existsSync(manifestPath)) throw new Error(`${manifestPath} not found — this library is driven by plugins.json`)
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
  if (!Array.isArray(manifest.plugins) || manifest.plugins.length === 0) {
    throw new Error(`${manifestPath} must list at least one plugin`)
  }

  const base = dirname(manifestPath)
  const plugins = manifest.plugins.map((entry) => {
    if (typeof entry.dir !== 'string') throw new Error('each manifest entry needs a "dir"')
    const dir = isAbsolute(entry.dir) ? entry.dir : resolve(base, entry.dir)
    return describePlugin(dir, entry, timestamp)
  })

  const names = new Set()
  for (const plugin of plugins) {
    if (names.has(plugin.name)) throw new Error(`duplicate plugin name in the index: ${plugin.name}`)
    names.add(plugin.name)
  }

  const index = {
    format: 1,
    title: manifest.title ?? { en: 'DSH plugin library', zh: 'DSH 插件库' },
    ...(manifest.description === undefined ? {} : { description: manifest.description }),
    metadata: manifest.metadata ?? { categories: {}, labels: {}, sortKeys: {} },
    plugins,
  }

  mkdirSync(dirname(out), { recursive: true })
  writeFileSync(out, `${JSON.stringify(index, null, 2)}\n`)

  // Validate with the installation's own parser when this runs inside DSH: a
  // malformed index must fail here, not in someone's Discover page.
  try {
    const install = process.env.DSH_INSTALL_DIR
    if (install !== undefined) {
      const require = createRequire(join(install, 'package.json'))
      require('@deepseek-ai/dsh-plugin-market-index').parseMarketIndex(index, `file://${out}`)
      console.log('validated by @deepseek-ai/dsh-plugin-market-index')
    }
  } catch (error) {
    console.error(`index rejected by @deepseek-ai/dsh-plugin-market-index: ${error.message}`)
    process.exit(1)
  }

  console.log(`wrote ${out}: ${plugins.length} plugin(s) — ${plugins.map((p) => `${p.name}@${p.versions[0].version}`).join(', ')}`)
}

main()
