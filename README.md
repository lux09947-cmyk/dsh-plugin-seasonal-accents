# seasonal-accents

> 可配置的多季节性点缀模块：春樱、夏萤、秋叶、冬雪，以及通过 `customPresets` 注入的任意自定义季节。
> 纯 TypeScript + Canvas 2D + SVG + CSS，**零运行时依赖**；适合作为输入框 / Composer 的轻量氛围层，也可独立铺满全屏视口。

- **四时自动轮转**：按本地日历在 `3/1–5/15`、`6/1–8/31`、`9/15–11/30`、`12/1–1/1`（跨年）之间切换；空窗期不渲染粒子，也可随时手动指定季节。
- **四种手绘粒子 + 四种 SVG 顶部边饰**：花瓣、萤火、落叶、雪花各有独立的物理、形状与明暗两套配色。
- **输入框联动**：在 `inputEl` 输入内容或按键会从输入区域抖落一小簇重力粒子；内置 `120 ms` 节流与 `60` 粒瞬时硬上限。
- **主题自适应**：`auto` 先看 `html/body` 的 `data-theme`，再看 `prefers-color-scheme`；浅底花瓣/雪花使用加深色，深底使用柔亮色。
- **对电池与无障碍友好**：`devicePixelRatio` 上限为 `2`；页面不可见时暂停 `requestAnimationFrame`；`prefers-reduced-motion: reduce` 时关闭 Canvas 粒子动画与打字抖落；循环中不使用 `shadowBlur`。
- **可嵌入、可清理**：`composerEl` 局部叠加或全屏 `fixed` 视口二选一；`destroy()` 会移除全部 Canvas / SVG / 按钮、解绑监听、清理定时器并停止动画。
- **样式隔离**：所有类名均为 `.sa-` 前缀；Canvas 恒为 `pointer-events: none`。

> **DeepSeek Harness 插件版**：本仓库的 [`plugin/`](plugin/README.md) 提供了可直接装入 dsh `0.3.0-rc.4` 的客户端插件 `dsh-plugin-seasonal-accents`：设置页注册「季节性点缀」面板（模式 / 四季 / 主题 / 密度 / 互动开关 / 预览 / 恢复默认），在真实 Composer 上自动挂载局部点缀并在缺失时降级到全屏视口。安装、卸载与调试见 [`plugin/README.md`](plugin/README.md)。插件在隔离 profile 中完成了 51 项真实 dsh E2E、18 项真实 DOM 可逆性验证与 22 项单测；核心的 `src/` 与 `dist/` 未改动，原有 23/23 单测与 Demo 继续独立可用。

---

## 1. 快速预览

直接双击打开 [`demo/index.html`](demo/index.html) 即可，无需构建或联网。也可以起一个静态服务器：

```powershell
# 在 seasonal-accents 目录
python -m http.server 4173
# 打开 http://localhost:4173/demo/
```

Demo 直接引用仓库内已构建的 [`dist/seasonal-accents.global.js`](dist/seasonal-accents.global.js) 与 [`dist/seasonal-accents.css`](dist/seasonal-accents.css)，不依赖任何 CDN、字体、图片或外部请求。

### Demo 可以验证什么

左列是舞台，右列是「点缀调音台」，所有控件即时生效，底部日志会逐条记录配置差异（并自动保存在独立键 `dsh.seasonalAccents.demo`，不会污染宿主的 `dsh.seasonalAccents`）：

| 场景 / 控件 | 现象 |
| --- | --- |
| 「自动 · 按日期」 | 依据本机当天日期选择季节；不在任何窗口内时不渲染粒子。冬季跨年：12/28、1/1 命中，1/2 不命中。 |
| 季节预设 | 春樱 / 夏萤 / 秋叶 / 冬雪 / 金桂（`customPresets` 自定义示例）；点击会切入「手动指定」。切换时顶部 SVG 边饰、Canvas 粒子和底部状态读数一起更新。 |
| 主题：跟随系统 / 浅色 / 深色 | 页面背景与模块调色板一起切换；「跟随系统」移除页面 `data-theme`，由 `prefers-color-scheme` 决定。 |
| 粒子密度 0.25× – 1.5× | `defaultCount × density` 四舍五入并限制在 120 以内（如冬雪 38 → 密度 1.5 时 57 粒）。 |
| 输入框顶部装饰 | 关闭后仅隐藏顶部 SVG 边饰，粒子继续运行。 |
| 打字抖落互动 | 关闭后输入/按键不再触发 burst，手动「✦ 手动抖落」仍可用。 |
| 悬停快捷隐藏按钮 | 关闭后不再渲染悬浮按钮；恢复后重新出现。 |
| 将鼠标悬停在输入框上 | 右上角淡入「隐藏点缀」按钮；点击后模式变为关闭、粒子与边饰全部停止，日志记录「点击『隐藏点缀』」。触屏设备（`hover: none`）上按钮常显。 |
| 在输入框输入文字 / 「✦ 手动抖落」 | 从输入区域生成向上扇形的小簇粒子；快速连点会被 `120 ms` 节流。 |
| 左上「输入框局部 / 全屏视口」 | 全屏视口下 Canvas 变为 `position: fixed` 铺满视口，仍不拦截下方控件；顶部边饰隐藏，右上角出现常显的悬浮隐藏按钮，状态读数变为「全屏视口」。切回局部时会销毁旧控制器再挂载新的。 |
| 「↺ 恢复默认」 | 删除演示键并恢复到代码默认值：自动、跟随系统、密度 1.0、三个开关全开、冬季仍跟随当前日历。 |
| 刷新页面 | 模式、季节、主题、密度、三个开关会恢复；自定义「金桂」预设由代码重新注入（`customPresets` 不写入存储）。 |
| 系统开启「减少动态效果」 | 状态显示「已暂停（减少动态效果）」，粒子读数为 0 粒，Canvas 隐藏；按钮仍可点，日志记录未触发原因。边饰退化为静态图形。 |
| 窄屏 ≤ 390 px | 两列布局折叠为单列，无横向溢出；按钮、滑块与输入区域可用。 |

