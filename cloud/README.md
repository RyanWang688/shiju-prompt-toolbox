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
- 每次构建从全部公开条目生成工作流索引和候选目录。目录含稳定 ID、阶段、互斥组、标题、标签、描述摘要、资源类型和中英文检索信息。所有领域共用一个入口，新增资源无需修改 Worker 或领域清单。发布后 Worker 缓存五分钟，已打开页面需刷新才能加载新索引。
- 用户主动提交后，先规划至多三个不同目标，再并行按路线从全库各检索至多 14 项候选，并生成 2 至 4 步。每次提交最多四次推理。检查资源编号、能力摘录、交接信息和互斥组。无效路线单独舍弃，相同资源组合去重。命中能力摘录不代表已经实际验证兼容性。游戏和访谈仍可显示额外的预设路线。
- 细化只发送当前需求、语言、该路线的公开 ID 和分工摘要，追加一次推理，不更换工具。每页最多缓存 32 次成功结果，不使用外部数据库。
- 每 IP 每分钟 5 次请求，边缘限流按节点执行。模型异常、结果不可信、24 秒超时等情况保留本地方案。遇到 429 时当前页面暂停新推理五分钟。免费额度与账号内其他服务共享。
- 紧急停用时在 Cloudflare 禁用该 Worker，再运行 `node cloud/connect.mjs off` 并重新构建发布。已有页面仍可本地推荐。
- 参考 [Workers AI 定价](https://developers.cloudflare.com/workers-ai/platform/pricing/) 与 [托管模型](https://developers.cloudflare.com/workers-ai/models/mistral-small-3.1-24b-instruct/)。
