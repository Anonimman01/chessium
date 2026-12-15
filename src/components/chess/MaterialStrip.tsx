import React, {useMemo} from 'react';
import {CapturedPieceType, MATERIAL_PIECE_ORDER} from '../../chess';

export interface MaterialStripProps {
  capturedPieces: readonly CapturedPieceType[];
  capturedColor: 'w' | 'b';
  advantage: number;
  className?: string;
}

const PIECE_LABEL_RU: Record<CapturedPieceType, string> = {
  q: 'Ферзь',
  r: 'Ладья',
  b: 'Слон',
  n: 'Конь',
  p: 'Пешка',
};

const MiniPieceGlyph: React.FC<{
  type: CapturedPieceType;
  color: 'w' | 'b';
}> = ({type, color}) => {
  const fill = color === 'w' ? '#d8dde6' : '#3a404d';
  const stroke = color === 'w' ? '#14161b' : '#8b93a1';

  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="w-[13px] h-[13px] sm:w-[14px] sm:h-[14px] shrink-0 block"
    >
      {type === 'p' && (
        <path
          d="M12 4.5a3 3 0 0 1 1.75 5.44l.95 4.26 2.1 2.4c.35.4.45.9.45 1.4v1.5H6.75V18c0-.5.1-1 .45-1.4l2.1-2.4.95-4.26A3 3 0 0 1 12 4.5Z"
          fill={fill}
          stroke={stroke}
          strokeWidth="1.25"
          strokeLinejoin="round"
        />
      )}
      {type === 'n' && (
        <path
          d="M6.75 19.5v-1.7c0-.7.35-1.4.9-1.85l1.6-1.35.3-2.5c-.65.45-1.6.9-2.45.9-.9 0-1.55-.65-1.45-1.65l.4-2.1c.15-.7.55-1.35 1.15-1.75l2.35-1.5-.35-1.9 2.45 1.2 1.2-.55c2.75.45 4.65 2.75 4.65 5.9v3.6c0 .9-.35 1.75-.9 2.45l.65 1.65v1.25H6.75Z"
          fill={fill}
          stroke={stroke}
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
      )}
      {type === 'b' && (
        <path
          d="M12 3.25a1.55 1.55 0 0 1 .95 2.77c1.95 1.35 3.1 3.4 3.1 5.63 0 1.4-.45 2.7-1.2 3.7l1.85 2.15c.25.3.35.68.35 1.05v1H6.95v-1c0-.37.1-.75.35-1.05l1.85-2.15a6.25 6.25 0 0 1-1.2-3.7c0-2.23 1.15-4.28 3.1-5.63A1.55 1.55 0 0 1 12 3.25Zm0 6.1v3.1m-1.55-1.55h3.1"
          fill={fill}
          stroke={stroke}
          strokeWidth="1.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      {type === 'r' && (
        <path
          d="M6.5 4.75h2.5v2h1.75v-2h2.5v2H15v-2h2.5v4.3l-1.5 1.2.45 5.35 1.35 1.4c.3.3.45.7.45 1.1V19.5H5.75v-1.4c0-.4.15-.8.45-1.1l1.35-1.4.45-5.35-1.5-1.2v-4.3Z"
          fill={fill}
          stroke={stroke}
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
      )}
      {type === 'q' && (
        <path
          d="M4.25 8.5 7.4 13l1.7-5.5L12 12.2l2.9-4.7L16.6 13l3.15-4.5-1.6 7.5H5.85L4.25 8.5Zm1.6 8.5h12.3v2.5H5.85V17Z"
          fill={fill}
          stroke={stroke}
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
};

export const MaterialStrip: React.FC<MaterialStripProps> = ({
  capturedPieces,
  capturedColor,
  advantage,
  className = '',
}) => {
  const groups = useMemo(() => {
    const counts: Record<CapturedPieceType, number> = {
      q: 0,
      r: 0,
      b: 0,
      n: 0,
      p: 0,
    };
    for (const piece of capturedPieces) {
      counts[piece] += 1;
    }
    return MATERIAL_PIECE_ORDER.filter((type) => counts[type] > 0).map((type) => ({
      type,
      count: counts[type],
    }));
  }, [capturedPieces]);

  if (groups.length === 0 && advantage <= 0) {
    return null;
  }

  const labelParts = groups.map((g) =>
    g.count > 1 ? `${PIECE_LABEL_RU[g.type]} ×${g.count}` : PIECE_LABEL_RU[g.type]
  );
  if (advantage > 0) {
    labelParts.push(`+${advantage}`);
  }

  return (
    <span
      className={`inline-flex items-center gap-[3px] min-w-0 overflow-hidden leading-none ${className}`}
      aria-label={`Взятые фигуры: ${labelParts.join(', ')}`}
      title={labelParts.join(', ')}
    >
      {groups.map(({type, count}) => (
        <span
          key={type}
          className="inline-flex items-center -space-x-[6px] shrink-0"
        >
          {Array.from({length: count}).map((_, idx) => (
            <MiniPieceGlyph key={idx} type={type} color={capturedColor} />
          ))}
        </span>
      ))}
      {advantage > 0 && (
        <span
          data-material-advantage={`+${advantage}`}
          className="ml-0.5 text-[11px] font-mono font-semibold text-text-secondary tabular-nums shrink-0"
        >
          +{advantage}
        </span>
      )}
    </span>
  );
};
