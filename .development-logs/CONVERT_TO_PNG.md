# Convert architecture.svg to architecture.png

## Quick Method (Online):
1. Open https://cloudconvert.com/svg-to-png
2. Upload `docs/architecture.svg`
3. Download as `architecture.png`
4. Save to `docs/architecture.png`

## OR Use Browser:
1. Open `docs/architecture.svg` in Chrome/Edge
2. Right-click → "Save image as..."
3. Save as PNG with 2x or 3x resolution for quality

## OR Use ImageMagick (if installed):
```bash
magick convert -density 300 docs/architecture.svg docs/architecture.png
```

## OR Use Inkscape (if installed):
```bash
inkscape docs/architecture.svg --export-filename=docs/architecture.png --export-width=2400
```

The SVG is already committed and will work in GitHub README!