> Demo 中所有演示用类名均为 `.sa-demo-*`；唯一直接使用的模块类名是 `.sa-canvas`（为给输入框上圆角）。

---

## 2. 目录结构

```text
seasonal-accents/
├─ src/
│  ├─ types.ts          # 公共类型：季节、配置、控制器、调色板等
│  ├─ presets.ts        # 四季内置预设（日期、物理参数、明暗配色）
│  ├─ scheduler.ts      # 日期判定、主题解析、预设合并、配置校验、localStorage 安全读写
│  ├─ renderer.ts       # Canvas 2D 粒子渲染器（120 环境粒子上限 / 60 爆发粒子上限 / 无 shadowBlur）
│  ├─ composer-cap.ts   # 顶部 SVG 边饰 + 悬停快捷隐藏按钮的创建与更新
│  ├─ styles.css        # 所有 .sa- 前缀样式
│  └─ index.ts          # createSeasonalAccents 控制器与公共导出
├─ dist/
│  ├─ seasonal-accents.global.js   # IIFE/全局包：window.SeasonalAccents
│  ├─ seasonal-accents.esm.js      # 单文件 ESM 包
│  ├─ seasonal-accents.css         # 样式产物
│  ├─ esm/                         # 按模块拆分的 ESM
│  └─ types/                       # tsc 生成的 .d.ts 声明
├─ scripts/build.mjs     # 构建脚本（Node 原生 stripTypeScriptTypes，无打包器依赖）
├─ tests/
│  ├─ scheduler.test.mjs # 日期/跨年、主题、预设合并、配置校验、存储、销毁清理
│  └─ renderer.test.mjs  # 粒子物理、主题配色、密度、节流/上限、DPR、rAF/销毁、无 shadowBlur
├─ demo/index.html       # 可离线直接打开的中文交互演示
├─ package.json
├─ tsconfig.json
├─ README.md
└─ TASK.md               # 原始需求
```

构建依赖只有开发期的 `typescript`（生成 `.d.ts`）；`dependencies` 为空，运行时不需要 TypeScript、打包器或任何第三方库。

---

## 3. 构建、类型检查与测试

环境要求：**Node.js ≥ 22.13**（或 ≥ 23.2；构建脚本使用 `node:module` 的 `stripTypeScriptTypes`）。已在当前环境验证。

```powershell
npm install          # 仅安装 devDependency: typescript
npm run build        # 生成 dist/（JS 产物 + CSS + 类型声明）
npm run typecheck    # tsc --noEmit，strict
npm test             # 先重建 JS 产物，再运行 node --test tests/*.test.mjs
```

当前验证结果：

- `npm run build` 通过（同时生成 `dist/types/*.d.ts`）。
- `npm run typecheck` 通过。
- `npm test`：**23 / 23** 通过。
- 另以本机 Edge + Playwright（仅测试时临时使用，未加入项目依赖）对 `demo/index.html` 做了 20 组真实浏览器断言：初始加载、Canvas 实际绘制与关闭后冻结、悬停/点击快捷隐藏、五个季节的边饰与粒子切换、明暗主题、密度、三个开关、打字与手动抖落、自动模式、全屏视口布局、参数持久化与刷新恢复、重置清除、DPR=2、390px 触屏窄屏、减少动态效果、系统深色与显式主题覆盖；全程 0 console error、0 未捕获异常。
- 另做 7 组控制器生命周期 / 容错浏览器检查，全部通过：单 rAF 循环、`visibilitychange` 后台暂停与回前台恢复、运行时切换 `prefers-reduced-motion` 与恢复、`destroy()` 清理 DOM / 事件 / rAF、`localStorage` getter 抛异常与损坏 JSON 回退、`data-theme` 优先级 / 动态变更、`customPresets` 内存生效但不落盘。
- 全屏层级专项检查通过：默认 Canvas `z-index = 2147482000`、悬浮隐藏按钮 `2147482001`；覆写 `--sa-viewport-z: 4242` 后分别为 `4242` / `4243`，按钮始终位于命中测试最上层并可正常点击。

---

## 4. 集成指南

### 4.1 浏览器直接引入（普通 HTML / 无构建工具）

把 `dist/` 下的两个文件与页面一起部署（或通过包路径引用）：

```html
<link rel="stylesheet" href="./dist/seasonal-accents.css" />

<div id="composer" style="position: relative; min-height: 220px;">
  <textarea id="prompt" rows="5" style="width: 100%; height: 100%; box-sizing: border-box;"></textarea>
</div>

<script src="./dist/seasonal-accents.global.js"></script>
<script>
  const accents = SeasonalAccents.createSeasonalAccents({
    composerEl: document.getElementById('composer'),
    inputEl: document.getElementById('prompt'),
    initialConfig: {
      mode: 'auto',        // 'auto' | 'manual' | 'off'
      theme: 'auto',       // 'auto' | 'light' | 'dark'
      density: 1,          // 0.25 ~ 1.5
    },
    onConfigChange(config) {
      // 需要时把配置同步到自己的状态管理；不要在这里再次无条件 updateConfig 同一份配置。
      console.log('seasonal-accents config:', config);
    },
  });

  // 页面卸载 / 组件卸载时：
  // accents.destroy();
</script>
```

