# Getting Started with `adi_s`

A step-by-step guide to running `adi_s` on a brand-new PC. You don't need to be a developer.

> **What is this?** `adi_s` is a local tool that takes an artist (name, photos, product info) and uses AI to write all the gallery copy, SEO, and Shopify-ready data — so onboarding a new artist takes ~15 minutes instead of hours.

> **Public website:** The live gallery site is a separate repo (`guzmmelier-site`), hosted on **Cloudflare Pages**. That site's base code was scaffolded in Lovable once, exported to Git, and is now edited in Cursor — not via Lovable prompts. Read **[docs/platform-architecture.md](docs/platform-architecture.md)** for the full platform map.

---

## What you'll do, at a glance

1. Install two free tools (Node.js and Git)
2. Download the project from GitHub
3. Add your OpenAI key to a file called `.env`
4. Drop your artist's info into the `inputs/` folder
5. Run one command and review the output

---

## Open the dashboard with one click

Once the project is set up (steps below), you can run the whole store from a
web console — no commands needed.

1. In PowerShell, from the project folder, run this **once** to put an icon on your Desktop:

   ```powershell
   npm run dashboard:shortcut
   ```

2. Double-click **"Guzmmelier Store"** on your Desktop anytime. A small window
   opens and your browser shows the dashboard. **Close that window to stop it.**

Everyday tasks (orders, uploading items, publishing) cost no AI tokens — only the
clearly-marked AI buttons do.

---

## Step 1 — Install Node.js

`adi_s` needs **Node.js version 24** to run.

1. Open https://nodejs.org/en/download
2. Click the **LTS** button (24.x.x). Choose the Windows installer (`.msi`).
3. Run the downloaded installer. Click Next through everything — defaults are fine.
4. **Verify it worked:** open **PowerShell** (press `Win` key, type "PowerShell", press Enter) and run:

   ```powershell
   node --version
   ```

   You should see something like `v24.0.0`. If you see "command not found", close PowerShell, reopen it, and try again.

---

## Step 2 — Install Git

Git is what downloads the project from GitHub.

1. Open https://git-scm.com/download/win
2. The download starts automatically. Run the installer.
3. Click Next through everything — defaults are fine.
4. **Verify it worked:** in PowerShell, run:

   ```powershell
   git --version
   ```

   You should see something like `git version 2.45.0`.

---

## Step 3 — Download the project

Choose where on your PC you want the project to live. A good choice is directly on your C: drive so the path stays short.

In PowerShell, run:

```powershell
cd C:\
git clone https://github.com/adistein7-droid/adi.git adi_s
cd adi_s
```

You should now have `C:\adi_s` containing the project. All commands below assume you're inside this folder.

> **Tip:** Whenever you open a new PowerShell window in the future, the first thing you'll do is `cd C:\adi_s`.

---

## Step 4 — Install the project's dependencies

Still in PowerShell, inside `C:\adi_s`, run:

```powershell
npm install
```

This downloads about 100 small helper libraries that `adi_s` uses. It takes 1–2 minutes the first time. You'll see a progress bar and possibly some yellow warnings — those are normal.

