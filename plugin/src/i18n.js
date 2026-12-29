/**
 * Tiny dependency-free i18n layer for the Seasonal Accents settings panel.
 *
 * Language resolution mirrors the host's locale service first, then the
 * document language, then the browser language. Every string used by the
 * plugin lives in MESSAGES so the English and Chinese surfaces stay in sync.
 */
export const MESSAGES = {
  zh: {
    'nav.label': '季节性点缀',
    'section.aria': '季节性点缀设置',
    'hero.eyebrow': 'SEASONAL ACCENTS',
    'hero.title': '季节性点缀',
    'hero.desc': '让每一次敲击，落成一场季节。为 DeepSeek Harness 输入框添一层随四时流转的粒子与细笔边饰。',
    'hero.version': 'v0.1.0 · 零运行时依赖',
    'status.live': '运行中 · {season}',
    'status.gap': '间歇期 · 静候下一季',
    'status.off': '已关闭',
    'status.waiting': '等待挂载',
    'layout.label': '当前承载',
    'layout.composer': '输入框局部',
    'layout.viewport': '全屏视口 · 已降级',
    'layout.none': '等待挂载',
    'notice.viewport': '当前没有找到稳定的 Composer 容器，已自动切换为全屏视口模式：粒子不会拦截任何点击与输入。',
    'notice.none': '点缀暂时未能挂载，配置仍可调整，将在环境恢复后自动生效。',
    'mode.title': '显示模式',
    'mode.hint': '点选季节会自动切到手动指定',
    'mode.auto.label': '自动（按日期）',
    'mode.auto.desc': '按今天的日期自动挑选当季点缀；点击任意季节卡片会立即切到手动指定。',
    'mode.manual.label': '手动指定',
    'mode.manual.desc': '锁定为你选定的季节，不受今天日期影响。',
    'mode.off.label': '关闭',
    'mode.off.desc': '不显示粒子与装饰；配置会保留，重新开启即刻恢复。',
    'seasons.title': '季节预设',
    'seasons.hint': '四季各有自己的粒度、轨迹与边饰',
    'seasons.autoBadge': '当季',
    'seasons.gap': '今天正处于季节间歇，可点击任一季节手动启用。',
    'season.spring.name': '春樱',
    'season.spring.meta': '3/1 – 5/15 · 缓落斜飘',
    'season.summer.name': '夏萤',
    'season.summer.meta': '6/1 – 8/31 · 呼吸漂浮',
    'season.autumn.name': '秋叶',
    'season.autumn.meta': '9/15 – 11/30 · 摇摆翻飞',
    'season.winter.name': '冬雪',
    'season.winter.meta': '12/1 – 1/1 · 跨年窗口',
    'appearance.title': '外观与密度',
    'appearance.hint': '浅色与深色设置页中保持同样的清晰度',
    'theme.title': '配色主题',
    'theme.hint': '自动时跟随 DeepSeek Harness 的明暗主题',
    'theme.auto': '跟随系统',
    'theme.light': '浅色',
    'theme.dark': '深色',
    'density.label': '粒子密度',
    'density.aria': '粒子密度，{value} 倍',
    'density.low': '0.25× 轻量',
    'density.mid': '1.0× 默认',
    'density.high': '1.5× 丰沛',
    'interactions.title': '互动开关',
    'interactions.hint': '改动会立即作用到当前的输入框',
    'edge.title': '输入框顶部装饰',
    'edge.desc': 'SVG 手绘雪堆、樱藤、涟漪或枫叶边饰',
    'burst.title': '打字抖落互动',
    'burst.desc': '输入或按键时触发重力小爆发，≥120 ms 节流',
    'hide.title': '悬停快捷隐藏按钮',
    'hide.desc': '悬停输入框时，在右上角出现「隐藏点缀」',
    'actions.saved': '已自动保存到 localStorage · dsh.seasonalAccents',
    'actions.reset': '恢复默认',
    'actions.preview': '立即抖落预览',
    'actions.previewHint': '触发一次重力小爆发（最多 60 粒，120 ms 节流）',
    'actions.previewDisabledOff': '点缀已关闭，开启后即可预览。',
    'actions.previewDisabledGap': '当前处于季节间歇，手动指定一个季节即可预览。',
  },
  en: {
    'nav.label': 'Seasonal Accents',
    'section.aria': 'Seasonal Accents settings',
    'hero.eyebrow': 'SEASONAL ACCENTS',
    'hero.title': 'Seasonal Accents',
    'hero.desc': 'Let every keystroke fall into a season. A thin layer of drifting particles and hand-drawn edge ornaments for the DeepSeek Harness Composer.',
    'hero.version': 'v0.1.0 · zero runtime dependencies',
    'status.live': 'Live · {season}',
    'status.gap': 'Between seasons · waiting for the next one',
    'status.off': 'Paused',
    'status.waiting': 'Waiting to mount',
    'layout.label': 'Mount layout',
    'layout.composer': 'Composer local',
    'layout.viewport': 'Full viewport · fallback',
    'layout.none': 'Waiting to mount',
    'notice.viewport': 'No stable Composer container was found, so accents fell back to a full-viewport layer. Particles never intercept clicks or typing.',
    'notice.none': 'Accents could not mount just now. Your settings are kept and will apply as soon as the environment recovers.',
    'mode.title': 'Display mode',
    'mode.hint': 'Picking a season switches to Manual',
    'mode.auto.label': 'Auto (by date)',
    'mode.auto.desc': "Follow today's date. Picking any season card switches to Manual instantly.",
    'mode.manual.label': 'Manual',
    'mode.manual.desc': 'Keep the selected season regardless of the date.',
    'mode.off.label': 'Off',
    'mode.off.desc': 'Hide particles and ornaments. Settings are kept; turn it back on to restore them.',
    'seasons.title': 'Season presets',
    'seasons.hint': 'Each season has its own grain, motion and edge ornament',
    'seasons.autoBadge': 'Now',
    'seasons.gap': "We're between seasons today. Pick any season to turn it on manually.",
    'season.spring.name': 'Spring Blossom',
    'season.spring.meta': 'Mar 1 – May 15 · drifting petals',
    'season.summer.name': 'Summer Fireflies',
    'season.summer.meta': 'Jun 1 – Aug 31 · breathing glow',
    'season.autumn.name': 'Autumn Leaves',
    'season.autumn.meta': 'Sep 15 – Nov 30 · tumbling leaves',
    'season.winter.name': 'Winter Snow',
    'season.winter.meta': 'Dec 1 – Jan 1 · cross-year snow',
    'appearance.title': 'Palette & density',
    'appearance.hint': 'Readable in both light and dark settings pages',
    'theme.title': 'Palette theme',
    'theme.hint': 'Auto follows DeepSeek Harness light and dark themes',
    'theme.auto': 'Follow system',
    'theme.light': 'Light',
    'theme.dark': 'Dark',
    'density.label': 'Particle density',
    'density.aria': 'Particle density, {value} times',
    'density.low': '0.25× Light',
    'density.mid': '1.0× Default',
    'density.high': '1.5× Lush',
    'interactions.title': 'Interactions',
    'interactions.hint': 'Changes apply to the mounted Composer immediately',
    'edge.title': 'Input edge ornament',
    'edge.desc': 'Hand-drawn SVG snowdrift, cherry vine, ripples or maple leaves along the top edge',
    'burst.title': 'Typing burst',
    'burst.desc': 'A small gravity burst on input or key press, throttled to ≥120 ms',
    'hide.title': 'Hover quick-hide button',
    'hide.desc': 'Show a “Hide accents” button at the top-right while hovering the Composer',
    'actions.saved': 'Saved automatically to localStorage · dsh.seasonalAccents',
    'actions.reset': 'Reset to defaults',
    'actions.preview': 'Trigger a burst',
    'actions.previewHint': 'Trigger a small gravity burst (up to 60 particles, 120 ms throttle)',
    'actions.previewDisabledOff': 'Accents are off. Turn them on to preview.',
    'actions.previewDisabledGap': "We're between seasons. Pick a season manually to preview.",
  },
};