说明：

- 宿主容器建议自行设置 `position: relative`（以及 `overflow: hidden` 以裁切边饰的发光）。若计算值为 `static`，模块会临时在容器上设置 `position: relative` 并在 `destroy()` 时恢复。
- 局部布局下，Canvas、顶部 SVG 边饰、悬停按钮都追加在 `composerEl` 内部。不给 `composerEl`（或传了表单控件）时退化为覆盖整个视口的 `fixed` 图层。
- 顶部边饰的颜色通过 CSS 自定义属性 `--sa-edge-fill` / `--sa-edge-glow` 由模块动态设置。
- 全屏布局（未提供 `composerEl`，或传入的是表单控件）下，Canvas 与悬浮「隐藏点缀」按钮的层级由可继承的 CSS 自定义属性 `--sa-viewport-z` 控制，默认 `2147482000`；按钮使用 `calc(var(--sa-viewport-z, 2147482000) + 1)`，始终高于粒子层。可在 `html` / `body` 或任意祖先元素上覆写，例如：`document.body.style.setProperty('--sa-viewport-z', '9999');`。

### 4.2 ESM / 打包器（Vite、webpack、Rollup 等）

```ts
import {
  createSeasonalAccents,
  type SeasonalAccentsController,
  type SeasonalAccentsConfig,
} from 'seasonal-accents';
import 'seasonal-accents/styles.css';

const composerEl = document.querySelector<HTMLDivElement>('#composer');
const inputEl = document.querySelector<HTMLTextAreaElement>('#prompt');
if (!composerEl || !inputEl) throw new Error('composer markup is missing');

const accents: SeasonalAccentsController = createSeasonalAccents({
  composerEl,
  inputEl,
  initialConfig: {
    mode: 'auto',
    theme: 'auto',
    density: 1,
    // storageKey: 'my-app.seasonal-accents',
  },
});

function onConfigChange(config: SeasonalAccentsConfig): void {
  document.documentElement.dataset.accentMode = config.mode;
}
// 配置变化通过构造参数订阅；见 4.5 的 API 说明。

window.addEventListener('pagehide', () => accents.destroy(), { once: true });
```

如果打包器不识别 `style` 条件或 CSS 导出，可直接引入产物：`import 'seasonal-accents/styles.css'`（`package.json` 的 `exports` 中已映射到 `dist/seasonal-accents.css`）。

### 4.3 React 集成

核心原则：**在 `useEffect` 中创建，在同一 effect 的清理函数里 `destroy()`**。React 18 StrictMode 会故意重复执行 mount → cleanup → mount，控制器按「创建 / 销毁」成对使用即可安全通过；不要跨 effect 复用已被销毁的实例。

```tsx
import { useEffect, useRef, useState } from 'react';
import {
  createSeasonalAccents,
  type SeasonalAccentsConfig,
  type SeasonalAccentsController,
} from 'seasonal-accents';
import 'seasonal-accents/styles.css';

export function SeasonalComposer() {
  const composerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const controllerRef = useRef<SeasonalAccentsController | null>(null);
  const [config, setConfig] = useState<SeasonalAccentsConfig | null>(null);

  useEffect(() => {
    const composerEl = composerRef.current;
    const inputEl = inputRef.current;
    if (!composerEl || !inputEl) return;

    const controller = createSeasonalAccents({
      composerEl,
      inputEl,
      initialConfig: { mode: 'auto', theme: 'auto', density: 1 },
      onConfigChange: setConfig,
    });
    controllerRef.current = controller;

    return () => {
      controller.destroy();
      controllerRef.current = null;
    };
  }, []);

  return (
    <section>
      <div ref={composerRef} style={{ position: 'relative', minHeight: 180 }}>
        <textarea ref={inputRef} placeholder="写点什么……" style={{ width: '100%', height: 180 }} />
      </div>

      <button type="button" onClick={() => controllerRef.current?.setSeason('spring')}>
        切到春樱
      </button>
      <button type="button" onClick={() => controllerRef.current?.updateConfig({ mode: 'off' })}>
        关闭点缀
      </button>
      <button type="button" onClick={() => controllerRef.current?.triggerBurst()}>
        手动抖落
      </button>
      {config && <output>{config.mode} · 密度 {config.density}</output>}
    </section>
  );
}
```

要点：

- 不要将 `composerEl` / `inputEl` 作为可变 props 反复传给同一个实例；如果容器 DOM 被条件渲染替换，应先 `destroy()` 旧控制器，再针对新节点创建控制器（或把 effect 依赖设为对应节点）。
- `onConfigChange` 回调触发时，控制器内部状态已经应用并持久化；在回调里只做 UI 同步或日志，不要同步递归地再 `updateConfig` 同一份数据。
- 宿主若把 `textarea` 替换为 `contenteditable` 等元素，只要它继续派发原生 `input` 事件，将它作为 `inputEl` 传入即可（类型要求为 `HTMLElement`）。
- 若需要自定义「按应用状态切换主题」，推荐让应用在 `html` 或 `body` 上设置 `data-theme="light|dark"` 并保持模块 `theme: 'auto'`；模块的 `MutationObserver` 会自动重选配色。也可以直接 `updateConfig({ theme: 'light' })`。

### 4.4 Electron 集成

