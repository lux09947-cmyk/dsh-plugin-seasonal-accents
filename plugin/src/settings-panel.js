/**
 * React settings panel for Seasonal Accents (settings.section slot).
 *
 * Authored without JSX/build tooling: components are plain React.createElement
 * calls so the plugin bundle stays dependency-free and easy to audit. All
 * style hooks are prefixed .sa-; colors come from DSH design tokens with sane
 * fallbacks for the local harness fixture.
 */
export function createSettingsComponents(env) {
  const React = env && env.React;
  const i18n = env && env.i18n;
  const runtime = env && env.runtime;
  const h = React.createElement;
  const SEASONS = ['spring', 'summer', 'autumn', 'winter'];
  const MODES = ['auto', 'manual', 'off'];
  const THEMES = ['auto', 'light', 'dark'];

  function glyphProps(size) {
    return {
      width: size,
      height: size,
      viewBox: '0 0 24 24',
      'aria-hidden': 'true',
      focusable: 'false',
    };
  }

  /** Four-petal osmanthus mark used by the nav icon and the hero badge. */
  function SeasonalFlowerGlyph(props) {
    const size = (props && props.size) || 20;
    return h('svg', glyphProps(size),
      h('circle', { cx: 12, cy: 6.6, r: 3.3, fill: 'currentColor', opacity: 0.92 }),
      h('circle', { cx: 17.4, cy: 12, r: 3.3, fill: 'currentColor', opacity: 0.78 }),
      h('circle', { cx: 12, cy: 17.4, r: 3.3, fill: 'currentColor', opacity: 0.92 }),
      h('circle', { cx: 6.6, cy: 12, r: 3.3, fill: 'currentColor', opacity: 0.78 }),
      h('circle', { cx: 12, cy: 12, r: 1.9, fill: '#fff', opacity: 0.88 }),
    );
  }

  /** Same four seasonal glyphs used by demo/index.html. */
  function SeasonGlyph(props) {
    const id = props.id;
    const size = props.size || 22;
    const base = glyphProps(size);
    if (id === 'spring') {
      return h('svg', Object.assign({}, base, { fill: 'currentColor' }),
        h('path', {
          d: 'M12 2.6c2.4 0 4 2 4 4.2 0 1.2-.5 2.2-1.3 2.9 1.1-.7 2.4-.9 3.7-.5 2.1.6 3.2 2.8 2.6 4.7-.6 2-2.7 3.1-4.7 2.5-1-.3-1.9-.9-2.5-1.8.4 1.2.3 2.5-.4 3.6-1.1 1.7-3.4 2.1-5 1-1.6-1.1-2-3.3-.9-4.9.6-.9 1.6-1.5 2.6-1.6-1.2-.3-2.3-1.1-2.9-2.2C6.2 10 7 7.7 8.9 7c1.2-.4 2.4-.3 3.4.3-.5-.8-.8-1.7-.8-2.7 0-1.2.5-2 .5-2z',
          opacity: 0.92,
        }),
        h('circle', { cx: 12, cy: 12.2, r: 1.7, fill: '#fff', opacity: 0.82 }),
      );
    }
    if (id === 'summer') {
      return h('svg', Object.assign({}, base, { fill: 'none', stroke: 'currentColor', strokeLinecap: 'round' }),
        h('circle', { cx: 12, cy: 12, r: 3.2, fill: 'currentColor', stroke: 'none' }),
        h('circle', { cx: 5.2, cy: 7.2, r: 1.5, fill: 'currentColor', stroke: 'none', opacity: 0.65 }),
        h('circle', { cx: 18.4, cy: 6.4, r: 1.1, fill: 'currentColor', stroke: 'none', opacity: 0.55 }),
        h('circle', { cx: 17.2, cy: 17.6, r: 1.8, fill: 'currentColor', stroke: 'none', opacity: 0.72 }),
        h('circle', { cx: 6.8, cy: 17.4, r: 1.1, fill: 'currentColor', stroke: 'none', opacity: 0.5 }),
        h('path', {
          d: 'M12 3v2.2M12 18.8V21M3.2 12H5.2M18.8 12h2M6 5.8l1.4 1.4M16.6 16.8 18 18.2',
          strokeWidth: 1.6,
        }),
      );
    }
    if (id === 'autumn') {
      return h('svg', Object.assign({}, base, { fill: 'none', stroke: 'currentColor', strokeLinejoin: 'round', strokeLinecap: 'round' }),
        h('path', {
          d: 'M19.4 3.6C12 4 6 7.6 5.2 13.7c-.4 2.3.7 4.6 2.9 5.5 2.3 1 4.7 0 5.9-2 1.6-2.7 1.8-6.2 5.4-13.6Z',
          fill: 'currentColor',
          fillOpacity: 0.22,
          strokeWidth: 1.8,
        }),
        h('path', {
          d: 'M4.2 20.4c2.6-4.2 5.4-7.7 9.4-11.3M9.4 15.2l-.4-3.2M12 12.2l3.4.2',
          strokeWidth: 1.7,
        }),
      );
    }
    return h('svg', Object.assign({}, base, { fill: 'none', stroke: 'currentColor', strokeLinecap: 'round' }),
      h('path', { d: 'M12 2.6v18.8M3.9 7.3l16.2 9.4M20.1 7.3 3.9 16.7', strokeWidth: 1.8 }),
      h('path', {
        d: 'm9.4 4.2 2.6 2.4 2.6-2.4M9.4 19.8l2.6-2.4 2.6 2.4M4.2 10.2l3.2.9-.9-3.2M19.8 13.8l-3.2-.9.9 3.2M4.2 13.8l3.2-.9-.9 3.2M19.8 10.2l-3.2.9.9-3.2',
        strokeWidth: 1.6,
      }),
    );
  }

  function SparkGlyph(props) {
    const size = (props && props.size) || 16;
    return h('svg', glyphProps(size),
      h('path', { d: 'M11 3.2c.4 3.9 2.6 6.1 6.5 6.5-3.9.4-6.1 2.6-6.5 6.5-.4-3.9-2.6-6.1-6.5-6.5 3.9-.4 6.1-2.6 6.5-6.5Z', fill: 'currentColor' }),
      h('path', { d: 'M18.2 14.3c.2 1.7 1.1 2.6 2.8 2.8-1.7.2-2.6 1.1-2.8 2.8-.2-1.7-1.1-2.6-2.8-2.8 1.7-.2 2.6-1.1 2.8-2.8Z', fill: 'currentColor', opacity: 0.75 }),
    );
  }

  function ResetGlyph(props) {
    const size = (props && props.size) || 16;
    return h('svg', glyphProps(size),
      h('path', {
        d: 'M4.8 12a7.2 7.2 0 1 0 2.2-5.2L4.8 8.7M4.8 4.8v3.9h3.9',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.8,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
      }),
    );
  }

  function SettingsSection() {
    const [, forceRender] = React.useState(0);
    React.useEffect(() => {
      const rerender = () => forceRender((value) => value + 1);
      const offRuntime = runtime.subscribe(rerender);
      const offI18n = i18n.subscribe(rerender);
      // Settings are a reliable late mount point: the host locale is ready by
      // now, so pick it up and re-render through the subscription if it changed.
      i18n.refresh();
      return () => {
        offRuntime();
        offI18n();
      };
    }, []);

    const t = i18n.t;
    const lang = i18n.getLang();
    const view = runtime.getView();
    const config = view.config;
    const active = view.active;
    const layout = view.layout;
    const isOff = config.mode === 'off';
    const activeId = active && SEASONS.indexOf(active.id) >= 0 ? active.id : null;
    const isGap = config.mode === 'auto' && !activeId && layout !== 'none';
    const previewEnabled = !isOff && Boolean(active) && layout !== 'none';

    let statusText = t('status.waiting');
    let statusTone = 'waiting';
    if (isOff) {
      statusText = t('status.off');
      statusTone = 'off';
    } else if (activeId) {
      statusText = t('status.live', { season: t(`season.${activeId}.name`) });
      statusTone = 'live';
    } else if (isGap) {
      statusText = t('status.gap');
      statusTone = 'gap';
    }

    const previewTitle = previewEnabled
      ? t('actions.previewHint')
      : (isOff ? t('actions.previewDisabledOff') : t('actions.previewDisabledGap'));

    const heroArt = h('div', { className: 'sa-hero-art', 'aria-hidden': 'true' },
      h('span', { className: 'sa-art-glow sa-art-glow--a' }),
      h('span', { className: 'sa-art-glow sa-art-glow--b' }),
      h('span', { className: 'sa-art-ring sa-art-ring--outer' }),
      h('span', { className: 'sa-art-ring sa-art-ring--inner' }),
      h('span', { className: 'sa-art-core' }, h(SeasonalFlowerGlyph, { size: 36 })),
      SEASONS.map((id, index) => h('span', {
        key: id,
        className: `sa-art-chip sa-art-chip--${id} sa-art-chip--pos-${index + 1}`,
        'data-season': id,
      }, h(SeasonGlyph, { id, size: 16 }))),
    );

    const layoutText = `${t('layout.label')} · ${t(`layout.${layout}`)}`;
    const noticeText = layout === 'viewport'
      ? t('notice.viewport')
      : (layout === 'none' ? t('notice.none') : null);

    const modeButtons = h('div', {
      className: 'sa-segmented',
      role: 'group',
      'aria-label': t('mode.title'),
    }, MODES.map((mode) => h('button', {
      key: mode,
      type: 'button',
      className: `sa-seg-btn${config.mode === mode ? ' sa-seg-btn--active' : ''}`,
      'aria-pressed': config.mode === mode,
      'data-mode': mode,
      onClick: () => runtime.updateConfig({ mode }),
    }, t(`mode.${mode}.label`))));

    const seasonCards = h('div', {
      className: 'sa-seasons',
      role: 'group',
      'aria-label': t('seasons.title'),
    }, SEASONS.map((id) => {
      const isActiveAuto = config.mode === 'auto' && activeId === id;
      const isActiveManual = config.mode === 'manual' && config.season === id;
      const pressed = isActiveAuto || isActiveManual;
      return h('button', {
        key: id,
        type: 'button',
        className: `sa-season${pressed ? ' sa-season--active' : ''}${config.mode === 'off' && config.season === id ? ' sa-season--remembered' : ''}`,
        'data-season': id,
        'aria-pressed': pressed,
        onClick: () => runtime.updateConfig({ mode: 'manual', season: id }),
      },
      h('span', { className: 'sa-season-icon', 'aria-hidden': 'true' }, h(SeasonGlyph, { id, size: 22 })),
      h('span', { className: 'sa-season-copy' },
        h('span', { className: 'sa-season-name-row' },
          h('span', { className: 'sa-season-name' }, t(`season.${id}.name`)),
          isActiveAuto ? h('span', { className: 'sa-season-badge' }, t('seasons.autoBadge')) : null,
        ),
        h('span', { className: 'sa-season-meta' }, t(`season.${id}.meta`)),
      ));
    }));

    const themeButtons = h('div', {
      className: 'sa-segmented sa-segmented--soft',
      role: 'group',
      'aria-label': t('theme.title'),
    }, THEMES.map((theme) => h('button', {
      key: theme,
      type: 'button',
      className: `sa-seg-btn${config.theme === theme ? ' sa-seg-btn--active' : ''}`,
      'aria-pressed': config.theme === theme,
      'data-theme-choice': theme,
      onClick: () => runtime.updateConfig({ theme }),
    }, t(`theme.${theme}`))));

    const densityPercent = Math.round(((config.density - 0.25) / 1.25) * 100);
    const densityText = `${config.density.toFixed(2)}×`;

    const toggles = [
      { key: 'composerEdge', label: 'edge.title', desc: 'edge.desc' },
      { key: 'typingBurst', label: 'burst.title', desc: 'burst.desc' },
      { key: 'showHideButton', label: 'hide.title', desc: 'hide.desc' },
    ];

    const switchRows = toggles.map((item) => h('label', {
      key: item.key,
      className: 'sa-toggle-row',
    },
    h('span', { className: 'sa-toggle-copy' },
      h('span', { className: 'sa-toggle-title' }, t(item.label)),
      h('span', { className: 'sa-toggle-desc' }, t(item.desc)),
    ),
    h('span', { className: 'sa-switch' },
      h('input', {
        type: 'checkbox',
        role: 'switch',
        className: 'sa-switch-input',
        'data-setting': item.key,
        checked: Boolean(config[item.key]),
        'aria-label': t(item.label),
        onChange: (event) => runtime.updateConfig({ [item.key]: Boolean(event.target.checked) }),
      }),
      h('span', { className: 'sa-switch-track', 'aria-hidden': 'true' },
        h('span', { className: 'sa-switch-thumb' }),
      ),
    )));

    return h('section', {
      className: 'sa-settings',
      lang,
      'aria-label': t('section.aria'),
      'data-layout': layout,
    },
    /* Hero */
    h('header', { className: 'sa-hero' },
      h('div', { className: 'sa-hero-copy' },
        h('div', { className: 'sa-hero-eyebrow' },
          h('span', { className: 'sa-brand-mark', 'aria-hidden': 'true' }, h(SeasonalFlowerGlyph, { size: 18 })),
          h('span', null, t('hero.eyebrow')),
        ),
        h('h2', { className: 'sa-hero-title' }, t('hero.title')),
        h('p', { className: 'sa-hero-desc' }, t('hero.desc')),
        h('div', { className: 'sa-hero-badges' },
          h('span', { className: `sa-status sa-status--${statusTone}`, 'data-status': statusTone },
            h('span', { className: 'sa-status-dot', 'aria-hidden': 'true' }),
            h('span', { className: 'sa-status-text' }, statusText),
          ),
          h('span', { className: `sa-pill sa-pill--layout${layout === 'composer' ? '' : ' sa-pill--muted'}` }, layoutText),
          h('span', { className: 'sa-pill' }, t('hero.version')),
        ),
      ),
      heroArt,
    ),

    noticeText ? h('div', {
      className: `sa-notice${layout === 'none' ? ' sa-notice--waiting' : ''}`,
      role: 'status',
      'data-notice': layout,
    },
    h('span', { className: 'sa-notice-icon', 'aria-hidden': 'true' }, h(SparkGlyph, { size: 16 })),
    h('span', null, noticeText),
    ) : null,

    /* Display mode + seasons */
    h('div', { className: 'sa-card' },
      h('div', { className: 'sa-card-head' },
        h('h3', { className: 'sa-card-title' }, t('mode.title')),
        h('span', { className: 'sa-card-hint' }, t('mode.hint')),
      ),
      modeButtons,
      h('p', { className: 'sa-mode-desc', 'data-mode-desc': config.mode }, t(`mode.${config.mode}.desc`)),
      h('div', { className: 'sa-divider' }),
      h('div', { className: 'sa-field-head' },
        h('span', { className: 'sa-field-title' }, t('seasons.title')),
        h('span', { className: 'sa-field-note' }, t('seasons.hint')),
      ),
      seasonCards,
      isGap ? h('p', { className: 'sa-gap-note' }, t('seasons.gap')) : null,
    ),

    /* Appearance + density */
    h('div', { className: 'sa-card' },
      h('div', { className: 'sa-card-head' },
        h('h3', { className: 'sa-card-title' }, t('appearance.title')),
        h('span', { className: 'sa-card-hint' }, t('appearance.hint')),
      ),
      h('div', { className: 'sa-subfield' },
        h('div', { className: 'sa-field-head' },
          h('span', { className: 'sa-field-title' }, t('theme.title')),
          h('span', { className: 'sa-field-note' }, t('theme.hint')),
        ),
        themeButtons,
      ),
      h('div', { className: 'sa-divider' }),
      h('div', { className: 'sa-subfield' },
        h('div', { className: 'sa-density-head' },
          h('label', { className: 'sa-field-title', htmlFor: 'sa-density-input' }, t('density.label')),
          h('span', { className: 'sa-density-value' }, densityText),
        ),
        h('input', {
          id: 'sa-density-input',
          className: 'sa-range',
          type: 'range',
          min: 0.25,
          max: 1.5,
          step: 0.05,
          value: config.density,
          'aria-label': t('density.aria', { value: config.density.toFixed(2) }),
          style: { '--sa-range-pct': `${densityPercent}%` },
          onChange: (event) => runtime.updateConfig({ density: Number(event.target.value) }),
        }),
        h('div', { className: 'sa-range-ticks', 'aria-hidden': 'true' },
          h('span', null, t('density.low')),
          h('span', null, t('density.mid')),
          h('span', null, t('density.high')),
        ),
      ),
    ),

    /* Interactions + actions */
    h('div', { className: 'sa-card' },
      h('div', { className: 'sa-card-head' },
        h('h3', { className: 'sa-card-title' }, t('interactions.title')),
        h('span', { className: 'sa-card-hint' }, t('interactions.hint')),
      ),
      h('div', { className: 'sa-toggles' }, switchRows),
      h('div', { className: 'sa-divider' }),
      h('div', { className: 'sa-actions' },
        h('p', { className: 'sa-saved' },
          h('span', { className: 'sa-saved-dot', 'aria-hidden': 'true' }),
          h('span', null, t('actions.saved')),
        ),
        h('div', { className: 'sa-actions-buttons' },
          h('button', {
            type: 'button',
            className: 'sa-btn sa-btn--ghost',
            'data-action': 'reset',
            onClick: () => runtime.reset(),
          }, h(ResetGlyph, { size: 15 }), h('span', null, t('actions.reset'))),
          h('button', {
            type: 'button',
            className: 'sa-btn sa-btn--primary',
            'data-action': 'preview',
            disabled: !previewEnabled,
            title: previewTitle,
            onClick: () => runtime.preview(),
          }, h(SparkGlyph, { size: 15 }), h('span', null, t('actions.preview'))),
        ),
      ),
    ));
  }

  function SectionIcon(props) {
    const size = (props && props.size) || 18;
    return h(SeasonalFlowerGlyph, { size });
  }

  return { SettingsSection, SectionIcon, SeasonalFlowerGlyph, SeasonGlyph };
}
