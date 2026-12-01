import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';

interface NetworkNode {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
}

export function LandingPage() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches;
    let width = 0;
    let height = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const NODE_COUNT = 42;
    const MAX_DIST = 190;
    const nodes: NetworkNode[] = [];
    let rafId = 0;

    function resize() {
      if (!canvas || !ctx) return;
      width = canvas.clientWidth || window.innerWidth;
      height = canvas.clientHeight || window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function initNodes() {
      nodes.length = 0;
      for (let i = 0; i < NODE_COUNT; i++) {
        const angle = (i * 2.399963) % (Math.PI * 2);
        const speed = 0.22 + (i % 4) * 0.06;
        nodes.push({
          x:
            ((i * 197) % Math.max(width, 1280)) *
            (width / Math.max(width, 1280)),
          y:
            ((i * 113) % Math.max(height, 800)) *
            (height / Math.max(height, 800)),
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          r: i % 5 === 0 ? 2.6 : 1.7,
        });
      }
    }

    function render() {
      if (!ctx) return;
      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        if (!prefersReducedMotion) {
          a.x += a.vx;
          a.y += a.vy;
          if (a.x < -20) a.x = width + 20;
          if (a.x > width + 20) a.x = -20;
          if (a.y < -20) a.y = height + 20;
          if (a.y > height + 20) a.y = -20;
        }

        for (let j = i + 1; j < nodes.length; j++) {
          const b = nodes[j];
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const dist = Math.hypot(dx, dy);
          if (dist < MAX_DIST) {
            const alpha = (1 - dist / MAX_DIST) * 0.24;
            ctx.strokeStyle = `rgba(232, 234, 237, ${alpha.toFixed(3)})`;
            ctx.lineWidth = 1.15;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }
      }

      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        if (n.r > 2) {
          ctx.fillStyle = 'rgba(232, 234, 237, 0.12)';
          ctx.beginPath();
          ctx.arc(n.x, n.y, n.r * 3, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle =
          n.r > 2 ? 'rgba(241, 243, 244, 0.58)' : 'rgba(232, 234, 237, 0.36)';
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
        ctx.fill();
      }

      if (!prefersReducedMotion) {
        rafId = window.requestAnimationFrame(render);
      }
    }

    const onResize = () => {
      resize();
      if (prefersReducedMotion) render();
    };

    resize();
    initNodes();
    render();
    window.addEventListener('resize', onResize);

    return () => {
      window.removeEventListener('resize', onResize);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div className="bg-[#0B0C0E] text-on-surface font-stitch-body antialiased">
      <div className="relative min-h-screen flex flex-col justify-between devsync-bg-image overflow-hidden">
        {/* Moving Monochrome Sync Network Canvas */}
        <canvas
          ref={canvasRef}
          id="devsync-motion-bg"
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0 w-full h-full"
        />

        {/* Minimal Header matching Sign In framing */}
        <header className="relative z-10 w-full px-page-margin h-16 flex items-center justify-between max-w-6xl mx-auto">
          <a
            href="#top"
            className="flex items-center gap-gutter-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary rounded-[8px]"
          >
            <span className="w-8 h-8 rounded-[8px] bg-primary text-on-primary inline-flex items-center justify-center">
              <span
                className="material-symbols-outlined text-[20px]"
                aria-hidden="true"
              >
                sync_alt
              </span>
            </span>
            <span className="font-title text-[20px] leading-[28px] tracking-[-0.1px] font-semibold text-on-surface">
              DevSync
            </span>
          </a>

          <div className="flex items-center gap-gutter-sm" />
        </header>

        {/* Open Editorial Hero */}
        <main
          id="top"
          className="relative z-10 flex-1 flex items-center justify-center px-page-margin py-section"
        >
          <div className="w-full max-w-5xl mx-auto flex flex-col items-center text-center gap-10">
            <header className="flex flex-col items-center gap-gutter-lg">
              <h1 className="font-headline text-[32px] leading-[38px] tracking-[-0.5px] md:text-[54px] md:leading-[62px] font-medium md:tracking-[-0.75px] text-on-surface text-balance">
                Real-time Collaborative Cloud IDE
              </h1>

              <p className="font-stitch-body text-xl leading-relaxed text-on-surface-variant text-pretty max-w-2xl">
                DevSync brings multiple developers into a single structured
                environment to create projects, organize files and folders, and
                collaborate without setup friction.
              </p>
            </header>

            {/* Primary Entry Actions */}
            <div className="w-full sm:w-auto flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-gutter-md">
              <Link
                to="/login"
                className="inline-flex items-center justify-center gap-gutter-sm px-8 py-3.5 rounded-[8px] bg-primary text-on-primary font-stitch-label text-base font-medium hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary transition-colors duration-150 ease-out"
              >
                <span
                  className="material-symbols-outlined text-[20px]"
                  aria-hidden="true"
                >
                  login
                </span>
                <span>Sign in with Gmail ID</span>
              </Link>

              <Link
                to="/login#register"
                className="inline-flex items-center justify-center gap-gutter-sm px-8 py-3.5 rounded-[8px] bg-surface-container-lowest/80 text-on-surface border border-outline-variant font-stitch-label text-base font-medium hover:bg-surface-container-low focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary transition-colors duration-150 ease-out"
              >
                <span>Create new account</span>
                <span
                  className="material-symbols-outlined text-[20px]"
                  aria-hidden="true"
                >
                  person_add
                </span>
              </Link>
            </div>

            {/* Compact Pillar Summary */}
            <div className="w-full max-w-md pt-gutter-lg border-t border-outline-variant/60 flex items-center justify-center text-on-surface-variant">
              <div className="flex items-center justify-center gap-gutter-xs">
                <span
                  className="material-symbols-outlined text-[19px] text-success shrink-0"
                  aria-hidden="true"
                >
                  groups
                </span>
                <span className="font-stitch-body text-[15px]">
                  Multi-developer sync
                </span>
              </div>
            </div>
          </div>
        </main>

        {/* Minimal Footer matching Sign In framing */}
        <footer className="relative z-10 w-full px-page-margin py-gutter-md text-center text-on-surface-variant">
          <span className="font-stitch-body text-[13px] leading-[19px]">
            DevSync • Collaborative Development Environment
          </span>
        </footer>
      </div>
    </div>
  );
}
