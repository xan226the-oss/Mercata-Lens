# Mercata Lens 设计规范（Light Slate Design Language）

版本：1.1 · 2026年12月4日（v1.0 内容完整保留，本次为**增量升级**，见第 11 节）
适用范围：Mercata Lens 全部界面（六步研究路由 + /assistant 对话工作台）
规范来源：从 `src/app/styles.css`（1,896 行）、`src/agent/agent.css` 与组件实现中**提取的实际值**，非设想稿。任何界面改动以本规范为准。

---

## 1 设计原则

1. **证据优先**：界面呈现的每个数字都可回溯到原始数据行；来源边界（演示样本 / 用户上传）永远可见。
2. **克制的中性基调**：Light Slate 灰蓝色系承载 90% 界面；彩色仅用于状态语义。
3. **边界即设计**：数据范围、局限性、证据门槛是界面的一部分，不是脚注。
4. **无障碍为底线**：焦点环、role=alert、aria-selected、reduced-motion 均为强制项。

## 2 色彩系统

### 2.1 基础色板（:root 设计令牌）

| 令牌 | 值 | 用途 |
|---|---|---|
| `--color-canvas` | `#f4f6f8` | 应用画布底色 |
| `--color-surface` | `#ffffff` | 卡片/面板表面 |
| `--color-surface-subtle` | `#f8fafb` | 次级表面（悬停、锁定态） |
| `--color-border` | `#d8e0e6` | 全部描边（1px 统一） |
| `--color-ink` | `#24313e` | 主文字 |
| `--color-muted` | `#687586` | 次级文字、锁定项 |
| `--color-primary` | `#376d9e` | 主操作、激活态、焦点环 |
| `--color-primary-soft` | `#eaf1f7` | 主色软底（激活导航、助手消息） |

### 2.2 语义状态色（四 tone）

| Tone | 边框 | 底色 | 文字色 | 使用场景 |
|---|---|---|---|---|
| success | `#b8d8cd` | `#edf7f3` | `#2e7462` | 模块可用、导入成功、验收通过 |
| warning | `#ead4a3` | `#fff7e6` | `#9a6b1f` | 低样本警告、离群值提示、过期内容 |
| error | `#e6c1bc` | `#fdf0ef` | `#a4473d` | 阻塞问题、校验失败 |
| info | `#c9dbe9` | `#eaf1f7` | `#245578` | 中性说明、来源声明 |

状态一律通过 `status-banner--{tone}` 组件化呈现，禁止在业务代码中硬编码状态色。

### 2.3 用色纪律

- 彩色面积占比 ≤10%；正文与数据永远使用 ink/muted。
- 品牌主色深变体 `#245578`（激活导航文字）、`#285a87`（助手按钮文字）仅从组件样式引用。

## 3 字体系统

| 角色 | 字体栈 | 权重 | 字号 |
|---|---|---|---|
| 展示字体（品牌名、页面标题） | `Lora, Georgia, serif` | 600 | 20px（品牌）/ 24px（页头） |
| 正文与界面 | `IBM Plex Sans, system-ui, sans-serif` | 400/600 | 见下表 |

字号阶梯（styles.css 实际分布）：

| 字号 | 用途 | 出现频次 |
|---|---|---|
| 24px | 页面主标题 | 1 |
| 19–20px | 区块标题、品牌名 | 5 |
| 15–16px | 强调正文、面板标题 | 5 |
| 13–14px | **界面默认正文**、导航项 | 22 |
| 11–12px | 辅助说明、元数据、徽章 | 24 |
| 10px | 角标（如 nav 的 Open 提示） | 4 |

行高：全局 `line-height: 1.5`；助手对话区 `1.6`。
字距：品牌名 `-0.02em`。

## 4 尺寸与布局

### 4.1 应用骨架

- 布局：`grid-template-columns: 220px minmax(0, 1fr)`；侧栏 sticky 全高。
- 最小视口：320px；工作台内容区最大宽度 1440px 居中。
- 助手双栏：`minmax(0,1fr) minmax(0,1fr)`，gap 20px。

### 4.2 圆角与阴影

| 令牌 | 值 | 用途 |
|---|---|---|
| `--radius-sm` | 4px | 导航项、小按钮 |
| `--radius-md` | 8px | 卡片、面板 |
| `--shadow-subtle` | `0 8px 24px rgb(36 49 62 / 8%)` | 唯一阴影，用于浮层 |

### 4.3 间距节奏

面板内边距 22px；侧栏 28px/16px；对话消息块 16px。间距不使用统一 spacing token，以 4px 基数对齐。

