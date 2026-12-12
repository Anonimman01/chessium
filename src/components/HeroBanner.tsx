import React from 'react';
import {BarChart3, ChevronRight, Play} from 'lucide-react';
import {HeroSlide} from '../utils/dashboardLogic';
import {Button, Card} from './ui';

interface HeroBannerProps {
  slides: HeroSlide[];
  activeSlideIndex: number;
  onSelectSlide: (index: number) => void;
  onStartGame: () => void;
  onTrainClick: () => void;
}

export const HeroBanner: React.FC<HeroBannerProps> = ({
  slides,
  activeSlideIndex,
  onSelectSlide,
  onStartGame,
  onTrainClick,
}) => {
  const slide = slides[activeSlideIndex] ?? slides[0];

  return (
    <Card
      as="section"
      noPadding
      aria-label="Приветствие Chessium"
      className="relative overflow-hidden min-h-[250px] lg:h-[292px] flex flex-col justify-center"
    >
      {/* Right-aligned Chess Scene Artwork */}
      <div
        aria-hidden="true"
        className="absolute inset-y-0 right-0 w-[64%] sm:w-[58%] pointer-events-none select-none"
      >
        <img
          src="/assets/chessium/hero-chess.png"
          alt=""
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover object-center opacity-90"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-surface via-surface/85 via-[34%] to-transparent" />
        <div className="absolute inset-0 bg-gradient-to-t from-surface/75 via-transparent to-surface/30" />
      </div>

      {/* Left Typography & CTAs */}
      <div className="relative z-10 px-5 sm:px-7 py-6 max-w-[490px]">
        <h1 className="text-[23px] sm:text-[30px] xl:text-[34px] font-semibold leading-[1.15] tracking-[-0.025em] text-text-primary text-balance">
          {slide.titleTop}
          <br />
          <span>в </span>
          <span className="text-accent-text">{slide.titleBrand}</span>
          <span>{slide.titleSuffix}</span>
        </h1>

        <p className="mt-2.5 text-[14px] text-text-secondary font-normal">
          {slide.subtitle}
        </p>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Button
            variant="primary"
            size="lg"
            onClick={onStartGame}
            leftIcon={<Play className="w-4 h-4 fill-current" strokeWidth={1.75} />}
            rightIcon={<ChevronRight className="w-4 h-4 -mr-0.5 opacity-90" strokeWidth={2} />}
          >
            Начать игру
          </Button>

          <Button
            variant="secondary"
            size="lg"
            onClick={onTrainClick}
            leftIcon={<BarChart3 className="w-4 h-4 text-text-secondary" strokeWidth={1.75} />}
          >
            Тренировка
          </Button>
        </div>
      </div>

      {/* Carousel Pagination Dots */}
      <div
        role="tablist"
        aria-label="Слайды"
        className="absolute bottom-2.5 left-1/2 -translate-x-1/2 z-10 flex items-center gap-1"
      >
        {slides.map((s, idx) => {
          const isCurrent = idx === activeSlideIndex;
          return (
            <button
              key={s.id}
              type="button"
              role="tab"
              aria-selected={isCurrent}
              aria-label={`Слайд ${idx + 1}`}
              onClick={() => onSelectSlide(idx)}
              className="p-1.5 flex items-center justify-center cursor-pointer focus-ring rounded-full"
            >
              <span
                className={`block h-1.5 rounded-full transition-all ${
                  isCurrent ? 'w-4 bg-accent' : 'w-1.5 bg-[#3d424d] hover:bg-[#646b7a]'
                }`}
              />
            </button>
          );
        })}
      </div>
    </Card>
  );
};
