# Particle Portrait

A full-screen, drone-show style animation that runs in the browser. A swarm of glowing dots gathers into a
rotating sphere, bursts, and morphs into a dotted portrait of **any image you choose**. Fireworks light up
the night-city background and a message fades in underneath.

Pure HTML + CSS + JavaScript. No build step, no dependencies.

![Preview](docs/preview.svg)

## Features

- Sphere → portrait morph built from the pixels of your image (hexagonal dot grid, brightness follows the picture)
- Contrast adapts automatically to dark or bright photos
- Settings panel (gear icon, top-right): **load an image**, edit the **title** (dotted text) and the **message**
- Changes replay quickly (the intro is skipped), press **R** or **Space** for the full animation
- Fills any screen size; click the screen or press **F** for true fullscreen
- Works on desktop and mobile

## Quick start

**Option 1 - double-click.** Open `index.html` in Chrome, Edge or Firefox. The bundled picture works straight from disk.

**Option 2 - local server (needed for your own image file).** Browsers do not let a page read image files from disk,
so to use your own picture by filename (see below) run a tiny local server:

| OS | Command |
| --- | --- |
| Windows | double-click `start.bat` |
| macOS / Linux | `./start.sh` |
| Any | `python -m http.server 8000`, then open <http://localhost:8000> |

**Option 3 - GitHub Pages.** Push the repo, then *Settings → Pages → Deploy from branch → `main` / root*.
Your site appears at `https://<your-user>.github.io/<repo>/` and reads images by filename with no extra setup.

## Use your own image

You do not need to touch the animation code.

1. **Drop your picture into the project folder**, next to `index.html`.
2. Open **`image-data.js`** and change the one filename:

   ```js
   // Replace particle-placeholder.svg with the exact filename of your custom image stored in this folder.
   window.DEFAULT_IMAGE = "particle-placeholder.svg";
   ```

   For example `window.DEFAULT_IMAGE = "my-photo.jpg";` (the name must match exactly, including capitals and extension).
3. Reload the page (served by a local server or GitHub Pages).

Just want to try a picture quickly? Click the gear icon → **Load image…** (or drag & drop an image onto the page).
That works everywhere, even when opened from disk.

> Tip: photos with a clear subject and good contrast look best. Landscape or portrait both fit the screen.

## Controls

| Action | How |
| --- | --- |
| Settings | gear icon (top-right) |
| Fullscreen | click the animation, or press `F` |
| Replay | `R` or `Space` |
| Close settings | `Esc`, or click the animation |

## Customise

Edit the `CONFIG` block at the top of `script.js`:

| Option | What it does |
| --- | --- |
| `message` | line that fades in under the portrait (`""` for none) |
| `label` | dotted word under the portrait (`""` for none) |
| `color` | dot colour as `[r, g, b]` |
| `dots` | dots across the portrait (more = finer but slower) |
| `dot` | dot size |
| `minLum`, `gamma` | which pixels become dots / contrast (`gamma: null` = automatic) |
| `timeline` | seconds for the swarm and sphere stages |
| `fireworksFrom` | when fireworks start |
| `loopAfter` | seconds to hold before looping (`0` = play once) |

## Project structure

```
index.html          page markup (canvas + settings panel)
style.css           styling
script.js           the animation and settings logic
image-data.js       the one filename for your default image
image-fallback.js   built-in copy of the bundled picture (lets it work from disk)
particle-placeholder.svg  neutral, locally generated default picture
start.bat / start.sh  one-click local server helpers
docs/preview.svg    locally generated preview used in this README
```

## How it works

1. The image is drawn to an off-screen canvas and sampled on a hexagonal grid; each sample's brightness becomes a dot.
2. The same number of dots are laid out on a Fibonacci sphere that rotates in 3D with perspective.
3. At the morph stage each dot flies from its place on the sphere to its target pixel along a curved path.
4. Dots are drawn as pre-rendered glow sprites with additive blending, which keeps thousands of dots smooth.

## Troubleshooting

- **"Your browser blocks reading images straight from disk"** - run `start.bat` / `start.sh` (or any local server),
  or use gear → *Load image…*.
- **"Couldn't find …"** - the filename in `image-data.js` does not match a file in the folder.
- **Picture looks too faint or too dense** - adjust `dots`, `minLum` and `gamma` in `CONFIG`.
- **Slow on an old phone** - lower `dots` (for example `60`).

## Credits & License

Created by **delsonmark**. Please keep the credit mark in the corner of the animation when you share or fork it.
Make sure you have the right to use any picture you publish.

The bundled default image and preview are locally generated abstract artwork and contain no third-party imagery.
