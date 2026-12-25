// The characters no modern keyboard has, a tap away from the source.
// `chars` comes from the page's own character set, in CP437 order.
export const families = chars => ({
    "█": "█▓▒░▀▄▌▐■",
    "┼": "─│┌┐└┘├┤┬┴┼",
    "╬": "═║╔╗╚╝╠╣╦╩╬",
    "▲": "▲▼◄►↑↓←→↔↕",
    "♥": "♥♦♣♠•◘○◙·∙☺☻♂♀♪♫☼",
    "…": chars.filter(c => c > "~" || c === "⌂").join("").trim()
});

// Where typing `char` at `at` should go. In the drawing it replaces what is
// there, so that the rest of the line stays in place; in the code it inserts.
export function place(source, at, end = at) {
    if (at !== end) return [at, end];
    const lines = source.split("\n"), mark = lines.lastIndexOf("---");
    const code = mark < 0 ? Infinity : lines.slice(0, mark).join("\n").length + 1;
    const next = source.codePointAt(at);
    if (at >= code || next === undefined || next === 10) return [at, at];
    return [at, at + (next > 0xffff ? 2 : 1)];
}
