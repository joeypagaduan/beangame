// Tests the owes math. Loads the exact <script id="core"> block from index.html.
// Run: node tests/owes-test.js
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
const src = html.match(/<script id="core">([\s\S]*?)<\/script>/)[1];
const ctx = {};
vm.createContext(ctx);
vm.runInContext(src + "\nthis.Core = Core;", ctx);
const Core = ctx.Core;

let pass = 0, fail = 0;
const norm = (v) => (v && typeof v === "object" && !Array.isArray(v))
  ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, norm(v[k])])) : Array.isArray(v) ? v.map(norm) : v;
const same = (a, b) => JSON.stringify(norm(a)) === JSON.stringify(norm(b));
function check(label, actual, expected) {
  const ok = same(actual, expected);
  ok ? pass++ : fail++;
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${label}` + (ok ? "" : `\n        expected ${JSON.stringify(expected)}\n        got      ${JSON.stringify(actual)}`));
}
function section(t) { console.log(`\n${t}`); }

let T = Date.UTC(2026, 10, 26, 2, 0); // a fixed clock
const tick = (s = 30) => (T += s * 1000);
function game(players, exp) {
  return { id: "t", players, points: {}, entries: [],
    items: JSON.parse(JSON.stringify(Core.DEFAULT_ITEMS.filter((i) => !i.exp || exp))) };
}
const add = (g, type, from, to, item, count, extra) =>
  Core.addEntry(g, Object.assign({ type, from, to, item, count }, extra || {}), tick());
const owe = (g, f, t, item, n, x) => add(g, "owe", f, t, item, n, x);
const paid = (g, f, t, item, n) => add(g, "paid", f, t, item, n);
const even = (g, f, t) => add(g, "even", f, t);
// Board as sorted readable lines, e.g. "M>C 1/4 coin"
const initials = (id) => id[0].toUpperCase();
const board = (g) => Core.debts(Core.computeBoard(g.entries))
  .map((d) => `${initials(d.from)}>${initials(d.to)} ${Core.fmtCount(d.count)} ${d.item}`).sort();
const statuses = (g) => g.entries.map((e) => e.status);
const nowOf = (g, e) => Core.trace(g.entries).get(e.id).after;

// ------------------------------------------------------------------
section("Formatting");
check("1.75 shows as 1 3/4", Core.fmtCount(1.75), "1 3/4");
check("0.25 shows as 1/4", Core.fmtCount(0.25), "1/4");
check("0.5 shows as 1/2", Core.fmtCount(0.5), "1/2");
check("2 shows as 2", Core.fmtCount(2), "2");

// ------------------------------------------------------------------
section("3 players (Joey, Megan, Collin): netting, items that don't net, paid, even");
{
  const g = game(["joey", "megan", "collin"]);
  owe(g, "megan", "collin", "coin", 0.5);
  owe(g, "collin", "megan", "coin", 0.25);
  check("Megan owes Collin 0.5 coin, Collin owes Megan 0.25 coin -> Megan owes Collin 1/4 coin", board(g), ["M>C 1/4 coin"]);

  owe(g, "megan", "collin", "red", 1);
  owe(g, "collin", "megan", "soy", 1);
  check("Red and Soy never net against each other", board(g), ["C>M 1 soy", "M>C 1 red", "M>C 1/4 coin"]);

  owe(g, "collin", "megan", "half", 1);
  owe(g, "megan", "collin", "card", 1);
  check("half coin vs card (both worth 0.5) still don't net",
    board(g), ["C>M 1 half", "C>M 1 soy", "M>C 1 card", "M>C 1 red", "M>C 1/4 coin"]);

  const p = paid(g, "megan", "collin", "coin", 1);
  check("Paid 1 coin when only 1/4 owed stops at 0 (coin line gone)", board(g), ["C>M 1 half", "C>M 1 soy", "M>C 1 card", "M>C 1 red"]);
  check("history line shows 'now 0'", nowOf(g, p), 0);

  paid(g, "megan", "collin", "soy", 1);
  check("Paid when nothing owed in that direction changes nothing", board(g), ["C>M 1 half", "C>M 1 soy", "M>C 1 card", "M>C 1 red"]);

  owe(g, "joey", "megan", "chili", 2);
  even(g, "collin", "megan");
  check("Even clears both directions between Collin and Megan, leaves Joey alone", board(g), ["J>M 2 chili"]);
}

// ------------------------------------------------------------------
section("5 players: fractions, edit-sheet deals, undo, delete, edit");
{
  const P5 = ["joey", "megan", "collin", "sultana", "bill"];
  const g = game(P5);
  owe(g, "collin", "bill", "coin", 1);
  owe(g, "collin", "bill", "coin", 0.75);
  owe(g, "collin", "bill", "red", 1);
  owe(g, "collin", "bill", "cardcoin", 1);
  check("Collin owes Bill: 1 3/4 coin, 1 Red, 1 card for coin",
    board(g), ["C>B 1 3/4 coin", "C>B 1 cardcoin", "C>B 1 red"]);

  // Mid-game deal from the edit sheet: Red 1 -> 3, coin flips to Bill owes Collin 1/2, card for coin removed.
  const b0 = Core.computeBoard(g.entries);
  const deal = Core.dealEntries(b0, "bill", "collin", [
    { item: "red", owed: -3 },      // from Bill's side: Bill owes Collin -3 = Collin owes Bill 3
    { item: "coin", owed: 0.5 },    // Bill owes Collin 1/2 coin
  ], "deal");
  check("edit sheet writes 1 remove + 2 set entries",
    deal.map((e) => `${e.type} ${initials(e.from)}>${initials(e.to)} ${e.item} ${e.count ?? ""}`.trim()).sort(),
    ["remove B>C cardcoin", "set B>C coin 0.5", "set C>B red 3"]);
  const batch = "b1";
  const made = deal.map((f) => Core.addEntry(g, Object.assign({ batch }, f), tick(0)));
  check("after the deal", board(g), ["B>C 1/2 coin", "C>B 3 red"]);
  const tr = Core.trace(g.entries);
  const setRed = made.find((e) => e.item === "red");
  check("history for the Red deal: was 1, now 3", [tr.get(setRed.id).before, tr.get(setRed.id).after], [1, 3]);
  check("deal entries keep the note", made.map((e) => e.note), ["deal", "deal", "deal"]);

  // Undo the whole deal (the 5-second Undo button undoes the batch)
  const undoAt = tick(5);
  made.forEach((e) => Core.undoEntry(g, e.id, undoAt));
  check("undoing the deal restores the board", board(g), ["C>B 1 3/4 coin", "C>B 1 cardcoin", "C>B 1 red"]);
  check("undone deal entries are still in the log", made.map((e) => g.entries.includes(e) && e.status), ["undone", "undone", "undone"]);
  check("undone entries got a changed time", made.every((e) => e.changedAt === undoAt), true);

  // Delete one owe
  const s1 = owe(g, "sultana", "joey", "garden", 2);
  const s2 = owe(g, "sultana", "joey", "garden", 1);
  Core.deleteEntry(g, s2.id, tick());
  check("deleted owe doesn't count", board(g).filter((l) => l.startsWith("S")), ["S>J 2 garden"]);
  check("deleted owe stays in the log as deleted", g.entries.find((e) => e.id === s2.id).status, "deleted");
  check("can't undo a deleted entry", Core.undoEntry(g, s2.id, tick()), false);

  // Edit an older owe that a later 'paid' depends on: replay keeps the edited entry in its old place
  const m1 = owe(g, "megan", "joey", "blue", 1);
  paid(g, "megan", "joey", "blue", 1);
  check("Megan owed 1 Blue and paid it", board(g).filter((l) => l.startsWith("M")), []);
  const edited = Core.editEntry(g, m1.id, { count: 3 }, tick());
  check("edit: old entry marked replaced and linked", [m1.status, m1.replacedBy === edited.id, edited.replaces === m1.id], ["replaced", true, true]);
  check("edit: new entry keeps the original time, records when it was made", [edited.time === m1.time, edited.created === T, edited.source], [true, true, "history edit"]);
  check("edited owe (3) replayed before the paid (1) -> Megan owes Joey 2 Blue", board(g).filter((l) => l.startsWith("M")), ["M>J 2 blue"]);
  check("replaced entry doesn't count but is still logged", g.entries.includes(m1) && m1.status, "replaced");
  check("can't edit a replaced entry again", Core.editEntry(g, m1.id, { count: 9 }, tick()), null);
  const ordered = Core.orderedEntries(g.entries).map((e) => e.id);
  check("history order: new entry sits right after the old one", ordered.indexOf(edited.id) - ordered.indexOf(m1.id), 1);

  // Everything ever logged is still there
  // 4 owes + 3 deal + 2 garden + blue owe + blue paid + the edited copy = 12
  check("log only grows: nothing erased", g.entries.length, 12);
  check("count of each status (active, undone, deleted, replaced)", ["active", "undone", "deleted", "replaced"].map((s) => statuses(g).filter((x) => x === s).length), [7, 3, 1, 1]);

  // Duplicate owe within 60 s
  const d1 = owe(g, "joey", "bill", "stink", 1);
  check("same owe within 60 s is caught", Core.findDuplicate(g, { from: "joey", to: "bill", item: "stink", count: 1 }, T + 20000) === d1, true);
  check("same owe after 60 s is not", Core.findDuplicate(g, { from: "joey", to: "bill", item: "stink", count: 1 }, T + 61000), null);

  // Paid all
  const pa = Core.paidAllEntries(Core.computeBoard(g.entries), "collin", "bill");
  pa.forEach((f) => Core.addEntry(g, f, tick(0)));
  check("Paid all clears Collin -> Bill", board(g).filter((l) => l.includes("C>B") || l.includes("B>C")), []);
}

// ------------------------------------------------------------------
section("7 players (expansion): mixed items, scoring with the game's own values, ties");
{
  const P7 = ["joey", "megan", "collin", "sultana", "bill", "robert", "guest1"];
  const g = game(P7, true);
  owe(g, "joey", "sultana", "coffee", 2);
  // Deal: Joey owes Sultana 1 Coffee, was 2
  const [d] = Core.dealEntries(Core.computeBoard(g.entries), "joey", "sultana", [{ item: "coffee", owed: 1 }], "deal");
  const de = Core.addEntry(g, d, tick());
  const t = Core.trace(g.entries).get(de.id);
  check("deal: Joey owes Sultana 1 Coffee, was 2", [de.type, de.count, t.before, de.note], ["set", 1, 2, "deal"]);
  owe(g, "megan", "robert", "wax", 1);
  owe(g, "robert", "megan", "cocoa", 1);
  owe(g, "guest1", "collin", "half", 3);
  owe(g, "collin", "guest1", "coin", 1);
  owe(g, "bill", "joey", "card", 2);
  check("7-player board: wax/cocoa and half-coin/coin don't net",
    board(g), ["B>J 2 card", "C>G 1 coin", "G>C 3 half", "J>S 1 coffee", "M>R 1 wax", "R>M 1 cocoa"]);

  g.points = { joey: 10, megan: 10, collin: 9, sultana: 9, bill: 11, robert: 10, guest1: 9 };
  const rows = Core.scoreGame(g);
  const fin = Object.fromEntries(rows.map((r) => [r.pid, r.final]));
  // joey: 10 - 0.5 (coffee) + 1 (2 cards) = 10.5 ; sultana 9.5 ; megan 10 ; robert 10
  // collin: 9 + 1.5 (3 half) - 1 = 9.5 ; guest1: 9 + 1 - 1.5 = 8.5 ; bill: 11 - 1 = 10
  check("finals", fin, { joey: 10.5, megan: 10, collin: 9.5, sultana: 9.5, bill: 10, robert: 10, guest1: 8.5 });
  check("ties share a rank (1, 2, 2, 2, 5, 5, 7)", rows.map((r) => `${r.rank} ${r.pid}`),
    ["1 joey", "2 megan", "2 bill", "2 robert", "5 collin", "5 sultana", "7 guest1"]);

  // Old games keep their own values: change the game's copy, not the defaults
  g.items.find((i) => i.id === "card").value = 1;
  check("scoring uses this game's item values (card now worth 1)", Core.scoreGame(g).find((r) => r.pid === "joey").final, 11.5);
  check("default values untouched", Core.DEFAULT_ITEMS.find((i) => i.id === "card").value, 0.5);
}

// ------------------------------------------------------------------
section("Nov 26 six-player example");
{
  const P6 = ["robert", "collin", "sultana", "megan", "bill", "joey"];
  const g = game(P6);
  // Owes chosen to give net B +2.25, C -2, M +0.25, J +0.25, S -0.75, R 0
  owe(g, "collin", "bill", "coin", 1);   // 1
  owe(g, "collin", "bill", "red", 1);    // 0.5
  owe(g, "collin", "bill", "card", 1);   // 0.5
  owe(g, "sultana", "bill", "coin", 0.25);
  owe(g, "sultana", "megan", "coin", 0.25);
  owe(g, "sultana", "joey", "coin", 0.25);
  // noise that must not count: an undone and a deleted owe
  Core.undoEntry(g, owe(g, "robert", "joey", "soy", 4).id, tick());
  Core.deleteEntry(g, owe(g, "bill", "robert", "coin", 2).id, tick());
  g.points = { robert: 12, collin: 16, sultana: 17, megan: 18, bill: 12, joey: 15 };
  const rows = Core.scoreGame(g);
  const net = Object.fromEntries(rows.map((r) => [initials(r.pid), Core.r6(r.owedTo - r.owes)]));
  check("net owes", net, { M: 0.25, S: -0.75, J: 0.25, B: 2.25, C: -2, R: 0 });
  check("final ranking", rows.map((r) => `${r.rank}. ${initials(r.pid)} ${r.final}`),
    ["1. M 18.25", "2. S 16.25", "3. J 15.25", "4. B 14.25", "5. C 14", "6. R 12"]);
  console.log("\n  Breakdown:");
  for (const r of rows) console.log(`    ${r.rank}. ${r.pid.padEnd(8)} ${String(r.points).padStart(2)} points + ${String(r.owedTo).padEnd(4)} owed to them - ${String(r.owes).padEnd(4)} they owe = ${r.final}`);
}

// ------------------------------------------------------------------
section("Home-screen stats across saved games");
{
  const mk = (id, ended, players, points, owes, first) => {
    const g = game(players); g.id = id; g.status = "saved"; g.ended = ended; g.started = ended - 3600e3; g.points = points;
    owes.forEach(([f, t, item, n]) => owe(g, f, t, item, n));
    if (first) { g.firstPlayer = first; g.firstMethod = "poop"; }
    g.result = Core.scoreGame(g);
    return g;
  };
  const Y = Date.UTC(2026, 5, 1), OLD = Date.UTC(2025, 5, 1);
  const games = [
    mk("g1", OLD, ["joey", "megan", "collin"], { joey: 10, megan: 12, collin: 8 }, [["joey", "megan", "red", 1]], "megan"),
    mk("g2", Y, ["joey", "megan", "collin"], { joey: 15, megan: 11, collin: 9 }, [["collin", "joey", "red", 2], ["megan", "joey", "coin", 1]], "megan"),
    mk("g3", Y + 1e6, ["joey", "megan", "collin"], { joey: 14, megan: 13.75, collin: 9 }, [["collin", "megan", "red", 1]], "joey"),
    Object.assign(game(["joey", "megan", "collin"]), { id: "open", status: "open" }),
  ];
  const st = Core.stats(games, { now: Y + 2e6, me: "collin" });
  // finals: g1 J 9.5 M 12.5 C 8 (M wins) | g2 J 17 M 10 C 8 (J) | g3 J 14 M 14.25 C 8.5 (M)
  check("counts only saved games", st.count, 3);
  check("champion = last game's winner (Megan), streak 1", st.champion.winners, [{ pid: "megan", streak: 1 }]);
  check("all-time table: Megan 2 wins, Joey 1", st.all.map((x) => `${x.pid}:${x.wins}`), ["megan:2", "joey:1", "collin:0"]);
  check("this year only counts 2026 games", st.thisYear.map((x) => `${x.pid}:${x.wins}/${x.games}`), ["joey:1/2", "megan:1/2", "collin:0/2"]);
  check("most consistent bowels: Megan, first twice", st.poop.top, { pid: "megan", n: 2 });
  check("never went first (3+ games): Collin", st.poop.never, ["collin"]);
  check("most traded item: Red (3 owes)", st.topItem, { item: "red", n: 3 });
  check("highest score ever: Joey 17", [st.highScore.pid, st.highScore.final], ["joey", 17]);
  check("closest game: Megan beat Joey by 0.25", [st.closest.winner, st.closest.runnerUp, st.closest.gap], ["megan", "joey", 0.25]);
  check("rivalry prefers 'me' (Collin) when set", [st.rivalry.a, st.rivalry.b].includes("collin"), true);
  check("busiest pair in the last game", st.busiest, { a: "collin", b: "megan", count: 1 });
  check("no saved games -> no champion", Core.stats([games[3]]).champion, undefined);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
