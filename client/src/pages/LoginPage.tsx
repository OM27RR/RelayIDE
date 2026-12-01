import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { apiFetch, getApiBaseUrl, saveAuthSession } from '@/utils/apiClient';

interface NetworkNode {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
}

export { AUTH_EMAIL_STORAGE_KEY } from '@/utils/apiClient';

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const emailInputRef = useRef<HTMLInputElement | null>(null);
  const passwordInputRef = useRef<HTMLInputElement | null>(null);

  const [isRegisterMode, setIsRegisterMode] = useState(
    () => location.hash === '#register',
  );
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [keepSignedIn, setKeepSignedIn] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    setIsRegisterMode(location.hash === '#register');
    const searchParams = new URLSearchParams(location.search);
    const oauthError = searchParams.get('oauthError');
    if (oauthError) {
      setErrorMessage(oauthError);
      return;
    }

    if (location.hash.includes('oauthToken=')) {
      const hashParams = new URLSearchParams(location.hash.replace(/^#/, ''));
      const oauthToken = hashParams.get('oauthToken');
      const oauthEmail = hashParams.get('email') || '';
      const persistent = hashParams.get('keepSignedIn') !== '0';
      if (oauthToken) {
        saveAuthSession(oauthEmail, oauthToken, persistent);
        navigate('/dashboard', { replace: true });
        return;
      }
    }

    setErrorMessage(null);
  }, [location.hash, location.search, navigate]);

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
    const NODE_COUNT = 24;
    const MAX_DIST = 160;
    const nodes: NetworkNode[] = [];
    let rafId = 0;

    function resize() {
      if (!canvas || !ctx) return;
      width = canvas.clientWidth || 640;
      height = canvas.clientHeight || 800;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function initNodes() {
      nodes.length = 0;
      for (let i = 0; i < NODE_COUNT; i++) {
        const angle = (i * 2.399963) % (Math.PI * 2);
        const speed = 0.18 + (i % 4) * 0.05;
        nodes.push({
          x: ((i * 197) % Math.max(width, 640)) * (width / Math.max(width, 640)),
          y:
            ((i * 113) % Math.max(height, 800)) *
            (height / Math.max(height, 800)),
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          r: i % 5 === 0 ? 2.2 : 1.4,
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
          const dist = Math.hypot(a.x - b.x, a.y - b.y);
          if (dist < MAX_DIST) {
            const alpha = (1 - dist / MAX_DIST) * 0.16;
            ctx.strokeStyle = `rgba(232, 234, 237, ${alpha.toFixed(3)})`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }
      }
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        ctx.fillStyle =
          n.r > 2 ? 'rgba(241, 243, 244, 0.42)' : 'rgba(232, 234, 237, 0.24)';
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

  const completeLogin = (
    userEmail: string,
    token?: string,
    persistent = keepSignedIn,
  ) => {
    saveAuthSession(userEmail, token, persistent);
    navigate('/dashboard');
  };

  const handleGithubAuth = () => {
    const base = getApiBaseUrl();
    const params = new URLSearchParams({
      origin: window.location.origin,
      keepSignedIn: keepSignedIn ? 'true' : 'false',
    });
    window.location.assign(`${base}/api/auth/github?${params.toString()}`);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const cleanEmail = email.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setErrorMessage('Please enter a valid email address.');
      emailInputRef.current?.focus();
      return;
    }
    if (password.length < 8) {
      setErrorMessage('Password must be at least 8 characters.');
      passwordInputRef.current?.focus();
      return;
    }

    setErrorMessage(null);
    setSubmitting(true);
    try {
      const endpoint = isRegisterMode ? '/api/auth/register' : '/api/auth/login';
      const res = await apiFetch<{
        user: { id: string; name: string; email: string; avatarColor: string };
        token: string;
      }>(endpoint, {
        method: 'POST',
        body: JSON.stringify({ email: cleanEmail, password, keepSignedIn }),
      });
      completeLogin(res.user.email, res.token, keepSignedIn);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Authentication failed.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-surface-dim text-on-surface font-stitch-body antialiased min-h-screen grid grid-cols-1 lg:grid-cols-2">
      {/* Left Column: Brand Narrative & Live Code Showcase */}
      <section className="relative devsync-split-bg-image border-b lg:border-b-0 lg:border-r border-outline-variant flex flex-col justify-between p-page-margin lg:p-12 overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 devsync-grid-overlay"
        />
        <canvas
          ref={canvasRef}
          id="devsync-split-bg"
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0 w-full h-full"
        />

        {/* Top Brand Mark */}
        <header className="relative z-10 flex items-center justify-between">
          <Link
            to="/"
            className="inline-flex items-center gap-gutter-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary rounded-[8px]"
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
          </Link>
        </header>

        {/* Mid-Left Hero & Live Collaborative Editor Preview */}
        <div className="relative z-10 my-auto py-gutter-xl flex flex-col gap-gutter-xl max-w-lg">
          <div className="flex flex-col gap-gutter-md">
            <span className="font-stitch-label text-[11px] leading-[14px] tracking-widest font-semibold uppercase text-secondary">
              A shared space for what&apos;s next
            </span>
            <h1 className="font-headline text-[32px] leading-[38px] tracking-[-0.5px] lg:text-[48px] lg:leading-[54px] lg:tracking-[-0.75px] font-bold text-on-surface text-balance">
              Back to your code.
              <br />
              Back to your team.
            </h1>
            <p className="font-stitch-body text-[16px] leading-[24px] text-on-surface-variant text-pretty max-w-md">
              Good things happen when you build together. Your workspace is
              right where you left it.
            </p>
          </div>

          {/* Live Collaborative Code Card */}
          <div className="flex flex-col gap-gutter-md">
            <article className="w-full rounded-[12px] bg-surface-container-lowest/90 border border-outline-variant shadow-sm overflow-hidden">
              <div className="px-gutter-md py-3 border-b border-outline-variant flex items-center justify-between bg-surface-container-low/80">
                <span className="font-stitch-mono text-[13px] leading-[20px] font-medium text-on-surface-variant">
                  storefront / App.tsx
                </span>
                <span
                  role="status"
                  className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-surface-container-high text-on-surface font-stitch-label text-[11px] leading-[14px] tracking-[0.3px] font-semibold border border-outline-variant"
                >
                  <span
                    className="w-1.5 h-1.5 rounded-full bg-primary"
                    aria-hidden="true"
                  />
                  <span>LIVE</span>
                </span>
              </div>

              <div className="p-gutter-lg font-stitch-mono text-[13px] leading-[20px] font-medium text-on-surface-variant overflow-x-auto">
                <div className="flex gap-gutter-md">
                  <span className="select-none text-outline tabular-nums">01</span>
                  <span>
                    <span className="text-on-surface">
                      export default function
                    </span>{' '}
                    <span className="text-primary">App</span>() {'{'}
                  </span>
                </div>
                <div className="flex gap-gutter-md">
                  <span className="select-none text-outline tabular-nums">02</span>
                  <span className="pl-4">return (</span>
                </div>
                <div className="flex gap-gutter-md">
                  <span className="select-none text-outline tabular-nums">03</span>
                  <span className="pl-8">
                    &lt;<span className="text-on-surface">Workspace</span>&gt;
                  </span>
                </div>
                <div className="flex gap-gutter-md items-center">
                  <span className="select-none text-outline tabular-nums">04</span>
                  <span className="pl-12 inline-flex items-center">
                    <span className="bg-surface-container-high text-on-surface px-1.5 py-0.5 rounded-[6px] border-r-2 border-primary">
                      &lt;BuildTogether /&gt;
                    </span>
                    <span className="ml-1.5 px-1.5 py-0.5 rounded-[6px] bg-primary text-on-primary font-stitch-label text-[11px] leading-[14px] font-semibold">
                      Maya
                    </span>
                  </span>
                </div>
                <div className="flex gap-gutter-md">
                  <span className="select-none text-outline tabular-nums">05</span>
                  <span className="pl-8">
                    &lt;/<span className="text-on-surface">Workspace</span>&gt;
                  </span>
                </div>
                <div className="flex gap-gutter-md">
                  <span className="select-none text-outline tabular-nums">06</span>
                  <span className="pl-4">);</span>
                </div>
                <div className="flex gap-gutter-md">
                  <span className="select-none text-outline tabular-nums">07</span>
                  <span>{'}'}</span>
                </div>
              </div>
            </article>

            {/* Collaborator Presence Strip */}
            <div className="rounded-[8px] bg-surface-container-lowest/80 border border-outline-variant px-gutter-md py-3 flex items-center justify-between gap-gutter-sm">
              <div className="flex items-center gap-gutter-sm">
                <span
                  className="w-2 h-2 rounded-full bg-primary shrink-0"
                  aria-hidden="true"
                />
                <span className="font-stitch-body text-[13px] leading-[19px] text-on-surface-variant">
                  Maya and Alex are already building.
                </span>
              </div>
              <a
                href="#login-form"
                onClick={(e) => {
                  e.preventDefault();
                  emailInputRef.current?.focus();
                }}
                className="inline-flex items-center gap-1 font-stitch-label text-[12px] leading-[16px] tracking-[0.2px] font-semibold text-primary hover:underline shrink-0"
              >
                <span>Join them</span>
                <span
                  className="material-symbols-outlined text-[16px]"
                  aria-hidden="true"
                >
                  arrow_forward
                </span>
              </a>
            </div>
          </div>
        </div>

        {/* Bottom-Left Sync Steps */}
        <footer className="relative z-10 flex flex-col gap-gutter-xs pt-gutter-md">
          <span className="font-stitch-mono text-[11px] leading-[16px] font-medium uppercase tracking-wider text-outline">
            Your environment. Already in sync.
          </span>
          <div className="flex flex-wrap items-center gap-gutter-lg font-stitch-mono text-[11px] leading-[16px] font-medium text-on-surface-variant">
            <span>01 — Connect</span>
            <span>02 — Collaborate</span>
            <span>03 — Ship</span>
          </div>
        </footer>
      </section>

      {/* Right Column: Authentication Form */}
      <section className="bg-surface-container flex flex-col justify-between p-page-margin lg:p-12">
        <header className="flex items-center justify-between gap-gutter-md">
          <Link
            to="/"
            className="inline-flex items-center gap-gutter-xs font-stitch-label text-[14px] leading-[20px] font-semibold text-on-surface-variant hover:text-on-surface transition-colors duration-150"
          >
            <span
              className="material-symbols-outlined text-[18px]"
              aria-hidden="true"
            >
              arrow_back
            </span>
            <span>Back to home</span>
          </Link>

          <p className="font-stitch-body text-[13px] leading-[19px] text-on-surface-variant">
            {isRegisterMode ? 'Already have an account?' : 'New here?'}
            <button
              type="button"
              onClick={() => {
                setIsRegisterMode((v) => !v);
                setErrorMessage(null);
              }}
              className="font-stitch-label text-[12px] leading-[16px] tracking-[0.2px] font-semibold text-primary hover:underline inline-flex items-center gap-0.5 ml-1.5 cursor-pointer"
            >
              <span>
                {isRegisterMode ? 'Sign in' : 'Create an account'}
              </span>
              <span
                className="material-symbols-outlined text-[14px]"
                aria-hidden="true"
              >
                north_east
              </span>
            </button>
          </p>
        </header>

        <main className="w-full max-w-md mx-auto my-auto py-gutter-xl flex flex-col gap-gutter-lg">
          <header className="flex flex-col gap-gutter-xs">
            <span className="font-stitch-label text-[11px] leading-[14px] uppercase tracking-widest font-semibold text-secondary">
              Your workspace awaits
            </span>
            <h2 className="font-headline text-[34px] leading-[42px] tracking-[-0.4px] font-semibold text-on-surface">
              {isRegisterMode ? 'Create your account.' : 'Welcome back.'}
            </h2>
            <p className="font-stitch-body text-[14px] leading-[21px] text-on-surface-variant">
              {isRegisterMode
                ? 'Set up your DevSync identity to start collaborating.'
                : 'Sign in to pick up where you left off.'}
            </p>
          </header>

          {/* OAuth Providers */}
          <div className="flex flex-col gap-gutter-sm">
            <button
              type="button"
              onClick={handleGithubAuth}
              className="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-2.5 rounded-[8px] bg-surface-container-lowest text-on-surface border border-outline-variant font-stitch-label text-[14px] leading-[20px] font-semibold hover:bg-surface-container-low focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary transition-colors duration-150 ease-out cursor-pointer"
            >
              <span
                className="material-symbols-outlined text-[18px]"
                aria-hidden="true"
              >
                code
              </span>
              <span>Continue with GitHub</span>
            </button>

            <button
              type="button"
              onClick={() => completeLogin(email.trim() || 'alex.chen@gmail.com')}
              className="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-2.5 rounded-[8px] bg-surface-container-lowest text-on-surface border border-outline-variant font-stitch-label text-[14px] leading-[20px] font-semibold hover:bg-surface-container-low focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary transition-colors duration-150 ease-out cursor-pointer"
            >
              <span
                className="material-symbols-outlined text-[18px]"
                aria-hidden="true"
              >
                account_circle
              </span>
              <span>Continue with Google</span>
            </button>
          </div>

          {/* Divider */}
          <div className="flex items-center gap-gutter-md">
            <div className="h-px flex-1 bg-outline-variant" />
            <span className="font-stitch-body text-[13px] leading-[19px] text-outline">
              or use your email
            </span>
            <div className="h-px flex-1 bg-outline-variant" />
          </div>

          {/* Email & Password Form */}
          <form
            id="login-form"
            onSubmit={handleSubmit}
            className="flex flex-col gap-gutter-md"
            noValidate
          >
            <label className="flex flex-col gap-gutter-xs w-full">
              <span className="font-stitch-label text-[12px] leading-[16px] tracking-[0.2px] font-semibold text-on-surface">
                Work email
              </span>
              <input
                ref={emailInputRef}
                id="email-input"
                type="email"
                name="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@gmail.com"
                inputMode="email"
                className="w-full px-3.5 py-2.5 rounded-[8px] border border-outline-variant bg-surface-container-lowest text-on-surface font-stitch-body text-[14px] leading-[21px] placeholder:text-outline focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none transition-colors duration-150 ease-out"
              />
            </label>

            <div className="flex flex-col gap-gutter-xs w-full">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="password-input"
                  className="font-stitch-label text-[12px] leading-[16px] tracking-[0.2px] font-semibold text-on-surface"
                >
                  Password
                </label>
                {!isRegisterMode && (
                  <a
                    href="#forgot-password"
                    onClick={(e) => e.preventDefault()}
                    className="font-stitch-label text-[12px] leading-[16px] tracking-[0.2px] font-semibold text-secondary hover:text-on-surface hover:underline"
                  >
                    Forgot password?
                  </a>
                )}
              </div>
              <div className="relative flex items-center">
                <input
                  ref={passwordInputRef}
                  id="password-input"
                  type={showPassword ? 'text' : 'password'}
                  name="password"
                  autoComplete={
                    isRegisterMode ? 'new-password' : 'current-password'
                  }
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full pl-3.5 pr-16 py-2.5 rounded-[8px] border border-outline-variant bg-surface-container-lowest text-on-surface font-stitch-body text-[14px] leading-[21px] placeholder:text-outline focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none transition-colors duration-150 ease-out"
                />
                <button
                  id="toggle-password"
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 font-stitch-label text-[12px] leading-[16px] tracking-[0.2px] font-semibold text-on-surface-variant hover:text-on-surface focus-visible:outline-2 focus-visible:outline-primary rounded px-1 py-0.5 cursor-pointer"
                >
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              </div>
            </div>

            <label className="inline-flex items-center gap-gutter-sm cursor-pointer select-none">
              <input
                type="checkbox"
                checked={keepSignedIn}
                onChange={(e) => setKeepSignedIn(e.target.checked)}
                className="w-4 h-4 rounded-[4px] border border-outline-variant bg-surface-container-lowest accent-primary"
              />
              <span className="font-stitch-body text-[13px] leading-[19px] text-on-surface-variant">
                Keep me signed in
              </span>
            </label>

            {errorMessage && (
              <div
                id="auth-feedback"
                role="alert"
                className="rounded-[8px] px-3 py-2.5 bg-error-container text-on-error-container flex items-center gap-gutter-sm"
              >
                <span
                  className="material-symbols-outlined text-[18px]"
                  aria-hidden="true"
                >
                  error
                </span>
                <span className="font-stitch-body text-[13px] leading-[19px]">
                  {errorMessage}
                </span>
              </div>
            )}

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-3 rounded-[8px] bg-primary text-on-primary font-stitch-label text-[14px] leading-[20px] font-semibold hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary active:scale-[0.99] transition-colors duration-150 ease-out mt-1 cursor-pointer"
            >
              <span>
                {isRegisterMode ? 'Create DevSync account' : 'Sign in to DevSync'}
              </span>
              <span
                className="material-symbols-outlined text-[18px]"
                aria-hidden="true"
              >
                arrow_forward
              </span>
            </button>

            <p className="font-stitch-body text-[13px] leading-[19px] text-outline text-pretty">
              By continuing, you agree to our{' '}
              <a
                href="#terms"
                onClick={(e) => e.preventDefault()}
                className="text-on-surface-variant hover:text-on-surface underline"
              >
                Terms of Service
              </a>{' '}
              and{' '}
              <a
                href="#privacy"
                onClick={(e) => e.preventDefault()}
                className="text-on-surface-variant hover:text-on-surface underline"
              >
                Privacy Policy
              </a>
              .
            </p>
          </form>
        </main>

        {/* Bottom-Right Footer */}
        <footer className="flex items-center justify-between gap-gutter-md text-outline font-stitch-body text-[13px] leading-[19px]">
          <span>© 2026 DevSync</span>
          <div className="flex items-center gap-gutter-md">
            <a
              href="#privacy"
              onClick={(e) => e.preventDefault()}
              className="hover:text-on-surface transition-colors duration-150"
            >
              Privacy
            </a>
            <a
              href="#terms"
              onClick={(e) => e.preventDefault()}
              className="hover:text-on-surface transition-colors duration-150"
            >
              Terms
            </a>
            <a
              href="#help"
              onClick={(e) => e.preventDefault()}
              className="inline-flex items-center gap-0.5 hover:text-on-surface transition-colors duration-150"
            >
              <span>Help</span>
              <span
                className="material-symbols-outlined text-[14px]"
                aria-hidden="true"
              >
                north_east
              </span>
            </a>
          </div>
        </footer>
      </section>
    </div>
  );
}
