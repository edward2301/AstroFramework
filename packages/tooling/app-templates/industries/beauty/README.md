# Beauty 行业模板

- `vertical.json`：美妆个护行业配置（配方/规格参数、工况维度、栏目映射、关键词分工与占位规则）；占位文件路径用 `__APP_ID__` 表示当前 App。
- `seed/`：生成新 App 时的中性起点内容（字典、页面条目、about）。`__APP_NAME__` / `__CONTACT_EMAIL__` 由生成器替换，页面与字典由运营按真实业务改写。
- 未包含真实域名、D1 ID、邮箱、Turnstile Secret 或品牌；上线前按 `ops/deploy/cloudflare/README.md` 补齐。
- 运营需补齐：品牌与公司信息、品类/型号/应用/案例/指南/FAQ/资料内容、真实 SEO 文案、公开资产（logo、og 图、页面图片）、D1 与 Secrets。
