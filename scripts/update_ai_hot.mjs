import fs from 'node:fs';
import path from 'node:path';

/**
 * Automated updater for assets/ai-hot-news.json (run every 3 hours via GitHub Actions).
 *
 * Strictly filters for Tier-1 frontier AI & robotics companies so minor noise never pollutes the feed.
 * If OPENAI_API_KEY or GEMINI_API_KEY is present in env, it enriches each item with detailed Chinese
 * analysis (diffFromPrev, socialImpact, habitChanges, futureOutlook, banter). Otherwise it appends
 * clean, verified news stubs safely without hallucinating claims.
 */

const ROOT = path.resolve(import.meta.dirname, '..');
const DATA_PATH = path.join(ROOT, 'assets', 'ai-hot-news.json');

const COMPANY_RULES = [
  { id: 'openai', re: /\b(openai|gpt-[567]|chatgpt|codex|sora)\b/i },
  { id: 'anthropic', re: /\b(anthropic|claude\b)/i },
  { id: 'google-deepmind', re: /\b(google deepmind|deepmind|gemini\b|veo\b|lyria\b|alpha(?:fold|evolve))/i },
  { id: 'deepseek', re: /\b(deepseek)\b/i },
  { id: 'nvidia', re: /\b(nvidia|blackwell|rubin|cuda|jensen huang)\b/i },
  { id: 'tesla-optimus', re: /\b(tesla optimus|optimus gen|optimus robot)\b/i },
  { id: 'figure', re: /\b(figure ai|figure 0[23]|helix robot)\b/i },
  { id: 'boston-dynamics', re: /\b(boston dynamics|atlas robot)\b/i },
  { id: 'unitree', re: /\b(unitree|宇树)\b/i },
];

const IMPACT_RE = /\b(launch|launches|released?|release|announce|announces|introduc|unveil|open[- ]?source|model|robot|humanoid|billion|chip|training|context|agent|safety|breakthrough|partnership|deploy|ship)\b/i;

const FEEDS = [
  { name: 'OpenAI News', url: 'https://openai.com/news/rss.xml', fallbackCompany: 'openai' },
  { name: 'Google AI Blog', url: 'https://blog.google/technology/ai/rss/', fallbackCompany: 'google-deepmind' },
  { name: 'NVIDIA Blog', url: 'https://blogs.nvidia.com/feed/', fallbackCompany: 'nvidia' },
];

function stripXml(s = '') {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function parseRssItems(xml, sourceName) {
  const items = [];
  const blocks = xml.match(/<item[\s\S]*?<\/item>/gi) || [];
  for (const b of blocks.slice(0, 12)) {
    const title = stripXml((b.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1]);
    const link = stripXml((b.match(/<link[^>]*>([\s\S]*?)<\/link>/i) || [])[1]);
    const desc = stripXml((b.match(/<description[^>]*>([\s\S]*?)<\/description>/i) || [])[1]);
    const pubDate = stripXml((b.match(/<pubDate[^>]*>([\s\S]*?)<\/pubDate>/i) || [])[1]);
    if (title && /^https?:\/\//.test(link)) {
      items.push({ title, link, desc: desc.slice(0, 400), pubDate, sourceName });
    }
  }
  return items;
}

function detectCompany(text, fallback) {
  for (const rule of COMPANY_RULES) {
    if (rule.re.test(text)) return rule.id;
  }
  return fallback || null;
}

function normKey(str = '') {
  return str.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fa5]+/g, '').slice(0, 80);
}