function normalizeLanguage(value) {
  const raw = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (!raw) return '';
  return raw.indexOf('zh') === 0 ? 'zh' : 'en';
}

/**
 * @param {object} [ctx] Host Cordis context (optional locale service lookup).
 */
export function createI18n(ctx) {
  const listeners = new Set();
  let lang = detect(ctx);

  function detect(hostCtx) {
    try {
      const service = hostCtx && typeof hostCtx.get === 'function' ? hostCtx.get('locale') : null;
      const snapshot = service && typeof service.getLocale === 'function' ? service.getLocale() : null;
      const fromService = normalizeLanguage(snapshot && snapshot.active);
      if (fromService) return fromService;
    } catch {
      /* The locale service is optional and may not exist yet. */
    }
    try {
      const fromDocument = normalizeLanguage(document.documentElement.getAttribute('lang'));
      if (fromDocument) return fromDocument;
    } catch {
      /* ignore */
    }
    try {
      const fromNavigator = normalizeLanguage(navigator.language);
      if (fromNavigator) return fromNavigator;
    } catch {
      /* ignore */
    }
    return 'zh';
  }

  function t(key, vars) {
    const table = MESSAGES[lang] || MESSAGES.zh;
    let text = table[key];
    if (typeof text !== 'string') text = MESSAGES.zh[key];
    if (typeof text !== 'string') return key;
    if (!vars) return text;
    return text.replace(/\{(\w+)\}/g, (match, name) => (
      Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : match
    ));
  }

  function setLang(next) {
    const normalized = normalizeLanguage(next) || 'zh';
    if (normalized === lang) return false;
    lang = normalized;
    listeners.forEach((fn) => {
      try { fn(lang); } catch { /* listener isolation */ }
    });
    return true;
  }

  /** Re-read the host locale; emits to subscribers only when it changed. */
  function refresh(hostCtx) {
    const next = detect(hostCtx || ctx);
    if (next === lang) return false;
    lang = next;
    listeners.forEach((fn) => {
      try { fn(lang); } catch { /* listener isolation */ }
    });
    return true;
  }

  function subscribe(fn) {
    if (typeof fn !== 'function') return () => {};
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  return {
    t,
    getLang: () => lang,
    setLang,
    refresh,
    subscribe,
  };
}
