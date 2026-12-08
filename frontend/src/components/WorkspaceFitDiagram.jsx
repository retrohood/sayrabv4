import React, { useId } from 'react';

const points = [
  ['A', 45, 23, 45, 145, 45, 82],
  ['B', 75, 100, 69, 143, 72, 122],
  ['C', 119, 22, 119, 41, 119, 32],
  ['D', 178, 17, 279, 17, 229, 17],
  ['E', 172, 43, 287, 43, 229, 43],
  ['F', 85, 107, 152, 107, 119, 107],
  ['G', 156, 149, 215, 149, 185, 149],
  ['H', 80, 45, 80, 97, 80, 70],
  ['I', 230, 53, 230, 95, 230, 73],
  ['J', 230, 96, 244, 112, 249, 99],
];

function GarmentPaths() {
  return (
    <g fill="#fcfcf7" stroke="#334640" strokeWidth="1.35" strokeLinejoin="round">
      <path d="M30 20Q77 10 132 20L142 44Q154 72 153 147H92L81 95Q78 91 75 97L66 147H8Q7 86 18 50Z" />
      <path d="M177 20Q228 13 278 20L292 47Q303 82 303 147H245L232 98Q230 92 226 98L214 147H156Q156 87 166 47Z" />
      <path d="M333 21Q370 11 405 38L393 146L342 143Q343 111 325 84Q315 57 333 21Z" />
      <g strokeWidth="1" fill="none">
        <path d="M30 20Q78 27 132 20M20 43Q79 55 141 42M8 141H65M92 141H153M78 94Q72 96 70 109" />
        <path d="M177 20Q227 26 278 20M168 43L228 54L290 44M156 141H215M245 141H302M227 97Q235 98 238 109" />
        <path d="M324 46Q367 48 401 64M369 21L367 55M342 137L394 140" />
      </g>
    </g>
  );
}

export function FitOutline() {
  return <svg className="w-full" viewBox="0 0 420 165" aria-hidden="true"><GarmentPaths /></svg>;
}

export default function WorkspaceFitDiagram({ activeCode }) {
  const id = useId();
  return (
    <figure className="flex justify-center rounded-xl bg-[#f3f6ef] p-4">
      <svg className="w-full max-w-[650px]" viewBox="0 0 420 186" role="img" aria-labelledby={id}>
        <title id={id}>Short leggings front, back, and side with measurement points A through J</title>
        <defs>
          <marker id={`${id}-arrow`} viewBox="0 0 8 8" refX="4" refY="4" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
            <path d="M0 0L8 4L0 8Z" fill="#9a592f" />
          </marker>
        </defs>
        <GarmentPaths />
        {points.map(([code, x1, y1, x2, y2, x, y]) => {
          const opacity = activeCode && activeCode !== code ? 0.3 : 1;
          return <g key={code} opacity={opacity}>
            <path d={`M${x1} ${y1}L${x2} ${y2}`} stroke="#9a592f" strokeWidth="1.2" markerStart={`url(#${id}-arrow)`} markerEnd={`url(#${id}-arrow)`} />
            <circle cx={x} cy={y} r="6.9" fill="#9a592f" />
            <text x={x} y={y + 2.4} fill="white" textAnchor="middle" fontSize="6.5" fontWeight="700">{code}</text>
          </g>;
        })}
        <g fill="#52645a" textAnchor="middle" fontSize="8.5">
          <text x="81" y="173">Front</text><text x="229" y="173">Back</text><text x="365" y="173">Side</text>
        </g>
      </svg>
    </figure>
  );
}
