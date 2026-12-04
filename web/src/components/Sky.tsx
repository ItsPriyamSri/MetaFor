// Drifting clouds behind the app frame. Purely decorative.
const CLOUDS = [
  { top: '8%', duration: 48, delay: -10, scale: 1 },
  { top: '24%', duration: 70, delay: -40, scale: 0.7 },
  { top: '46%', duration: 56, delay: -25, scale: 1.2 },
  { top: '66%', duration: 82, delay: -60, scale: 0.8 },
  { top: '84%', duration: 64, delay: -5, scale: 1 },
];

export function Sky() {
  return (
    <div className="sky" aria-hidden>
      {CLOUDS.map((c) => (
        <div
          key={c.top}
          className="cloud"
          style={{ top: c.top, animationDuration: `${c.duration}s`, animationDelay: `${c.delay}s`, scale: String(c.scale) }}
        />
      ))}
    </div>
  );
}
