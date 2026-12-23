const COLORS = ['#0f766e', '#f59e0b', '#10b981', '#ec4899', '#3b82f6', '#fbbf24'];

export function Confetti() {
  const pieces = Array.from({ length: 28 }).map((_, i) => {
    const left = (i * 37) % 100;
    const delay = (i % 7) * 0.08;
    const duration = 1.6 + (i % 5) * 0.25;
    const color = COLORS[i % COLORS.length];
    return (
      <span
        key={i}
        style={{
          position: 'fixed',
          top: '-12px',
          left: `${left}%`,
          width: i % 2 === 0 ? '9px' : '6px',
          height: i % 2 === 0 ? '9px' : '14px',
          borderRadius: i % 3 === 0 ? '999px' : '2px',
          backgroundColor: color,
          animation: `dz-confetti ${duration}s ease-in ${delay}s forwards`,
          zIndex: 60,
          pointerEvents: 'none',
        }}
      />
    );
  });
  return <>{pieces}</>;
}
