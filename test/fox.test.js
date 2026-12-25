import test from "node:test";
import assert from "node:assert/strict";
import pages from "../src/pages.js";
import { Page, codes } from "../src/fox.js";
import { families, place } from "../src/palette.js";

const named = new Map([...codes].map(([c, i]) => [i, c]));
function shown(source, t = 1) {
    const page = new Page(source);
    try {
        const { glyphs, inks } = page.frame(t);
        return { text: [...glyphs].map(g => named.get(g)).join("").trimEnd(), inks };
    } finally { page.dispose(); }
}

for (const name in pages) test(`page ${name} runs`, () => {
    const page = new Page(pages[name]);
    try {
        for (let i = 1; i < 60; i++) page.frame(i * 266);
        if (page.hasSound) assert.equal(page.sound(8000, 800).length, 800);
        assert.deepEqual(page.missing, []);
        assert.deepEqual(page.odd, []);
    } finally { page.dispose(); }
});

test("a file without roots is a page", () => assert.equal(shown("hello").text, "hello"));

test("the leftmost, then longest text wins, whatever the order", () => {
    assert.equal(shown("abcd\n---\ntext['abc']='X'; text['bcd']='Y'").text, "X  d");
    assert.equal(shown("abcd\n---\ntext['bcd']='Y'; text['abc']='X'").text, "X  d");
});

test("numbers and characters", () => {
    assert.equal(shown("#\n---\ntext['#'] = 7").text, "7");
    assert.equal(shown("#\n---\ntext['#'] = 'A'").text, "A");
    assert.equal(shown("##\n---\ntext['##'] = 123").text, "##");
});

test("colour: with the character, then the text, then the page", () => {
    const { inks } = shown("abc\n---\ntext.a = ['x', 12]; ink.a = 1; ink.b = 2; ink[''] = 3");
    assert.deepEqual([...inks.slice(0, 3)], [12, 2, 3]);
});

test("a page starts from zero every time", () => {
    const source = "[+] #\n---\nlet n = 0\ntext['#'] = () => n\ntouch['[+]'] = () => { n++ }";
    const page = new Page(source);
    try { page.press("[+]", 0, 0, 0); assert.equal(named.get(page.frame(1).glyphs[4]), "1"); } finally { page.dispose(); }
    assert.equal(shown(source).text, "[+] 0");
});

test("touching changes the page or opens another", () => {
    const page = new Page("[+] #\n---\nlet n = 0\ntext['#'] = () => n\ntouch['[+]'] = () => { n++ }\ntouch['#'] = '/next'");
    try {
        assert.equal(page.press("[+]", 0, 0, 0), "");
        assert.equal(named.get(page.frame(1).glyphs[4]), "1");
        assert.equal(page.press("#", 0, 4, 0), "/next");
    } finally { page.dispose(); }
});

test("nothing of the web exists inside", () => {
    const names = ["document", "window", "fetch", "Worker", "OffscreenCanvas", "XMLHttpRequest", "WebSocket", "importScripts", "localStorage", "setTimeout", "process", "require", "Date"];
    const code = `text['#'] = () => ${JSON.stringify(names)}.filter(n => n in (() => {}).constructor('return this')()).length`;
    assert.equal(shown("#\n---\n" + code).text, "0");
    assert.equal(shown("#########\n---\ntext['#########'] = typeof Math.random").text, "undefined");
});

test("runaway pages are cut, errors carry their line", () => {
    assert.throws(() => new Page("a\n---\nfor (;;);"), /stopped/);
    assert.throws(() => new Page("a\n---\nlet a = []; for (;;) a.push(new Array(1e5).fill(1))"), /out of memory/);
    assert.throws(() => new Page("a\n---\n\nlet x = = 2"), /Line 4/);
});

test("chars gives every character by its code", () => {
    const page = new Page(pages.characters);
    try {
        const { glyphs } = page.frame(1);
        for (let c = 0; c < 255; c++) assert.equal(glyphs[(5 + (c >> 4)) * page.w + 5 + (c & 15) * 2], c || 32);
    } finally { page.dispose(); }
    assert.equal(shown("#\n---\nconst chars = 'mine'\ntext['#'] = chars[0]").text, "m");
});

test("the palette only offers characters that exist", () => {
    for (const c of Object.values(families([...codes.keys()])).join("")) assert.ok(codes.has(c), c);
});

test("the palette keeps the drawing in place and inserts in the code", () => {
    const source = "ab\nc\n---\nxy";
    assert.deepEqual(place(source, 0), [0, 1]);
    assert.deepEqual(place(source, 2), [2, 2]);
    assert.deepEqual(place(source, 9), [9, 9]);
    assert.deepEqual(place(source, 0, 2), [0, 2]);
    assert.deepEqual(place("ab", 1), [1, 2]);
});

const counter = "# #\n---\nlet n = 0, was = false\nevery[256] = () => { if (button.a && !was) n++; was = button.a }\ntext['#'] = (t, x) => x ? button.a ? 'x' : 'o' : n";
const see = (page, t) => String.fromCharCode(...page.frame(t).glyphs.slice(0, 3));

test("a tap between two frames is seen once", () => {
    const page = new Page(counter);
    try {
        assert.equal(see(page, 0), "0 o");
        page.hold("a", true); page.hold("a", false);
        assert.equal(see(page, 100), "0 o"); // same slice: nothing changes yet
        assert.equal(see(page, 260), "1 x");
        assert.equal(see(page, 400), "1 x");
        assert.equal(see(page, 520), "1 o");
    } finally { page.dispose(); }
});

test("a held button stays held, without repeat", () => {
    const page = new Page(counter);
    try {
        see(page, 0);
        page.hold("a", true);
        for (let t = 256; t < 9000; t += 137) assert.equal(see(page, t), "1 x");
        page.hold("a", false);
        assert.equal(see(page, 9300), "1 o");
    } finally { page.dispose(); }
});

test("the shell learns which buttons a page reads, and only it sets them", () => {
    const page = new Page(counter);
    try { page.frame(1); assert.deepEqual([...page.used], ["a"]); } finally { page.dispose(); }
    assert.throws(() => new Page("a\n---\nbutton.a = 1"), /can be read, not set/);
    const quiet = new Page(pages.counter);
    try { quiet.frame(1); assert.equal(quiet.used.size, 0); } finally { quiet.dispose(); }
});