## 5 组件规范（28 个 BEM 块）

命名法：BEM（`block__element--modifier`），共 117 个类、28 个块。

### 5.1 导航（research-nav）

- 项高 ≥42px；左图标列 24px + 序号圆徽 22px。
- 四态：默认 / hover（右移 2px + subtle 底）/ active（primary-soft 底 + 深色文字 600）/ locked（muted + "Evidence required" 尾标 + not-allowed）。
- 锁定项必须可见但不可点，并说明锁定原因（evidence-gate）。

### 5.2 状态横幅（status-banner）

- 结构：图标 + tone 标签（"成功:"/"警告:" 等固定前缀）+ 正文 + 可选 body 列表。
- 四 tone 见 2.2；带 `role=alert`（error 时）、`data-testid=status-banner-{tone}`。
- 助手区错误提示独立样式：1px danger 边框 + 14px 内边距。

### 5.3 对话工作台（agent-workspace）

- 消息：用户消息 neutral 底（#f5f7f9），助手消息 primary-soft 底（#eaf1f7），引用按钮 4px 边距。
- 过期消息：左侧 4px warning 竖线 + 缩进（`.agent-stale`）。
- 引用块：4px primary 左边线 + #f4f6f8 底，`white-space: pre-wrap` 保留原文格式。
- 窄屏（≤1024px）：双栏变单栏 + Dialogue/Evidence tab（`aria-selected` 反白）。
- 输入：textarea 垂直伸缩、min-height 70px；发送按钮 disabled 态 opacity .55。

### 5.4 数据展示组件

- metric-card / metric-item：精确计数 + 明示分母，禁止裸百分比。
- module-status：三态 available / incomplete / locked。
- evidence-drawer：原生计算过程披露（"这个数怎么来的"）。
- sample-distribution：等宽频段 + 贡献产品 ID。

## 6 交互状态总表

| 状态 | 视觉 | 交互约束 |
|---|---|---|
| hover | subtle 底 + border + 右移/变色 | 150ms ease |
| focus-visible | 3px primary 外环，offset 3px | 全局强制，助手面板 offset 5px |
| disabled | opacity .55 + not-allowed | 保持布局占位 |
| loading | 按钮禁用 + 进行中锁 | 不允许并发重复提交 |
| error | error tone 横幅 | 保留用户输入可重试 |
| locked | muted + 原因说明 | 可见不可点 |
| stale | warning 竖线 + 缩进 | 旧结果禁止冒充当前结果 |

动效：仅 background-color / border-color / color / transform 四类 150ms transition；`prefers-reduced-motion: reduce` 时禁用平滑滚动。

## 7 文案规范（双语言）

- 默认中文，`LanguageContext` 提供 zh/en 切换；界面关键位置双语并存。
- 数据范围声明为程序固定注入：「【数据范围：内置模拟样本，不代表真实市场】」。
- 状态横幅使用固定 tone 前缀词，保证扫描可读。
- 助手正文禁用阿拉伯数字与编号（统计数字只出现在确定性 UI 层）。

## 8 无障碍清单

- [x] 全局 focus-visible 环（3px primary）
- [x] 错误横幅 role=alert
- [x] Tab 切换 aria-selected
- [x] 窄屏 Dialogue/Evidence tab 焦点管理（h2 可聚焦）
- [x] prefers-reduced-motion 适配
- [x] 装饰图标 aria-hidden
- [x] `overflow-wrap: anywhere` 防长文本溢出
- [x] 表单控件 font: inherit 继承

## 9 断点

| 断点 | 变化 |
|---|---|
| ≤560px | 移动端紧凑布局 |
| ≤680px | 表格/卡片堆叠 |
| ≤900px | 侧栏与内容重排 |
| ≤1024px | 助手双栏变单栏 + tab |
| ≤1100/1180px | 工作台栅格收窄 |
| print | 打印样式（研究报告输出） |

## 10 维护规则

1. 新增颜色/字号必须先扩充本规范的令牌表，再在样式中引用；
2. 禁止内联样式携带颜色值（组件内布局类内联除外）；
3. 修改任何视觉令牌后必须跑 `npm test`（311 项含界面快照断言）；
4. 本规范与代码同步演进，以 git 提交记录为准。

---

## 11 v1.1 视觉升级（2026-12-04）

### 11.1 范围与硬约束