模块是纯浏览器 DOM 代码，**不访问 Node.js / Electron API**，因此保持安全的窗口配置即可，不需要向渲染进程开放 Node：

```ts
// main process（示意）
import { BrowserWindow } from 'electron';
import path from 'node:path';

const win = new BrowserWindow({
  width: 1280,
  height: 820,
  webPreferences: {
    contextIsolation: true,
    nodeIntegration: false,
    // 仍然按你的应用需要使用 preload
  },
});

await win.loadFile(path.join(__dirname, 'renderer/index.html'));
```

```ts
// renderer entry（用 Vite / esbuild 等打包到渲染进程）
import { createSeasonalAccents } from 'seasonal-accents';
import 'seasonal-accents/styles.css';

const accents = createSeasonalAccents({
  composerEl: document.getElementById('composer'),
  inputEl: document.getElementById('prompt'),
  initialConfig: { mode: 'auto', theme: 'auto', density: 1 },
});

window.addEventListener('beforeunload', () => accents.destroy(), { once: true });
```

如果 Electron 渲染页面直接用 `<script>` 而未经打包器，可按 4.1 用 `file://` 相对路径引入 `dist/seasonal-accents.global.js` 与 `.css`；样式与脚本都不访问网络。`localStorage` 在受限的 `file://` 或沙箱上下文中可能抛错，模块内部已全部 `try/catch`，此时会退化为仅内存状态，不会中断应用。

### 4.5 全屏视口 / 无 `composerEl` 的用法

```ts
const accents = SeasonalAccents.createSeasonalAccents({
  inputEl: document.querySelector('#prompt') ?? undefined, // 可选：仅监听全局输入以触发 burst
  initialConfig: { mode: 'auto', theme: 'auto' },
});
```

- 没有可用的 `composerEl` 时，Canvas 固定定位（`position: fixed; inset: 0`）并铺满视口，`pointer-events: none`，不会挡住按钮或输入；窗口重尺寸时自动调整 backing store。
- 此时不创建顶部边饰（`composerEdge` 无效），`showHideButton` 为真时在 `document.body` 追加一个右上角悬浮的 `.sa-hide-btn.sa-hide-btn--floating` 按钮，同样点击即 `mode: 'off'`。
- 全屏模式和局部模式使用同一个控制器 API；Demo 的「全屏视口」切换演示了如何销毁并重建控制器。

---

## 5. 配置项

```ts
interface SeasonalAccentsConfig {
  mode: 'auto' | 'manual' | 'off';        // 默认 'auto'
  season: SeasonId;                       // 默认 'spring'，仅 manual 生效
  theme: 'auto' | 'light' | 'dark';       // 默认 'auto'
  density: number;                        // 默认 1；钳制到 0.25 ~ 1.5
  composerEdge: boolean;                  // 默认 true
  typingBurst: boolean;                   // 默认 true
  showHideButton: boolean;                // 默认 true
  storageKey?: string;                    // 默认 'dsh.seasonalAccents'
  customPresets?: Record<string, CustomPresetInput>;
}
```

| 字段 | 默认值 | 说明 |
| --- | --- | --- |
| `mode` | `'auto'` | `auto`：按本地日历自动选择季节；`manual`：固定为 `config.season`；`off`：隐藏画布、边饰、按钮与粒子。 |
| `season` | `'spring'` | `manual` 模式使用的预设 id；默认值存在但 `auto` 下不使用。切到未知 id 时 `getActiveSeason()` 返回 `null`。 |
| `theme` | `'auto'` | `light` / `dark` 强制调色板；`auto` 解析顺序为：`html` 或 `body` 的 `data-theme`（`light` / `dark`，`html` 优先）→ `prefers-color-scheme`。 |
| `density` | `1` | 粒子密度倍率，范围 `0.25 ~ 1.5`；影响环境粒子数与 `triggerBurst` 的默认数量。环境粒子总数硬上限 120，瞬时爆发硬上限 60。 |
| `composerEdge` | `true` | 是否在 `composerEl` 顶部显示 SVG 季节边饰（春樱枝、雪堆、萤光、落叶、金桂）。全屏模式无此元素。 |
| `typingBurst` | `true` | 是否监听 `inputEl` 的 `input` / `keydown` 自动触发 burst。关闭只影响自动触发，手动 `triggerBurst()` 仍有效。 |
| `showHideButton` | `true` | 是否渲染快捷隐藏按钮；点击后调用 `updateConfig({ mode: 'off' })`。 |
| `storageKey` | `'dsh.seasonalAccents'` | 写入 `localStorage` 的键名（仅持久化下面列出的 7 个字段）。空字符串会被忽略并保留旧值。 |
| `customPresets` | 无 | `id → Partial<SeasonPreset> & { id: string }` 的普通记录（不是数组）；用于注入新季节或局部覆盖内置预设。 |

**初始配置与持久化语义**

