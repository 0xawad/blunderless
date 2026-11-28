// Confetti for the big moments: a new best, a won game, the day's plan done.
// One fixed canvas for the burst, removed when the last piece lands. Red pen,
// brass, chalk and felt, with the odd tiny knight. Nothing happens under reduced motion.

const COLORS = ['#e5432f', '#d2a33a', '#edf0e9', '#142a20', '#7e9a6f'];

interface Bit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  vr: number;
  w: number;
  h: number;
  color: string;
  shape: 'rect' | 'dot' | 'knight';
  life: number;
}

export function confetti(origin?: { x: number; y: number }, count = 120) {
  if (typeof window === 'undefined') return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const canvas = document.createElement('canvas');
  canvas.className = 'confetti';
  canvas.setAttribute('aria-hidden', 'true');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = innerWidth;
  const H = innerHeight;
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  document.body.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas.remove();
  ctx.scale(dpr, dpr);

  const ox = origin?.x ?? W / 2;
  const oy = origin?.y ?? H * 0.35;
  const bits: Bit[] = Array.from({ length: count }, (_, i) => {
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.15;
    const speed = 7 + Math.random() * 11;
    const shape: Bit['shape'] = i % 23 === 0 ? 'knight' : i % 3 === 0 ? 'dot' : 'rect';
    return {
      x: ox,
      y: oy,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      r: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 0.4,
      w: shape === 'knight' ? 16 : 5 + Math.random() * 6,
      h: 3 + Math.random() * 5,
      color: COLORS[i % COLORS.length],
      shape,
      life: 1,
    };
  });

  const start = performance.now();
  const frame = (now: number) => {
    const t = now - start;
    ctx.clearRect(0, 0, W, H);
    let alive = 0;
    for (const b of bits) {
      b.vy += 0.32;
      b.vx *= 0.985;
      b.vy *= 0.985;
      b.x += b.vx;
      b.y += b.vy;
      b.r += b.vr;
      if (t > 1100) b.life -= 0.02;
      if (b.life <= 0 || b.y > H + 40) continue;
      alive++;
      ctx.save();
      ctx.globalAlpha = Math.max(0, b.life);
      ctx.translate(b.x, b.y);
      ctx.rotate(b.r);
      ctx.fillStyle = b.color;
      // Paper on paper needs an edge to be seen.
      ctx.strokeStyle = 'rgba(11,11,12,0.25)';
      ctx.lineWidth = 0.6;
      if (b.shape === 'dot') {
        ctx.beginPath();
        ctx.arc(0, 0, b.h * 0.7, 0, Math.PI * 2);
        ctx.fill();
      } else if (b.shape === 'knight') {
        ctx.font = `${b.w}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('♞', 0, 0);
      } else {
        ctx.scale(1, Math.cos(t / 90 + b.r));
        ctx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
        ctx.strokeRect(-b.w / 2, -b.h / 2, b.w, b.h);
      }
      ctx.restore();
    }
    if (alive > 0 && t < 4000) requestAnimationFrame(frame);
    else canvas.remove();
  };
  requestAnimationFrame(frame);
}
