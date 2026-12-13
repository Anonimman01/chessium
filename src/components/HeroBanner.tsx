import React, {useRef} from 'react';
import {BarChart3, ChevronRight, Microscope, Play, Puzzle} from 'lucide-react';
import {HeroActionTarget, HeroSlide} from '../utils/dashboardLogic';
import {Button, Card} from './ui';

interface HeroBannerProps {
  slides: HeroSlide[];
  activeSlideIndex: number;
  onSelectSlide: (index: number) => void;
  onAction: (target: HeroActionTarget) => void;
}

function renderPrimaryIcon(target: HeroActionTarget) {
  switch (target) {
    case 'puzzles':
      return <Puzzle className="w-4 h-4" strokeWidth={1.75} />;
    case 'analysis':
      return <Microscope className="w-4 h-4" strokeWidth={1.75} />;
    default:
      return <Play className="w-4 h-4 fill-current" strokeWidth={1.75} />;
  }
}

export const HeroBanner: React.FC<HeroBannerProps> = ({
  slides,
  activeSlideIndex,
  onSelectSlide,
  onAction,
}) => {
  const slide = slides[activeSlideIndex] ?? slides[0];
  const dotRefs = useRef<Array<HTMLButtonElement | null>>([]);

  return (
    <Card
      as="section"
      noPadding
      aria-label="Приветствие Chessium"
      className="relative overflow-hidden min-h-[168px] sm:min-h-[250px] lg:h-[292px] flex flex-col justify-center"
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
      <div className="relative z-10 px-4 sm:px-7 pt-4 pb-8 sm:py-6 max-w-[490px]">
        <h1 className="text-[20px] sm:text-[30px] xl:text-[34px] font-semibold leading-[1.15] tracking-[-0.025em] text-text-primary text-balance">
          {slide.titleTop}
          <br />
          <span>в </span>
          <span className="text-accent-text">{slide.titleBrand}</span>
          <span>{slide.titleSuffix}</span>
        </h1>

        <p className="mt-1.5 sm:mt-2.5 text-[12.5px] sm:text-[14px] text-text-secondary font-normal line-clamp-2 sm:line-clamp-none">
          {slide.subtitle}
        </p>

        <div className="mt-3.5 sm:mt-6 flex flex-wrap items-center gap-2 sm:gap-3">
          <Button
            variant="primary"
            size="md"
            onClick={() => onAction(slide.primaryTarget)}
            leftIcon={renderPrimaryIcon(slide.primaryTarget)}
            rightIcon={<ChevronRight className="w-4 h-4 -mr-0.5 opacity-90" strokeWidth={2} />}
            className="sm:h-[42px] sm:px-5 sm:text-[14px]"
          >
            {slide.primaryLabel}
          </Button>

          <Button
            variant="secondary"
            size="md"
            onClick={() => onAction(slide.secondaryTarget)}
            leftIcon={<BarChart3 className="w-4 h-4 text-text-secondary" strokeWidth={1.75} />}
            className="sm:h-[42px] sm:px-5 sm:text-[14px]"
          >
            {slide.secondaryLabel}
          </Button>
        </div>
      </div>

      {/* Carousel Pagination Dots */}
      <div
        role="tablist"
        aria-label="Слайды"
        className="absolute bottom-1.5 left-1/2 -translate-x-1/2 z-10 flex items-center gap-1"
      >
        {slides.map((s, idx) => {
          const isCurrent = idx === activeSlideIndex;
          return (
            <button
              key={s.id}
              ref={(el) => {
                dotRefs.current[idx] = el;
              }}
              type="button"
              role="tab"
              aria-selected={isCurrent}
              tabIndex={isCurrent ? 0 : -1}
              aria-label={`Слайд ${idx + 1}`}
              onClick={() => onSelectSlide(idx)}
              onKeyDown={(e) => {
                let nextIdx: number | null = null;
                if (e.key === 'ArrowRight') nextIdx = (idx + 1) % slides.length;
                else if (e.key === 'ArrowLeft')
                  nextIdx = (idx - 1 + slides.length) % slides.length;
                else if (e.key === 'Home') nextIdx = 0;
                else if (e.key === 'End') nextIdx = slides.length - 1;
                if (nextIdx !== null) {
                  e.preventDefault();
                  onSelectSlide(nextIdx);
                  dotRefs.current[nextIdx]?.focus();
                }
              }}
              className="min-w-[24px] min-h-[24px] p-2 flex items-center justify-center cursor-pointer focus-ring rounded-full touch-target"
            >
              <span
                aria-hidden="true"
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