When it's done, you'll see a new folder called `node_modules` (don't touch it; this is automatic).

---

## Step 5 — Build the tool

Run:

```powershell
npm run build
```

This compiles `adi_s` into the file `dist\main.js` that will run the commands. Takes about 2 seconds. You should see:

```
ESM ⚡️ Build success
```

You only need to re-run this if the project's code itself changes.

---

## Step 6 — Get your OpenAI API key

`adi_s` uses OpenAI's models to generate the copy. You need a paid OpenAI account.

1. Go to https://platform.openai.com/api-keys
2. Click **Create new secret key**.
3. Give it a name like "adi_s" and click **Create**.
4. **Copy the key immediately** — it starts with `sk-proj-...`. OpenAI will only show it once.

> **Estimated cost:** a single artist run uses roughly 5–15 cents of OpenAI usage at current `gpt-5.4` pricing. Make sure your account has a positive balance.

---

## Step 7 — Create your `.env` file

The `.env` file is where `adi_s` reads your secret API key from. It is **never** sent to GitHub or shared with anyone.

In PowerShell, inside `C:\adi_s`, run:

```powershell
Copy-Item .env.example .env
notepad .env
```

Notepad will open. Find the line:

```
OPENAI_API_KEY=
```

Paste your key right after the `=` sign (no quotes, no spaces). It will look like:

```
OPENAI_API_KEY=sk-proj-AbCdEf1234567890...
```

Save the file (Ctrl+S) and close Notepad.

> **Security:** Never share `.env`, never paste it into a chat, never commit it. If you accidentally expose your key, revoke it at https://platform.openai.com/api-keys and create a new one.

The Shopify lines in `.env` can stay blank for now — Shopify integration is a future feature and isn't used yet.

---

## Step 8 — Prepare an artist input

`adi_s` reads artist data from a folder under `inputs/`. The project ships with one example: `inputs\itzik-mevorah\`.

Here's the structure:

```
inputs\
  <artist-name-in-lowercase-with-dashes>\
    artist.yaml                     ← artist details (name, social links, founder notes)
    <product-1-folder>\
      product.yaml                  ← product details (price, dimensions, etc.)
      hero.jpg                      ← at least one image per product
    <product-2-folder>\
      product.yaml
      hero.jpg
      detail.jpg
```

### To add a new artist:

1. Make a new folder under `inputs\`. Use **lowercase letters and hyphens only**, e.g. `inputs\jane-doe\`.
2. Copy `inputs\itzik-mevorah\artist.yaml` into your new folder and edit it:
   - Replace the artist name, social media links, and "founder notes" (a free-form paragraph describing the artist — exhibitions, materials, story, anything you know).
3. For each product (artwork), make a sub-folder under your artist folder (e.g. `inputs\jane-doe\01-blue-vase\`).
4. Copy `inputs\itzik-mevorah\01-equilibrium-i\product.yaml` into each product folder and fill in: `name`, `price` (or set `purchaseMode: contact_for_price`), `dimensions`, `material`, and `editionInfo`.
5. Put at least one image (`.jpg` or `.png`) in each product folder.

> **Tip:** the more detail you put in `founderNotes` (in `artist.yaml`), the better the AI's output will be. The system **will not invent** facts that aren't there — it'll write around them instead. So include everything you know.

---

## Step 9 — Validate your input (no AI cost)

Before running the full pipeline, check that your folder is correctly structured. This is **free** — no AI is called.

```powershell
node --env-file=.env dist\main.js validate inputs\itzik-mevorah
```

(Replace `itzik-mevorah` with your artist folder name.)

If everything is correct, you'll see:

```
[adi_s] Validation passed:
  Artist  : Itzik Mevorah (itzik-mevorah)
  Products: 1
    - 01-equilibrium-i: 1 image(s) [priced]
```

If something is wrong, you'll see a list of problems (missing files, missing fields, etc.). Fix them and run `validate` again. **Always validate before running.**

---

## Step 10 — Run the full pipeline

This is the real thing. It calls OpenAI (costs money) and produces all the outputs.

```powershell
node --env-file=.env dist\main.js run inputs\itzik-mevorah
```

You'll watch live progress for about 1–2 minutes:

```
- 15:52:14 [INFO] [validate] Input directory validated
- 15:52:14 [INFO] [cli]      Run directory created
- 15:52:14 [INFO] [research] Calling OpenAI Responses API
- 15:52:42 [INFO] [research] Research complete
- 15:52:42 [INFO] [content]  Calling OpenAI Responses API
- 15:53:05 [INFO] [content]  Content package complete
- 15:53:05 [INFO] [qa]       Calling OpenAI Responses API
- 15:53:19 [INFO] [qa]       QA complete (status=pass)
- 15:53:19 [INFO] [executor] Calling OpenAI Responses API
- 15:53:35 [INFO] [executor] Shopify payloads produced
- 15:53:35 [INFO] [render]   Render complete
```

At the end, a summary box shows the result. Look for either:

- **✓ Success** — Everything passed.
- **✗ QA Blocked** — The system caught itself making something up. The summary tells you exactly what.

---

## Step 11 — Look at the outputs

The pipeline saves everything under:

```
outputs\<artist-slug>\run_YYYYMMDD_HHMMSS_xxxx\
```

For example:
```
outputs\itzik-mevorah\run_20260519_155214_82b3\
```

In PowerShell, list the files:

```powershell
Get-ChildItem outputs\itzik-mevorah -Recurse
```

The two files you'll actually open:

| File | What it is | How to use it |
|---|---|---|
| **`preview.html`** | Visual mockup of the artist's page | Double-click to open in your browser — review copy and layout before Shopify push |

The rest are working files the system saves at each stage (you don't usually need to open them):

| File | What it contains |
|---|---|
| `research_report.json` | What the AI found out about the artist |
| `content_package.json` | All the generated copy and SEO |
| `qa_report.json` | What QA checked and any issues |
| `shopify_payloads.json` | Shopify-ready data (for future `push` command) |
| `manifest.json` | Metadata about this run |
| `run_log.md` | Full timeline of the run, in plain text |

> **Old runs are kept.** Every run goes into a new dated folder. Nothing is overwritten or deleted. You can compare runs later or revisit old ones.

---

## What if something goes wrong?

### Exit code 1 — Validation failed

The system tells you what's missing. Most common causes:
- A product folder has no images.
- A product's `purchaseMode` is `priced` but `price` is empty.
- `artist.yaml` is missing required fields.

**Fix:** edit the offending file and re-run.

### Exit code 2 — QA blocked

The AI generated something the system thinks is fabricated. The summary lists each block, e.g. *"description states specific dimensions, but no verified fact source provides dimensions."* 

**Fix:** the most common cause is sparse input. Add more detail to `product.yaml` (especially `material`, `dimensions`, `editionInfo`) and to `founderNotes` in `artist.yaml`. Then re-run.

### "Cannot read brand rules file"

You're not in the right folder. Run `cd C:\adi_s` first.

### "Missing required environment variables: OPENAI_API_KEY"

Either your `.env` file is missing, doesn't contain a key, or you forgot the `--env-file=.env` part of the command.

### Anything else

Run with debug mode for more detail:

```powershell
$env:ADI_S_DEBUG="1"; node --env-file=.env dist\main.js run inputs\itzik-mevorah
```

---

## Daily routine, once you're set up

Open PowerShell and run:

```powershell
cd C:\adi_s
node --env-file=.env dist\main.js validate inputs\<artist-folder>
node --env-file=.env dist\main.js run inputs\<artist-folder>
```

Then open `outputs\<artist-folder>\run_<latest>\preview.html` in your browser.

That's it.

---

## Updating to the latest version

To pull new changes from GitHub:

```powershell
cd C:\adi_s
git pull
npm install
npm run build
```

Your `.env` and `inputs\` and `outputs\` folders are untouched.

---

## Quick reference card

| Action | Command |
|---|---|
| Open PowerShell in the project | `cd C:\adi_s` |
| Validate an artist folder | `node --env-file=.env dist\main.js validate inputs\<name>` |
| Run the AI pipeline | `node --env-file=.env dist\main.js run inputs\<name>` |
| See outputs | `Get-ChildItem outputs\<name> -Recurse` |
| See your run logs | open `outputs\<name>\run_<id>\run_log.md` in Notepad |
| Pull latest code | `git pull; npm install; npm run build` |
