# 拾句云端搭配

GitHub Pages 保留原来的本地推荐。只有部署成功并配置公开地址后，才显示云端开关。勾选时，用户主动提交的需求和语言会发往 Cloudflare。打开页面、切换语言和输入搜索词不发起推理。取消勾选恢复本地结果。

## 上线

1. 在项目根目录运行 `python build.py` 和 `node check-cloud.mjs`。先发布 GitHub Pages，确认 `assets/workflow-catalog.json` 可访问。
2. 在 Cloudflare 控制台确认专用账号使用 **Workers Free**。不要配置付费套餐、外部推理提供商或付费回退。免费上限由 Cloudflare 账户套餐执行，应用限流不能替代该上限。账号升级前先停用 Worker。
3. 运行 `npx --yes wrangler@4.177.0 login` 并完成授权。部署到新账号时按官方提示创建 workers.dev 子域。检查账号与同名服务，避免覆盖无关项目。
4. 运行 `npx --yes wrangler@4.177.0 deploy --config cloud/wrangler.jsonc`。在已确认的免费账号上运行 `node cloud/connect.mjs https://shiju-workflow.<子域>.workers.dev`，用一条公开示例验证真实推理。只有成功后才写入公开地址。
5. 发布 `assets/workflow-cloud.js` 和重新构建后的页面。浏览器核对云端开关和本地回退。任何账户密钥均不得写入仓库。

## 运维

- 在 `wrangler.jsonc` 的 MODEL 更换兼容 messages 和文本 JSON 响应的 Cloudflare 托管模型，重新部署并运行连接测试。其他接口格式只需修改 worker.mjs 的 infer 函数。每次更换前先核对免费套餐是否适用。
- 通用流程先规划 2 到 4 项有依赖的任务，再按任务交错召回至多 18 项候选，第二次推理负责分配工具。按互斥组过滤后最多展示两套组合。常见游戏和访谈任务先展示库内预设路线，再发送所选路线的公开条目 ID 和分工摘要，用一次推理补充项目示例和验收条件。其他路线按需点击细化。目录由 build.py 从公开资源生成，Worker 最多缓存五分钟。客户端仅在当前页面内存中缓存最多 32 个成功组合。无外部数据库。
- 每 IP 每分钟 5 次请求，边缘限流按节点执行。模型异常、结果不可信、18 秒超时等情况保留本地方案。遇到 429 时当前页面暂停新推理五分钟。免费额度与账号内其他服务共享。
- 紧急停用时在 Cloudflare 禁用该 Worker，再运行 `node cloud/connect.mjs off` 并重新构建发布。已有页面仍可本地推荐。
- 参考 [Workers AI 定价](https://developers.cloudflare.com/workers-ai/platform/pricing/) 与 [托管模型](https://developers.cloudflare.com/workers-ai/models/mistral-small-3.1-24b-instruct/)。
