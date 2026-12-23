# Creating a New Snopees Page

Clone the existing `move-fast-and-break-things.html` layout with new content, images, and working Slack/social link previews (`og:image`, `twitter:image`, JSON-LD).

## Option 1: Interactive wizard

```bash
npm run new-page
```

Answer the prompts (slug, headline, subheader, author, publish date, rating, main image, preview/unfurl image, claim, body paragraphs, sources). Local images are automatically copied into `public/images/<slug>/` and wired up with absolute `https://snopees.com/...` URLs for Slack and social media unfurling.

## Option 2: From a JSON file

1. Copy `pages/template.json` to `pages/<your-slug>.json` and fill it in.
   - Omit `previewImage` to reuse `mainImage` for Slack/social unfurls.
   - Optional `sidebarImage` swaps the right-column ad image (defaults to `crunchyrollin.jpg`).
   - Built-in rating presets (all verified): `True`, `Mostly True`, `Mixture`, `Mostly False`, `False`, `Unproven`, `Correct Attribution`, `Misattributed`, `Legend`, `Labeled Satire`, `Outdated`, `Scam`, `Miscaptioned`. For anything else, pass both `rating` and `ratingImage`.
2. Generate the page:
   ```bash
   npm run new-page -- pages/<your-slug>.json
   ```
   Useful flags: `--dry-run` (preview without writing), `--overwrite` (update an existing page).
3. Publish (pushing to `main` triggers GitHub Actions to deploy automatically):
   ```bash
   git add public/<your-slug>.html public/images/<your-slug> pages/<your-slug>.json
   git commit -m "Add <your-slug>"
   git push origin main
   ```
   To deploy manually from your machine instead, run `npm run deploy`.

## Option 3: Prompt for an AI assistant

Paste this into a chat with access to this repo:

> Help me create a new Snopees fact-check page using `scripts/new-page.mjs` and `pages/template.json`.
> Ask me for any missing fields (keep it concise):
> 1. Slug (URL path, e.g. `my-slug` → `https://snopees.com/my-slug`)
> 2. Headline & subheader
> 3. Author name (and optional bio)
> 4. Publish date (default today)
> 5. Rating (e.g. True, Mostly True, Mixture, Mostly False, False, Unproven, Correct Attribution, Misattributed, Legend, Labeled Satire, Outdated, Scam, Miscaptioned, or custom label + image)
> 6. Main image (local path or URL) + optional caption/credit
> 7. Preview/unfurl image for Slack/social (optional — defaults to main image)
> 8. Claim
> 9. Main text after the claim (paragraphs)
> 10. Sources
>
> Once I answer, write `pages/<slug>.json`, run `npm run new-page -- pages/<slug>.json`, verify the generated page locally/dry-run, and ask if I want you to deploy and push.
