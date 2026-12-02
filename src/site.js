// Live-data settings of this resort. Station-specific: never copy values to the sister app.

/**
 * Resort bulletins (open-piste slugs) and the map zones each one covers.
 * open-piste does not cover Baqueira Beret, so there are no live piste or lift states here.
 */
export const LIVE_RESORTS = [];

/** Points with a weather forecast. The first one feeds the summary pill. */
export const WEATHER_SITES = [
  { id: 'baqueira-1500', name: 'Baqueira 1500', lon: 0.9316, lat: 42.6993, ele: 1500 },
  { id: 'cap-de-vaqueira', name: 'Cap de Vaquèira', lon: 0.9757, lat: 42.6923, ele: 2470 },
  { id: 'beret', name: 'Beret 1850', lon: 0.967, lat: 42.7275, ele: 1850 },
  { id: 'baciver', name: 'Baciver (Saumet)', lon: 0.9783, lat: 42.7097, ele: 2380 },
  { id: 'bonaigua', name: 'Bonaigua', lon: 0.9804, lat: 42.6636, ele: 2072 },
];

/**
 * The group's usual meeting place, highlighted on the map and in "Amigos".
 * OpenStreetMap spells it "Möet", so it is found by part of the name and shown as `name`.
 */
export const MEETING_POINT = { kind: 'food', match: 'winter lounge', name: 'Moët Winter Lounge' };
