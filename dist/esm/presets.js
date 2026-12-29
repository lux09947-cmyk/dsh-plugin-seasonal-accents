/**
 * seasonal-accents — built-in season presets.
 *
 * Palette notes:
 * - Light palettes use medium/saturated tones so particles stay visible on white or
 *   off-white composers (plain white snow would disappear on a light background).
 * - Dark palettes use softer, lower-alpha luminous tones so they never glare on dark
 *   surfaces.
 * All physics values are expressed in CSS pixels per second.
 */

                                                                                     

export const BUILTIN_SEASON_IDS = ['spring', 'summer', 'autumn', 'winter']         ;

                                                                  

export const PARTICLE_SHAPES                           = ['petal', 'firefly', 'leaf', 'snow'];

/** Built-in preset used as the inheritance base for each particle shape. */
export const SHAPE_BASE                                         = {
  petal: 'spring',
  firefly: 'summer',
  leaf: 'autumn',
  snow: 'winter',
};

function range(startMonth        , startDay        , endMonth        , endDay        )            {
  return { startMonth, startDay, endMonth, endDay };
}

function palette(
  particles          ,
  edgeFill        ,
  edgeGlow        ,
  alphaRange                  ,
)                {
  return { particles, edgeFill, edgeGlow, alphaRange };
}

export const BUILTIN_PRESETS                                        = {
  spring: {
    id: 'spring',
    label: '春樱',
    shape: 'petal',
    dateRanges: [range(3, 1, 5, 15)],
    defaultCount: 34,
    speedY: [16, 38],
    driftX: [-26, 8],
    size: [4.2, 8.4],
    burstGravity: 150,
    palettes: {
      light: palette(
        ['#e05c8a', '#eb7fa3', '#d64c7c', '#f095b2', '#cc4274'],
        '#e2688f',
        'rgba(226, 104, 143, 0.30)',
        [0.68, 0.94],
      ),
      dark: palette(
        ['#ffb3cf', '#ff9cc0', '#ffc6dd', '#f78bb0', '#ffd9e8'],
        '#f2a2c0',
        'rgba(242, 162, 192, 0.26)',
        [0.5, 0.86],
      ),
    },
  },

  summer: {
    id: 'summer',
    label: '夏萤',
    shape: 'firefly',
    dateRanges: [range(6, 1, 8, 31)],
    defaultCount: 24,
    speedY: [-12, 12],
    driftX: [-16, 16],
    size: [1.8, 3.4],
    burstGravity: 55,
    palettes: {
      light: palette(
        ['#d18408', '#de991b', '#c47806', '#e8ac32', '#b56c05'],
        '#dda22a',
        'rgba(221, 162, 42, 0.30)',
        [0.68, 0.96],
      ),
      dark: palette(
        ['#ffe680', '#f6e36a', '#d7f28a', '#ffef9e', '#c9e96f'],
        '#e9df7d',
        'rgba(233, 223, 125, 0.24)',
        [0.55, 0.95],
      ),
    },
  },

  autumn: {
    id: 'autumn',
    label: '秋叶',
    shape: 'leaf',
    dateRanges: [range(9, 15, 11, 30)],
    defaultCount: 28,
    speedY: [22, 44],
    driftX: [-38, 18],
    size: [5.2, 9.6],
    burstGravity: 175,
    palettes: {
      light: palette(
        ['#c25720', '#d36a28', '#b04718', '#dc8438', '#9d3f14'],
        '#c96b2f',
        'rgba(201, 107, 47, 0.28)',
        [0.72, 0.96],
      ),
      dark: palette(
        ['#f0a05a', '#e88640', '#f5b76e', '#d97a3f', '#f2c689'],
        '#e69555',
        'rgba(230, 149, 85, 0.24)',
        [0.54, 0.88],
      ),
    },
  },

  winter: {
    id: 'winter',
    label: '冬雪',
    shape: 'snow',
    // Cross-year window: Dec 1 -> Jan 1 inclusive. Jan 2 does not match.
    dateRanges: [range(12, 1, 1, 1)],
    defaultCount: 38,
    speedY: [14, 36],
    driftX: [-18, 18],
    size: [1.4, 3.4],
    burstGravity: 110,
    palettes: {
      light: palette(
        ['#6f93c2', '#5e84b5', '#82a5d0', '#5377a6', '#98b7dd'],
        '#6f93c2',
        'rgba(111, 147, 194, 0.34)',
        [0.66, 0.95],
      ),
      dark: palette(
        ['#ffffff', '#f8fbff', '#ffffff', '#f2f7ff', '#fefeff'],
        '#f8fbff',
        'rgba(255, 255, 255, 0.28)',
        [0.62, 0.96],
      ),
    },
  },
};


//# sourceURL=C:\Users\LENOVO\.gemini\antigravity\scratch\seasonal-accents\src\presets.ts