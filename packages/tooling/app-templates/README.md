# App 脚手架模板

供 `packages/tooling/add-app.mjs` 生成新 App 使用的机器模板，**不是**根目录 `templates/` 的运营内容填写模板（后者见 `templates/README.md`）。

## 结构

- `base/files/`：所有 App 共用的配置骨架（`package.json` / `tsconfig.json` / `astro.config.mjs` / `wrangler.toml` / `opencode.json` / 中性的 `site.json` 与 `organization.json`），含 `__APP_ID__`、`__APP_NAME__`、`__PAGES_PROJECT__`、`__SITE_URL__`、`__VERSION__`、`__CONTACT_EMAIL__` 等占位符。
- `industries/<template>/`：行业差异，含 `industry.json`、`vertical.json`、`seed/`（字典、页面条目、about 的中性起点）与各自说明 README。当前行业模板：[industrial](industries/industrial/README.md) · [beauty](industries/beauty/README.md)。新增行业只需增加目录（目录发现机制见 `add-app` 技能），不改生成器分支。

## 当前代码来源（方案 A）

生成器当前从参考 App（`--from`，默认取 app-registry 的 `default: true` App）复制页面代码与共享契约文件（`src/**`、`functions/**`、公共 `_headers` / `_redirects` 等），再替换 App 身份并使用本模板重建 `content/**` 与根配置；不复制参考 App 的真实业务内容、品牌、域名或 D1 ID。生成器参数、回滚与验收步骤见 `.opencode/skills/add-app/SKILL.md` 与 `docs/上手指南.md` §11。

后续如升级为方案 B，可把代码骨架快照放到 `base/files/` 并保持 `add-app` 命令与生成结果不变；迁移前需评估共享契约文件与现有 App 的漂移检测。

## 维护规则与上线补齐（公共清单，子模板 README 不重复）

- 模板不放真实域名、D1 ID、邮箱、Turnstile Secret 或品牌。
- `vertical.json` 字段结构必须与 `packages/core/src/config-schema.ts` 及现有 App 配置一致，不另造 Schema。
- 生成器校验占位符全部替换；新增占位符时同步更新 `packages/tooling/add-app.mjs` 的替换表与测试（禁止改动或残留 `__APP_*__` 等标记）。
- 生成后的新 App 运营需补齐：品牌与公司信息（`content/config/organization.json` 等）、各集合内容与 SEO 文案、公开图片资产，以及部署侧的 Pages 项目、D1（回填真实 `database_id`）、Secrets 与域名绑定；开放索引时再改 `noindex`（部署与占位 owner 见 `ops/deploy/cloudflare/README.md`）。
