"use client";

import { useState } from "react";
import Image from "next/image";
import { ExternalLink, Play } from "lucide-react";

interface ClassicVideo {
  readonly id: string;
  readonly overlayTitle: string;
  readonly channel: string;
  readonly cardTitle: string;
  readonly subtitle: string;
}

const CLASSIC_VIDEOS: readonly ClassicVideo[] = [
  {
    id: "j8R2cl8xA70",
    overlayTitle:
      "The Greatest Chase – The ultimate montage of India's epic triumph",
    channel: "ICC",
    cardTitle: "Australia Women vs India Women",
    subtitle: "ICC · Women's World Cup semi-final · 2025",
  },
  {
    id: "3yiWqnKl7lQ",
    overlayTitle: "The Epic Montage | T20 World Cup 2024 Final",
    channel: "ICC",
    cardTitle: "India vs South Africa",
    subtitle: "ICC · T20 World Cup final · 2024",
  },
  {
    id: "lecHBYPpjZM",
    overlayTitle: "Australia v India 2024-25 | Fifth Test | Day Three",
    channel: "cricket.com.au",
    cardTitle: "Australia v India 2024-25 · Fifth Test",
    subtitle: "Border-Gavaskar Trophy · Day Three · 2025",
  },
  {
    id: "_bb33rYsAvI",
    overlayTitle:
      "India orchestrates memorable win over Pakistan | Match Recap",
    channel: "ICC",
    cardTitle: "India vs Pakistan",
    subtitle: "ICC · T20 World Cup · New York · 2024",
  },
];

export function ClassicMatchesGrid() {
  const [playingIds, setPlayingIds] = useState<Readonly<Record<string, boolean>>>(
    {},
  );

  const handlePlay = (id: string) => {
    setPlayingIds((prev) => ({ ...prev, [id]: true }));
  };

  return (
    <section
      aria-labelledby="classic-matches-heading"
      className="mx-auto mt-7 w-full max-w-[1280px] px-4 pb-10 lg:px-6"
    >
      <div className="flex items-center justify-between gap-2">
        <h2
          id="classic-matches-heading"
          className="text-lg font-bold tracking-tight text-[#F4F5F7]"
        >
          Classic matches
        </h2>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-5 md:grid-cols-2">
        {CLASSIC_VIDEOS.map((video) => {
          const isPlaying = Boolean(playingIds[video.id]);
          const watchUrl = `https://www.youtube.com/watch?v=${video.id}`;
          return (
            <article
              key={video.id}
              className="group rounded-xl border border-white/[0.08] bg-[#101218] p-3 transition-all hover:border-white/20"
            >
              <div className="relative aspect-video overflow-hidden rounded-lg bg-[#07080B]">
                {isPlaying ? (
                  <iframe
                    src={`https://www.youtube-nocookie.com/embed/${video.id}?autoplay=1&rel=0`}
                    title={video.cardTitle}
                    className="h-full w-full border-0"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                ) : (
                  <>
                    <Image
                      src={`https://i.ytimg.com/vi/${video.id}/hqdefault.jpg`}
                      alt={video.cardTitle}
                      fill
                      unoptimized
                      sizes="(max-width: 768px) 100vw, 600px"
                      className="object-cover transition duration-300 group-hover:scale-[1.02]"
                    />
                    <div
                      className="pointer-events-none absolute inset-x-0 top-0 bg-gradient-to-b from-black/80 via-black/30 to-transparent p-3"
                      aria-hidden="true"
                    >
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-[#F5B700] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#07080B] uppercase">
                          {video.channel}
                        </span>
                        <span className="truncate text-xs font-medium text-white">
                          {video.overlayTitle}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handlePlay(video.id)}
                      aria-label={`Play ${video.cardTitle}`}
                      className="absolute inset-0 flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#F5B700]"
                    >
                      <span className="flex h-10 w-14 items-center justify-center rounded-xl bg-[#D91636]/95 text-white shadow-xl transition group-hover:scale-105 group-hover:bg-[#FF0000]">
                        <Play className="h-5 w-5 fill-current pl-0.5" />
                      </span>
                    </button>

                    <div
                      className="pointer-events-none absolute right-2.5 bottom-2.5 flex items-center gap-1.5 rounded-md bg-black/75 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-sm"
                      aria-hidden="true"
                    >
                      <span>Watch on YouTube</span>
                    </div>
                  </>
                )}
              </div>

              <div className="flex items-start justify-between gap-3 px-1 pt-3">
                <div className="min-w-0">
                  <h3 className="truncate text-sm font-semibold text-[#F4F5F7]">
                    {video.cardTitle}
                  </h3>
                  <p className="mt-0.5 truncate text-xs text-[#9CA3AF]">
                    {video.subtitle}
                  </p>
                </div>
                <a
                  href={watchUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Open ${video.cardTitle} on YouTube`}
                  title="Open on YouTube"
                  className="inline-flex shrink-0 items-center gap-1 rounded-md border border-white/[0.08] bg-[#171B24] px-2 py-1 text-[11px] font-medium text-[#9CA3AF] transition hover:border-white/20 hover:text-white"
                >
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
