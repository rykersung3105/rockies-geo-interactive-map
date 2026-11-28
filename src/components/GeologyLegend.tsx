export interface GeologyLegendItem {
  id: string;
  period: string;
  ageMa: string;
  color: string;
  rockiesContext: string;
  matchTokens: string[];
}

/**
 * International Geological Time Scale (ICS) / Macrostrat Carto colors ordered
 * youngest -> oldest for the Canadian Rockies Foreland & Main Ranges (Banff–Kananaskis).
 */
export const ROCKIES_GEOLOGY_LEGEND: GeologyLegendItem[] = [
  {
    id: 'cretaceous',
    period: 'Cretaceous',
    ageMa: '145 – 66 Ma',
    color: '#7fc64e',
    rockiesContext: 'Eastern foothills sandstone, shale & coal basins',
    matchTokens: ['cretaceous', 'kootenay', 'blairmore', 'alberta group', 'belly river'],
  },
  {
    id: 'jurassic',
    period: 'Jurassic',
    ageMa: '201 – 145 Ma',
    color: '#34b2c9',
    rockiesContext: 'Fernie marine shales & valley-floor sandstones',
    matchTokens: ['jurassic', 'fernie'],
  },
  {
    id: 'triassic',
    period: 'Triassic',
    ageMa: '252 – 201 Ma',
    color: '#812b92',
    rockiesContext: 'Spray River siltstones & dolomitic shales',
    matchTokens: ['triassic', 'spray river', 'sulphur mountain'],
  },
  {
    id: 'permian-carboniferous',
    period: 'Permian – Mississippian',
    ageMa: '359 – 252 Ma',
    color: '#67a599',
    rockiesContext: 'Cliff-forming Rundle & Banff limestones (Mt. Rundle, Cascade)',
    matchTokens: ['mississippian', 'carboniferous', 'pennsylvanian', 'permian', 'rundle', 'banff'],
  },
  {
    id: 'devonian',
    period: 'Devonian',
    ageMa: '419 – 359 Ma',
    color: '#cb8c37',
    rockiesContext: 'Palliser & Fairholme reef limestones and dolostones',
    matchTokens: ['devonian', 'palliser', 'fairholme'],
  },
  {
    id: 'ordovician-cambrian',
    period: 'Ordovician – Cambrian',
    ageMa: '539 – 444 Ma',
    color: '#7fa056',
    rockiesContext: 'Main Ranges quartzites & carbonates (Lake Louise, Mt. Temple)',
    matchTokens: ['cambrian', 'ordovician', 'silurian', 'gog', 'cathedral', 'eldon'],
  },
  {
    id: 'proterozoic',
    period: 'Neoproterozoic',
    ageMa: '> 539 Ma',
    color: '#f0674c',
    rockiesContext: 'Miette Group metasediments near the Continental Divide',
    matchTokens: ['proterozoic', 'precambrian', 'miette'],
  },
];

export interface GeologyLegendProps {
  activeAgeText?: string | null;
}

function isLegendItemActive(item: GeologyLegendItem, activeAgeText?: string | null): boolean {
  if (!activeAgeText) return false;
  const hay = activeAgeText.toLowerCase();
  return item.matchTokens.some((token) => hay.includes(token));
}

export function GeologyLegend({ activeAgeText }: GeologyLegendProps) {
  return (
    <div className="geology-legend" aria-label="Macrostrat Bedrock Geology Legend">
      <div className="geology-legend__header">
        <span className="geology-legend__title">ICS Bedrock Age Key</span>
        <span className="geology-legend__order">Youngest → Oldest</span>
      </div>
      <p className="geology-legend__explainer">
        Colors show when each bedrock layer formed. Parallel NW–SE bands expose Rocky Mountain
        thrust sheets (older strata pushed up in the west, younger foothills in the east).
      </p>
      <ul className="geology-legend__list">
        {ROCKIES_GEOLOGY_LEGEND.map((item) => {
          const active = isLegendItemActive(item, activeAgeText);
          return (
            <li
              key={item.id}
              className={`geology-legend__item ${active ? 'geology-legend__item--active' : ''}`}
            >
              <span
                className="geology-legend__swatch"
                style={{ backgroundColor: item.color }}
                aria-hidden="true"
              />
              <div className="geology-legend__text">
                <div className="geology-legend__row">
                  <span className="geology-legend__period">{item.period}</span>
                  <span className="geology-legend__age">{item.ageMa}</span>
                </div>
                <div className="geology-legend__ctx">{item.rockiesContext}</div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
