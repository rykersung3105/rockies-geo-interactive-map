export interface LandmarkProperties {
  id: string;
  name: string;
  category: 'town' | 'peak' | 'water';
  elevationM?: number;
  label: string;
  priority: number;
}

export const ROCKIES_LANDMARKS_GEOJSON: GeoJSON.FeatureCollection<
  GeoJSON.Point,
  LandmarkProperties
> = {
  type: 'FeatureCollection',
  features: [
    // Major Towns & Alpine Hubs
    {
      type: 'Feature',
      properties: {
        id: 'banff',
        name: 'Banff',
        category: 'town',
        elevationM: 1383,
        label: 'BANFF',
        priority: 1,
      },
      geometry: { type: 'Point', coordinates: [-115.5708, 51.1784] },
    },
    {
      type: 'Feature',
      properties: {
        id: 'canmore',
        name: 'Canmore',
        category: 'town',
        elevationM: 1309,
        label: 'CANMORE',
        priority: 1,
      },
      geometry: { type: 'Point', coordinates: [-115.3581, 51.0884] },
    },
    {
      type: 'Feature',
      properties: {
        id: 'lake-louise-village',
        name: 'Lake Louise Village',
        category: 'town',
        elevationM: 1600,
        label: 'LAKE LOUISE',
        priority: 1,
      },
      geometry: { type: 'Point', coordinates: [-116.1773, 51.4254] },
    },
    {
      type: 'Feature',
      properties: {
        id: 'kananaskis-village',
        name: 'Kananaskis Village',
        category: 'town',
        elevationM: 1535,
        label: 'KANANASKIS',
        priority: 1,
      },
      geometry: { type: 'Point', coordinates: [-115.1444, 50.9206] },
    },

    // Iconic Canadian Rockies Summits
    {
      type: 'Feature',
      properties: {
        id: 'mt-assiniboine',
        name: 'Mount Assiniboine',
        category: 'peak',
        elevationM: 3618,
        label: 'Mt. Assiniboine\n3,618 m',
        priority: 1,
      },
      geometry: { type: 'Point', coordinates: [-115.6509, 50.8696] },
    },
    {
      type: 'Feature',
      properties: {
        id: 'mt-temple',
        name: 'Mount Temple',
        category: 'peak',
        elevationM: 3544,
        label: 'Mt. Temple\n3,544 m',
        priority: 1,
      },
      geometry: { type: 'Point', coordinates: [-116.2064, 51.3511] },
    },
    {
      type: 'Feature',
      properties: {
        id: 'mt-victoria',
        name: 'Mount Victoria',
        category: 'peak',
        elevationM: 3464,
        label: 'Mt. Victoria\n3,464 m',
        priority: 2,
      },
      geometry: { type: 'Point', coordinates: [-116.3083, 51.3775] },
    },
    {
      type: 'Feature',
      properties: {
        id: 'mt-galatea',
        name: 'Mount Galatea',
        category: 'peak',
        elevationM: 3185,
        label: 'Mt. Galatea\n3,185 m',
        priority: 2,
      },
      geometry: { type: 'Point', coordinates: [-115.2742, 50.8406] },
    },
    {
      type: 'Feature',
      properties: {
        id: 'mt-aylmer',
        name: 'Mount Aylmer',
        category: 'peak',
        elevationM: 3162,
        label: 'Mt. Aylmer\n3,162 m',
        priority: 2,
      },
      geometry: { type: 'Point', coordinates: [-115.4306, 51.3183] },
    },
    {
      type: 'Feature',
      properties: {
        id: 'mt-lougheed',
        name: 'Mount Lougheed',
        category: 'peak',
        elevationM: 3107,
        label: 'Mt. Lougheed\n3,107 m',
        priority: 2,
      },
      geometry: { type: 'Point', coordinates: [-115.2494, 50.9617] },
    },
    {
      type: 'Feature',
      properties: {
        id: 'cascade-mtn',
        name: 'Cascade Mountain',
        category: 'peak',
        elevationM: 2998,
        label: 'Cascade Mtn\n2,998 m',
        priority: 1,
      },
      geometry: { type: 'Point', coordinates: [-115.5578, 51.2464] },
    },
    {
      type: 'Feature',
      properties: {
        id: 'mt-kidd',
        name: 'Mount Kidd',
        category: 'peak',
        elevationM: 2958,
        label: 'Mt. Kidd\n2,958 m',
        priority: 2,
      },
      geometry: { type: 'Point', coordinates: [-115.1828, 50.8806] },
    },
    {
      type: 'Feature',
      properties: {
        id: 'mt-rundle',
        name: 'Mount Rundle',
        category: 'peak',
        elevationM: 2948,
        label: 'Mt. Rundle\n2,948 m',
        priority: 1,
      },
      geometry: { type: 'Point', coordinates: [-115.4694, 51.1244] },
    },
    {
      type: 'Feature',
      properties: {
        id: 'three-sisters',
        name: 'Three Sisters',
        category: 'peak',
        elevationM: 2936,
        label: 'Three Sisters\n2,936 m',
        priority: 1,
      },
      geometry: { type: 'Point', coordinates: [-115.3447, 51.0122] },
    },
    {
      type: 'Feature',
      properties: {
        id: 'mt-norquay',
        name: 'Mount Norquay',
        category: 'peak',
        elevationM: 2522,
        label: 'Mt. Norquay\n2,522 m',
        priority: 2,
      },
      geometry: { type: 'Point', coordinates: [-115.605, 51.2044] },
    },
    {
      type: 'Feature',
      properties: {
        id: 'sulphur-mtn',
        name: 'Sulphur Mountain',
        category: 'peak',
        elevationM: 2451,
        label: 'Sulphur Mtn\n2,451 m',
        priority: 1,
      },
      geometry: { type: 'Point', coordinates: [-115.5747, 51.145] },
    },
    {
      type: 'Feature',
      properties: {
        id: 'ha-ling-peak',
        name: 'Ha Ling Peak',
        category: 'peak',
        elevationM: 2407,
        label: 'Ha Ling Peak\n2,407 m',
        priority: 2,
      },
      geometry: { type: 'Point', coordinates: [-115.405, 51.0642] },
    },
    {
      type: 'Feature',
      properties: {
        id: 'mt-yamnuska',
        name: 'Mount Yamnuska',
        category: 'peak',
        elevationM: 2240,
        label: 'Mt. Yamnuska\n2,240 m',
        priority: 2,
      },
      geometry: { type: 'Point', coordinates: [-115.1258, 51.1236] },
    },

    // Major Glacial Lakes & Rivers
    {
      type: 'Feature',
      properties: {
        id: 'lake-minnewanka',
        name: 'Lake Minnewanka',
        category: 'water',
        label: 'Lake Minnewanka',
        priority: 1,
      },
      geometry: { type: 'Point', coordinates: [-115.418, 51.2465] },
    },
    {
      type: 'Feature',
      properties: {
        id: 'lake-louise-water',
        name: 'Lake Louise',
        category: 'water',
        label: 'Lake Louise',
        priority: 1,
      },
      geometry: { type: 'Point', coordinates: [-116.228, 51.411] },
    },
    {
      type: 'Feature',
      properties: {
        id: 'moraine-lake',
        name: 'Moraine Lake',
        category: 'water',
        label: 'Moraine Lake',
        priority: 1,
      },
      geometry: { type: 'Point', coordinates: [-116.1855, 51.3217] },
    },
    {
      type: 'Feature',
      properties: {
        id: 'spray-lakes',
        name: 'Spray Lakes Reservoir',
        category: 'water',
        label: 'Spray Lakes',
        priority: 1,
      },
      geometry: { type: 'Point', coordinates: [-115.349, 50.87] },
    },
    {
      type: 'Feature',
      properties: {
        id: 'upper-kananaskis-lake',
        name: 'Upper Kananaskis Lake',
        category: 'water',
        label: 'Upper Kananaskis L.',
        priority: 1,
      },
      geometry: { type: 'Point', coordinates: [-115.185, 50.625] },
    },
    {
      type: 'Feature',
      properties: {
        id: 'lower-kananaskis-lake',
        name: 'Lower Kananaskis Lake',
        category: 'water',
        label: 'Lower Kananaskis L.',
        priority: 2,
      },
      geometry: { type: 'Point', coordinates: [-115.134, 50.648] },
    },
    {
      type: 'Feature',
      properties: {
        id: 'barrier-lake',
        name: 'Barrier Lake',
        category: 'water',
        label: 'Barrier Lake',
        priority: 2,
      },
      geometry: { type: 'Point', coordinates: [-115.048, 51.0285] },
    },
    {
      type: 'Feature',
      properties: {
        id: 'vermilion-lakes',
        name: 'Vermilion Lakes',
        category: 'water',
        label: 'Vermilion Lakes',
        priority: 2,
      },
      geometry: { type: 'Point', coordinates: [-115.605, 51.1815] },
    },
    {
      type: 'Feature',
      properties: {
        id: 'bow-river',
        name: 'Bow River',
        category: 'water',
        label: 'Bow River',
        priority: 2,
      },
      geometry: { type: 'Point', coordinates: [-115.475, 51.164] },
    },
  ],
};
