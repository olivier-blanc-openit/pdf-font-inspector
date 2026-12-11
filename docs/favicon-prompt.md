# Favicon: image generation prompt

The favicon is a bitmap made with an image generator, then converted by
[`scripts/make-favicon.sh`](../scripts/make-favicon.sh).
The character is an **original** generic film-noir inspector, not any existing character or actor.

## Prompt

> Square app icon, 1024 × 1024 px. A mysterious police inspector in strict side profile, facing right.
> He wears a wide-brimmed fedora pulled low over his eyes, and a long trench coat whose very large collar is turned up so high that it hides his whole face.
> Only a single faint glint of an eye is visible in the deep shadow between the hat brim and the collar.
> No visible mouth, chin or hair. No cigar, no pipe, no glasses, no magnifying glass, no text, no logo.
> Bold, simple, flat vector-like illustration with a strong silhouette that stays readable at 16 × 16 px.
> Limited palette: dark navy background (#27325C), slate-blue coat (#8FB8D4) with deep blue shadows (#3A7CA5), pale blue-grey hat (#C5DCE8), near-black shadow on the face (#161D38).
> Soft rim light on the edges of the hat and collar. Film-noir mood, centered, generous margin, rounded-square background with rounded corners.

**Negative prompt** (if the tool has one): photo, realistic face, celebrity, actor likeness, text, watermark, signature, busy background, gradient noise, thin lines, small details.

## Current favicon

`docs/assets/favicon-source.png` was generated with Google Gemini (Nano Banana) from this prompt.
It is the generator's 1024 px image cropped to its inner rounded square (812 px, offset 106 px), with transparent corners, and resized to 512 px.
The Apple touch icon uses the same crop without transparent corners, because iOS rounds the corners itself.

## Using the result

```bash
scripts/make-favicon.sh path/to/generated.png
```

The script expects a square image, 512 × 512 px or larger. It writes the following files to `public/` and points both `index.html` files at them:

- `favicon.ico` (16, 32, 48 and 64 px);
- `favicon-32.png`;
- `favicon-192.png`;
- `apple-touch-icon.png` (180 px).

It removes `favicon.svg`.
