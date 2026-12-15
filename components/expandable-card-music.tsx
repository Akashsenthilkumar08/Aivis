"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useOutsideClick } from "@/hooks/use-outside-click";
import { musicService, type MusicTrack } from "@/src/utils/musicService";
import { Play, Pause, Volume2, Loader } from "lucide-react";

interface CardItem {
  id: string;
  description: string;
  title: string;
  src: string;
  ctaText: string;
  ctaLink?: string;
  content: () => React.ReactNode;
  track?: MusicTrack;
}

const formatTime = (seconds: number): string => {
  if (!seconds || isNaN(seconds)) return "0:00";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
};

export function ExpandableCardMusic({ 
  tracks, 
  query 
}: { 
  tracks: MusicTrack[];
  query: string;
}) {
  const cards: CardItem[] = tracks.map((track) => ({
    id: track.id,
    title: track.title,
    description: track.artist,
    src: track.cover || "https://via.placeholder.com/200x200?text=" + encodeURIComponent(track.artist),
    ctaText: "Play",
    content: () => (
      <div className="text-sm text-neutral-600 dark:text-neutral-400">
        <p><strong>Artist:</strong> {track.artist}</p>
        <p><strong>Duration:</strong> {formatTime(track.duration)}</p>
        {track.preview && <p><strong>Preview available</strong></p>}
      </div>
    ),
    track,
  }));

  return <ExpandableCardMusicBase cards={cards} />;
}

