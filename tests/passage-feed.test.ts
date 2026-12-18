import assert from "node:assert/strict";
import test from "node:test";
import { PassageFeed, readSeenPassages } from "../src/passage-feed";
import type { Passage } from "../src/types";

function passage(id: string): Passage {
  return { id, text: `Pasaj ${id}`, bookTitle: "Kitap", author: "Yazar", translator: null,
    sourceUrl: null, contributorName: "Tomar", curated: true, createdAt: "2026-12-18T00:00:00Z" };
}

test("görülmüş sayfaları ve tekrar eden kimlikleri atlayıp son sayfadaki yeni pasajı gösterir", async () => {
  const calls: Array<string | undefined> = [];
  const feed = new PassageFeed(async cursor => {
    calls.push(cursor);
    if (!cursor) return { items: [passage("1"), passage("2")], nextCursor: "second" };
    return { items: [passage("2"), passage("3")], nextCursor: null };
  });
  const seen = readSeenPassages('["1","2"]');
  assert.deepEqual((await feed.takeUnseen(seen)).map(item => item.id), ["3"]);
  assert.deepEqual(calls, [undefined, "second"]);
  assert.equal(feed.hasPages, false);
});

test("yeni sayfa yüklenemezse bekleyen görülmemiş kartları tekrar denemede korur", async () => {
  let failures = 0;
  const feed = new PassageFeed(async cursor => {
    if (!cursor) return { items: [passage("1"), passage("2")], nextCursor: "last" };
    if (failures++ === 0) throw new Error("Ağ hatası");
    return { items: [passage("3")], nextCursor: null };
  });
  const seen = new Set(["1"]);
  await assert.rejects(feed.takeUnseen(seen), /Ağ hatası/);
  assert.deepEqual(feed.takeReplay(seen, "1"), []);
  assert.deepEqual((await feed.takeUnseen(seen)).map(item => item.id), ["2", "3"]);
});

test("hızlı geçilen pasajlara öncelik verir, ardından bütün seçkiyi tekrar döndürür", async () => {
  const items = Array.from({ length: 22 }, (_, index) => passage(String(index + 1)));
  const feed = new PassageFeed(async () => ({ items, nextCursor: null }));
  const seen = new Set(items.slice(1).map(item => item.id));
  assert.deepEqual((await feed.takeUnseen(seen)).map(item => item.id), ["1"]);
  assert.deepEqual(feed.takeReplay(seen, "22").map(item => item.id), ["1"]);
  seen.add("1");
  let previous = "1";
  for (let round = 0; round < 3; round++) {
    const start = feed.takeReplay(seen, previous);
    assert.notEqual(start[0].id, previous);
    const turn = [...start];
    while (feed.hasQueuedReplay) turn.push(...feed.takeReplay(seen, turn.at(-1)!.id));
    assert.equal(turn.length, items.length);
    assert.deepEqual(new Set(turn.map(item => item.id)), seen);
    previous = turn.at(-1)!.id;
  }
});

test("bağlantıyla açılan kart ilk sayfada ikinci kez görünmez", async () => {
  const linked = passage("1");
  const feed = new PassageFeed(async () => ({ items: [linked, passage("2")], nextCursor: null }));
  feed.includeOpenedPassage(linked);
  assert.deepEqual((await feed.takeUnseen(new Set())).map(item => item.id), ["2"]);
});

test("tekrar kuyruğunda beklerken geri dönülüp görülen pasajı atlar", async () => {
  const items = Array.from({ length: 12 }, (_, index) => passage(String(index + 1)));
  const feed = new PassageFeed(async () => ({ items, nextCursor: null }));
  const seen = new Set<string>();
  await feed.takeUnseen(seen);
  const first = feed.takeReplay(seen, null);
  for (const item of first) seen.add(item.id);
  const justSeen = items.find(item => !seen.has(item.id))!;
  seen.add(justSeen.id);
  const remainder = feed.takeReplay(seen, justSeen.id);
  assert.equal(remainder.length, 1);
  assert.equal(seen.has(remainder[0].id), false);
});