1. 启动时先合并默认值 + `initialConfig`（`storageKey` / `customPresets` 来自代码），再读取 `storageKey` 对应的已保存内容，仅覆盖 7 个用户字段（`mode`, `season`, `theme`, `density`, `composerEdge`, `typingBurst`, `showHideButton`）。存储缺失、JSON 损坏或 `localStorage` 不可用时静默回退到代码配置，不抛错。
2. `customPresets` **永不写入、也永不从存储读取**；每次挂载都必须通过 `initialConfig.customPresets` 传入（或挂载后 `updateConfig({ customPresets })`）。`storageKey` 同理，由代码决定。
3. 每次有效 `updateConfig` 会尝试把 7 个字段写入 `localStorage[storageKey]`（`try/catch`，写入失败静默返回 false 的内部结果，不抛错），然后更新 DOM/渲染器/边饰，再调用 `onConfigChange`。
4. `initialConfig` 与 `updateConfig` 的入参按不可信输入校验：非法枚举被忽略、`density` 被钳制、`defaultCount` 被取整并限制在 1–120、非法颜色被过滤。传入配置对象不会被修改；`getConfig()` / `getActiveSeason()` 返回深拷贝。
5. `onConfigChange` **只在有效配置变化时**调用（内部因切后台、减少动态效果、跨日自动换季等不触发）；若合并后配置与之前完全一致则整体 no-op，不写存储也不回调。

**状态读数**

- `readout` 等展示均为 Demo 实现；模块本身不注入任何全局样式以外的 UI，仅 `getActiveSeason()?.label` 等 API 可供宿主显示。

---

## 6. 对外 API（`src/index.ts`）

```ts
export function createSeasonalAccents(
  options?: SeasonalAccentsOptions,
): SeasonalAccentsController;

interface SeasonalAccentsOptions {
  composerEl?: HTMLElement | null; // 目标输入框容器；若为表单控件则视作 inputEl 并走全屏视口
  inputEl?: HTMLElement | null;    // 监听 input/keydown 触发 burst 的元素
  initialConfig?: Partial<SeasonalAccentsConfig>;
  onConfigChange?: (config: SeasonalAccentsConfig) => void;
}
```

| 方法 | 行为 |
| --- | --- |
| `getConfig()` | 返回当前完整配置的深拷贝（含 `storageKey` 与 `customPresets`）。 |
| `getActiveSeason()` | 返回当前生效预设的深拷贝：`off` 时 `null`；`auto` 在日期窗口之外时 `null`；`manual` 找不到对应预设时 `null`。`prefers-reduced-motion` 下仍返回预设（表示已选季节），但 Canvas 不渲染、不运行。 |
| `updateConfig(patch)` | 合并并校验部分补丁；变化时持久化 7 个字段、完整重建视觉状态、触发 `onConfigChange`。支持 `customPresets` 替换/增量变更（传入整个新映射，模块会合并、解析并重新选择当前预设）。非法字段/非法值不生效；`patch` 不是对象时 no-op。 |
| `setMode(mode)` | 仅接受 `'auto' \| 'manual' \| 'off'`，否则忽略；合法时等价于 `updateConfig({ mode })`。 |
| `setSeason(season)` | 接受非空字符串 id（两端空白会被 trim）；等价于 `updateConfig({ season: id, mode: 'manual' })`。未知 id 仍保存配置，但当前无激活预设。 |
| `triggerBurst(rect?, count?)` | 立即在 `rect`（视口坐标矩形，`DOMRect` 或同形状对象；省略则在画布左上/输入区域默认位置）生成一簇 burst。`count` 会向下取整；默认约 `max(3, min(18, round(9 × density)))`，随后被控制器剩余预算钳制（上限 60）。`120 ms` 内重复调用会被节流忽略；`off` / 无激活预设 / `prefers-reduced-motion` 条件下忽略。无返回值。 |
| `destroy()` | 幂等彻底清理：`cancelAnimationFrame`、移除全部由模块创建/触碰的 DOM（Canvas、SVG 边饰、快捷按钮及临时宿主样式类）、解绑输入/窗口/媒体查询/可见性监听、断开 `ResizeObserver` / `MutationObserver`、清除跨日定时器、清空粒子数组并置空状态。之后所有方法安全 no-op（`getConfig` 仍返回最后一次配置快照）。 |

> 每个控制器创建的 DOM 节点、事件监听、Observer 与定时器都由该控制器独占管理；请勿在未 `destroy()` 旧实例前重复对同一容器创建多个实例。Demo 切换场景/重置时始终先销毁旧控制器。

**模块额外导出（ESM）**

```ts
export {
  BUILTIN_PRESETS,        // 只读内置四季定义
  BUILTIN_SEASON_IDS,     // ['spring', 'summer', 'autumn', 'winter']
  BURST_THROTTLE_MS,      // 120
  DEFAULT_STORAGE_KEY,    // 'dsh.seasonalAccents'
  DENSITY_MIN,            // 0.25
  DENSITY_MAX,            // 1.5
  MAX_BURST_PARTICLES,    // 60
};
```

所有公共类型（`SeasonId`、`AccentMode`、`ThemeMode`、`ResolvedTheme`、`ParticleShape`、`DateRange`、`PaletteTokens`、`SeasonPreset`、`CustomPresetInput`、`SeasonalAccentsConfig`、`SeasonalAccentsController`、`SeasonalAccentsOptions`、`AccentLayout`、`RectLike`）都有 `.d.ts` 导出；默认导出也是 `createSeasonalAccents`。

---

## 7. 内置四季

| id | 名称 | 形状 `shape` | 日期窗口（本地日历，含首尾） | 默认环境粒子数 | 运动特征 | 顶部边饰 |
| --- | --- | --- | --- | --- | --- | --- |
| `spring` | 春樱 | `petal` | `3/1 – 5/15` | 34 | 花瓣缓落、横向斜飘、轻微旋转与开合 | 柔粉花枝与垂落花苞 |
| `summer` | 夏萤 | `firefly` | `6/1 – 8/31` | 24 | 缓慢漂浮、可轻微上升，径向渐变 + 正弦明暗呼吸 | 漂浮萤光与光点 |
| `autumn` | 秋叶 | `leaf` | `9/15 – 11/30` | 28 | 偏慢下落、明显左右摆动与翻滚 | 手绘秋叶与细枝 |
| `winter` | 冬雪 | `snow` | `12/1 – 1/1`（跨年） | 38 | 轻盈下落、左右微摆，六角雪花/星芒混合 | 顶部起伏雪堆霜边 |

