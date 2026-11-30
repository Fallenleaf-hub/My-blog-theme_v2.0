# LeafBlog v2.0 · Apple / Craft Bento 极客博客与 Bento Studio CMS

基于 **Cloudflare Workers（Static Assets）+ Cloudflare KV + Hono + React 19 + Tailwind CSS + Vite** 打造的单仓一体化无服务器个人博客。

- **零代码全站可配置**：前台展示的个人身份、代表项目、装备清单、即时随想、代码脉冲、导航栏、社交链接、页脚与 SEO 均可在 `/admin` 网页后台可视化编辑，保存即实时生效。
- **纯网页沉浸式写作**：内置 Craft / Bear 风格双栏 Markdown 编辑器，原生支持 **KaTeX 数学公式**、**Mermaid 流程图**、**明暗自适应代码高亮**，以及**剪贴板粘贴/拖拽图片自动转 WebP 上传至 KV 媒体库**。
- **原生 KV 互动与配额保护**：自建评论审核/作者回复、文章与随想点赞、24 小时去重浏览量，内置针对 Cloudflare KV 免费版（1,000 次写入/天）的限流与软熔断保护。
- **完整 SEO 与一键灾备**：边缘动态注入 Open Graph / Twitter Card / JSON-LD，自动生成 `/sitemap.xml`、`/robots.txt`、`/rss.xml`，后台支持一键导出与恢复全站 JSON 备份。

---

## 本地开发

1. 安装依赖：
   ```bash
   npm install
   ```
2. 复制环境变量模板（本地默认管理员密码为 `admin`）：
   ```bash
   cp .dev.vars.example .dev.vars
   ```
3. 启动前后端一体化热更新服务：
   ```bash
   npm run dev
   ```
   - 前台首页：`http://localhost:5173/`
   - 后台登录：`http://localhost:5173/login`（默认密码 `admin`）

---

## 首次部署到 Cloudflare Workers

1. **创建全新 KV 命名空间**：
   ```bash
   npx wrangler kv namespace create LEAFBLOG_KV
   ```
   将返回的 `id` 填入 `wrangler.jsonc` 中的 `kv_namespaces[0].id`。

2. **配置生产环境 Secrets（严禁写入源码）**：
   ```bash
   npx wrangler secret put ADMIN_PASSWORD
   npx wrangler secret put AUTH_SECRET
   ```
   可选配置：
   - `GITHUB_TOKEN`：开启代码活跃热力图（GraphQL Contributions）自动同步。
   - `CF_ZONE_ID` / `CF_API_TOKEN`：开启后台额外的一键全网 Zone Cache Purge。

3. **构建并部署**：
   ```bash
   npm run deploy
   ```

4. **GitHub Actions 自动部署**：
   在仓库 **Settings → Secrets and variables → Actions** 中添加：
   - `CLOUDFLARE_ACCOUNT_ID`
   - `CLOUDFLARE_API_TOKEN`（具备 Workers 与 KV 编辑权限）

推送至 `main` 分支即自动完成类型检查、构建与 Cloudflare Workers 部署。
