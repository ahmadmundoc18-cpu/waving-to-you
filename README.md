# Waving to You

A tiny 8-bit beach with a few words that type themselves out, then a short poem acted out under a hidden wishing tree, then back to the beach.

**Live:** https://ahmadmundoc18-cpu.github.io/waving-to-you/

Plain HTML, CSS and JavaScript. No build step and no dependencies. Everything is drawn pixel by pixel on a small canvas and scaled up.

| File | What it does |
|---|---|
| `scene.js` | The words, the beach and the main loop |
| `tree.js` | The wishing tree, the couple and the poem's animation |
| `song.js` | The music: `music/1.mp3`, then `music/2.mp3`, then round again |
| `pixels.js` | Shared drawing tools and the pixel font |

## Change things

- **Words:** `MESSAGE`, `POEM` and `ENDING` at the top of `scene.js`, with the typing and fading speeds below them. `tree.js` times its animation to words in the poem, so check its `cue(...)` calls if you reword it. New characters need a glyph in `FONT` in `pixels.js`.
- **The couple:** `HIM` and `HER` at the top of `tree.js`.
- **Music:** replace the files in `music/`.

## Run it locally

Open `index.html` in a browser. If there is a `song.mp3` next to it, that plays instead of `music/`. It is ignored by git and never published.
