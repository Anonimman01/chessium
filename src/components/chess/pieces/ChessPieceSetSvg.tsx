import React from 'react';
import {ChessPieceType, PieceColor} from '../../../chess';
import {PieceSetId} from '../../../chess/uiPreferences';
import {StauntonPieceSvg} from './StauntonPieces';

export interface ChessPieceSetSvgProps {
  color: PieceColor;
  type: ChessPieceType;
  pieceSet?: PieceSetId;
  className?: string;
}

const MinimalPieceSvg: React.FC<{
  color: PieceColor;
  type: ChessPieceType;
  className: string;
}> = ({color, type, className}) => {
  const isWhite = color === 'w';
  const fill = isWhite ? '#f8f7f2' : '#1b1f27';
  const stroke = isWhite ? '#1d222b' : '#0f1217';
  const accent = isWhite ? '#2a303b' : '#d5dbe6';

  switch (type) {
    case 'p':
      return (
        <svg viewBox="0 0 45 45" className={className} aria-hidden="true">
          <circle cx="22.5" cy="14" r="5.5" fill={fill} stroke={stroke} strokeWidth="2" />
          <path
            d="M15 37c1.2-6.5 4.2-11.5 7.5-11.5S28.8 30.5 30 37H15z"
            fill={fill}
            stroke={stroke}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <rect
            x="12.5"
            y="36.5"
            width="20"
            height="3.2"
            rx="1.6"
            fill={fill}
            stroke={stroke}
            strokeWidth="1.75"
          />
        </svg>
      );

    case 'r':
      return (
        <svg viewBox="0 0 45 45" className={className} aria-hidden="true">
          <path
            d="M12.5 10h4v3.2h3.8V10h4.4v3.2h3.8V10h4v7.5L30 20v14.5H15V20l-2.5-2.5V10z"
            fill={fill}
            stroke={stroke}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <rect
            x="11.5"
            y="34.5"
            width="22"
            height="4.5"
            rx="1.5"
            fill={fill}
            stroke={stroke}
            strokeWidth="1.9"
          />
          <line x1="16" y1="21" x2="29" y2="21" stroke={accent} strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      );

    case 'n':
      return (
        <svg viewBox="0 0 45 45" className={className} aria-hidden="true">
          <path
            d="M13 38.5h20.5c-.2-10-2.5-18.5-7.2-23.5l1.2-5-4.3 2.5C18.5 11.8 14 15.2 11 21.5l3.3 2.5 4.2-2c-1.8 4.4-5.5 7.4-5.5 16.5z"
            fill={fill}
            stroke={stroke}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <circle cx="17.5" cy="17.5" r="1.4" fill={accent} />
          <rect
            x="11"
            y="35.8"
            width="24"
            height="3.6"
            rx="1.6"
            fill={fill}
            stroke={stroke}
            strokeWidth="1.8"
          />
        </svg>
      );

    case 'b':
      return (
        <svg viewBox="0 0 45 45" className={className} aria-hidden="true">
          <circle cx="22.5" cy="8.2" r="2.3" fill={fill} stroke={stroke} strokeWidth="1.8" />
          <path
            d="M22.5 11.2c-5.8 4.8-7.4 13.5-4.2 21.5h8.4c3.2-8 1.6-16.7-4.2-21.5z"
            fill={fill}
            stroke={stroke}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M19.5 19.5l6 6" stroke={accent} strokeWidth="1.8" strokeLinecap="round" />
          <rect
            x="11.5"
            y="34.5"
            width="22"
            height="4.3"
            rx="1.6"
            fill={fill}
            stroke={stroke}
            strokeWidth="1.85"
          />
        </svg>
      );

    case 'q':
      return (
        <svg viewBox="0 0 45 45" className={className} aria-hidden="true">
          <circle cx="9.5" cy="14" r="2.1" fill={fill} stroke={stroke} strokeWidth="1.6" />
          <circle cx="16" cy="10.5" r="2.1" fill={fill} stroke={stroke} strokeWidth="1.6" />
          <circle cx="22.5" cy="9" r="2.2" fill={fill} stroke={stroke} strokeWidth="1.6" />
          <circle cx="29" cy="10.5" r="2.1" fill={fill} stroke={stroke} strokeWidth="1.6" />
          <circle cx="35.5" cy="14" r="2.1" fill={fill} stroke={stroke} strokeWidth="1.6" />
          <path
            d="M10.5 16.5L15.5 29h14l5-12.5-6.5 8-5.5-12.5-5.5 12.5-6.5-8z"
            fill={fill}
            stroke={stroke}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <rect
            x="12"
            y="33.2"
            width="21"
            height="5"
            rx="1.8"
            fill={fill}
            stroke={stroke}
            strokeWidth="1.9"
          />
        </svg>
      );

    case 'k':
      return (
        <svg viewBox="0 0 45 45" className={className} aria-hidden="true">
          <path d="M22.5 6v8M18.8 9.5h7.4" stroke={isWhite ? stroke : accent} strokeWidth="2.4" strokeLinecap="round" />
          <path
            d="M14.5 34.5c-4.2-4.8-5.2-11.8-.5-15.6 3.5-2.8 7.5-.5 8.5 3.6 1-4.1 5-6.4 8.5-3.6 4.7 3.8 3.7 10.8-.5 15.6H14.5z"
            fill={fill}
            stroke={stroke}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <rect
            x="11.5"
            y="34.5"
            width="22"
            height="4.5"
            rx="1.8"
            fill={fill}
            stroke={stroke}
            strokeWidth="1.9"
          />
        </svg>
      );
  }
};