- **只动视觉层**：信息架构、文案、类名、`data-testid` 全部不变；v1.0 的可用性整改成果（P0/P1）与全部测试契约保持有效。
- **气质不变**：仍是克制的 Light Slate 研究报告风格，不引入新色相家族，不加渐变/霓虹/重阴影。
- **图表零依赖**：全部为 CSS + SVG 自绘，无图表库，bundle 不涨。
- 验证口径：325 项单测 + 10 项 e2e + `tsc --noEmit` + `vite build` 全绿；桌面 1440 与移动 390 双视口截图留档（`docs/graduation/ui-audit-2026-12-04/before|after/`）。

### 11.2 新增令牌（v1.0 令牌语义不变）

| 令牌 | 值 | 用途 |
|---|---|---|
| `--color-surface-sunken` | `#eef2f5` | 表头、凹陷区 |
| `--color-border-hairline` | `#e7edf2` | 卡片与内部分隔（比 `--color-border` 更轻） |
| `--color-border-strong` | `#c5d0da` | 控件描边、表头下边线 |
| `--color-primary-strong` | `#245578` | kicker、链接文字（此前为硬编码值） |
| `--shadow-card` | `0 1px 2px rgb(36 49 62 / 5%), 0 10px 28px rgb(36 49 62 / 6%)` | 页面卡 |
| `--shadow-raised` | `0 2px 6px rgb(36 49 62 / 8%), 0 18px 40px rgb(36 49 62 / 10%)` | 浮层（预留） |
| `--radius-lg` | 12px | 页面卡 |
| `--space-1..6` | 4/8/12/16/24/32px | 新增间距阶梯（存量仍用 4px 基数） |
| `--viz-track` | `#e8edf2` | 图表轨道 |
| `--viz-1..5` | `#376d9e / #2e7462 / #9a6b1f / #a4473d / #687586` | 图表序列色 |

### 11.3 三条层级规则

1. **抬升**：一页一卡（`.page` 用 `--radius-lg` + `--shadow-card`）；内层卡片只留 1px hairline 与极轻阴影，不再各自投影。
2. **节奏**：kicker 与卡片标签统一为 11px / 600 / `letter-spacing: 0.08–0.12em` 大写微字；大数字改用展示衬线（Lora）并启用 `tabular-nums`。
3. **状态可见**：状态不再只靠文字——用浅色底 + 状态色边框 + 状态胶囊（`passed/warning/blocked`）表达。

### 11.4 数据可视化规范

| 组件 | 形式 | 约束 |
|---|---|---|
| 证据就绪度 | 分段条（通过/警告/阻塞按数量占比） | 计数文字必须精确；条形 `aria-hidden`，不重复文案 |
| 分布（价格/评分/品牌） | 原生 `<progress>` 定制轨道与填充 | 元素数量与 `aria-label` 不变（测试依赖） |
| 权重分布 | 五段比例条 | 装饰性；精确值仍在带标签输入框与合计行 |
| 机会得分 | 0–100 横向条 | 装饰性；`Weighted total: N` 文本保持唯一 |
| 侧栏进度 | 六段状态条 + `n / 6` | 只放进度，原因与下一步留在顶部阶段条 |

#### 11.4.1 第二批可视化（2026-12-04 下午，机会页之后）

范围：机会页三件套（`HypothesisMatrix` / `ContributionStack` / `EconomicsBars`）+ 类目页两件 + 痛点页一件。全部为纯展示层，复用既有领域数据，**不新增任何业务计算**。

| 组件 | 形式 | 约束 |
|---|---|---|
| 假设矩阵 | 三假设 × 五维度表，单元格含 0–100 值 + 条 + 证据类型字母 | `testid` 用 `hypothesis-matrix`，**不得用 `opportunity-card-*` 前缀**（测试断言该前缀恰为 3） |
| 贡献堆叠 | 每假设一条五维堆叠条 + 排名徽章 | 渲染文案**不得出现 "score"**（`routes.test.tsx` 守卫 `/score/i`） |
| 经济性条 | 售价/成本/贡献三段条 + margin chip | 负贡献时必须显式画 `overrun` 红段 + 售价刻度 `marker` + 说明文案 |
| 价格-评分散点 | 纯 SVG，`viewBox` 0 0 680 300 | 无趋势线、无象限判断；坐标轴只覆盖样本观测区间并在文案中声明 |
| 品牌份额 / 属性覆盖 | 比例条（`aria-hidden`） | 计数与百分比原文保留；条形不重复既有文案 |
| 主题 × 情感热力 | 19 主题 × 3 情感矩阵，`--cell-intensity` 共享刻度 | 每格必须打印数字（不靠颜色单独传达）；**不得新增 `role="button"` / `checkbox`**（痛点页测试断言各为 7） |

