# 拾句分项预览

`player.template.html` 提供沙盒播放器。修改同目录的 JS 源文件后从仓库根目录运行 `python build.py`，生成可离线打开的独立 HTML。运行 `node check-collection.mjs` 检查收录字段、资源引用和中英文分项映射。

## 素材与演示范围

- `ui.js`、`motion.js`、`lp2.js`、`camera.js`、`artstyle.js` 和 `img/` 来自 [Motion Prompt](https://github.com/showheyohtaki/motion-prompt/tree/258f5f35016d1e2104aac9201f24df7a521cbe52/packs)，版权归 Shohei Ohtaki，MIT 授权见 [LICENSE](LICENSE)。保留作者 [第三方声明](THIRD-PARTY-NOTICES.md)。画风模块改为只读取所选画风及其底图。示例使用作者的演示对象、原始文字和画风对照图，展示技法，不代表每段文案的模型生成结果。
- `shots.js` 绘制四种镜头运动。`touch.js` 处理六种输入反馈，设备或沙盒不支持震动时只反馈开关状态。
- `tools.js` 使用浏览器原生控件演示布局、状态、卡片转场及渐变色。图标来自仓库中的 [Lucide](../icons/ATTRIBUTION.md)。演示没有加载提示词中所列的框架。
- `work.js` 展示本地练习和示例输入输出。查找计时使用当前浏览器中的样本数据，不代表项目收益。演示不会执行外部命令、调用模型、修改项目或安装插件。
- 文字与氛围动效和玻璃开关使用各条原有演示的 `part` 参数。选择完整原文可查看原有整组预览。
