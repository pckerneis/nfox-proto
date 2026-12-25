// A page: a drawing, a line "---", then plain JavaScript in a closed engine.
import { load } from "../vendor/quickjs.js";
import { decodeCp437 } from "./cp437.js";
import prelude from "./prelude.js";

const engine = await load();
export const chars = [...decodeCp437(Uint8Array.from({ length: 256 }, (_, i) => i))];
chars[0] = chars[255] = " ";
export const codes = new Map(chars.map((c, i) => [c, i]));
codes.set(" ", 32);

// The buttons a shell may offer. How they look and which key they are is its business.
export const BUTTONS = ["up", "down", "left", "right", "a", "b"];

export class Page {
    held = 0; tapped = 0; slice = -1;
    used = new Set();

    constructor(source) {
        const lines = source.replace(/\r/g, "").split("\n");
        const mark = lines.lastIndexOf("---"), cut = mark < 0 ? lines.length : mark;
        const drawing = lines.slice(0, cut).map(line => [...line]);
        this.w = Math.max(40, ...drawing.map(line => line.length));
        this.h = Math.max(1, drawing.length);
        if (this.w > 200 || this.h > 1000) throw new Error("Drawing too large: 200 columns and 1000 lines at most.");
        const rows = Array.from({ length: this.h }, (_, y) => (drawing[y] ?? []).join("") + " ".repeat(this.w - (drawing[y]?.length ?? 0)));
        this.odd = [...new Set(drawing.flat())].filter(c => !codes.has(c));

        this.runtime = engine.newRuntime();
        this.runtime.setMemoryLimit(32 << 20);
        this.runtime.setMaxStackSize(256 << 10);
        this.runtime.setInterruptHandler(() => performance.now() > this.limit);
        this.vm = this.runtime.newContext();
        try {
            this.handles = {};
            const make = this.eval(prelude, "nfox", 1000);
            const api = this.call(make, [this.vm.unwrapResult(this.vm.evalCode(JSON.stringify(rows))), this.vm.newNumber(this.w), this.vm.newNumber(this.h), this.vm.newString(chars.join(""))], 1000);
            for (const name of ["frame", "sound", "spots", "press", "missing"]) this.handles[name] = this.vm.getProp(api, name);
            api.dispose(); make.dispose();

            // Blank lines in front, so that errors carry the line of the file.
            const code = lines.slice(cut + 1).join("\n");
            this.eval("\n".repeat(cut + 1) + code, "page", 500).dispose();
            const kind = this.eval("typeof audio", "nfox", 100);
            this.hasSound = this.vm.dump(kind) === "function";
            kind.dispose();
            this.missing = JSON.parse(this.text("missing"));
        } catch (e) { this.dispose(); throw e; }
    }

    open(result) {
        if (!result.error) return result.value;
        const e = this.vm.dump(result.error);
        result.error.dispose();
        const line = /page:(\d+)/.exec(e?.stack ?? "")?.[1];
        if (e?.message === "interrupted") throw new Error("Too long: stopped.");
        const what = e?.message ?? String(e);
        throw new Error((line ? `Line ${line}: ` : "") + what);
    }
    eval(code, file, ms) { this.limit = performance.now() + ms; return this.open(this.vm.evalCode(code, file)); }
    call(fn, args, ms) {
        this.limit = performance.now() + ms;
        try { return this.open(this.vm.callFunction(fn, this.vm.undefined, ...args)); }
        finally { args.forEach(a => a.dispose()); }
    }
    text(name, ...args) {
        const h = this.call(this.handles[name], args, 200), s = this.vm.getString(h);
        h.dispose();
        return s;
    }
    bytes(handle, length) {
        const life = this.vm.getArrayBuffer(handle), copy = Uint8Array.from(life.value);
        life.dispose();
        if (copy.length !== length) throw new Error("unexpected output");
        return copy;
    }

    // The second wall: whatever the page did, only cells and bytes come out.
    frame(t) {
        // Buttons change only when t >> 8 does, and a press lasts one such slice
        // at least: every[256] sees them all, however short, on any machine.
        const slice = Math.floor(t / 256);
        let mask = -1;
        if (slice !== this.slice) { mask = this.held | this.tapped; this.tapped = 0; this.slice = slice; }
        const pair = this.call(this.handles.frame, [this.vm.newNumber(t), this.vm.newNumber(mask)], 200);
        const a = this.vm.getProp(pair, 0), b = this.vm.getProp(pair, 1), u = this.vm.getProp(pair, 2);
        BUTTONS.forEach((name, i) => { if (this.vm.getNumber(u) >> i & 1) this.used.add(name); });
        try {
            const glyphs = new Uint8Array(this.w * this.h).fill(32);
            let i = 0;
            for (const c of this.vm.getString(a)) { if (i >= glyphs.length) break; glyphs[i++] = codes.get(c) ?? 63; }
            return { glyphs, inks: this.bytes(b, glyphs.length) };
        } finally { a.dispose(); b.dispose(); u.dispose(); pair.dispose(); }
    }
    hold(name, down) {
        const bit = 1 << BUTTONS.indexOf(name);
        if (down) { this.held |= bit; this.tapped |= bit; } else this.held &= ~bit;
    }
    sound(t, n) {
        const h = this.call(this.handles.sound, [this.vm.newNumber(t), this.vm.newNumber(n)], 200);
        try { return this.bytes(h, n); } finally { h.dispose(); }
    }
    spots() { const [spots, rest] = JSON.parse(this.text("spots")); return { spots, rest }; }
    press(name, t, x, y) { return this.text("press", this.vm.newString(name), ...[t, x, y].map(n => this.vm.newNumber(n))); }

    // A finger is wider than a cell: take the closest text within reach.
    spotAt(x, y) {
        const { spots, rest } = this.spots();
        let best = null, near = 3.1;
        for (const s of spots) {
            const d = Math.max(s.x - x, 0, x - (s.x + s.length - 1)) + Math.abs(s.y - y) * 1.6;
            if (d < near) { near = d; best = s; }
        }
        return best ?? (rest ? { name: "", x, y, length: 1 } : null);
    }
    dispose() {
        for (const h of Object.values(this.handles ?? {})) h.dispose();
        this.handles = {};
        try { this.vm.dispose(); this.runtime.dispose(); } catch {}
    }
}
