# 开发任务书：DeepSeek Harness 可配置多季节性点缀（`seasonal-accents`）

> 角色分工：**Antigravity** 负责架构指挥与 Code Review；**大肥鱼（DeepSeek Harness）** 负责编码实现。  
> 工作目录：`C:\Users\LENOVO\.gemini\antigravity\scratch\seasonal-accents`

---

## 1. 目标

为 **DeepSeek Harness** 开发一个**零运行时依赖、可配置的多季节性点缀模块**，参考现代 AI 桌面端的输入框季节装饰体验（类似 Frost & Snow Dust）：

- 内置 4 套季节预设：**春樱 (`spring`)、夏萤 (`summer`)、秋叶 (`autumn`)、冬雪 (`winter`)**
- 支持用户**自定义新增/覆盖季节预设**
- 支持 **`auto`（按日期自动）/ `manual`（手动指定）/ `off`（关闭）** 三种模式
- 支持 **Canvas 粒子层 + 输入框顶部边缘装饰 + 打字微互动**
- 兼容 **浅色 / 深色主题**，遵循 **无障碍与低开销原则**

---

## 2. 交付目录结构

请在当前目录下创建以下文件：

```text
seasonal-accents/
├─ src/
│  ├─ types.ts          # 类型定义（预设、配置、控制器）
│  ├─ presets.ts        # 四季默认预设（含 light/dark 配色、日期窗口、物理参数）
│  ├─ scheduler.ts      # 日期窗口匹配与配置合并/校验
│  ├─ renderer.ts       # Canvas 粒子引擎（四季形状绘制、burst 节流、后台暂停）
│  ├─ composer-cap.ts   # 输入框顶部 SVG 装饰层 + 右上角悬停“隐藏点缀”按钮
│  ├─ styles.css        # 样式文件（所有类名统一用 .sa- 前缀，避免污染宿主）
│  └─ index.ts          # 对外统一入口 createSeasonalAccents(options)
├─ demo/
│  └─ index.html        # 可直接在浏览器打开验证的交互演示页
└─ README.md            # 接入指南（原生 JS / React / Electron 宿主集成说明）
```

> 说明：`demo/index.html` 请确保双击或用本地静态服务器即可直接运行预览（若使用 TS，请同时提供可直接运行的构建脚本，或提供 ES Module `.js` 输出）。

---

## 3. 核心设计规格

### 3.1 `types.ts` 关键接口

```ts
export type SeasonId = 'spring' | 'summer' | 'autumn' | 'winter' | (string & {});
export type AccentMode = 'auto' | 'manual' | 'off';
export type ThemeMode = 'light' | 'dark' | 'auto';
export type ParticleShape = 'petal' | 'firefly' | 'leaf' | 'snow';

export interface DateRange {
  startMonth: number; // 1-12
  startDay: number;   // 1-31
  endMonth: number;   // 1-12（支持跨年，如 12/1 -> 1/1）
  endDay: number;     // 1-31
}

export interface PaletteTokens {
  particles: string[];      // 粒子颜色池（CSS color）
  edgeFill: string;         // 输入框顶部装饰主色
  edgeGlow: string;         // 输入框顶部轻微光晕（rgba）
  alphaRange: [number, number];
}

export interface SeasonPreset {
  id: SeasonId;
  label: string;            // 中文展示名：如 "冬雪"
  shape: ParticleShape;
  dateRanges: DateRange[];
  defaultCount: number;     // 建议 24~48
  speedY: [number, number]; // 垂直速度范围（夏萤可为负/双向浮动）
  driftX: [number, number]; // 水平漂移范围
  size: [number, number];   // 粒子半径/尺寸
  burstGravity: number;     // 打字抖落时的重力加速度
  palettes: {
    light: PaletteTokens;
    dark: PaletteTokens;
  };
}

export interface SeasonalAccentsConfig {
  mode: AccentMode;
  season: SeasonId;         // manual 模式下生效
  theme: ThemeMode;         // auto 跟随 prefers-color-scheme 或 data-theme
  density: number;          // 0.25 ~ 1.5（倍率，默认 1）
  composerEdge: boolean;    // 是否显示输入框顶部装饰
  typingBurst: boolean;     // 是否开启打字互动抖落
  showHideButton: boolean;  // 是否显示悬停快捷隐藏按钮
  storageKey?: string;      // localStorage 键名，默认 'dsh.seasonalAccents'
  customPresets?: Record<string, Partial<SeasonPreset> & { id: string }>;
}
```

