# 无障碍检查清单

> 询盘表单已具备：可见标签、必填标记、`aria-invalid` / `aria-describedby` 字段级错误关联、
> `role="alert"` / `role="status"` + `aria-live` 状态播报、键盘可操作、错误字段自动聚焦。
> 本清单用于全站复核与后续回归。
>
> **已修代码缺口（2026-12-16）**：询盘「提交中」态已具备 `aria-busy`（提交按钮）+ `#quote-status` 的 `aria-live="polite"` 播报；分类页 tabs 已支持 Home/End；`.view-tab` 触控目标 ≥44px。运行期行为与静态结构由 `test:visual` 守护（本地与 CI 均阻断，见「重点页面走查 SOP」）。

## 通用

- [ ] 每页唯一 `<h1>`，标题层级不跳级。
- [ ] 语义化标签：`header` / `nav` / `main` / `section` / `footer` / `aside`。
- [ ] 跳转链接或页头导航可键盘到达，焦点顺序与视觉顺序一致。
- [ ] 交互元素有可见焦点样式（`:focus-visible`）。
- [ ] 链接文本可独立表意，避免「点击这里」。
- [ ] 颜色对比度达到 WCAG AA（正文 4.5:1，大字 3:1）。
- [ ] 图片有准确 `alt`；纯装饰图 `alt=""`。

## 表单

- [ ] 每个输入有 `<label for>` 关联。
- [ ] 必填项用 `*` 标记并在文案中说明。
- [ ] 错误提示关联到具体字段（`aria-invalid` + `aria-describedby`）。
- [ ] 提交中 / 成功 / 失败状态可被读屏播报（`aria-live`）。
- [ ] 失败后保留用户已填内容，提供重试。
- [ ] 触控目标 ≥ 44px（移动端）。

## 响应式

- [ ] 1440 / 1024 / 390 / 360px 无横向溢出。
- [ ] 1024px 以下侧栏回到常规流，不遮挡内容。
- [ ] 表格在窄屏有可读方案，不强制横向滚动才能获取核心信息。

## 验证方式

- 键盘走查：仅用 Tab / Shift+Tab / Enter / Space 完成一次询盘提交。
- 读屏抽查：用系统读屏确认错误提示与成功状态被播报。
- 自动化（已建）：`npm run test:visual` 对 Home / Home-zh / Products / Model / Category /
  Quote / Quote-zh / Section / 404 九类页面做桌面（1440×900）+ 移动（390×844）检查：
  页面可达、唯一 `<h1>` / `<main>`、skip link、`html[lang]`、图片 `alt`、表单控件标签、
  `tabindex`、无横向溢出。双 app 分别跑（`APP=beauty npm run test:visual`）。
  这些断言与视觉风格无关，不会因改版或换真实内容而失效。
- `test:visual` 增补的结构断言（同为阻断）：分类页 tabs 的 `aria-controls` / `aria-selected`、表格外层 `role="region" tabindex="0"` 可达名、询盘 `#quote-status` live region 存在；另有两条交互用例（mock API，不连真实后端）：tabs 的 Home/End/方向键焦点与选中态同步、提交中态 `aria-busy=true` 与播报文案在结束后复位。交互用例只在 desktop 视口跑一次。
- 像素级截图回归**暂不引入**：视觉未定稿时每次改版都要重做基准，对比退化为「验证刚改的样子」，
  且占位内容替换后基准全部作废。待视觉定稿后再加，那时才有防意外漂移的价值。
- `check:layout` 已用 Playwright chromium 重写，本地与 CI 同一实现；CI 在 checks 矩阵里对双 app 做
  1600 / 390 全站布局检查并阻断。本清单的键盘/读屏/对比度逐页走查仍不可由自动化替代。

## 重点页面走查 SOP（C5）

> 范围：重点页面优先——询盘表单、分类页 tabs、目录/对比表格、导航与 404；其余页面用第一节「通用」清单抽查（每 app 至少 2 页）。双 app（industry / beauty）× 双语言（en / zh）逐页执行。
> 结果只填文末「走查记录模板（真人填写）→ 正式记录表」：`结果` = 通过 / 不通过 / 不适用；`修复状态` = — / 已修复待复测 / 已复测通过 / 移交。