const NeoPieceSvg: React.FC<{
  color: PieceColor;
  type: ChessPieceType;
  className: string;
}> = ({color, type, className}) => {
  const isWhite = color === 'w';
  const fill = isWhite ? '#f4f6f9' : '#242934';
  const shade = isWhite ? '#dfe4ec' : '#14171f';
  const stroke = isWhite ? '#1b2028' : '#0b0d12';
  const detail = isWhite ? '#384152' : '#c6cfde';

  switch (type) {
    case 'p':
      return (
        <svg viewBox="0 0 45 45" className={className} aria-hidden="true">
          <path
            d="M22.5 8.5a4.8 4.8 0 0 0-3.2 8.4c-2.2 1.2-3.3 3.2-3 5.4h12.4c.3-2.2-.8-4.2-3-5.4a4.8 4.8 0 0 0-3.2-8.4z"
            fill={fill}
            stroke={stroke}
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
          <path
            d="M17.2 22.5c-2.8 3.2-5 7.5-5.2 13.5h21c-.2-6-2.4-10.3-5.2-13.5H17.2z"
            fill={fill}
            stroke={stroke}
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
          <rect x="10.5" y="35.5" width="24" height="4" rx="2" fill={shade} stroke={stroke} strokeWidth="1.6" />
        </svg>
      );

    case 'r':
      return (
        <svg viewBox="0 0 45 45" className={className} aria-hidden="true">
          <path
            d="M11.5 9.5h4.2v3h4.5v-3h4.6v3h4.5v-3h4.2v6.8l-2.6 2.7v12.8l2.2 2.7H11.9l2.2-2.7V19l-2.6-2.7V9.5z"
            fill={fill}
            stroke={stroke}
            strokeWidth="1.75"
            strokeLinejoin="round"
          />
          <rect x="9.5" y="34.5" width="26" height="4.5" rx="1.8" fill={shade} stroke={stroke} strokeWidth="1.7" />
          <path d="M15 19h15M15 31.5h15" stroke={detail} strokeWidth="1.25" strokeLinecap="round" />
        </svg>
      );

    case 'n':
      return (
        <svg viewBox="0 0 45 45" className={className} aria-hidden="true">
          <path
            d="M21 9.5c9.8.6 15.8 7.8 15 26H13.8c.5-7 7-7.8 7.5-15.2-2.2 1.2-4.8 3.8-7.4 4.2-2.3.3-3.9-1.1-4.1-3.4-.2-2.8 4-9.1 7.2-11.2-.2-1.4.4-2.8 1.5-3.4l2.5 3z"
            fill={fill}
            stroke={stroke}
            strokeWidth="1.75"
            strokeLinejoin="round"
          />
          <circle cx="15.8" cy="17.2" r="1.35" fill={detail} />
          <rect x="10.5" y="35" width="25.5" height="4.2" rx="2" fill={shade} stroke={stroke} strokeWidth="1.7" />
        </svg>
      );

    case 'b':
      return (
        <svg viewBox="0 0 45 45" className={className} aria-hidden="true">
          <circle cx="22.5" cy="7.5" r="2.4" fill={fill} stroke={stroke} strokeWidth="1.6" />
          <path
            d="M22.5 10.5c-8.2 4.5-8.8 14.5-3.8 18.8l-1.5 5.2h10.6l-1.5-5.2c5-4.3 4.4-14.3-3.8-18.8z"
            fill={fill}
            stroke={stroke}
            strokeWidth="1.75"
            strokeLinejoin="round"
          />
          <path d="M22.5 16.5v6M19.5 19.5h6" stroke={detail} strokeWidth="1.6" strokeLinecap="round" />
          <path
            d="M9.5 36.8c3.6-1.4 8.6.2 13-1.4 4.4 1.6 9.4 0 13 1.4l-1.5 2.4c-3.8-1.2-7.8 0-11.5-1.2-3.7 1.2-7.7 0-11.5 1.2l-1.5-2.4z"
            fill={shade}
            stroke={stroke}
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'q':
      return (
        <svg viewBox="0 0 45 45" className={className} aria-hidden="true">
          <circle cx="7.5" cy="13" r="2.1" fill={fill} stroke={stroke} strokeWidth="1.5" />
          <circle cx="15" cy="9.5" r="2.1" fill={fill} stroke={stroke} strokeWidth="1.5" />
          <circle cx="22.5" cy="8" r="2.2" fill={fill} stroke={stroke} strokeWidth="1.5" />
          <circle cx="30" cy="9.5" r="2.1" fill={fill} stroke={stroke} strokeWidth="1.5" />
          <circle cx="37.5" cy="13" r="2.1" fill={fill} stroke={stroke} strokeWidth="1.5" />
          <path
            d="M8.5 15.2l4.8 15.3h18.4l4.8-15.3-6.8 9-3.6-12.5-3.6 12-3.6-12-3.6 12.5-6.8-9z"
            fill={fill}
            stroke={stroke}
            strokeWidth="1.75"
            strokeLinejoin="round"
          />
          <rect x="11" y="30.5" width="23" height="4.2" rx="1.6" fill={fill} stroke={stroke} strokeWidth="1.6" />
          <rect x="10" y="34.7" width="25" height="4.3" rx="2" fill={shade} stroke={stroke} strokeWidth="1.65" />
        </svg>
      );

    case 'k':
      return (
        <svg viewBox="0 0 45 45" className={className} aria-hidden="true">
          <path d="M22.5 5.5v7.2M19.2 8.8h6.6" stroke={isWhite ? stroke : detail} strokeWidth="2.2" strokeLinecap="round" />
          <path
            d="M22.5 22c3-5.2 2.4-9.5 0-9.5s-3 4.3 0 9.5z"
            fill={fill}
            stroke={stroke}
            strokeWidth="1.65"
          />
          <path
            d="M12.5 34.5c-4.8-4.5-6.5-11.5-2.2-15.5 3.6-3.4 9.5-.8 12.2 4.2 2.7-5 8.6-7.6 12.2-4.2 4.3 4 2.6 11-2.2 15.5h-20z"
            fill={fill}
            stroke={stroke}
            strokeWidth="1.75"
            strokeLinejoin="round"
          />
          <rect x="11" y="34.5" width="23" height="4.5" rx="2" fill={shade} stroke={stroke} strokeWidth="1.7" />
          <path d="M13.5 31.8c5.5-2 12.5-2 18 0" stroke={detail} strokeWidth="1.25" strokeLinecap="round" fill="none" />
        </svg>
      );
  }
};

export const ChessPieceSetSvg: React.FC<ChessPieceSetSvgProps> = ({
  color,
  type,
  pieceSet = 'staunton',
  className = 'w-full h-full',
}) => {
  if (pieceSet === 'minimal') {
    return <MinimalPieceSvg color={color} type={type} className={className} />;
  }
  if (pieceSet === 'neo') {
    return <NeoPieceSvg color={color} type={type} className={className} />;
  }
  return <StauntonPieceSvg color={color} type={type} className={className} />;
};
