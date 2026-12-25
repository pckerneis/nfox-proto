# nfox-proto

A text file that comes alive. Above the line, a drawing. Below it, plain
JavaScript that says what each visible text does.

```
  pressed ### times   [ +1 ]

---
let n = 0

text["###"] = () => n
ink["###"] = () => n > 9 ? 12 : 14
touch["[ +1 ]"] = () => { n++ }
```

This is a prototype of a second take on nfox: no syntax of its own, a fixed
character grid, and the same picture and sound on every machine.

## Run it

```
npm start     # serves the folder; ES modules need a web server
npm test      # no install needed
```

There is no build step. `npm install && npm run vendor` is only for updating
QuickJS, which is bundled in `vendor/`.

## Publish it

Each push to `main` runs the tests, then publishes `index.html`, `src/` and
`vendor/` on GitHub Pages. Turn it on once in Settings > Pages, with "GitHub
Actions" as the source.

## What a page can say

| Name | Meaning |
| --- | --- |
| `text["###"]` | what is shown in place of that text |
| `ink["###"]` | its colour: 0-15, plus 16 times the paper colour |
| `touch["[ +1 ]"]` | what happens when it is touched; `"/name"` opens a page |
| `every[2048]` | what happens each time `t` advances by that much (64 at least) |
| `audio` | a function of `t` giving one byte, 8000 times a second |
| `button.left` | `true` while held: `up`, `down`, `left`, `right`, `a`, `b` |
| `page[y][x]` | the drawing, as it was written |
| `chars[178]` | the 256 characters, in CP437 order: here `▓` |

Each entry is a value, or a function `(t, x, y)` that gives it. `audio` only
receives `t`. There is one clock, `t`, which counts 8000 a second.

- **Quotes always mean the drawing as written**, never what is on screen.
- **The drawing is read left to right and the longest text wins.** The order of
  the lines never matters. Each table (`text`, `ink`, `touch`) reads it on its own.
- **The empty text `""` is found everywhere**, so `ink[""]` is the colour of
  whatever nothing else names.
- **`text` may return `["♦", 12]`**, a character and its colour. That colour comes
  first, then `ink` of the text, then `ink[""]`.
- **A number too wide for its place** leaves the drawing visible.
- **A page starts from zero** each time it is opened or edited. Nothing is
  remembered behind its back.

## Buttons

A page reads six buttons. It never knows what they look like: the shell decides,
and offers only those the page has read. Here, a pad on touch screens; elsewhere
the arrow keys, X or space for A, and the key left of X for B.

- **State only, no repeat.** A page that wants one counts for itself, as `pencil` does.
- **Read them in `every[256]`.** Buttons change only when `t >> 8` does, and a
  press lasts at least that long, so no tap is lost there. A slower `every` can
  miss one: `snake` reads often and moves slowly.

## Typing the characters

The source editor has a palette under it. In the drawing, a character from the
palette replaces the one after the caret, so the line keeps its width. At the
end of a line, and in the code, it inserts. With a selection, it replaces it.

## JavaScript, not the web

Two walls keep a page inside its page:

1. The code runs in QuickJS, compiled to WebAssembly. There is no `document`,
   no `fetch`, no timers. Endless loops and memory are cut.
2. All that comes out is CP437 characters, colours and bytes of sound. Even code
   that escaped the first wall could not express an iframe.

`Date` and `Math.random` are removed, so that a page depends only on `t` and on
what was touched.

## Files

- `index.html`: canvas, sound, input and the source editor
- `src/prelude.js`: runs inside QuickJS and defines the names above
- `src/fox.js`: loads a page and carries cells and bytes out
- `src/pages.js`: the example pages
- `src/palette.js`: the character palette of the editor
- `src/font.js`, `src/cp437.js`: the font and the character set

## Known gaps

- No memory: loading and saving will be an explicit call, answered by the shell.
- No text entry: a page cannot ask for typing yet.
- Tested in Chrome only. Safari and iPhone are still to check.
- Pages live in `src/pages.js`; edits stay in the browser, with no export.

## Licence and credits

MIT, see `LICENSE`. Two parts keep their own licence:

- `src/font.js` is [Spleen](https://github.com/fcambus/spleen) 8x16 by Frederic
  Cambus, BSD 2-Clause. The licence is in the file.
- `vendor/quickjs.js` is [QuickJS](https://bellard.org/quickjs/) through
  [quickjs-emscripten](https://github.com/justjake/quickjs-emscripten), MIT. See
  `vendor/LICENSES.txt`.