### SOP-0 准备与工具
- 视口：1440 / 1024 / 390 / 360px，另做 200% 浏览器缩放。
- 工具：浏览器原生 Tab / Shift+Tab / Enter / Space / 方向键；读屏 NVDA+Chrome（Windows）或 VoiceOver+Safari（mac）；DevTools 设备模式与拾色器；WebAIM Contrast Checker 或 axe DevTools。
- 前置：先 `npm run build -- --app <id>` 再 `npm run preview -- --app <id>`（或 CI 产物）；自动化基线见文末。
- 询盘成功态注意：`npm run preview` 只服务静态产物，**不执行 Pages Functions**，提交会拿到 404 进失败分支。故 SOP-1 的「提交中播报」「失败保留内容」在本地可验，但**「成功态播报」须在部署环境（Pages 预览/生产）测**；或本地用 `npx wrangler pages dev`（会跑 Functions）替代 preview——此时需在 app 根建 `.dev.vars` 并按 `docs/runbooks/secrets.md` 填值、**同时**设 `ENVIRONMENT=development` 与 `TURNSTILE_DEV_BYPASS=1`（代码层强约束，缺一不可），否则未配 secret 时询盘 API 会 503 拒绝（fail-closed）。

### SOP-1 询盘表单（`/contact/quote/`、`/zh/contact/quote/`）
| 操作步骤 | 工具 | 判定标准 | 记录写法 |
|---|---|---|---|
| 空表单直接提交 | 键盘 Enter | 显示必填错误；焦点落到首个错误字段；错误被读屏播报一次 | SOP-1 / 错误关联与聚焦 |
| 用 Tab 填完 model/qty/name/email 并提交（成功） | 键盘 + 读屏 | 全程键盘可达；提交中播报 `Sending…/正在发送…`；成功态播报一次；失败保留已填内容 | SOP-1 / 提交中播报与失败保留 |
| 听键名与必填标记 | 读屏 | 每个字段读出标签与 `*`；错误字段读出 `aria-describedby` 关联的错误文本 | SOP-1 / 读屏标签与必填 |

### SOP-2 分类页 tabs（`/products/category-a/`）
| 操作步骤 | 工具 | 判定标准 | 记录写法 |
|---|---|---|---|
| 焦点进 tablist，按 ←/→/Home/End | 键盘 | 焦点循环正确（Home→首、End→末、左右环绕）；焦点与 `aria-selected` 同步；读屏读出选中态 | SOP-2 / tabs 键盘同步 |
| 切换到「表格」视图再切回 | 键盘 Enter/Space | 对应 tabpanel 显示/隐藏正确；焦点不丢失 | SOP-2 / tabpanel 切换 |

### SOP-3 目录表格（`/products/`）
| 操作步骤 | 工具 | 判定标准 | 记录写法 |
|---|---|---|---|
| 390/360px 查看型号列表 | DevTools 设备模式 | ≤768px 行转卡片，核心信息无需横向滚动 | SOP-3 / 窄屏卡片化 |
| Tab 聚焦表格 region 后用方向键 | 键盘 | region 有可达名、可聚焦并可键盘滚动；卡片列名（data-label）可读 | SOP-3 / 表格键盘可达 |

### SOP-4 对比表格（分类页「表格」视图）
| 操作步骤 | 工具 | 判定标准 | 记录写法 |
|---|---|---|---|
| 查看 caption 与表头 | 读屏 + DevTools | caption 与表头 `scope` 关联可读；region 有可达名 | SOP-4 / caption 与表头 |
| 表格内横向滚动 | 键盘 | 表格内部可横滚，页面本身不产生横向溢出 | SOP-4 / 表内横滚 |

