/**
 * seasonal-accents — composer top-edge SVG decoration + hover "hide accents" button.
 *
 * The SVG is generated with deterministic pseudo-random ornament placement from the
 * active preset's edge palette. Every generated node uses the `sa-` class prefix and
 * the decoration layer is purely decorative (aria-hidden, pointer-events: none).
 */

                                                                          

const SVG_NS = 'http://www.w3.org/2000/svg';
const CAP_HEIGHT = 24; // viewBox height; CSS renders it at 20px tall

                                     
                           
                     
                           
                     
 

                                        
                                 
                                       
         
                                
                         
                      
                            
                      
          
                  
 

function setHidden(node         , hidden         )       {
  if (hidden) node.setAttribute('hidden', '');
  else node.removeAttribute('hidden');
}

function svgEl                                      (
  doc          ,
  tag   ,
  attrs                                  = {},
)                          {
  const el = doc.createElementNS(SVG_NS, tag)                           ;
  for (const key of Object.keys(attrs)) {
    const value = attrs[key];
    if (value !== undefined) el.setAttribute(key, String(value));
  }
  return el;
}

function createRng(seed        )               {
  let state = seed >>> 0;
  return ()         => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashString(text        )         {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

function clamp(value        , min        , max        )         {
  return Math.min(max, Math.max(min, value));
}

/* -------------------------------------------------------------------------- */
/* Shape generators                                                           */
/* -------------------------------------------------------------------------- */

function appendSpring(doc          , root               , width        , rng              )       {
  const waveY = (x        )         => 9.5 + Math.sin(x / 46 + 0.6) * 2.2;

  let vine = '';
  for (let x = 0; x <= width; x += 16) {
    vine += `${x === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${waveY(x).toFixed(2)} `;
  }
  root.appendChild(
    svgEl(doc, 'path', { d: vine.trim(), class: 'sa-cap-stroke', 'stroke-width': 1.1, opacity: 0.42 }),
  );

  // Cherry blossom clusters along the vine.
  const blossomCount = Math.max(4, Math.round(width / 92));
  for (let i = 0; i < blossomCount; i += 1) {
    const baseX = ((i + 0.5) / blossomCount) * width + (rng() - 0.5) * (width / blossomCount) * 0.45;
    const x = clamp(baseX, 14, width - 14);
    const y = waveY(x) + (rng() - 0.5) * 3.2;
    const r = 4 + rng() * 2.5;
    const group = svgEl(doc, 'g', {
      transform: `translate(${x.toFixed(2)} ${y.toFixed(2)})`,
      opacity: (0.76 + rng() * 0.22).toFixed(2),
    });
    const startAngle = rng() * 72;
    for (let p = 0; p < 5; p += 1) {
      const angle = startAngle + p * 72;
      group.appendChild(
        svgEl(doc, 'ellipse', {
          cx: 0,
          cy: (-r * 0.58).toFixed(2),
          rx: (r * 0.42).toFixed(2),
          ry: (r * 0.6).toFixed(2),
          transform: `rotate(${angle.toFixed(1)})`,
          class: 'sa-cap-fill',
        }),
      );
    }
    group.appendChild(
      svgEl(doc, 'circle', {
        cx: 0,
        cy: 0,
        r: (r * 0.27).toFixed(2),
        class: 'sa-cap-fill',
        opacity: 0.95,
      }),
    );
    root.appendChild(group);
  }

  // Loose drifting petals.
  const looseCount = Math.max(4, Math.round(width / 110));
  for (let i = 0; i < looseCount; i += 1) {
    const x = 8 + rng() * (width - 16);
    const y = 12 + rng() * 10;
    const rx = 1.6 + rng() * 1.5;
    const ry = rx * (1.35 + rng() * 0.5);
    root.appendChild(
      svgEl(doc, 'ellipse', {
        cx: x.toFixed(2),
        cy: y.toFixed(2),
        rx: rx.toFixed(2),
        ry: ry.toFixed(2),
        transform: `rotate(${(rng() * 180).toFixed(0)} ${x.toFixed(2)} ${y.toFixed(2)})`,
        class: 'sa-cap-fill',
        opacity: (0.3 + rng() * 0.38).toFixed(2),
      }),
    );
  }
}

function appendSummer(doc          , root               , width        , rng              )       {
  const waveY = (x        )         => 8.8 + Math.sin(x / 42 + 1.1) * 2.6;

  let thread = '';
  for (let x = 0; x <= width; x += 14) {
    thread += `${x === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${waveY(x).toFixed(2)} `;
  }
  root.appendChild(
    svgEl(doc, 'path', {
      d: thread.trim(),
      class: 'sa-cap-stroke',
      'stroke-width': 1.1,
      'stroke-dasharray': '0.5 5',
      opacity: 0.4,
    }),
  );

  const orbCount = Math.max(5, Math.round(width / 74));
  for (let i = 0; i < orbCount; i += 1) {
    const baseX = ((i + 0.5) / orbCount) * width + (rng() - 0.5) * (width / orbCount) * 0.4;
    const x = clamp(baseX, 12, width - 12);
    const y = waveY(x) + (rng() - 0.5) * 2.4;
    const halo = 6.2 + rng() * 3.6;
    root.appendChild(
      svgEl(doc, 'circle', { cx: x.toFixed(2), cy: y.toFixed(2), r: halo.toFixed(2), class: 'sa-cap-fill', opacity: 0.13 }),
    );
    root.appendChild(
      svgEl(doc, 'circle', {
        cx: x.toFixed(2),
        cy: y.toFixed(2),
        r: (halo * 0.48).toFixed(2),
        class: 'sa-cap-fill',
        opacity: 0.3,
      }),
    );
    root.appendChild(
      svgEl(doc, 'circle', {
        cx: x.toFixed(2),
        cy: y.toFixed(2),
        r: (1.15 + rng() * 0.85).toFixed(2),
        class: 'sa-cap-fill',
        opacity: 0.95,
      }),
    );
  }

  // Tiny four-point sparkles between the orbs.
  const sparkleCount = Math.max(3, Math.round(width / 170));
  for (let i = 0; i < sparkleCount; i += 1) {
    const x = 12 + rng() * (width - 24);
    const y = 4 + rng() * 14;
    const s = 2 + rng() * 2.2;
    const d = `M 0 ${-s} L ${(s * 0.26).toFixed(2)} 0 L 0 ${s} L ${(-s * 0.26).toFixed(2)} 0 Z`;
    root.appendChild(
      svgEl(doc, 'path', {
        d,
        class: 'sa-cap-fill',
        transform: `translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${rng() > 0.5 ? 45 : 0})`,
        opacity: (0.45 + rng() * 0.4).toFixed(2),
      }),
    );
  }
}

function appendAutumn(doc          , root               , width        , rng              )       {
  const waveY = (x        )         => 9 + Math.sin(x / 48 + 0.4) * 2.2;

  let vine = '';
  for (let x = 0; x <= width; x += 16) {
    vine += `${x === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${waveY(x).toFixed(2)} `;
  }
  root.appendChild(
    svgEl(doc, 'path', { d: vine.trim(), class: 'sa-cap-stroke', 'stroke-width': 1.2, opacity: 0.38 }),
  );

  const leafCount = Math.max(5, Math.round(width / 62));
  for (let i = 0; i < leafCount; i += 1) {
    const baseX = ((i + 0.5) / leafCount) * width + (rng() - 0.5) * (width / leafCount) * 0.5;
    const x = clamp(baseX, 12, width - 12);
    const y = waveY(x) + (rng() - 0.5) * 8;
    const s = 4.2 + rng() * 3;
    const rotation = -65 + rng() * 130;
    const d = `M 0 ${-s} C ${(s * 0.62).toFixed(2)} ${(-s * 0.42).toFixed(2)} ${(s * 0.62).toFixed(2)} ${(s * 0.42).toFixed(2)} 0 ${s} C ${(-s * 0.62).toFixed(2)} ${(s * 0.42).toFixed(2)} ${(-s * 0.62).toFixed(2)} ${(-s * 0.42).toFixed(2)} 0 ${-s} Z`;
    const group = svgEl(doc, 'g', {
      transform: `translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${rotation.toFixed(1)})`,
      opacity: (0.55 + rng() * 0.4).toFixed(2),
    });
    group.appendChild(svgEl(doc, 'path', { d, class: 'sa-cap-fill' }));
    group.appendChild(
      svgEl(doc, 'line', {
        x1: 0,
        y1: (-s * 0.68).toFixed(2),
        x2: 0,
        y2: (s * 0.68).toFixed(2),
        class: 'sa-cap-stroke',
        'stroke-width': 0.6,
        opacity: 0.55,
      }),
    );
    root.appendChild(group);
  }

  // Small berries / seeds.
  const dotCount = Math.max(3, Math.round(width / 150));
  for (let i = 0; i < dotCount; i += 1) {
    const x = 10 + rng() * (width - 20);
    const y = 6 + rng() * 14;
    root.appendChild(
      svgEl(doc, 'circle', {
        cx: x.toFixed(2),
        cy: y.toFixed(2),
        r: (1.2 + rng() * 1.1).toFixed(2),
        class: 'sa-cap-fill',
        opacity: (0.42 + rng() * 0.35).toFixed(2),
      }),
    );
  }
}

function appendWinter(_doc          , _root               , _width        , _rng              )       {
  // Winter snowbank and crisp falling snow are rendered purely in Canvas 2D;
  // keeping the SVG layer empty avoids static snowflake stickers and duplicate mounds.
}

/* -------------------------------------------------------------------------- */
/* Factory                                                                    */
/* -------------------------------------------------------------------------- */

export function createComposerCap(options                    )                        {
  const doc = options.ownerDocument ?? document;
  const hideLabel = options.hideLabel ?? '隐藏点缀';
  const floating = Boolean(options.floatingButton);

  const edgeEl = svgEl(doc, 'svg', {
    class: 'sa-cap',
    'aria-hidden': 'true',
    focusable: 'false',
    preserveAspectRatio: 'none',
    viewBox: '0 0 480 24',
  });
  setHidden(edgeEl, true);

  const buttonEl = doc.createElement('button');
  buttonEl.type = 'button';
  buttonEl.className = floating ? 'sa-hide-btn sa-hide-btn--floating' : 'sa-hide-btn';
  buttonEl.setAttribute('aria-label', hideLabel);
  buttonEl.title = hideLabel;
  setHidden(buttonEl, true);

  const icon = svgEl(doc, 'svg', {
    class: 'sa-hide-icon',
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': 1.8,
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    'aria-hidden': 'true',
    focusable: 'false',
  });
  icon.appendChild(
    svgEl(doc, 'path', {
      d: 'M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24',
    }),
  );
  icon.appendChild(svgEl(doc, 'line', { x1: 1, y1: 1, x2: 23, y2: 23 }));
  buttonEl.appendChild(icon);

  const labelEl = doc.createElement('span');
  labelEl.className = 'sa-hide-label';
  labelEl.textContent = hideLabel;
  buttonEl.appendChild(labelEl);

  let currentKey = '';

  const onClick = (event            )       => {
    event.preventDefault();
    event.stopPropagation();
    options.onHide();
  };
  buttonEl.addEventListener('click', onClick);

  const update = (
    preset                     ,
    theme               ,
    showEdge         ,
    showHideButton         ,
    hostWidth        ,
  )       => {
    const hasPreset = preset !== null;
    setHidden(buttonEl, !(showHideButton && hasPreset));

    const edgeVisible = hasPreset && showEdge;
    setHidden(edgeEl, !edgeVisible);
    if (!edgeVisible || !preset) {
      currentKey = '';
      return;
    }

    const tokens                = preset.palettes[theme];
    const width = Math.max(
      160,
      Math.round((Number.isFinite(hostWidth) && hostWidth > 0 ? hostWidth : 480) / 4) * 4,
    );
    const key = `${preset.shape}|${width}|${tokens.edgeFill}|${tokens.edgeGlow}|${preset.id}`;

    edgeEl.style.setProperty('--sa-edge-fill', tokens.edgeFill);
    edgeEl.style.setProperty('--sa-edge-glow', tokens.edgeGlow);

    if (key === currentKey) return;
    currentKey = key;

    edgeEl.setAttribute('class', `sa-cap sa-cap--${preset.shape}`);
    edgeEl.setAttribute('viewBox', `0 0 ${width} ${CAP_HEIGHT}`);
    edgeEl.setAttribute('preserveAspectRatio', 'none');
    while (edgeEl.firstChild) edgeEl.removeChild(edgeEl.firstChild);

    const rng = createRng(hashString(`${preset.shape}:${width}`));
    switch (preset.shape) {
      case 'petal':
        appendSpring(doc, edgeEl, width, rng);
        break;
      case 'firefly':
        appendSummer(doc, edgeEl, width, rng);
        break;
      case 'leaf':
        appendAutumn(doc, edgeEl, width, rng);
        break;
      case 'snow':
      default:
        appendWinter(doc, edgeEl, width, rng);
        break;
    }
  };

  const destroy = ()       => {
    buttonEl.removeEventListener('click', onClick);
    edgeEl.remove();
    buttonEl.remove();
    while (edgeEl.firstChild) edgeEl.removeChild(edgeEl.firstChild);
    currentKey = '';
  };

  return { edgeEl, buttonEl, update, destroy };
}


//# sourceURL=C:\Users\LENOVO\.gemini\antigravity\scratch\seasonal-accents\src\composer-cap.ts