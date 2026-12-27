"use client";

import { useEffect, useState } from "react";
import type { Story } from "./content";
import styles from "./home.module.css";

/** When each moment starts, in milliseconds. */
const AT = {
  type: 400,
  read: 2000,
  show: 5000,
  ask: 5700,
  think: 7400,
  answer: 8400,
  source: 9100,
  end: 9900,
};
const TICK = 50;

/** The part of `text` typed so far. */
function typed(text: string, now: number, from: number, to: number) {
  const done = Math.min(1, Math.max(0, (now - from) / (to - from)));
  return text.slice(0, Math.round(text.length * done));
}

/**
 * The product in ten seconds: an address is typed, its pages are read, and a
 * visitor's question is answered. Everything follows from one clock, so it can
 * be paused at any moment. It plays once, and people who prefer less motion
 * see the last frame.
 */
export function Film({ story }: { story: Story }) {
  const [now, setNow] = useState(0);
  const [playing, setPlaying] = useState(false);
  const finished = now >= AT.end;

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setNow(AT.end);
    } else {
      setPlaying(true);
    }
  }, []);

  useEffect(() => {
    if (!playing || finished) return;
    const timer = setInterval(() => setNow((t) => t + TICK), TICK);
    return () => clearInterval(timer);
  }, [playing, finished]);

  function toggle() {
    if (finished) setNow(0);
    setPlaying(finished || !playing);
  }

  const pagesRead = Math.min(
    story.pages.length,
    Math.max(0, Math.floor((now - AT.read) / 420))
  );
  const showSite = now >= AT.show;

  return (
    <figure className={styles.film} data-nosnippet="">
      <div className={styles.stage} aria-hidden="true">
        <div className={styles.scene} data-on={!showSite}>
          <p className={styles.sceneTitle}>
            {now < AT.read ? "Add your website" : "Reading your website"}
          </p>
          <div className={styles.address}>
            <span>{typed(story.address, now, AT.type, AT.read - 400)}</span>
            {now < AT.read && <span className={styles.caret} />}
          </div>
          <div className={styles.pages}>
            {story.pages.map((page, i) => (
              <div key={page} className={styles.page} data-lit={i < pagesRead}>
                <b>{page}</b>
                <i />
                <i />
                <i />
              </div>
            ))}
          </div>
        </div>

        <div className={`${styles.scene} ${styles.site}`} data-on={showSite}>
          <div className={styles.paper}>
            <p className={styles.business}>{story.business}</p>
            <p>{story.tagline}</p>
            <p className={styles.section}>{story.section}</p>
            <p>{story.before}</p>
            <p>
              <mark data-lit={now >= AT.source}>{story.passage}</mark>
            </p>
          </div>
          <div className={styles.chat}>
            <p className={styles.time}>{story.time}</p>
            {now >= AT.ask && (
              <p className={styles.asked}>
                {typed(story.question, now, AT.ask, AT.think - 300)}
              </p>
            )}
            {now >= AT.think && now < AT.answer && (
              <p className={styles.dots}>
                <i />
                <i />
                <i />
              </p>
            )}
            {now >= AT.answer && (
              <div className={styles.answered}>
                <p>{story.answer}</p>
                <p className={styles.from} data-on={now >= AT.source}>
                  From <span>{story.section}</span>
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
      <figcaption className="sr-only">
        An example with a made-up business. Its website address is typed in and
        its pages are read. A visitor asks “{story.question}” and the chat
        answers “{story.answer}” from the “{story.section}” page.
      </figcaption>
      <button type="button" onClick={toggle} className={styles.control}>
        {finished ? "Play again" : playing ? "Pause" : "Play"}
      </button>
    </figure>
  );
}