export default function ExpandableCardMusicBase({ cards }: { cards: CardItem[] }) {
  const [active, setActive] = useState<CardItem | boolean | null>(null);
  const [playingTrackId, setPlayingTrackId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [musicState, setMusicState] = useState({
    isPlaying: false,
    currentTime: 0,
    duration: 0,
  });
  const ref = useRef<HTMLDivElement>(null);
  const id = useId();

  // Subscribe to music service state changes
  useEffect(() => {
    const unsubscribe = musicService.subscribe((state) => {
      setMusicState(state);
    });

    return unsubscribe;
  }, []);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setActive(false);
      }
    }

    if (active && typeof active === "object") {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "auto";
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [active]);

  useOutsideClick(ref as React.RefObject<HTMLDivElement>, () => setActive(null));

  const handlePlayClick = async (card: CardItem, e: React.MouseEvent) => {
    e.stopPropagation();
    
    if (!card.track) {
      console.error("No track data available");
      return;
    }

    try {
      setIsLoading(true);

      // If clicking the same track, toggle play/pause
      if (playingTrackId === card.id && musicState.isPlaying) {
        musicService.pause();
        setPlayingTrackId(null);
      } else {
        // Play the track
        await musicService.playTrack(card.track);
        setPlayingTrackId(card.id);
      }
    } catch (error) {
      console.error("Error playing track:", error);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <>
      <AnimatePresence>
        {active && typeof active === "object" && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/20 h-full w-full z-10"
          />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {active && typeof active === "object" ? (
          <div className="fixed inset-0 grid place-items-center z-[100]">
            <motion.button
              key={`button-${active.title}-${id}`}
              layout
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, transition: { duration: 0.05 } }}
              className="flex absolute top-2 right-2 lg:hidden items-center justify-center bg-white rounded-full h-6 w-6"
              onClick={() => setActive(null)}
            >
              <CloseIcon />
            </motion.button>
            <motion.div
              layoutId={`card-${active.title}-${id}`}
              ref={ref}
              className="w-full max-w-[500px] h-full md:h-fit md:max-h-[90%] flex flex-col bg-white dark:bg-neutral-900 sm:rounded-3xl overflow-hidden"
            >
              <motion.div layoutId={`image-${active.title}-${id}`}>
                <img
                  width={200}
                  height={200}
                  src={active.src}
                  alt={active.title}
                  className="w-full h-80 lg:h-80 sm:rounded-tr-lg sm:rounded-tl-lg object-cover object-top"
                />
              </motion.div>

              <div>
                <div className="flex justify-between items-start p-4">
                  <div>
                    <motion.h3
                      layoutId={`title-${active.title}-${id}`}
                      className="font-bold text-neutral-700 dark:text-neutral-200"
                    >
                      {active.title}
                    </motion.h3>
                    <motion.p
                      layoutId={`description-${active.description}-${id}`}
                      className="text-neutral-600 dark:text-neutral-400"
                    >
                      {active.description}
                    </motion.p>
                  </div>

                  <motion.button
                    layoutId={`button-${active.title}-${id}`}
                    onClick={(e) => handlePlayClick(active, e)}
                    disabled={isLoading}
                    className="px-4 py-3 text-sm rounded-full font-bold bg-green-500 hover:bg-green-600 text-white disabled:opacity-50 flex items-center gap-2 transition-colors"
                  >
                    {isLoading ? (
                      <>
                        <Loader className="w-4 h-4 animate-spin" />
                        Loading...
                      </>
                    ) : playingTrackId === active.id && musicState.isPlaying ? (
                      <>
                        <Pause className="w-4 h-4" />
                        Pause
                      </>
                    ) : (
                      <>
                        <Play className="w-4 h-4" />
                        {active.ctaText || "Play"}
                      </>
                    )}
                  </motion.button>
                </div>

                {/* Music Player Control */}
                {playingTrackId === active.id && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    className="px-4 py-3 border-t border-neutral-200 dark:border-neutral-700"
                  >
                    <div className="flex items-center gap-2 mb-2">
                      <span className="text-xs text-neutral-600 dark:text-neutral-400">
                        {formatTime(musicState.currentTime)}
                      </span>
                      <div className="flex-1 h-1 bg-neutral-200 dark:bg-neutral-700 rounded-full overflow-hidden">
                        <motion.div
                          className="h-full bg-green-500"
                          initial={{ width: 0 }}
                          animate={{
                            width: `${
                              (musicState.currentTime / (musicState.duration || 1)) * 100
                            }%`,
                          }}
                        />
                      </div>
                      <span className="text-xs text-neutral-600 dark:text-neutral-400">
                        {formatTime(musicState.duration)}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Volume2 className="w-4 h-4 text-neutral-600 dark:text-neutral-400" />
                      <input
                        type="range"
                        min="0"
                        max="1"
                        step="0.1"
                        defaultValue="1"
                        onChange={(e) =>
                          musicService.setVolume(parseFloat(e.target.value))
                        }
                        className="flex-1 h-1 bg-neutral-200 dark:bg-neutral-700 rounded-full appearance-none cursor-pointer"
                      />
                    </div>
                  </motion.div>
                )}

                <div className="pt-4 relative px-4">
                  <motion.div
                    layout
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="text-neutral-600 text-xs md:text-sm lg:text-base h-40 md:h-fit pb-10 flex flex-col items-start gap-4 overflow-auto dark:text-neutral-400 [mask:linear-gradient(to_bottom,white,white,transparent)] [scrollbar-width:none] [-ms-overflow-style:none] [-webkit-overflow-scrolling:touch]"
                  >
                    {typeof active.content === "function"
                      ? active.content()
                      : active.content}
                  </motion.div>
                </div>
              </div>
            </motion.div>
          </div>
        ) : null}
      </AnimatePresence>
      <ul className="max-w-2xl mx-auto w-full gap-4">
        {cards.map((card) => (
          <motion.div
            layoutId={`card-${card.title}-${id}`}
            key={`card-${card.title}-${id}`}
            onClick={() => setActive(card)}
            className="p-4 flex flex-col md:flex-row justify-between items-center hover:bg-neutral-50 dark:hover:bg-neutral-800 rounded-xl cursor-pointer"
          >
            <div className="flex gap-4 flex-col md:flex-row">
              <motion.div layoutId={`image-${card.title}-${id}`}>
                <img
                  width={100}
                  height={100}
                  src={card.src}
                  alt={card.title}
                  className="h-40 w-40 md:h-14 md:w-14 rounded-lg object-cover object-top"
                />
              </motion.div>
              <div>
                <motion.h3
                  layoutId={`title-${card.title}-${id}`}
                  className="font-medium text-neutral-800 dark:text-neutral-200 text-center md:text-left"
                >
                  {card.title}
                </motion.h3>
                <motion.p
                  layoutId={`description-${card.description}-${id}`}
                  className="text-neutral-600 dark:text-neutral-400 text-center md:text-left"
                >
                  {card.description}
                </motion.p>
              </div>
            </div>
            <motion.button
              layoutId={`button-${card.title}-${id}`}
              onClick={(e) => {
                e.stopPropagation();
                handlePlayClick(card, e);
              }}
              disabled={isLoading}
              className="px-4 py-2 text-sm rounded-full font-bold bg-gray-100 hover:bg-green-500 hover:text-white text-black mt-4 md:mt-0 disabled:opacity-50 flex items-center gap-2 transition-colors"
            >
              {isLoading && playingTrackId === card.id ? (
                <>
                  <Loader className="w-4 h-4 animate-spin" />
                  Loading...
                </>
              ) : playingTrackId === card.id && musicState.isPlaying ? (
                <>
                  <Pause className="w-4 h-4" />
                  Pause
                </>
              ) : (
                <>
                  <Play className="w-4 h-4" />
                  {card.ctaText}
                </>
              )}
            </motion.button>
          </motion.div>
        ))}
      </ul>
    </>
  );
}

export const CloseIcon = () => {
  return (
    <motion.svg
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.05 } }}
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4 text-black"
    >
      <path stroke="none" d="M0 0h24v24H0z" fill="none" />
      <path d="M18 6l-12 12" />
      <path d="M6 6l12 12" />
    </motion.svg>
  );
};