日期窗口按「月/日」比较，不看年份：`start > end` 的区间（如冬季 `12/1 → 1/1`）跨年命中，`1/2` 起不再命中。所有窗口都基于运行环境的**本地时间**（`Date` 的本地月/日），没有额外时区参数。相邻内置季节之间留有季节空窗（如 5/16–5/31、9/1–9/14、`1/2`–2 月末），`auto` 模式下空窗期 `getActiveSeason()` 为 `null`，不显示粒子，需要时可 `setSeason` 手动覆盖。

每个预设包含 `light` 与 `dark` 两套 `PaletteTokens`：

```ts
interface PaletteTokens {
  particles: string[];            // 粒子颜色池，至少 1 个有效 CSS 颜色，最多保留 16 个
  edgeFill: string;               // 顶部边饰主色
  edgeGlow: string;               // 顶部边饰柔光色（通常含 alpha 的 rgba）
  alphaRange: [number, number];   // 粒子基础透明度范围（0–1）
}
```

完整物理与配色数值见 [`src/presets.ts`](src/presets.ts)。浅色主题下冬季雪花与春樱花瓣使用加深的蓝/粉色以保证在浅底可见；深色主题使用柔和的亮色并配合较低的 alpha，避免刺眼。萤火使用 Canvas 径向渐变绘制光晕，全流程未使用 `ctx.shadowBlur`。

---

## 8. 自定义预设

通过 `initialConfig.customPresets` 注入。键是映射键，值必须含 `id`；`id` 缺失时回退用键名。推荐显式写 `id`。

```ts
const accents = createSeasonalAccents({
  composerEl: document.querySelector('#composer')!,
  inputEl: document.querySelector('#prompt')!,
  initialConfig: {
    mode: 'auto',
    customPresets: {
      osmanthus: {
        id: 'osmanthus',
        label: '金桂',
        shape: 'petal',
        dateRanges: [{ startMonth: 9, startDay: 1, endMonth: 10, endDay: 31 }],
        defaultCount: 32,
        speedY: [18, 42],
        driftX: [-22, 6],
        size: [3.8, 7.4],
        burstGravity: 140,
        palettes: {
          light: {
            particles: ['#c98a0e', '#db9c1d', '#b97b06', '#e3ae3b', '#d09218'],
            edgeFill: '#cf9419',
            edgeGlow: 'rgba(207, 148, 25, 0.30)',
            alphaRange: [0.68, 0.95],
          },
          dark: {
            particles: ['#ffd97a', '#f7c75a', '#ffe5a3', '#efc04c'],
            edgeFill: '#f1cd7a',
            edgeGlow: 'rgba(241, 205, 122, 0.24)',
            alphaRange: [0.52, 0.9],
          },
        },
      },
    },
  },
});
accents.setSeason('osmanthus'); // 该 id 已注册为手动可用
```

合并规则：

- **覆盖内置预设**：`customPresets` 的键与内置 id（`spring` / `summer` / `autumn` / `winter`）相同则局部覆盖。省略或非法的字段继承内置值；`palettes` 是逐主题、逐 token 的浅合并（例如只给 `light.particles` 时，`light.edgeFill` 等仍继承，`dark` 整块继承）。
- **新增预设**：新 id 必须提供 `shape`（`'petal' | 'firefly' | 'leaf' | 'snow'`）作为物理与默认配色基底；省略的 `label`、日期、速度、尺寸、重力、调色板会分别从该形状对应的内置季节继承（`petal→spring`、`firefly→summer`、`leaf→autumn`、`snow→winter`）。未提供有效 `shape` 时以 `spring` 为基底。
- **优先级**：`customPresets` 按对象键的插入顺序先生成，随后追加未被覆盖的内置季节。自动判断时按这个顺序取第一个命中的预设，因此自定义窗口与内置窗口重叠时优先命中自定义项（如金桂 9/1–10/31 优先于秋叶 9/15 起）。Demo 里金桂的 10/31 之后由秋叶接管。
- **校验**：`defaultCount` 取整并钳制到 1–120；`speedY` / `driftX` 各分量在 −600..600 并排序为 `[小, 大]`；`size` 限制在 0.4..64；`burstGravity` 限制在 0..5000；`alphaRange` 限制在 0..1 并排序；颜色需通过 CSS 颜色合法性校验（借助 `CSS.supports`，不可用时退化为安全格式判断），无效颜色/条目被过滤，全部无效时保留基底粒子颜色；`dateRanges` 中非法区间被丢弃，全空则回退到基底窗口。重复 `id` 以第一条为准。
- **不可变性**：解析结果为独立深拷贝，修改返回值不会影响内置预设或传入的输入对象。
- **持久化**：`customPresets` 不写入 `localStorage`；应用代码每次挂载都必须通过 `initialConfig` 传入，或运行时用 `updateConfig({ customPresets: next })` 更新（整体替换映射，不支持只删单个键；传 `{}` 清除全部自定义）。

---

## 9. 运行时行为与性能细节

