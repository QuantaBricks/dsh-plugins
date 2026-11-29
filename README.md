# QuantaBricks DSH plugins

A [DeepSeek Harness](https://github.com/deepseek-ai) plugin library. One market
index (`index.json`) lists every project here, so people add this library once
and see new plugins as they land.

## Add the library to DSH

**Settings → Plugins → Discover → Manage index sources…** and paste:

```
https://raw.githubusercontent.com/QuantaBricks/dsh-plugins/main/index.json
```

Then browse the listing and install from there. New plugins added to this
repository appear in the same listing.

## Install one project directly

**Settings → Plugins → Add plugin** and paste:

```
https://github.com/QuantaBricks/dsh-plugins#path:dsh-ketcher
```

## Projects

| Project | What it does |
|---|---|
| [`dsh-ketcher`](dsh-ketcher/README.md) | Draw a chemical structure in the composer and insert its SMILES |

## Maintaining this library

`plugins.json` is the manifest — one entry per project, each with its install
source (`git` pinned to a commit, or `npm` for a published package):

```json
{ "dir": "dsh-ketcher", "git": "<40-hex commit>", "subdir": "dsh-ketcher" }
```

After adding or updating a project:

```bash
node scripts/build-index.mjs   # rewrites index.json and validates it
```

The script fails on a duplicate plugin name, a bad directory, or an index the
DSH parser rejects — so a broken listing never reaches anyone's Discover page.
Commit both `plugins.json` and `index.json`, then push.

`scripts/serve-index.mjs` serves this folder over HTTP for a local test:
`node scripts/serve-index.mjs 4599`, then use
`http://127.0.0.1:4599/index.json` as the index source.

## License

Apache-2.0. Each project carries its own `LICENSE` and, where it redistributes
third-party code, its own `NOTICE`.
