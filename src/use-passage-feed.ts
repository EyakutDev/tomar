import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { getPassage, getPassages, isDemo } from "./api";
import { PassageFeed, readSeenPassages, SEEN_PASSAGES_KEY } from "./passage-feed";
import type { Passage } from "./types";

const VISIBLE_RATIO = 0.65;
const SEEN_AFTER_MS = 1_000;
const REPLAY_HISTORY_LIMIT = 60;
const LAST_KEY = "merak:last";
const historyKey = isDemo ? `${SEEN_PASSAGES_KEY}:demo` : SEEN_PASSAGES_KEY;
const lastKey = isDemo ? `${LAST_KEY}:demo` : LAST_KEY;

type Card = { passage: Passage; key: string };

class FeedSession {
  catalog = new PassageFeed(getPassages);
  firstPass: Card[] = [];
  replay: Card[] = [];
  replayKey = 0;
  loadingFirst = true;
  loadingMore = false;
  failed = false;

  get lastCard() {
    return this.replay.at(-1) ?? this.firstPass.at(-1);
  }

  addUnseen(passages: Passage[]) {
    this.firstPass.push(...passages.map(passage => ({ passage, key: `pasaj-${passage.id}` })));
  }

  addReplay(passages: Passage[]) {
    const next = passages.map(passage => ({ passage, key: `tekrar-${++this.replayKey}` }));
    this.replay = [...this.replay, ...next].slice(-REPLAY_HISTORY_LIMIT);
  }
}

function readPreference(key: string): string | null {
  try { return localStorage.getItem(key); }
  catch { return null; }
}