### 3.2 内置四季默认日期窗口（`presets.ts`）

- `spring`（春樱）：`3/1 – 5/15`，形状 `petal`，缓落斜飘 + 轻微旋转
- `summer`（夏萤）：`6/1 – 8/31`，形状 `firefly`，缓慢漂浮 + 正弦明暗呼吸（**用径向渐变，不用 `shadowBlur`**）
- `autumn`（秋叶）：`9/15 – 11/30`，形状 `leaf`，偏慢飘落 + 明显左右摆动与翻滚感
- `winter`（冬雪）：`12/1 – 1/1`（支持跨年），形状 `snow`，轻盈下落 + 顶部雪堆霜边

### 3.3 对外控制器 API（`index.ts`）

```ts
export interface SeasonalAccentsController {
  getConfig(): SeasonalAccentsConfig;
  getActiveSeason(): SeasonPreset | null;
  updateConfig(patch: Partial<SeasonalAccentsConfig>): void;
  setMode(mode: AccentMode): void;
  setSeason(season: SeasonId): void;
  triggerBurst(rect?: DOMRect, count?: number): void;
  destroy(): void;
}

export function createSeasonalAccents(options: {
  composerEl?: HTMLElement | null;  // 目标输入框容器（可选）
  inputEl?: HTMLElement | null;     // 监听 input/keydown 触发 burst（可选）
  initialConfig?: Partial<SeasonalAccentsConfig>;
  onConfigChange?: (config: SeasonalAccentsConfig) => void;
}): SeasonalAccentsController;
```

---

## 4. 工程与评审标准（我会逐项检查）

1. **零运行时依赖**：纯 TypeScript/JS + Canvas + SVG + CSS。
2. **类型严谨**：开启 `strict` 思维，避免滥用 `any`。
3. **主题自适应**：浅色背景下雪花/花瓣不能“隐身”；深色背景下不能过亮刺眼。
4. **性能与电池友好**：
   - `dpr = Math.min(window.devicePixelRatio || 1, 2)`
   - 监听 `visibilitychange`，切后台自动暂停 `requestAnimationFrame`
   - 禁止在粒子循环里使用 `ctx.shadowBlur`
   - `burst()` 必须节流（`>= 120ms`）且限制最大瞬时爆发粒子数（例如 `<= 60`）
5. **无障碍**：响应 `prefers-reduced-motion: reduce`，关闭粒子动画。
6. **容错与清理**：
   - `localStorage` 读写包 `try/catch`（兼容隐私模式/受限环境）
   - `destroy()` 必须彻底移除 Canvas、装饰 DOM、快捷按钮，解绑所有事件监听并 `cancelAnimationFrame`
7. **样式隔离**：所有类名使用 `.sa-` 前缀，Canvas 必须 `pointer-events: none`。
8. **跨年日期正确性**：`12/1 – 1/1` 这类跨年区间在 12 月 28 日和 1 月 1 日都应正确命中 `winter`，1 月 2 日不命中。

---

## 5. 完成后的汇报方式

大肥鱼完成后，请在目录中留好完整文件，并在回复中简要说明：
1. 生成/修改了哪些文件
2. 如何在本地打开 `demo/index.html` 验证
3. 已知限制或待确认点

完成后通知用户，由 **Antigravity** 进行代码评审并给出下一轮改进指令。
