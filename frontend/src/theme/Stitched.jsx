import { threads } from './stitch.js';

// Render once, near the root of the app. Must not be display: none, or the threads disappear.
export function StitchDefs() {
  return (
    <svg width="0" height="0" aria-hidden="true" style={{ position: 'absolute' }}>
      <defs>
        {Object.entries(threads).map(([name, color]) => (
          <pattern key={name} id={`st-${name}`} width="1" height="1" patternUnits="userSpaceOnUse">
            <path d="M.16 .16L.84 .84M.84 .16L.16 .84" stroke={color} strokeWidth=".36" strokeLinecap="round" fill="none" />
          </pattern>
        ))}
      </defs>
    </svg>
  );
}

// Pass label only when the picture says something the text beside it does not.
export function Stitched({ art, label, cover = false, className }) {
  return (
    <svg
      viewBox={`0 0 ${art.width} ${art.height}`}
      preserveAspectRatio={cover ? 'xMidYMid slice' : 'xMidYMid meet'}
      className={className}
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
    >
      {art.paths.map(({ color, d }) => <path key={color} fill={`url(#st-${color})`} d={d} />)}
    </svg>
  );
}