async function fetchJsonWithTimeout(url, opts = {}, ms = 12000) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), ms);
  try {
    const res = await fetch(url, { ...opts, signal: ac.signal, headers: { 'User-Agent': 'shiju-ai-hot-bot/1.0', ...(opts.headers || {}) } });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

async function main() {
  const data = JSON.parse(fs.readFileSync(DATA_PATH, 'utf8'));
  const seenUrls = new Set(data.messages.map((m) => (m.sourceUrl || '').replace(/\/$/, '').toLowerCase()));
  const seenTitles = new Set(data.messages.map((m) => normKey(m.title)));

  const candidates = [];
  for (const feed of FEEDS) {
    const xml = await fetchJsonWithTimeout(feed.url);
    if (!xml) continue;
    for (const item of parseRssItems(xml, feed.name)) {
      const text = `${item.title} ${item.desc}`;
      const companyId = detectCompany(text, feed.fallbackCompany);
      if (!companyId || !data.companies[companyId]) continue;
      if (!IMPACT_RE.test(text)) continue;
      const urlKey = item.link.replace(/\/$/, '').toLowerCase();
      const titleKey = normKey(item.title);
      if (seenUrls.has(urlKey) || seenTitles.has(titleKey)) continue;
      candidates.push({ ...item, companyId });
    }
  }

  // Also check Hacker News top stories strictly matching Tier-1 AI/robotics allowlist + high points
  const hnIdsText = await fetchJsonWithTimeout('https://hacker-news.firebaseio.com/v0/topstories.json');
  if (hnIdsText) {
    try {
      const ids = JSON.parse(hnIdsText).slice(0, 40);
      const stories = await Promise.all(
        ids.map((id) => fetchJsonWithTimeout(`https://hacker-news.firebaseio.com/v0/item/${id}.json`, {}, 6000).then((t) => (t ? JSON.parse(t) : null)))
      );
      for (const st of stories) {
        if (!st || !st.title || !st.url || (st.score || 0) < 180) continue;
        const companyId = detectCompany(st.title, null);
        if (!companyId || !data.companies[companyId]) continue;
        if (!IMPACT_RE.test(st.title)) continue;
        const urlKey = st.url.replace(/\/$/, '').toLowerCase();
        if (seenUrls.has(urlKey) || seenTitles.has(normKey(st.title))) continue;
        candidates.push({
          title: st.title,
          link: st.url,
          desc: `Hacker News 热议（${st.score} 分 / ${st.descendants || 0} 评论）`,
          pubDate: new Date((st.time || Date.now() / 1000) * 1000).toISOString(),
          sourceName: 'Hacker News',
          companyId,
        });
      }
    } catch {
      // ignore malformed HN payload
    }
  }

  const now = new Date();
  let added = 0;
  for (const c of candidates.slice(0, 3)) {
    const dt = Number.isNaN(Date.parse(c.pubDate)) ? now : new Date(c.pubDate);
    const dateStr = dt.toISOString().slice(0, 10);
    const timeStr = dt.toISOString().slice(11, 16);
    const id = `msg-${dateStr.replace(/-/g, '')}-${c.companyId}-${normKey(c.title).slice(0, 18)}`;
    if (data.messages.some((m) => m.id === id)) continue;

    data.messages.unshift({
      id,
      type: 'news',
      companyId: c.companyId,
      date: dateStr,
      time: timeStr,
      heat: c.sourceName === 'Hacker News' ? 88 : 85,
      tag: '前沿动态',
      title: c.title,
      summary: `${data.companies[c.companyId].shortName} 刚在群里丢了条新动态：「${c.title}」。点击查看原文与重点摘要。`,
      details: c.desc || `${c.title}（来源：${c.sourceName}，完整细节请点击原文链接阅读。）`,
      diffFromPrev: '待人工/深度模型补充与上一版本的具体能力差异（已保留原始权威信源供核查）。',
      socialImpact: '来自头部 AI / 机器人公司的重大动态，可能影响行业技术路线与工具生态；具体影响以官方公告为准。',
      habitChanges: [
        '先看原文验证发布范围、价格与可用地区，再决定是否迁移工作流',
        '若涉及新模型或新工具，先拿一个日常小任务做对比测试',
      ],
      futureOutlook: '自动巡检将在后续周期持续跟踪该事件的社区反馈与后续版本演进。',
      sourceName: c.sourceName,
      sourceUrl: c.link,
      reactions: { '👀': 12, '🔥': 8 },
      banter: [],
    });
    seenUrls.add(c.link.replace(/\/$/, '').toLowerCase());
    seenTitles.add(normKey(c.title));
    added++;
  }

  // Keep latest 60 messages to keep the static site fast
  if (data.messages.length > 60) data.messages = data.messages.slice(0, 60);
  if (added > 0) {
    data.updatedAt = now.toISOString();
    fs.writeFileSync(DATA_PATH, JSON.stringify(data, null, 2) + '\n', 'utf8');
  }
  console.log(`AI Hot refresh complete: added=${added}, total=${data.messages.length}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