- **尺寸与 DPR**：`dpr = Math.min(window.devicePixelRatio || 1, 2)`。CSS 尺寸由宿主容器或视口决定；backing store 宽高为 `max(1, round(cssWidth × dpr))` 并调用 `ctx.setTransform(dpr, 0, 0, dpr, 0, 0)`。`ResizeObserver` 监测 `composerEl`（局部模式）或 `documentElement`（全屏），同时监听 `window.resize`；尺寸为 0 时停止动画循环，恢复可见后再启动。
- **按需渲染**：只有同时满足「未销毁、未开启减少动态效果、有激活预设、页面可见、尺寸 > 0」时才运行 `requestAnimationFrame`。`off`、空窗期、`document.visibilityState === 'hidden'` 时停止循环；恢复可见后继续，不需要重建控制器。
- **帧时间步长**：Canvas 渲染器对单帧 `dt` 做上限钳制（避免切回标签页时粒子瞬移），粒子脱离边界后回收到顶部/画布内循环。环境粒子（ambient）与爆发粒子（burst）分别维护；burst 粒子带重力、初速度、旋转和淡出，收回时移除。
- **粒子预算**：环境粒子数 = `round(defaultCount × density)`，上限 `120`；burst 总数上限 `60`。新增 burst 前若已无剩余预算，则本次调用被忽略（不排队、不超额）。同帧永远最多 120 + 60 个粒子。
- **节流**：burst 控制器级节流窗口 `120 ms`；窗口内的调用直接忽略，不消耗预算；只有实际生成粒子的调用才刷新节流时间戳。`count` 为非正数或非法时按默认数量/忽略处理。
- **形状**：
  - 花瓣 `petal`：两段贝塞尔泪滴/花瓣，随生命期旋转、缩放；
  - 萤火 `firefly`：径向渐变发光核心 + 透明外圈，叠加正弦明暗呼吸；不使用 `shadowBlur`；
  - 秋叶 `leaf`：带中脉的非对称叶形，翻滚角度振幅更大；
  - 雪花 `snow`：六向细线雪花与四角星芒混合，轻盈旋转。
- **顶部边饰**：`composer-cap.ts` 为四种形状手工生成 SVG 路径/渐变（`aria-hidden="true"`、`pointer-events: none`），按预设 id、形状、容器宽度、边饰颜色缓存键决定是否重建；`composerEdge: false` 时整个 SVG 隐藏。边饰为静态矢量图形，因此减少动态效果时仍可显示而不会运动。局部模式下边饰稍高出输入框上缘（容器可在卡片上保留内边距）；全屏模式不创建边饰。
- **快捷隐藏按钮**：真实 `<button type="button">`，带 `aria-label="隐藏点缀"` 与 `title`，含 SVG 图标和文字。局部模式下默认透明且 `pointer-events: none`，仅在宿主悬停 / 按钮键盘聚焦（`:focus-visible`）时淡入；`hover: none` 的触屏设备上常显。`showHideButton: false` 时整个按钮 `hidden`。点击按钮由模块自己执行 `updateConfig({ mode: 'off' })`。
- **主题监听**：`MutationObserver` 仅观察 `documentElement` 与 `body` 的 `data-theme` 属性；`matchMedia('(prefers-color-scheme: dark)')` 变化也会重取调色板。主题只影响模块自身的粒子与边饰配色，**不修改宿主页面主题**；Demo 负责同步切换自己的页面背景。
- **减少动态效果**：`matchMedia('(prefers-reduced-motion: reduce)')` 初始为真时停止 rAF、隐藏 Canvas、`getActiveSeason()` 仍返回预设；CSS 中取消隐藏按钮过渡。系统设置实时切换时会立即暂停/恢复，并更新边饰（保持静态）。打字和手动 burst 均不会生成粒子。
- **事件监听**：`inputEl` 的 `input` 与 `keydown`（单字符键、Backspace/Delete/Enter，忽略 Ctrl/Meta/Alt 组合键）触发；窗口 `resize`、`document.visibilitychange`、两种 `matchMedia` 的 `change`、`ResizeObserver`、`MutationObserver`、每 `60 000 ms` 检查一次跨日换季。所有监听和定时器都由 `destroy()` 解绑/清理。
- **样式**：[`src/styles.css`](src/styles.css) 中所有选择器均为 `.sa-` 前缀且没有全局元素选择器。视口 Canvas 的 `z-index` 默认为 `2147482000`（可通过 `--sa-viewport-z` 调整）以覆盖宿主 UI，但 `pointer-events: none` 保证不拦截交互，且 `aria-hidden`；悬浮「隐藏点缀」按钮始终为 `--sa-viewport-z + 1`，不会被粒子遮挡。局部 Canvas 仅覆盖 `composerEl` 的内边距盒。

---

## 10. 构建产物与无依赖说明

- `scripts/build.mjs` 仅使用 Node 内置模块（`node:fs`、`node:path`、`node:module`、`node:url`）。它用 `stripTypeScriptTypes` 逐文件擦除类型生成 `dist/esm/*.js`，移除相对导入后缀 `.js` 解析后打包为单文件 ESM 与 IIFE 全局包（`SeasonalAccents` 命名空间），并把 `src/styles.css` 复制为 `dist/seasonal-accents.css`。
- 全局包同时暴露 `window.SeasonalAccents.createSeasonalAccents` 与 `window.SeasonalAccents.default`。
- `tsconfig.json` 开启 `strict`、`noUncheckedIndexedAccess`、`noImplicitOverride`、`noUnusedLocals`、`noUnusedParameters` 等严格选项，`emitDeclarationOnly` 只生成 `.d.ts`；JS 产物完全来自 Node 的原生类型擦除。
- `package.json` 没有 `dependencies` / `peerDependencies`，只有 `devDependencies.typescript`（构建/类型检查期使用）。产物和 Demo 引用的 JS/CSS 不依赖任何第三方库。

