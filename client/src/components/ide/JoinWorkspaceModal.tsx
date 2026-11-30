import { useState } from 'react';
import { Users } from 'lucide-react';
import { COLLAB_COLORS, pickColorForName } from '@/utils/collabIdentity';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';

export function JoinWorkspaceModal() {
  const identityPromptOpen = useWorkspaceStore((s) => s.identityPromptOpen);
  const hasJoined = useWorkspaceStore((s) => s.hasJoined);
  const localUser = useWorkspaceStore((s) => s.localUser);
  const projectName = useWorkspaceStore((s) => s.projectName);
  const joinWorkspace = useWorkspaceStore((s) => s.joinWorkspace);
  const setIdentityPromptOpen = useWorkspaceStore((s) => s.setIdentityPromptOpen);

  const [name, setName] = useState(hasJoined ? localUser.name : '');
  const [selectedColor, setSelectedColor] = useState<string | null>(
    hasJoined ? localUser.color : null,
  );

  if (!identityPromptOpen) return null;

  const effectiveColor = selectedColor ?? pickColorForName(name || 'om');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    joinWorkspace(name, effectiveColor);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="w-full max-w-sm rounded-lg border border-[#1F242D] bg-[#111318] shadow-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-[#1F242D] flex items-center gap-2">
          <Users className="w-4 h-4 text-[#818CF8]" />
          <h2 className="text-sm font-medium text-[#E6EDF3]">
            Join {projectName}
          </h2>
        </div>

        <form onSubmit={handleSubmit} className="p-4 space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="collab-name-input"
              className="block text-xs text-[#8B949E]"
            >
              Enter your name so teammates see your live cursor
            </label>
            <input
              id="collab-name-input"
              autoFocus
              required
              maxLength={24}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Om, Nishita, Swastik, Pragya"
              className="w-full px-3 py-2 rounded-md bg-[#0D0F12] border border-[#1F242D] focus:border-[#6366F1] text-xs text-[#E6EDF3] outline-none"
            />
          </div>

          <div className="flex items-center justify-between">
            <span className="text-xs text-[#8B949E]">Cursor color</span>
            <div className="flex items-center gap-2">
              {COLLAB_COLORS.map((color) => (
                <button
                  key={color}
                  type="button"
                  onClick={() => setSelectedColor(color)}
                  style={{ backgroundColor: color }}
                  className={`w-5 h-5 rounded-full cursor-pointer transition-transform ${
                    effectiveColor === color
                      ? 'ring-2 ring-white ring-offset-2 ring-offset-[#111318] scale-110'
                      : 'opacity-80 hover:opacity-100'
                  }`}
                />
              ))}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            {hasJoined && (
              <button
                type="button"
                onClick={() => setIdentityPromptOpen(false)}
                className="px-3 py-1.5 rounded-md border border-[#1F242D] bg-[#161920] text-xs text-[#C9D1D9] hover:text-white cursor-pointer"
              >
                Cancel
              </button>
            )}
            <button
              type="submit"
              disabled={!name.trim()}
              className="px-4 py-1.5 rounded-md bg-[#6366F1] hover:bg-[#5558E6] disabled:opacity-45 text-xs font-medium text-white cursor-pointer"
            >
              {hasJoined ? 'Update Name' : 'Join Workspace'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
