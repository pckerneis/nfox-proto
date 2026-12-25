// Runs inside QuickJS, before the page. It holds everything a page can say.
//
//   text["###"]  = t => n               shown in place of that text
//   ink["###"]   = t => n > 9 ? 12 : 7  its colour, 0-15, plus paper * 16
//   touch["+1"]  = () => { n++ }        when it is touched; "/name" opens a page
//   every[2048]  = t => { ... }         every so many ticks of t
//   audio        = t => t*(42&t>>10)    one byte, 8000 times a second
//   button.left                         true while it is held; up down left right a b
//   page[y][x]                          the drawing, as it was written
//   chars[178]                          the 256 characters, in CP437 order
//
// Everywhere, a value or a function (t, x, y) that gives it. The empty text ""
// is found everywhere, so it stands for the cells that nothing else names.
export default String.raw`(function (rows, W, H, all) {
    "use strict";
    delete globalThis.Date;
    delete Math.random;
    const { keys, freeze } = Object, { isArray } = Array, S = String, U8 = Uint8Array, err = TypeError;
    const text = globalThis.text = {}, ink = globalThis.ink = {}, touch = globalThis.touch = {}, every = globalThis.every = {};
    globalThis.page = freeze(rows);
    globalThis.chars = all;
    const cells = rows.map(r => [...r]).flat();

    // Cut the drawing like a lexer: left to right, the longest text wins.
    // The order in which a page names things never matters.
    const cuts = new Map();
    function cut(table) {
        const names = keys(table), id = names.join("\0"), old = cuts.get(table);
        if (old && old.id === id) return old;
        const list = names.filter(n => n !== "").map(n => ({ name: n, chars: [...n] })).sort((a, b) => b.chars.length - a.chars.length);
        const spots = [], owner = new Array(W * H).fill(null), found = new Set();
        for (let y = 0; y < H; y++) for (let x = 0; x < W;) {
            const s = list.find(s => x + s.chars.length <= W && s.chars.every((c, k) => cells[y * W + x + k] === c));
            if (!s) { x++; continue; }
            const spot = { name: s.name, x, y, length: s.chars.length };
            spots.push(spot);
            found.add(s.name);
            for (let k = 0; k < spot.length; k++) owner[y * W + x + k] = spot;
            x += spot.length;
        }
        const result = { id, spots, owner, rest: names.includes(""), missing: list.filter(s => !found.has(s.name)).map(s => s.name) };
        cuts.set(table, result);
        return result;
    }
    const give = (v, t, x, y) => typeof v === "function" ? v(t, x, y) : v;

    // Buttons are read, never defined. Reading one tells the shell to offer it.
    const names = ["up", "down", "left", "right", "a", "b"], button = {};
    let held = 0, used = 0;
    names.forEach((n, i) => Object.defineProperty(button, n, {
        enumerable: true,
        get() { used |= 1 << i; return (held >> i & 1) === 1; },
        set() { throw new err("button." + n + " can be read, not set"); }
    }));
    globalThis.button = freeze(button);

    const last = {};
    return {
        // Characters as one string, colours as bytes. Nothing else ever leaves.
        frame(t, mask) {
            if (mask >= 0) held = mask;
            for (const n of keys(every)) {
                const step = Math.max(64, Number(n) | 0), now = Math.floor(t / step);
                for (let k = Math.max(n in last ? last[n] + 1 : now, now - 7); k <= now; k++) give(every[n], k * step, 0, 0);
                last[n] = now;
            }
            const out = cells.slice(), inks = new U8(W * H), own = new U8(W * H);
            const put = (i, length, v, x, y) => {
                let colour = null;
                if (isArray(v)) [v, colour] = v;
                if (v !== undefined && v !== null) {
                    let s = v === false ? "" : S(v);
                    if (typeof v === "number") { if (s.length > length) v = null; else s = s.padStart(length); }
                    if (v !== null) { const c = [...s]; for (let k = 0; k < length; k++) out[i + k] = c[k] ?? " "; }
                }
                if (colour !== null) for (let k = 0; k < length; k++) { inks[i + k] = colour; own[i + k] = 1; }
            };
            const T = cut(text), I = cut(ink);
            for (const s of T.spots) put(s.y * W + s.x, s.length, give(text[s.name], t, s.x, s.y));
            if (T.rest) for (let i = 0; i < out.length; i++) if (!T.owner[i]) put(i, 1, give(text[""], t, i % W, Math.floor(i / W)));
            for (const s of I.spots) {
                const v = give(ink[s.name], t, s.x, s.y) ?? 7;
                for (let k = 0, i = s.y * W + s.x; k < s.length; k++, i++) if (!own[i]) { inks[i] = v; own[i] = 1; }
            }
            for (let i = 0; i < out.length; i++) if (!own[i]) inks[i] = I.rest ? give(ink[""], t, i % W, Math.floor(i / W)) ?? 7 : 7;
            return [out.join(""), inks.buffer, used];
        },
        sound(t, n) {
            const out = new U8(n), f = audio;
            for (let k = 0; k < n; k++) out[k] = f(t + k);
            return out.buffer;
        },
        spots: () => JSON.stringify([cut(touch).spots, cut(touch).rest]),
        press(name, t, x, y) { const to = give(touch[name], t, x, y); return typeof to === "string" ? to : ""; },
        missing: () => JSON.stringify([...cut(text).missing, ...cut(ink).missing, ...cut(touch).missing])
    };
})`;
