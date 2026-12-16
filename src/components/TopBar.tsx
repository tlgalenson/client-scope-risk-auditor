export type ActiveSection = 'auditor' | 'rules' | 'samples' | 'history' | 'guardrails';

interface TopBarProps {
  activeSection: ActiveSection;
  onSelectSection: (section: ActiveSection) => void;
  onNewAudit: () => void;
  historyCount: number;
}

export function TopBar({
  activeSection,
  onSelectSection,
  onNewAudit,
  historyCount,
}: TopBarProps) {
  const navItems: Array<{ id: ActiveSection; label: string }> = [
    { id: 'auditor', label: 'Scope Auditor' },
    { id: 'rules', label: 'CSV Rules' },
    { id: 'samples', label: 'Sample Briefs' },
    {
      id: 'history',
      label: historyCount > 0 ? `History (${historyCount})` : 'History',
    },
    { id: 'guardrails', label: 'Privacy Guardrails' },
  ];

  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-slate-200">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-8">
        <a
          href="#auditor"
          onClick={(e) => {
            e.preventDefault();
            onSelectSection('auditor');
          }}
          className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Galenson Consulting
        </a>

        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
        >
          {navItems.map((item) => {
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectSection(item.id)}
                className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                  isActive
                    ? 'text-slate-900 border-slate-900'
                    : 'text-slate-600 border-transparent hover:text-slate-900 hover:border-slate-300'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onNewAudit}
            className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 active:bg-slate-950 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
          >
            New Audit
          </button>
        </div>
      </div>
    </header>
  );
}