export function usePassageFeed(
  feedRef: RefObject<HTMLElement | null>,
  active: boolean,
  savePreference: (key: string, value: string) => void,
) {
  const sessionRef = useRef<FeedSession | null>(null);
  const [seen] = useState(() => readSeenPassages(readPreference(historyKey)));
  const lastSeenRef = useRef<string | null>(readPreference(lastKey));
  const visibleCardRef = useRef<string | null>(null);
  const activeCardRef = useRef<string | null>(null);
  const [cards, setCards] = useState<Card[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [pageError, setPageError] = useState(false);

  const renderCards = useCallback((session: FeedSession) => {
    setCards([...session.firstPass, ...session.replay]);
  }, []);

  const loadFirst = useCallback(async () => {
    const session = new FeedSession();
    sessionRef.current = session;
    setLoading(true);
    setLoadingMore(false);
    setError("");
    setPageError(false);
    setCards([]);
    activeCardRef.current = null;
    visibleCardRef.current = null;
    if (feedRef.current) feedRef.current.scrollTop = 0;

    try {
      const linkedId = new URLSearchParams(location.search).get("p");
      if (linkedId) {
        const linked = await getPassage(linkedId).catch(() => null);
        if (session !== sessionRef.current) return;
        if (linked) {
          session.catalog.includeOpenedPassage(linked);
          session.addUnseen([linked]);
        }
      }
      const unseen = await session.catalog.takeUnseen(seen);
      if (session !== sessionRef.current) return;
      session.addUnseen(unseen);
      if (!session.lastCard) session.addReplay(session.catalog.takeReplay(seen, lastSeenRef.current));
      renderCards(session);
    } catch (cause) {
      if (session !== sessionRef.current) return;
      setError(cause instanceof Error ? cause.message : "Pasajlar yüklenemedi.");
    } finally {
      if (session === sessionRef.current) {
        session.loadingFirst = false;
        setLoading(false);
      }
    }
  }, [feedRef, renderCards, seen]);

  useEffect(() => {
    void loadFirst();
    return () => { sessionRef.current = null; };
  }, [loadFirst]);

  const loadMore = useCallback(async (retry = false) => {
    const session = sessionRef.current;
    const feed = feedRef.current;
    if (!active || !session || !feed || session.loadingFirst || session.loadingMore || (session.failed && !retry)) return;

    // Wait for the reader to reach and see the last card before starting another turn.
    function reachedEnd() {
      const last = session?.lastCard;
      return last && activeCardRef.current === last.key && seen.has(last.passage.id);
    }

    const nearEnd = feed.scrollHeight - feed.clientHeight - feed.scrollTop <= feed.clientHeight * 1.5;
    const canPrefetch = session.catalog.hasPages || session.catalog.hasQueuedReplay;
    if (canPrefetch ? !nearEnd && !retry : !reachedEnd()) return;

    session.loadingMore = true;
    session.failed = false;
    setPageError(false);
    try {
      if (session.catalog.hasPages) {
        setLoadingMore(true);
        const unseen = await session.catalog.takeUnseen(seen);
        if (session !== sessionRef.current) return;
        if (unseen.length) {
          session.addUnseen(unseen);
          renderCards(session);
          return;
        }
      }
      if (session.catalog.hasQueuedReplay || reachedEnd()) {
        session.addReplay(session.catalog.takeReplay(seen, session.lastCard?.passage.id ?? lastSeenRef.current));
        renderCards(session);
      }
    } catch {
      if (session === sessionRef.current) {
        session.failed = true;
        setPageError(true);
      }
    } finally {
      session.loadingMore = false;
      if (session === sessionRef.current) setLoadingMore(false);
    }
  }, [active, feedRef, renderCards, seen]);

  useEffect(() => {
    const feed = feedRef.current;
    if (!active || loading || error || !feed || !cards.length) return;
    let focused: Element | null = null;
    let timer: number | undefined;

    function trackFocusedCard() {
      window.clearTimeout(timer);
      activeCardRef.current = null;
      if (!focused || document.hidden) return;
      const target = focused;
      const id = target.getAttribute("data-passage-id");
      if (!id) return;
      activeCardRef.current = target.id;
      visibleCardRef.current = target.id;
      void loadMore();
      timer = window.setTimeout(() => {
        if (focused !== target || document.hidden) return;
        if (!seen.has(id)) {
          // Merge history written by another tab before saving a new ID.
          for (const storedId of readSeenPassages(readPreference(historyKey))) seen.add(storedId);
          seen.add(id);
          savePreference(historyKey, JSON.stringify([...seen]));
        }
        if (lastSeenRef.current !== id) {
          lastSeenRef.current = id;
          savePreference(lastKey, id);
        }
        void loadMore();
      }, SEEN_AFTER_MS);
    }

    const observer = new IntersectionObserver(entries => {
      const next = entries.find(entry => entry.isIntersecting && entry.intersectionRatio >= VISIBLE_RATIO);
      const target = next?.target
        ?? (entries.some(entry => entry.target === focused) ? null : focused);
      if (focused === target) return;
      focused = target;
      trackFocusedCard();
    }, { root: feed, threshold: VISIBLE_RATIO });
    feed.querySelectorAll("[data-passage-id]").forEach(element => observer.observe(element));
    document.addEventListener("visibilitychange", trackFocusedCard);
    return () => {
      observer.disconnect();
      window.clearTimeout(timer);
      activeCardRef.current = null;
      document.removeEventListener("visibilitychange", trackFocusedCard);
    };
  }, [active, cards, error, feedRef, loadMore, loading, savePreference, seen]);

  function showPassage(passage: Passage): string {
    const session = sessionRef.current;
    const key = `pasaj-${passage.id}`;
    if (!session) return key;
    const existing = [...session.firstPass, ...session.replay].find(card => card.passage.id === passage.id);
    if (existing) return existing.key;
    session.catalog.includeOpenedPassage(passage);
    session.firstPass.unshift({ passage, key });
    renderCards(session);
    return key;
  }

  return {
    cards, loading, loadingMore, error, pageError, loadFirst, visibleCardRef, showPassage,
    onFeedScroll: () => { void loadMore(); },
    retryPage: () => { void loadMore(true); },
  };
}
