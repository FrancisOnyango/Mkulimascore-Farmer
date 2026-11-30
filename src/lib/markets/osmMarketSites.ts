// OSM-sourced physical market sites — high-precision mapped polygons/nodes
// Source: © OpenStreetMap contributors (ODbL-1.0)
// These 11 sites are hand-curated from OSM way/node geometries and represent
// well-known agricultural trading hubs in Kenya.
// osmUrl links directly to the OSM map object for each site.

export type OsmMarketSite = {
  sourceId: string;
  name: string;
  county: string;
  locality: string;
  lat: number;
  lon: number;
  osmUrl: string;
};

export const OSM_MARKET_SITES: OsmMarketSite[] = [
  {
    sourceId: 'OSM:way/125300906',
    name: 'Wakulima Market (Marikiti)',
    county: 'Nairobi',
    locality: 'Nairobi CBD',
    lat: -1.28763,
    lon: 36.83243,
    osmUrl: 'https://www.openstreetmap.org/way/125300906'
  },
  {
    sourceId: 'OSM:node/8985725667',
    name: 'Wakulima Market (Kangundo Road)',
    county: 'Nairobi',
    locality: 'Kangundo Road',
    lat: -1.27375,
    lon: 36.88773,
    osmUrl: 'https://www.openstreetmap.org/node/8985725667'
  },
  {
    sourceId: 'OSM:way/572091760',
    name: 'Muthurwa Market',
    county: 'Nairobi',
    locality: 'Landhies Road',
    lat: -1.28681,
    lon: 36.83287,
    osmUrl: 'https://www.openstreetmap.org/way/572091760'
  },
  {
    sourceId: 'OSM:way/419772930',
    name: 'Kongowea Market',
    county: 'Mombasa',
    locality: 'Mombasa',
    lat: -4.03988,
    lon: 39.68318,
    osmUrl: 'https://www.openstreetmap.org/way/419772930'
  },
  {
    sourceId: 'OSM:node/6140754298',
    name: 'Daraja Mbili Market',
    county: 'Kisii',
    locality: 'Kisii',
    lat: -0.66655,
    lon: 34.76424,
    osmUrl: 'https://www.openstreetmap.org/node/6140754298'
  },
  {
    sourceId: 'OSM:way/262027048',
    name: 'Kibuye Market',
    county: 'Kisumu',
    locality: 'Kisumu',
    lat: -0.09286,
    lon: 34.7685,
    osmUrl: 'https://www.openstreetmap.org/way/262027048'
  },
  {
    sourceId: 'OSM:way/881464915',
    name: 'Karatina Market',
    county: 'Nyeri',
    locality: 'Karatina',
    lat: -0.48426,
    lon: 37.12497,
    osmUrl: 'https://www.openstreetmap.org/way/881464915'
  },
  {
    sourceId: "OSM:node/6244083338",
    name: "King'ong'o Market",
    county: 'Nyeri',
    locality: "King'ong'o",
    lat: -0.41608,
    lon: 36.95639,
    osmUrl: 'https://www.openstreetmap.org/node/6244083338'
  },
  {
    sourceId: 'OSM:node/6241778032',
    name: 'Nyahururu Market',
    county: 'Laikipia',
    locality: 'Koinange Road',
    lat: 0.03407,
    lon: 36.36063,
    osmUrl: 'https://www.openstreetmap.org/node/6241778032'
  },
  {
    sourceId: 'OSM:way/1577546659',
    name: 'Nanyuki Open Air Market',
    county: 'Laikipia',
    locality: 'Old Market Road',
    lat: 0.01467,
    lon: 37.06956,
    osmUrl: 'https://www.openstreetmap.org/way/1577546659'
  },
  {
    sourceId: 'OSM:node/5181242400',
    name: 'Makima Market',
    county: 'Embu',
    locality: 'Makima',
    lat: -0.78715,
    lon: 37.58535,
    osmUrl: 'https://www.openstreetmap.org/node/5181242400'
  }
];

export const OSM_MARKET_ATTRIBUTION = '© OpenStreetMap contributors (ODbL-1.0). https://www.openstreetmap.org/copyright';
