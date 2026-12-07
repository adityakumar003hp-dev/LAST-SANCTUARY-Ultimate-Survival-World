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
      className="mt-14 sm:mt-16 w-full"
    >
      <div className="mb-4 flex items-end justify-between border-b border-white/10 pb-3">
        <div>
          <div className="text-xs font-mono text-[#e5b963] tracking-wider">
            04 · Multi-Gaming-Hub Catalog
          </div>
          <h3
            id="more-like-this-heading"
            className="mt-1 font-display text-lg sm:text-xl font-bold tracking-tight text-white"
          >
            More Browser Experiences
          </h3>
        </div>
        <span className="text-xs font-mono text-slate-400 whitespace-nowrap">
          Play in Browser
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {MORE_LIKE_THIS_GAMES.map((game) => {
          const isFallback = Boolean(failedImages[game.id]);

          return (
            <a
              key={game.id}
              href={game.url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => soundEngine.playUIClick()}
              className="lsr-obsidian-glass group flex flex-col sm:flex-row overflow-hidden rounded-2xl transition-all duration-200 hover:border-[#e5b963]/55 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e5b963]"
            >
              <div className="relative aspect-video sm:aspect-square sm:w-40 shrink-0 overflow-hidden bg-[#06090f]">
                {!isFallback ? (
                  <img
                    src={game.image}
                    alt={game.imageAlt}
                    referrerPolicy="no-referrer"
                    loading="lazy"
                    onError={() =>
                      setFailedImages((prev) => ({ ...prev, [game.id]: true }))
                    }
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#0c121e] via-[#06090f] to-[#1a1408]">
                    {game.id === 'playduochess' ? (
                      <Crown className="h-9 w-9 text-[#e5b963]/80" />
                    ) : (
                      <Rocket className="h-9 w-9 text-[#e5b963]/80" />
                    )}
                  </div>
                )}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#06090f]/75 via-transparent to-transparent"
                />
              </div>

              <div className="flex flex-1 flex-col justify-between gap-2 p-4">
                <div>
                  <p className="text-[11px] font-mono text-slate-400">
                    {game.category}
                  </p>
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <h4 className="font-display text-sm sm:text-base font-bold text-white group-hover:text-[#f4d58d] transition-colors truncate">
                      {game.title}
                    </h4>
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#e5b963] whitespace-nowrap shrink-0">
                      <span>Play</span>
                      <ArrowUpRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-slate-300 leading-relaxed">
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