三条从本批得到的具体教训：

1. **SVG 字号随 viewBox 缩放**。`viewBox` 680 宽在 390px 视口下缩放约 0.44，11px 标签实际约 5px 不可读。窄屏必须放大 viewBox 单位字号（本例 22px）并按 `nth-of-type(even)` 减半 x 轴刻度，否则放大后刻度相撞。
2. **宽表在窄屏需要最小宽度**。热力矩阵首列被压成逐词换行；给表格 `min-width: 460px` + 首列 `min-width: 150px`，让它在 `overflow-x: auto` 容器内横滑，而不是压缩。
3. **表格样式污染要靠特异性修**。v1.1 的 `.aspect-workbench th`（大写微标签）会命中热力矩阵的行头，导致主题名被全大写。用 `.aspect-workbench .topic-heatmap__table tbody th` 提特异性覆盖，只保留列头的大写处理。

#### 11.4.2 第三批可视化（2026-12-04 下午，决策页）

范围：决策页两件。动因是验证计划整页都是散文块加扁平 ID 列表，读者看不出最关键的结构。

| 组件 | 形式 | 约束 |
|---|---|---|
| 证据构成 `EvidenceBalance` | 支持/反对各一条按证据类型分段的堆叠条 + 逐类计数 | 计数必须与下方 ID 列表逐一对应；文案必须声明「更长的段不是更强的证据」 |
| 假设台账 `AssumptionLedger` | 三假设 × 五维度矩阵，单元格为 R/E/A 标记 + 计数 | 排名 `incomplete` 时**整块不渲染**（不能暗示结果）；未知前缀不臆造类型 |

本批暴露的一个真实结构发现（Demo 数据）：**7 条支持证据是 3 review + 1 economics + 3 assumption，而 3 条反对证据全部是 assumption**。扁平列表里看不出这一点，读者容易误以为反对意见建立在观测到的评论上。`EvidenceBalance` 在此条件下额外渲染一句说明：反对记录全是陈述性假设，应视为待回应的挑战，而非观测到的反证。

本批新增一条布局教训（第 4 条）：

4. **单列 grid 的隐式轨道是 `auto`，grid 项默认 `min-width: auto`**。给宽表设 `min-width` 后，这个宽度会沿 grid 链一路上溯，把整个文档撑过视口——本例 `.assumption-ledger__table` 的 520px 让 `documentElement.scrollWidth` 在 390px 下变成 606，e2e 的无横向溢出断言直接失败。修法是把轨道钉成 `grid-template-columns: minmax(0, 1fr)` 并给子项 `min-width: 0`，表格自己的 `min-width` 保留、在 `overflow-x: auto` 容器内横滑。**凡在 grid 容器里放带 `min-width` 的表格，都要检查这一条。**

### 11.5 无障碍实测对比度（WCAG AA）

| 组合 | 实测 | 结论 |
|---|---|---|
| `--color-primary-strong` on 白 | 7.94:1 | 通过 |
| passed 状态色 on 浅绿底 | 5.30:1 | 通过 |
| blocked 状态色 on 浅红底 | 5.51:1 | 通过 |
| muted 正文 on 白 | 4.69:1 | 通过 |
| 白字 on 主色（激活序号徽章） | 5.46:1 | 通过 |
| warning 状态色 on 浅黄底 | 4.49:1 | **临界**——新表面改用 `#855a17`（5.81:1） |

### 11.6 维护规则补充

5. 改动视觉层后必须同时跑 `npm test` 与 `npx playwright test`；e2e 曾在 2026-11-18 之后长期未跑，出现过陈旧断言（已修复），此后视觉改动一律双跑。当前基线：**344 单测 / 10 e2e**。
6. 新增可视化必须先确认不与既有 `getByText` / `getByRole` 严格模式断言冲突；装饰性图形一律 `aria-hidden` 且不重复既有文案。
7. **JSX 数组不得在 `<tbody>` / `<table>` 下留空白文本节点**。React 会对 `<tbody>` 下的空白文本节点发 hydration 警告，而 e2e 的 `assertRuntimeClean` 断言 console error 为空——一个多余空格就会让整套 e2e 变红。编辑已有 JSX 时注意不要在 `})}` 与 `</tbody>` 之间引入换行或空格。
8. 元素级截图不要用 `locator.screenshot()` 截高于视口的元素：它会滚动并拼接瓦片，实测在热力矩阵上产生顶部空白带并丢掉表头行，截出来的图与真实页面不符。做法是先 `setViewportSize` 到元素高度再截，截完还原。
