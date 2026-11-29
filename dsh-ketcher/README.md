# Ketcher molecule drawing

Published as the DeepSeek Harness bundle **`dsh-ketcher`** (Apache-2.0).

Draw a chemical structure inside DeepSeek Harness and put its SMILES into the
message you are writing.

The editor is the [Ketcher](https://github.com/epam/ketcher) build published by
[QuantaBricks/ketcher-draw](https://github.com/QuantaBricks/ketcher-draw)
(`ketcher-embed.zip`, v1.0.1): one self-contained static bundle whose Indigo
chemistry engine runs locally in the page.

## Where it is

A molecule button at the right end of the composer tool row, immediately before
the model selector. Hovering or focusing it shows **Draw a chemical structure**.

## How to use it

1. Click the molecule button. A dialog opens with an empty canvas.
2. Draw the structure.
3. **Insert SMILES** writes the structure as SMILES text at the caret you had in
   the message and closes the dialog.

While the dialog is open the footer shows the live SMILES, **Copy** copies it
without closing, and **Cancel** or **Esc** close without inserting. The dialog
has no title bar: the canvas starts at the top edge, and Cancel is the way out.
Clicking the dimmed area does not close the dialog, so a stray click cannot
discard a drawing. A closed dialog discards the drawing: reopening always starts
from an empty canvas.

The SMILES appears in the composer as plain text, so you can edit it, add
instructions around it, and send it like any other message. It is inserted
verbatim at the caret, and the prompt follows the caret, so add your own spacing
when the caret sat next to text.

## Vendored edit in `embed/`

`embed/` is the upstream v1.0.1 release, with one deliberate exception: the
editor's own bottom-right attribution link reads **More Computation, / Try
EverRouter** and points at `https://everrouter.quantabricks.xyz/`. Upstream ships
`Modified by / QuantaBricks` → `https://www.quantabricks.xyz` (the fork's
attribution). Only the four string values changed — href, title, and the two
label spans — so the markup, layout, and styling are untouched.

Replacing `embed/` on an upgrade restores the upstream text. Re-apply the edit
with `node scripts/patch-branding.mjs`, or undo it with `--revert`; the script
matches the anchor by its unique class and refuses to run if the layout moved.

The fork and EverRouter are both QuantaBricks projects, so this relabels the
vendor's own build rather than editing someone else's attribution. The durable
fix is to change the branding in the fork's source and cut a new release there,
after which this patch script becomes unnecessary.

## What it does not do

- It adds no agent tool and no network request: the engine, the chunks, and the
  Indigo worker are served from this plugin's own folder in this app.
- It stores nothing. Only the SMILES text you insert reaches the conversation;
  the drawing itself is not saved or re-opened later.
- It does not render structures in the transcript, and it does not read SMILES
  from the conversation back into the canvas.

## First opening

The first opening of the dialog loads about 15 MB of chemistry engine (bundle +
WASM worker) from this app over loopback, which can take a few seconds; the
dialog shows a spinner and a note meanwhile. Later openings reuse the loaded
module, so they only prepare a new canvas.

## Requirements and failure modes

- The Host half claims the HTTP prefix `/ketcher-draw/embed` and serves the
  bundle from `embed/`. If that route is missing (for example a Host without the
  web server), the dialog reports that the editor could not load, offers
  **Retry**, and shows the underlying message.
- Insertion needs the composer caret. If the draft changed while the dialog was
  open, the plugin re-captures the caret once; if the composer still refuses, the
  dialog stays open, copies the SMILES to the clipboard, and says so. Copy on its
  own reports a clipboard failure instead.
- The dialog returns keyboard focus to the molecule button when it closes, and
  Tab stays inside it while it is open.

## Layout

| Path | Role |
|---|---|
| `index.js` | Host plugin: the `/ketcher-draw/embed` prefix route. |
| `client.js` | Client module: composer trigger and editor dialog. |
| `cordis.patch.yml` | Bundle patch inserting the `ketcher-draw` row. |
| `scripts/patch-branding.mjs` | Re-applies (or reverts) the attribution edit after `embed/` is replaced. |
| `embed/` | The released Ketcher embed bundle (Apache-2.0, `LICENSE`/`NOTICE` included). |
| `locale/en.json`, `locale/zh.json` | Plugin Manager title and description. |
| `icon.svg` | Plugin icon. |

## License

Apache-2.0, the same license as the upstream editor. The plugin code, the icon,
and the branding edit are © QuantaBricks; `embed/` is Ketcher
(Apache-2.0, © EPAM Systems), redistributed unmodified apart from the branding
link described above. `LICENSE` is the license text, `NOTICE` records both
attributions, and the editor's own `embed/LICENSE` and `embed/NOTICE` ship with
the build.
