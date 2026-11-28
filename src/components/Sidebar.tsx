import type { ReactNode } from 'react';

export type ModuleStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface ModuleToggleItem {
  id: 'deckGl' | 'turf' | 'duckDb';
  label: string;
  description: string;
  enabled: boolean;
  status: ModuleStatus;
  error?: string;
}

export interface SidebarProps {
  title: string;
  isOpen: boolean;
  onToggle: () => void;
  modules: ModuleToggleItem[];
  onToggleModule: (id: ModuleToggleItem['id']) => void;
  filtersSlot?: ReactNode;
  legendSlot?: ReactNode;
}

export function Sidebar({
  title,
  isOpen,
  onToggle,
  modules,
  onToggleModule,
  filtersSlot,
  legendSlot,
}: SidebarProps) {
  return (
    <aside className={`sidebar ${isOpen ? 'sidebar--open' : 'sidebar--collapsed'}`} aria-label="Map controls">
      <button
        type="button"
        className="sidebar__toggle"
        onClick={onToggle}
        aria-expanded={isOpen}
        aria-controls="sidebar-panel"
        title={isOpen ? 'Collapse sidebar' : 'Expand sidebar'}
      >
        {isOpen ? '⟨' : '⟩'}
      </button>

      <div id="sidebar-panel" className="sidebar__content" hidden={!isOpen}>
        <header className="sidebar__header">
          <h1 className="sidebar__title">{title}</h1>
        </header>

        <section className="sidebar__section" aria-labelledby="filters-heading">
          <h2 id="filters-heading" className="sidebar__heading">
            Filters
          </h2>
          {filtersSlot ?? (
            <p className="sidebar__placeholder">
              Add dataset-specific layer toggles or attribute filters here.
            </p>
          )}
        </section>

        <section className="sidebar__section" aria-labelledby="legend-heading">
          <h2 id="legend-heading" className="sidebar__heading">
            Legend
          </h2>
          {legendSlot ?? (
            <p className="sidebar__placeholder">
              Add symbology swatches or continuous color ramps here.
            </p>
          )}
        </section>

        <section className="sidebar__section" aria-labelledby="modules-heading">
          <h2 id="modules-heading" className="sidebar__heading">
            On-Demand Modules
          </h2>
          <ul className="module-list">
            {modules.map((mod) => (
              <li key={mod.id} className="module-item">
                <label className="module-item__label">
                  <input
                    type="checkbox"
                    checked={mod.enabled}
                    onChange={() => onToggleModule(mod.id)}
                  />
                  <span className="module-item__meta">
                    <span className="module-item__name">{mod.label}</span>
                    <span className="module-item__desc">{mod.description}</span>
                  </span>
                  <span className={`module-badge module-badge--${mod.status}`}>{mod.status}</span>
                </label>
                {mod.error ? <p className="module-item__error">{mod.error}</p> : null}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </aside>
  );
}
