"""Build selectable excerpts without changing the original bilingual prompts."""
import re

EFFECTS = {
    'prompt-codingai-motion-4-styles-11': [
        ('科技感标题轮播', 'Cycle technical headlines'),
        ('深色背景需要轻微动感', 'Add subtle motion to dark backgrounds'),
        ('产品视频切换章节', 'Transition between video chapters'),
        ('逐词强调宣传语', 'Highlight a tagline word by word')],
    'prompt-codingai-motion-4-styles-7': [
        ('从倒计时过渡到标题', 'Reveal a title after a countdown'),
        ('从单条数据展开到全局', 'Reveal a dashboard from a single metric'),
        ('短时间强调一个卖点', 'Emphasize a product feature'),
        ('演示多步操作', 'Walk through a product flow')],
    'prompt-mobile-feedback-microinteractions': [
        ('显示手指点中了哪里', 'Show the exact tap location'),
        ('让按钮有按下去的感觉', 'Give buttons physical depth'),
        ('确认设置已生效', 'Confirm a setting change'),
        ('提示保存成功', 'Confirm a save'),
        ('突出计数变化', 'Draw attention to a counter'),
        ('提示输入错误并保留内容', 'Flag invalid input without clearing it')],
}


def excerpts(key, raw, en):
    lines = [s for s in raw.splitlines() if s.strip()]
    parts = []

    def add(label, text, hint='', title='', **extra):
        assert label and text and text in raw, (key, label)
        parts.append(dict(label=label, title=title or label, hint=hint, text=text, **extra))

    if key.startswith('prompt-motion-prompt-') and key.endswith('-24'):
        group = None
        for line in lines:
            if line.startswith('## '):
                group = line[3:]
            if line.startswith('| [#'):
                cells = [s.strip() for s in line.strip('|').split('|')]
                assert group and len(cells) == (4 if en else 5)
                label = cells[1].strip('*')
                add(label, cells[-1], cells[-2], label if en else f'{label} · {cells[2]}', group=group)
        assert len(parts) == 24 and len({p['group'] for p in parts}) == 3
    elif key in EFFECTS:
        assert len(lines) == 1 + 2 * len(EFFECTS[key])
        for i, hints in enumerate(EFFECTS[key]):
            title = re.sub(r'^\d+\.?\s+', '', lines[1 + 2*i])
            add(title.split('（')[0], lines[2 + 2*i], hints[en], title)
    elif key == 'pastel-gradients':
        for row in lines[1:-1]:
            name, colors = row.split('#', 1)
            add(name.strip(), '#' + colors, lines[-1] if row.startswith('07 ') else
                ('Copy the two gradient stops.' if en else '复制这组渐变的起止色值。'))
        assert len(parts) == 8
    elif key == 'frontend-stack-consistency':
        labels = ('Principles', 'UI style', 'Icons', 'Motion', 'Layout', 'Drag and drop', 'State') if en else (
            '选型原则', '界面风格', '图标', '动画', '布局', '拖拽', '状态管理')
        assert len(lines) == len(labels)
        for label, text in zip(labels, lines):
            add(label, text)
    elif key == 'shared-element-transition':
        add('Scale' if en else '整体缩放', lines[0])
        add('Expand and return' if en else '连续展开与返回', lines[-1])
    elif key == 'glass-glow-theme-switch':
        heading = 'Reusable implementation prompt' if en else '可复用实现提示词'
        add('Implementation' if en else '完整实现', raw.split(heading)[1].strip())
        labels = ('Appearance', 'Interaction', 'Performance', 'Accessibility', 'Verification') if en else (
            '外观', '交互与光圈', '性能优化', '无障碍与交付', '验收')
        assert len(lines[lines.index(heading)+1:]) == len(labels)
        for label, text in zip(labels, lines[lines.index(heading)+1:]):
            add(label, text, 'For an existing toggle.' if en else '已有昼夜开关时，单独调整或检查这一项。')
    return parts


def prepare(items):
    for item in items:
        if item.get('kind', 'prompt') != 'prompt' or item.get('guide'):
            continue
        parts = excerpts(item['id'], item['prompt'], False)
        if parts:
            translations = excerpts(item['id'], item['en']['prompt'], True)
            if item['id'] == 'shared-element-transition' and item.get('refinement'):
                for rows, entry in ((parts, item), (translations, item['en'])):
                    for part in rows:
                        part['text'] += '\n\n' + entry['refinement']
            assert len(parts) == len(translations)
            item['guide'], item['en']['guide'] = parts, translations
