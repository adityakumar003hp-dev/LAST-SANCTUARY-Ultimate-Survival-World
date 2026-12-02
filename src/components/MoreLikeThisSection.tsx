import React, { useState } from 'react';
import { ArrowUpRight, Crown, Rocket } from 'lucide-react';
import playDuoChessImg from '../assets/images/playduochess_card_1796220787873.jpg';
import voidRiderImg from '../assets/images/void_rider_card_1796220788709.jpg';
import { soundEngine } from '../utils/audio';

interface FeaturedGame {
  id: 'playduochess' | 'void_rider';
  title: string;
  category: string;
  description: string;
  url: string;
  image: string;
  imageAlt: string;
}

const MORE_LIKE_THIS_GAMES: FeaturedGame[] = [
  {
    id: 'playduochess',
    title: 'PlayDuoChess',
    category: 'Strategy · Duo & AI Chess',
    description:
      'Tactical chessboard battles built for fast two-player duels and smart solo matches.',
    url: 'https://playduochess.ai.studio',
    image: playDuoChessImg,
    imageAlt: 'PlayDuoChess — Obsidian and gold chess pieces arranged on a dark slate board',
  },
  {
    id: 'void_rider',
    title: '3D Void Rider',
    category: '3D Arcade · Space Runner',
    description:
      'High-speed 3D flight through geometric deep-space canyons and glowing void corridors.',
    url: 'https://3d-void-rider.ai.studio',
    image: voidRiderImg,
    imageAlt: '3D Void Rider — Futuristic spacecraft speeding through a deep-space tunnel',
  },
];

export const MoreLikeThisSection: React.FC = () => {
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  return (
    <section
      aria-labelledby="more-like-this-heading"
      className="mt-7 sm:mt-9 w-full max-w-2xl px-2 sm:px-0"
    >
      <div className="mb-3 flex items-baseline justify-between border-b border-neutral-800/80 pb-2">
        <h3
          id="more-like-this-heading"
          className="text-sm sm:text-base font-bold tracking-tight text-neutral-100"
        >
          More Like This
        </h3>
        <span className="text-xs text-neutral-400 whitespace-nowrap">
          Play in Browser
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        {MORE_LIKE_THIS_GAMES.map((game) => {
          const isFallback = Boolean(failedImages[game.id]);

          return (
            <a
              key={game.id}
              href={game.url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => soundEngine.playUIClick()}
              className="group flex flex-col overflow-hidden rounded-xl border border-neutral-800/90 bg-neutral-900/70 transition-colors duration-200 hover:border-amber-500/50 hover:bg-neutral-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
            >
              <div className="relative aspect-video w-full overflow-hidden bg-neutral-950">
                {!isFallback ? (
                  <img
                    src={game.image}
                    alt={game.imageAlt}
                    referrerPolicy="no-referrer"
                    loading="lazy"
                    onError={() =>
                      setFailedImages((prev) => ({ ...prev, [game.id]: true }))
                    }
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-neutral-900 via-neutral-950 to-amber-950/30">
                    {game.id === 'playduochess' ? (
                      <Crown className="h-9 w-9 text-amber-400/80" />
                    ) : (
                      <Rocket className="h-9 w-9 text-amber-400/80" />
                    )}
                  </div>
                )}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-t from-neutral-950/75 via-transparent to-transparent"
                />
              </div>

              <div className="flex flex-1 flex-col justify-between gap-2.5 p-3.5">
                <div>
                  <p className="text-[11px] font-medium text-neutral-400">
                    {game.category}
                  </p>
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <h4 className="text-sm sm:text-base font-bold text-neutral-100 group-hover:text-amber-400 transition-colors truncate">
                      {game.title}
                    </h4>
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-400 whitespace-nowrap shrink-0">
                      <span>Play</span>
                      <ArrowUpRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-neutral-400 leading-relaxed">
                    {game.description}
                  </p>
                </div>
              </div>
            </a>
          );
        })}
      </div>
    </section>
  );
};