### SOP-5 导航与语言切换
| 操作步骤 | 工具 | 判定标准 | 记录写法 |
|---|---|---|---|
| 桌面从头 Tab 走导航 | 键盘 | 导航有 `aria-label`；焦点顺序与视觉一致；下拉 `focus-within` 可见 | SOP-5 / 桌面导航焦点 |
| 首页 header 白字压图、滚动后实底 | 拾色器 + WebAIM | overlay 白字压图与滚动后实底两种状态对比度均 ≥4.5:1（大字 ≥3:1） | SOP-5 / header 对比度 |
| 390/360px 展开移动菜单 | 键盘 Enter/Space | `details/summary` 可展开，焦点停留合理 | SOP-5 / 移动菜单键盘 |
| 切换 en/zh | 读屏 + 键盘 | 语言切换链接有 `aria-label`；目标页 `html lang` 正确、hreflang 对应 | SOP-5 / 语言切换 |

### SOP-6 404 与中文 404（`/definitely-missing/`、`/zh/definitely-missing/`）
| 操作步骤 | 工具 | 判定标准 | 记录写法 |
|---|---|---|---|
| 检查 en/zh 404 | 浏览器 + 读屏 | `html lang` 正确；中文 404 全站中文；无 canonical；`noindex, follow`；读屏读出 h1 | SOP-6 / 分语言 404 |

### SOP-7 其余页面通用抽查
用第一节「通用」清单（标题层级、语义标签、焦点样式、链接表意、对比度、图片 alt）对每个 app 至少 2 个未覆盖页面抽查，记一行汇总。

## 走查记录模板（真人填写）

> **用法**：下表已预填全部真人走查项。细分检查项（R1-1~R6-1）按 **4 种环境** 各占一行（`industry-en` / `industry-zh` / `beauty-en` / `beauty-zh`）；`R7`（通用抽查）与 `R8`（视口缩放）为 **app 级汇总**，只按 `industry` / `beauty` 各一行、不分语言。执行后逐行填「结果」「问题摘要」「修复状态」，并补「日期」。
> **判定标准**：见上文对应 SOP（`## 重点页面走查 SOP（C5）`）；`结果` = 通过 / 不通过 / 不适用；`修复状态` = — / 已修复待复测 / 已复测通过 / 移交。
> **记录纪律**：`不通过` 必填问题摘要（写清环境、复现步骤、期望 vs 实际），修复状态记 `已修复待复测`；复测通过时**另起一行**（同检查项、同环境）记 `通过` 与 `已复测通过`，原「不通过」行保留不删（可追溯）。自动化项不进此表（见「验证方式」与文末基线）。

### 填写示例（照此格式填，勿改正式表）

> 以下为**虚构数据，仅演示填写格式**，不是真实走查结论；请勿把示例里的问题当成已知缺陷。

| 日期 | 环境 | 检查项（对应 SOP） | 结果 | 问题摘要 | 修复状态 |
|---|---|---|---|---|---|
| 2026-12-17 | industry-en | R5-2 header 对比度（SOP-5） | 通过 | — | — |
| 2026-12-17 | beauty-zh | R1-1 空表单提交（SOP-1） | 不通过 | NVDA+Chrome：空表单回车后焦点仍在提交按钮，未落到首个错误字段；期望聚焦 `#q-model`（`QuoteBody.astro:285`）。复现：打开 /zh/contact/quote/，直接点提交。 | 已修复待复测 |
| 2026-12-18 | beauty-zh | R1-1 空表单提交（SOP-1） | 通过 | 复测上一行：修复后焦点落到 `#q-model`，读屏播报错误一次 | 已复测通过 |
| 2026-12-17 | industry-en | R5-4 语言切换（SOP-5） | 通过 | NVDA+Chrome：切换链接读出 `aria-label`，切到中文页后 `html lang=zh-CN`、hreflang 对应 | — |

> 示例要点：① 通过项「问题摘要」写 `—`、修复状态 `—`；② 不通过项必须写清**环境 + 工具 + 复现步骤 + 期望 vs 实际**，修复状态先记 `已修复待复测`；③ 复测通过**另起一行**（同检查项、同环境）记结果 `通过`、修复状态 `已复测通过`，保留原「不通过」行不删（可追溯）；④ 确实无需检查的项选 `不适用` 并说明原因。

