// One set of conditions per circuit: sky, light, weather, season and grade. No two share a sky.
// sky/turn/elevation place the sun; fog null = take the colour from the sky's own horizon.
// lamps 0..1 drives street lights, windows and signs; rain/snow are falling amounts, wet/cover lie on the ground.
const D = { turn: 0, exposure: 1, sun: 1, sunTint: [1, .93, .82], elevation: .5, ground: [.14, .14, .1], fog: null, fogGain: 1, density: .00045, height: 110, layer: 0, layerHeight: 9, glow: [1, .87, .68], env: 1.15, background: 1, lamps: 0, wet: 0, rain: 0, snow: 0, cover: 0, wind: 1, season: 'summer', saturation: 1.02, contrast: 1.13, warmth: 0, flat: 0 }
const C = (sky, o) => ({ ...D, sky, ...o })
export const CONDITIONS = [
  C('sunflowers', { label: 'Summer noon', turn: 2.4, elevation: .85, sun: 1.5, density: .0003 }),
  C('kloppenheim_07', { label: 'Neon rain, 11 pm', turn: 1, exposure: 1.2, background: .05, env: .07, sun: .015, sunTint: [.6, .7, 1], ground: [.05, .05, .07], fog: [.028, .034, .06], density: .0026, height: 60, glow: [.05, .05, .09], lamps: 1, wet: 1, rain: 1, wind: 1.6, saturation: 1.2, contrast: 1.1 }),
  C('qwantani_late_afternoon', { dusty: 1, label: 'Late amber heat', turn: 1.2, elevation: .3, sunTint: [1, .8, .56], ground: [.3, .15, .08], fog: [.82, .56, .38], density: .0006, height: 140, glow: [1, .68, .36], warmth: .03 }),
  C('rustig_koppie', { label: 'Above the clouds, 7 am', turn: 2.9, elevation: .42, exposure: 1.3, sun: 1.25, sunTint: [1, .88, .72], fog: [.74, .82, .95], density: .00035, height: 220, layer: .02, layerHeight: 20, warmth: .01 }),
  C('kloofendal_48d_partly_cloudy', { label: 'Spring sea breeze', turn: .4, elevation: .62, sun: 1.55, season: 'spring', wind: 1.8, density: .0003 }),
  C('qwantani_dusk_2', { label: 'Blue hour', turn: 1.8, exposure: .74, elevation: .2, sun: .1, sunTint: [.7, .75, 1], density: .0009, glow: [.9, .5, .45], lamps: .75, saturation: .94 }),
  C('kloppenheim_03', { label: 'Broken cloud after rain', turn: 3.6, elevation: .55, sun: 1.1, wet: .55, density: .0005, season: 'spring' }),
  C('belfast_sunset', { label: 'Violet sunset', turn: 1, elevation: .1, sun: 1.2, sunTint: [1, .52, .3], ground: [.12, .09, .09], density: .0004, exposure: .92, glow: [1, .42, .22], lamps: .35, saturation: .98, warmth: .03 }),
  C('industrial_sunset_02', { label: 'Smog and sodium light', turn: 2.2, exposure: 1.2, elevation: .12, sun: .9, sunTint: [1, .56, .3], ground: [.12, .1, .08], fog: [.62, .4, .25], density: .0026, height: 70, glow: [1, .5, .2], lamps: .6, saturation: .98, warmth: .04, contrast: 1.12, season: 'autumn' }),
  C('evening_road_01', { label: 'Golden hour in the old town', turn: 1.4, elevation: .24, sun: 1.3, sunTint: [1, .74, .46], ground: [.24, .18, .11], fog: [.95, .74, .5], density: .0009, glow: [1, .68, .34], lamps: .2, warmth: .035 }),
  C('aristea_wreck', { label: 'Glass and sun after a shower', turn: .7, elevation: .7, sun: 1.7, wet: .45, density: .0004, env: 1.1, exposure: 1.1 }),
  C('qwantani_moonrise', { label: 'Winter night, falling snow', turn: 2, exposure: 1.3, background: .12, env: .12, elevation: .4, sun: .06, sunTint: [.6, .72, 1], ground: [.12, .14, .2], fog: [.05, .07, .13], density: .0022, height: 60, glow: [.1, .13, .22], lamps: 1, snow: .7, cover: 1, season: 'winter', wet: .3 }),
  C('table_mountain_1', { dusty: 1, label: 'High clear morning', turn: 2.6, elevation: .5, sun: 1.3, ground: [.32, .16, .09], density: .0003, saturation: 1.12 }),
  C('overcast_soil', { label: 'Desert storm', turn: .5, exposure: .85, elevation: .7, sun: .12, sunTint: [.8, .88, 1], ground: [.12, .08, .06], fogGain: .75, density: .0022, height: 90, wet: 1, rain: 1, wind: 2.6, saturation: .92, contrast: 1.14, lamps: .3 }),
  C('wasteland_clouds', { dusty: 1, label: 'Dust haze', turn: 2, elevation: .2, sun: 1, sunTint: [1, .66, .36], ground: [.3, .18, .1], fog: [.86, .56, .3], density: .0042, height: 60, glow: [1, .6, .22], wind: 2.4, warmth: .05, contrast: 1.1 }),
  C('kloppenheim_02', { label: 'Moonlit desert', turn: 1.6, exposure: 1.4, background: .2, env: .3, elevation: .55, sun: .42, sunTint: [.62, .75, 1], ground: [.1, .09, .1], fog: [.05, .075, .14], density: .0005, glow: [.25, .32, .5], lamps: .8 }),
  C('autumn_field', { label: 'Fresh snow, blue sky', turn: 2.1, elevation: .42, sun: 1.05, sunTint: [1, .92, .8], ground: [.5, .54, .62], fog: [.68, .8, .98], cover: 1, season: 'winter', exposure: .82, density: .0003 }),
  C('kloofendal_misty_morning', { label: 'Autumn mist', turn: 1, elevation: .4, sun: .35, sunTint: [1, .86, .68], fogGain: .8, density: .0021, height: 60, layer: .013, layerHeight: 14, season: 'autumn', wet: .35, saturation: 1.25, exposure: .95 }),
  C('snow_field_2', { label: 'Blizzard at the pass', fogGain: .8, turn: 0, elevation: .7, sun: .12, sunTint: [.86, .92, 1], ground: [.5, .53, .58], density: .0068, height: 160, snow: 1, cover: 1, season: 'winter', wind: 2.6, exposure: .9, saturation: .95, lamps: .4 }),
  C('scythian_tombs', { label: 'The last light', turn: .6, exposure: 1.1, elevation: .09, sun: 1.6, sunTint: [1, .46, .2], ground: [.16, .1, .07], fog: [.78, .52, .4], density: .0005, height: 160, layer: .008, layerHeight: 18, glow: [1, .45, .15], lamps: .25, season: 'autumn', saturation: 1.02, warmth: .015 })
]
