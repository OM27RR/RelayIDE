import { useEffect, useState } from 'react';
import { Terminal, CheckCircle2, AlertCircle } from 'lucide-react';
import type { HealthResponse } from '@devsync/shared';

export function App() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/health')
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return (await res.json()) as HealthResponse;
      })
      .then(setHealth)
      .catch((err: Error) => setError(err.message));
  }, []);

  return (
    <div className="min-h-screen bg-[#0D0F12] text-[#E6EDF3] flex flex-col">
      <header className="h-11 border-b border-[#22262E] bg-[#12151A] px-4 flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm font-medium">
          <Terminal className="w-4 h-4 text-[#D4A72C]" />
          <span>DevSync</span>
          <span className="text-[#7D8590] font-normal">/ Stage 1 Workspace</span>
        </div>
        <div className="text-xs font-mono text-[#7D8590]">v0.1.0</div>
      </header>

      <main className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-md border border-[#22262E] bg-[#12151A] rounded-md p-5 space-y-4">
          <div className="space-y-1">
            <h1 className="text-base font-medium tracking-tight">Environment Ready</h1>
            <p className="text-xs text-[#7D8590]">
              Stage 1 monorepo scaffold (React + Vite + Monaco + Yjs + Fastify)
            </p>
          </div>

          <div className="border-t border-[#22262E] pt-3 flex items-center justify-between text-xs">
            <span className="text-[#7D8590]">Backend API (/api/health)</span>
            {health ? (
              <span className="inline-flex items-center gap-1.5 text-emerald-400 font-mono">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {health.status} ({health.service})
              </span>
            ) : error ? (
              <span className="inline-flex items-center gap-1.5 text-rose-400 font-mono">
                <AlertCircle className="w-3.5 h-3.5" />
                offline ({error})
              </span>
            ) : (
              <span className="text-[#7D8590] font-mono">checking...</span>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

export default App;