### 正式记录表

| 日期 | 环境 | 检查项（对应 SOP） | 结果 | 问题摘要 | 修复状态 |
|---|---|---|---|---|---|
|  | industry-en | R1-1 空表单提交：必填错误 + 焦点落首个错误字段 + 读屏播报一次（SOP-1） | 待走查 |  | — |
|  | industry-zh | R1-1 空表单提交：必填错误 + 焦点落首个错误字段 + 读屏播报一次（SOP-1） | 待走查 |  | — |
|  | beauty-en | R1-1 空表单提交：必填错误 + 焦点落首个错误字段 + 读屏播报一次（SOP-1） | 待走查 |  | — |
|  | beauty-zh | R1-1 空表单提交：必填错误 + 焦点落首个错误字段 + 读屏播报一次（SOP-1） | 待走查 |  | — |
|  | industry-en | R1-2 键盘 Tab 填完并提交：全程可达 + 提交中播报 + 成功播报 + 失败保留内容（SOP-1） | 待走查 |  | — |
|  | industry-zh | R1-2 键盘 Tab 填完并提交：全程可达 + 提交中播报 + 成功播报 + 失败保留内容（SOP-1） | 待走查 |  | — |
|  | beauty-en | R1-2 键盘 Tab 填完并提交：全程可达 + 提交中播报 + 成功播报 + 失败保留内容（SOP-1） | 待走查 |  | — |
|  | beauty-zh | R1-2 键盘 Tab 填完并提交：全程可达 + 提交中播报 + 成功播报 + 失败保留内容（SOP-1） | 待走查 |  | — |
|  | industry-en | R1-3 读屏：字段标签与 `*` 必填标记 + 错误字段读出 `aria-describedby` 关联（SOP-1） | 待走查 |  | — |
|  | industry-zh | R1-3 读屏：字段标签与 `*` 必填标记 + 错误字段读出 `aria-describedby` 关联（SOP-1） | 待走查 |  | — |
|  | beauty-en | R1-3 读屏：字段标签与 `*` 必填标记 + 错误字段读出 `aria-describedby` 关联（SOP-1） | 待走查 |  | — |
|  | beauty-zh | R1-3 读屏：字段标签与 `*` 必填标记 + 错误字段读出 `aria-describedby` 关联（SOP-1） | 待走查 |  | — |
|  | industry-en | R2-1 tabs ←/→/Home/End：焦点循环 + 焦点与 `aria-selected` 同步 + 读屏选中态（SOP-2） | 待走查 |  | — |
|  | industry-zh | R2-1 tabs ←/→/Home/End：焦点循环 + 焦点与 `aria-selected` 同步 + 读屏选中态（SOP-2） | 待走查 |  | — |
|  | beauty-en | R2-1 tabs ←/→/Home/End：焦点循环 + 焦点与 `aria-selected` 同步 + 读屏选中态（SOP-2） | 待走查 |  | — |
|  | beauty-zh | R2-1 tabs ←/→/Home/End：焦点循环 + 焦点与 `aria-selected` 同步 + 读屏选中态（SOP-2） | 待走查 |  | — |
|  | industry-en | R2-2 卡片⇄表格切换：tabpanel 显示隐藏正确 + 焦点不丢失（SOP-2） | 待走查 |  | — |
|  | industry-zh | R2-2 卡片⇄表格切换：tabpanel 显示隐藏正确 + 焦点不丢失（SOP-2） | 待走查 |  | — |
|  | beauty-en | R2-2 卡片⇄表格切换：tabpanel 显示隐藏正确 + 焦点不丢失（SOP-2） | 待走查 |  | — |
|  | beauty-zh | R2-2 卡片⇄表格切换：tabpanel 显示隐藏正确 + 焦点不丢失（SOP-2） | 待走查 |  | — |
|  | industry-en | R3-1 目录表 390/360px：≤768px 行转卡片 + 核心信息无需横向滚动（SOP-3） | 待走查 |  | — |
|  | industry-zh | R3-1 目录表 390/360px：≤768px 行转卡片 + 核心信息无需横向滚动（SOP-3） | 待走查 |  | — |
|  | beauty-en | R3-1 目录表 390/360px：≤768px 行转卡片 + 核心信息无需横向滚动（SOP-3） | 待走查 |  | — |
|  | beauty-zh | R3-1 目录表 390/360px：≤768px 行转卡片 + 核心信息无需横向滚动（SOP-3） | 待走查 |  | — |
|  | industry-en | R3-2 Tab 聚焦表格 region + 方向键：可达名 + 可聚焦 + 可滚动 + 卡片列名可读（SOP-3） | 待走查 |  | — |
|  | industry-zh | R3-2 Tab 聚焦表格 region + 方向键：可达名 + 可聚焦 + 可滚动 + 卡片列名可读（SOP-3） | 待走查 |  | — |
|  | beauty-en | R3-2 Tab 聚焦表格 region + 方向键：可达名 + 可聚焦 + 可滚动 + 卡片列名可读（SOP-3） | 待走查 |  | — |
|  | beauty-zh | R3-2 Tab 聚焦表格 region + 方向键：可达名 + 可聚焦 + 可滚动 + 卡片列名可读（SOP-3） | 待走查 |  | — |
|  | industry-en | R4-1 对比表：caption 与表头 `scope` 关联可读 + region 有可达名（SOP-4） | 待走查 |  | — |
|  | industry-zh | R4-1 对比表：caption 与表头 `scope` 关联可读 + region 有可达名（SOP-4） | 待走查 |  | — |
|  | beauty-en | R4-1 对比表：caption 与表头 `scope` 关联可读 + region 有可达名（SOP-4） | 待走查 |  | — |
|  | beauty-zh | R4-1 对比表：caption 与表头 `scope` 关联可读 + region 有可达名（SOP-4） | 待走查 |  | — |
|  | industry-en | R4-2 对比表内横滚：表内可滚 + 页面无横向溢出（SOP-4） | 待走查 |  | — |
|  | industry-zh | R4-2 对比表内横滚：表内可滚 + 页面无横向溢出（SOP-4） | 待走查 |  | — |
|  | beauty-en | R4-2 对比表内横滚：表内可滚 + 页面无横向溢出（SOP-4） | 待走查 |  | — |
|  | beauty-zh | R4-2 对比表内横滚：表内可滚 + 页面无横向溢出（SOP-4） | 待走查 |  | — |
|  | industry-en | R5-1 桌面导航 Tab：`aria-label` + 焦点顺序与视觉一致 + 下拉 `focus-within` 可见（SOP-5） | 待走查 |  | — |
|  | industry-zh | R5-1 桌面导航 Tab：`aria-label` + 焦点顺序与视觉一致 + 下拉 `focus-within` 可见（SOP-5） | 待走查 |  | — |
|  | beauty-en | R5-1 桌面导航 Tab：`aria-label` + 焦点顺序与视觉一致 + 下拉 `focus-within` 可见（SOP-5） | 待走查 |  | — |
|  | beauty-zh | R5-1 桌面导航 Tab：`aria-label` + 焦点顺序与视觉一致 + 下拉 `focus-within` 可见（SOP-5） | 待走查 |  | — |
|  | industry-en | R5-2 header 对比度：白字压图 + 滚动后实底均 ≥4.5:1（大字 ≥3:1）（SOP-5） | 待走查 |  | — |
|  | industry-zh | R5-2 header 对比度：白字压图 + 滚动后实底均 ≥4.5:1（大字 ≥3:1）（SOP-5） | 待走查 |  | — |
|  | beauty-en | R5-2 header 对比度：白字压图 + 滚动后实底均 ≥4.5:1（大字 ≥3:1）（SOP-5） | 待走查 |  | — |
|  | beauty-zh | R5-2 header 对比度：白字压图 + 滚动后实底均 ≥4.5:1（大字 ≥3:1）（SOP-5） | 待走查 |  | — |
|  | industry-en | R5-3 移动菜单 390/360px：Enter/Space 展开 `details/summary` + 焦点停留合理（SOP-5） | 待走查 |  | — |
|  | industry-zh | R5-3 移动菜单 390/360px：Enter/Space 展开 `details/summary` + 焦点停留合理（SOP-5） | 待走查 |  | — |
|  | beauty-en | R5-3 移动菜单 390/360px：Enter/Space 展开 `details/summary` + 焦点停留合理（SOP-5） | 待走查 |  | — |
|  | beauty-zh | R5-3 移动菜单 390/360px：Enter/Space 展开 `details/summary` + 焦点停留合理（SOP-5） | 待走查 |  | — |
|  | industry-en | R5-4 语言切换 en↔zh：`aria-label` + 目标页 `html lang` 正确 + hreflang 对应（SOP-5） | 待走查 |  | — |
|  | industry-zh | R5-4 语言切换 en↔zh：`aria-label` + 目标页 `html lang` 正确 + hreflang 对应（SOP-5） | 待走查 |  | — |
|  | beauty-en | R5-4 语言切换 en↔zh：`aria-label` + 目标页 `html lang` 正确 + hreflang 对应（SOP-5） | 待走查 |  | — |
|  | beauty-zh | R5-4 语言切换 en↔zh：`aria-label` + 目标页 `html lang` 正确 + hreflang 对应（SOP-5） | 待走查 |  | — |
|  | industry-en | R6-1 en 404：`html lang=en` + 无 canonical + `noindex, follow` + 读屏读出 h1（SOP-6） | 待走查 |  | — |
|  | industry-zh | R6-1 zh 404：`html lang=zh-CN` + 全站中文 + 无 canonical + `noindex, follow` + 读屏 h1（SOP-6） | 待走查 |  | — |
|  | beauty-en | R6-1 en 404：`html lang=en` + 无 canonical + `noindex, follow` + 读屏读出 h1（SOP-6） | 待走查 |  | — |
|  | beauty-zh | R6-1 zh 404：`html lang=zh-CN` + 全站中文 + 无 canonical + `noindex, follow` + 读屏 h1（SOP-6） | 待走查 |  | — |
|  | industry | R7 其余页面通用抽查：每 app ≥2 页按「通用」清单（标题层级/语义/焦点/链接/对比度/alt）汇总（SOP-7） | 待走查 |  | — |
|  | beauty | R7 其余页面通用抽查：每 app ≥2 页按「通用」清单（标题层级/语义/焦点/链接/对比度/alt）汇总（SOP-7） | 待走查 |  | — |
|  | industry | R8 视口与缩放（SOP-0）：1440/1024/390/360px 无横向溢出、无遮挡；200% 缩放下内容可读可操作 | 待走查 |  | — |
|  | beauty | R8 视口与缩放（SOP-0）：1440/1024/390/360px 无横向溢出、无遮挡；200% 缩放下内容可读可操作 | 待走查 |  | — |

复测行：`不通过` 项修复后，在本表**末尾追加一行**（同检查项、同环境，日期填复测日，结果 `通过`、修复状态 `已复测通过`），原行保留；表行可继续往下加，不必受预填行数限制。

自动化基线：`APP=<id> npm run test:visual`（双 app 分别跑，结构断言与交互用例的当前范围见
`docs/上手指南.md` §2.2 的 `test:visual` 行与 `docs/开发框架设计.md` §8.4；用例数量与视口矩阵
以测试代码为准，不在此固化数字。交互用例仅 desktop 视口跑，mobile 按设计跳过）。

**C5 关闭条件**（写入 `docs/改进计划.md`）：① 提交中态 `aria-busy` + live region、`tabs Home/End`、`.view-tab ≥44px` 三处镜像已修且 build/test:visual 通过；② `test:visual` 增补断言双 app 全绿；③ 上述 SOP 对重点页面在双 app × 双语言逐页完成，记录表无未修复的「不通过」；④ `check:docs`、`git diff --check` 通过、三处镜像一致。其中 ③ 的读屏与真人对比度由运营/测试同学执行；本仓库交付手册、修正与自动化实测，不代填真人走查结论。