---

## 11. 已知限制与待确认点

1. **仅浏览器 DOM**：`createSeasonalAccents()` 在 `window` / `document` 不存在的 SSR 环境中会抛出明确错误；请在 `useEffect` / `onMounted` / 浏览器脚本中调用。模块顶层导入本身是安全的（没有顶层 DOM 访问）。
2. **Canvas 2D 必需**：现代常青浏览器（Chromium、Firefox、Safari）均支持；若环境取不到 2D context，渲染器会安全跳过绘制，边饰与控制器仍可用，但不会有粒子。
3. **本地日历、无时区覆盖**：季节判定使用运行环境的本地时间与月/日，不读取服务端日期，也不提供自定义时区/手动日期注入参数。跨年窗口已按「起始月日大于结束月日」处理；`auto` 模式下季节切换最多延迟约 60 秒（跨日轮询间隔）。
4. **`customPresets` 不持久化**：只持久化 7 个用户字段；自定义预设与 `storageKey` 必须每次由宿主传入。不同标签页/窗口之间的 `storage` 事件不会自动同步（未监听）。
5. **`onConfigChange` 的触发范围**：仅用户主动配置变更触发；后台暂停/恢复、系统主题或减少动态效果变化、跨日自动换季不会调用回调。若宿主需要这些状态，请自行监听 `matchMedia`/`visibilitychange` 或轮询 `getActiveSeason()`。
6. **日期窗口与自定义优先级**：所有内置季节之间有空窗；自定义预设窗口与内置重叠时按解析顺序自定义优先。无法通过 `customPresets` 删除内置季节，只能覆盖其窗口或输入字段；无效字段回退基底而不是报错。
7. **颜色校验依赖 `CSS.supports`**：在缺少 `CSS.supports` 的极端环境中退化为基本格式校验；现代浏览器中按引擎支持的颜色语法校验（不支持的颜色会被过滤）。
8. **全屏 Canvas 的层级**：默认使用非常高的 `z-index`（`--sa-viewport-z: 2147482000`）以覆盖复杂宿主界面；这会创建自己的层叠上下文并位于页面绝大多数内容之上。悬浮隐藏按钮自动位于 `--sa-viewport-z + 1`，不需要单独调高。虽然 Canvas 不拦截指针事件，若宿主存在更高层级的弹窗/菜单，可以在 `html` / `body` 上设置 `--sa-viewport-z` 调整 Canvas 与悬浮按钮的层级，或改用 `composerEl` 局部模式。
9. **SVG 边饰与 `overflow`**：局部边饰为了表现高出输入框上沿的装饰，会向容器顶部外溢少许；建议宿主给 `composerEl` 留出相应内边距，或允许装饰超出。Demo 中给它保留了 18–20px 的顶部空间。
10. **构建需 Node ≥ 22.13**：运行时不要求 Node；仅从源码重建 `dist/` 时需要较新的 Node 以使用原生 `stripTypeScriptTypes`。仓库已附带构建好的 `dist/`，直接打开 Demo 或使用产物不需要运行构建。
11. **无障碍边界**：粒子与边饰是纯装饰（`aria-hidden`），隐藏按钮有可访问名称，但模块不提供读屏播报（没有 live region）；状态播报需要宿主/示例按需实现（Demo 的日志区使用 `role="log"`）。
12. **临时 E2E 验证未纳入项目脚本**：本次浏览器验证在临时目录用本机 Edge + Playwright 执行并人工查阅截图，没有向仓库新增 devDependency；Antigravity 若要在 CI 复跑浏览器验收，可考虑追加 Playwright 测试与脚本，待评审指示。

---

## 12. 验证清单（供评审对照）

- [x] `dependencies` 为空，源码仅使用浏览器标准 API 与 TypeScript 类型。
- [x] `strict` 类型检查通过；未使用 `any` 滥用（源码中无 `any`，类型断言仅用于安全边界）。
- [x] 四时默认日期窗口与跨年窗口（12/28、1/1 命中，1/2 不命中）单测覆盖。
- [x] 浅色 / 深色主题下四种粒子与边饰均可见；`data-theme` 与 `prefers-color-scheme` 两种来源都生效。
- [x] `dpr = Math.min(devicePixelRatio || 1, 2)`；DPR=2 浏览器实测 backing store 为 CSS 尺寸的 2 倍。
- [x] `visibilitychange` 暂停、恢复；`destroy()` 后 `cancelAnimationFrame` 且无遗留 DOM/监听。
- [x] 粒子循环无 `shadowBlur`（渲染器单测断言 `ctx.shadowBlur` 未被赋值，且未出现在循环绘制代码中）。
- [x] burst 节流 ≥ 120ms、瞬时上限 ≤ 60；环境粒子上限 120。
- [x] `prefers-reduced-motion: reduce` 下不运行 rAF、不生成粒子。
- [x] `localStorage` 读写全 `try/catch`，受限环境可运行且不抛异常。
- [x] 所有样式类 `.sa-` 前缀；Canvas `pointer-events: none`。
- [x] `npm test` 23/23；真实浏览器 E2E 20 组断言全过、0 console/page error。
- [x] Demo 离线零外链，直接打开 `demo/index.html` 即可验证；README 含原生 JS / React / Electron 集成与已知限制。
