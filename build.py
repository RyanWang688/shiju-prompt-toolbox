"""Embed the curated collection so index.html works offline as well as on a server."""
import json
import base64
from pathlib import Path
from urllib.parse import urlparse

root = Path(__file__).resolve().parent
items = json.loads((root / 'prompts.json').read_text(encoding='utf-8'))
assert isinstance(items, list)
ids = set()
for item in items:
    assert all(isinstance(item.get(k), str) and item[k].strip() for k in ('id', 'title', 'category', 'prompt'))
    assert item['id'] not in ids, 'Duplicate prompt id'
    ids.add(item['id'])
    assert item.get('kind', 'prompt') in ('prompt', 'skill', 'website')
    if item.get('kind') in ('skill', 'website'):
        assert isinstance(item.get('description'), str) and item['description'].strip(), 'Skill/website requires a brief purpose'
    if 'pricing' in item:
        assert item.get('kind') in ('skill', 'website') and item['pricing'] in ('free', 'paid', 'partial'), f"Invalid pricing for {item['id']}"
    if item.get('kind') == 'website':
        url = urlparse(item.get('source', ''))
        assert url.scheme in ('http', 'https') and url.netloc, 'Website requires a valid address'
    for field in ('officialUrl', 'repository', 'documentation'):
        if item.get(field):
            link = urlparse(item[field])
            assert link.scheme in ('http', 'https') and link.netloc, f'Invalid {field}'
    for preview in (item.get('preview'), item.get('cardPreview')):
        if not preview:
            continue
        assert preview['type'] in ('image', 'animation', 'video')
        path = (root / preview['src']).resolve()
        assert path.is_relative_to((root / 'assets').resolve()) and path.is_file()
# Standalone guide players keep the sandbox intact when opened from file://.
players = root / 'assets/guide-preview'
shell = (players / 'player.template.html').read_text(encoding='utf8')
for pack in sorted(players.glob('*.js')):
    code = pack.read_text(encoding='utf8')
    if pack.stem == 'artstyle':
        images = {'img/' + f.name: 'data:image/webp;base64,' + base64.b64encode(f.read_bytes()).decode()
                  for f in sorted((players / 'img').glob('*.webp'))}
        code = 'const embeddedImages=' + json.dumps(images) + ';' + code
    if pack.stem == 'tools':
        icons = {name: 'data:image/svg+xml;base64,' + base64.b64encode(
            (root / 'assets/icons' / (name + '.svg')).read_bytes()).decode()
            for name in ('bookmark', 'heart', 'layout-grid', 'globe')}
        code = 'const embeddedIcons=' + json.dumps(icons) + ';' + code
    assert '</script' not in code.lower()
    html = shell.replace('/* PLAYER_CODE */', code)
    pack.with_suffix('.html').write_text(html, encoding='utf8', newline='\n')

# Bundle procedural textures so the sandboxed player also works from file URLs.
atlas = root / 'assets/prompt-ui-atlas-scroll-16'
textures = {p.stem: 'data:image/webp;base64,' + base64.b64encode(p.read_bytes()).decode()
            for p in sorted(atlas.glob('*.webp'))}
assert {'glass', 'knot', 'ridge0', 'ridge1', 'ridge2', 'ridge3'} <= textures.keys()
atlas_html = (atlas / 'player.template.html').read_text(encoding='utf8')
(players / 'atlas16.html').write_text(
    atlas_html.replace('/* ATLAS_TEXTURES */{}', json.dumps(textures)),
    encoding='utf8', newline='\n')

import prompt_guides
prompt_guides.prepare(items)
data = json.dumps(items, ensure_ascii=False).replace('<', r'\u003c').replace('>', r'\u003e').replace('&', r'\u0026')
import sys
sys.path.insert(0, str(root))
import workflow_builder
workflow_data = workflow_builder.build(root, items).replace('<', r'\u003c').replace('>', r'\u003e').replace('&', r'\u0026')
template = (root / 'index.template.html').read_text(encoding='utf-8')
assert template.count('__PROMPTS__') == 1
assert template.count('__WORKFLOW__') == 1
(root / 'index.html').write_text(template.replace('__PROMPTS__', data).replace('__WORKFLOW__', workflow_data), encoding='utf-8')
print(f'Built index.html with {len(items)} prompts.')

# The Worker retrieves only published metadata, never full prompts or private data.
meta = {row['id']: row for row in json.loads(workflow_data)['items']}
catalog = [[i['id'], meta[i['id']]['st'], meta[i['id']].get('cg'),
            i['title'][:72], i.get('tags', '')[:100], i['description'][:150],
            meta[i['id']]['k'], ' '.join([i.get('category',''), i.get('en',{}).get('title',''),
                *i.get('topics',[]), *i.get('skillTopics',[])])[:180]]
           for i in items]
(root / 'assets/workflow-catalog.json').write_text(
    json.dumps(catalog, ensure_ascii=False, separators=(',', ':')), encoding='utf8')

# Night mode: regenerate the dark stylesheet from the light one so the two never drift apart.
import dark_theme
print(f'Wrote assets/dashboard-dark.css with {dark_theme.build(root)} dark selectors.')

# Cloud likes only accept ids listed in public.content_items. The sync-content-ids workflow applies this file on
# every push to main; it can also be run by hand in the Supabase SQL editor.
assert len(items) >= 20, 'Refusing to generate a content sync from an almost empty prompts.json'
sql_ids = ["'" + item['id'].replace("'", "''") + "'" for item in items]
id_list = ', '.join(sql_ids)
(root / 'supabase' / 'sync-content.sql').write_text(
    '-- Generated by build.py: mirrors prompts.json ids into public.content_items. Safe to re-run.\n'
    '-- New ids are added, removed ids are only marked inactive (likes are kept), returning ids are reactivated.\n'
    'begin;\n'
    '-- Guard: abort if this would deactivate more than 10 items and over 20% of the active ones, unless the\n'
    "-- session set shiju.allow_mass_deactivate = 'on' first.\n"
    'do $guard$\ndeclare dropping int; active_now int;\nbegin\n'
    f'  select count(*) into dropping from public.content_items where active and id not in ({id_list});\n'
    '  select count(*) into active_now from public.content_items where active;\n'
    "  if dropping > 10 and dropping * 5 > active_now and coalesce(current_setting('shiju.allow_mass_deactivate', true), '') <> 'on' then\n"
    "    raise exception 'Refusing to deactivate % of % active content items; set shiju.allow_mass_deactivate = on to confirm.', dropping, active_now;\n"
    '  end if;\nend\n$guard$;\n'
    'insert into public.content_items (id) values\n' + ',\n'.join(f'({i})' for i in sql_ids) + '\n'
    'on conflict (id) do update set active = true, updated_at = now() where not public.content_items.active;\n'
    'update public.content_items set active = false, updated_at = now()\n'
    f'where active and id not in ({id_list});\n'
    'commit;\n', encoding='utf-8', newline='\n')
print(f'Wrote supabase/sync-content.sql with {len(items)} content ids.')
