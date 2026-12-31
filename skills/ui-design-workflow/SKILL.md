---
name: ui-design-workflow
description: Build, refine and audit a web interface using seven design skills. Use for UI 精修、去 AI 感、看板设计、交互打磨或上线前界面审查.
---

# UI 精修工作流

先定位用户最常做的一件事，记录入口、完成条件、品牌约束和不可改变的行为。已有页面先截取修改前的桌面和手机界面。新页面先确定内容与主操作。只审查时按以下顺序给出问题和修复建议，保持文件不变。

优先使用已有的同名技能，按下方来源核对，尤其注意 unslop 的作者。缺少时阅读对应说明并在当前项目内应用。无法访问时按下列步骤继续并列明限制。不要自动全局安装、上传项目或发布。项目规范和用户明确要求优先。

## 1 构建

用 taste-skill（design-taste-frontend）确定排版、密度和视觉重点，frontend-design 复用现有组件实现主路径。有指标或图表才用 dashboard-design 校对单位、时间范围、对比基准和缺失值。

## 2 精修

用 unslop 逐屏删除无意义的装饰和套卡，impeccable 复查层级、留白、对比度与文案，emil-design-eng 补齐悬停、按下、键盘焦点及减少动态效果时的反馈。

## 3 审查

按 web-design-guidelines 检查语义、键盘与表单。分别在 390 和 1440 像素宽度走通主路径，测试空白、加载与失败状态，修复后复测。

## 验收

对照同一数据和视口的前后截图，逐项列出问题、改动、验证结果及未验证项。保留原有路由、埋点和业务行为。不要把模拟数据当作真实数据。逐项注明实际调用、仅参考或跳过的技能及理由。

## 练习

用示例订单做一个库存看板。商品 A、B、C 的库存依次为 0、2、12，低库存阈值为 3。把缺货与低库存分开，点“需补货”只显示 A 和 B，清除筛选后恢复三行。键盘也能完成相同操作。

## 上游说明

- [unslop](https://github.com/heydamir/unslop/blob/main/skills/unslop/SKILL.md)
- [impeccable](https://github.com/pbakaus/impeccable/blob/main/.agents/skills/impeccable/SKILL.md)
- [taste-skill (design-taste-frontend)](https://github.com/Leonxlnx/taste-skill/blob/main/skills/taste-skill/SKILL.md)
- [frontend-design](https://github.com/anthropics/skills/blob/main/skills/frontend-design/SKILL.md)
- [emil-design-eng](https://github.com/emilkowalski/skills/blob/main/skills/emil-design-eng/SKILL.md)
- [web-design-guidelines](https://github.com/vercel-labs/agent-skills/blob/main/skills/web-design-guidelines/SKILL.md)
- [dashboard-design](https://github.com/abdiraimov-otabek/dashboard-design-skill/blob/main/skills/dashboard-design/SKILL.md)
