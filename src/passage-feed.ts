import { mixPassages } from "../server/feed-order";
import type { Passage, PassagePage } from "./types";

export const SEEN_PASSAGES_KEY = "tomar:seen-passages";
const REPLAY_BATCH_SIZE = 10;

export function readSeenPassages(value: string | null): Set<string> {
  try {
    const ids: unknown = JSON.parse(value ?? "[]");
    return new Set(Array.isArray(ids) ? ids.filter((id): id is string => typeof id === "string" && id.length > 0) : []);
  } catch {
    return new Set();
  }
}

export class PassageFeed {
  private readonly catalog = new Map<string, Passage>();
  private readonly requestedCursors = new Set<string>();
  private pending: Passage[] = [];
  private replay: Passage[] = [];
  private replayingSkipped = false;
  private cursor: string | null | undefined;

  constructor(private readonly getPage: (cursor?: string) => Promise<PassagePage>) {}

  get hasPages() {
    return this.cursor !== null;
  }

  get hasQueuedReplay() {
    return this.replay.length > 0;
  }

  includeOpenedPassage(passage: Passage) {
    this.catalog.set(passage.id, passage);
    this.pending = this.pending.filter(item => item.id !== passage.id);
  }

  async takeUnseen(seen: ReadonlySet<string>): Promise<Passage[]> {
    // Fill enough space to scroll even if most items on a page have been seen.
    while (this.cursor !== null && this.pending.filter(item => !seen.has(item.id)).length < 3) {
      const cursor = this.cursor;
      const page = await this.getPage(cursor);
      if (page.nextCursor !== null && (page.nextCursor === cursor || this.requestedCursors.has(page.nextCursor))) {
        throw new Error("Pasaj akışı ilerleyemedi. Tekrar deneyin.");
      }
      if (cursor !== undefined) this.requestedCursors.add(cursor);
      for (const item of page.items) {
        if (this.catalog.has(item.id)) continue;
        this.catalog.set(item.id, item);
        if (!seen.has(item.id)) this.pending.push(item);
      }
      this.cursor = page.nextCursor;
    }
    const items = this.pending.filter(item => !seen.has(item.id));
    this.pending = [];
    return items;
  }

  takeReplay(seen: ReadonlySet<string>, previousId: string | null): Passage[] {
    if (this.hasPages) return [];
    if (this.replayingSkipped) this.replay = this.replay.filter(item => !seen.has(item.id));
    if (!this.replay.length) {
      const all = [...this.catalog.values()];
      const skipped = all.filter(item => !seen.has(item.id));
      const previous = previousId ? this.catalog.get(previousId) : undefined;
      this.replayingSkipped = skipped.length > 0;
      this.replay = mixPassages(skipped.length ? skipped : all, previous);
      if (this.replay.length > 1 && this.replay[0].id === previousId) this.replay.push(this.replay.shift()!);
    }
    return this.replay.splice(0, REPLAY_BATCH_SIZE);
  }
}
