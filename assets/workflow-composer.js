/* Shiju Workflow Studio: Evidence-ranked Project Stack Composer (zero external deps). */
(() => {
  'use strict';

  const esc = s => String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function createWorkflowStudio() {
    let cfg = null;
    let hostEl = null;
    let active = false;
    let indexById = new Map();
    let currentQuery = '';
    let currentRecipes = [];
    let openSwapKey = null; // `${recipeIdx}:${stepIdx}`
    let openShieldIdx = null;

    const RECIPE_PROFILES = [
      {
        badgeZh: '方案 01 · 优先推荐',
        badgeEn: 'Stack 01 · Recommended',
        subZh: '按需求相关性优先排序，只组合有匹配证据的条目',
        subEn: 'Ranked by relevance, using only items with matching evidence',
        kindBoost: { s: 1.18, w: 1.05, p: 0.92 },
      },
      {
        badgeZh: '方案 02 · 替代组合',
        badgeEn: 'Stack 02 · Pro Alternative',
        subZh: '优先尝试不同的核心工具；缺少合适条目的阶段保持空缺',
        subEn: 'Try another core tool; leave unsupported stages unfilled',
        kindBoost: { s: 1.22, w: 1.0, p: 0.95 },
      },
      {
        badgeZh: '方案 03 · 轻量组合',
        badgeEn: 'Stack 03 · Agile & Visual',
        subZh: '相关性优先，在同等匹配下略优先网站与提示词',
        subEn: 'Relevance first, with a small preference for websites and prompts',
        kindBoost: { s: 1.02, w: 1.18, p: 1.15 },
      },
    ];

    const STOP = new Set('ai a an the i we my our to for of in on with and or from is it want need make build create use tool tools project workflow learn learning study 学习 我想 想要 需要 一个 一些 帮我 工具 项目 工作 流程 可以 如何 怎么 进行 自动 智能 推荐 搭配 使用 实现'.split(' '));
    const normalize = text => String(text || '').normalize('NFKC').toLowerCase();
    function hasTerm(text, term) {
      if (/^[a-z0-9_.+-]+$/.test(term)) {
        const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        return new RegExp(`(^|[^a-z0-9])${escaped}(?=$|[^a-z0-9])`, 'i').test(text);
      }
      return text.includes(term);
    }
    function tokenizeQuery(query) {
      const q = normalize(query), tokens = new Set();
      for (const word of q.match(/[a-z0-9][a-z0-9_.+-]*/g) || []) if (!STOP.has(word) && word.length > 1) tokens.add(word);
      for (const dom of cfg.workflowData.domains || []) for (const kw of dom.kws) {
        if (!STOP.has(kw) && hasTerm(q, kw)) tokens.add(kw);
      }
      for (const term of q.match(/(?:机器|深度|强化)学习/g) || []) tokens.add(term);
      const clean = q.replace(/(?:机器|深度|强化)学习/g, ' ').replace(/我想要?|想要|需要|帮我|请问|如何|怎么|学习|使用|一个|一些|工具|项目|工作流|推荐|搭配|进行|可以/g, ' ');
      for (const seg of clean.match(/[\u4e00-\u9fff]{2,}/g) || []) {
        if (seg.length <= 8) tokens.add(seg);
        for (let n = 2; n <= 3; n++) for (let i = 0; i <= seg.length - n; i++) {
          const t = seg.slice(i, i + n);
          if (!STOP.has(t) && !/[的与和或及并了在我想要需个把为地得]/.test(t)) tokens.add(t);
        }
      }
      return [...tokens];
    }
    function itemText(item) {
      return [normalize(`${item.title || ''} ${item.en?.title || ''}`),
        normalize(`${item.tags || ''} ${item.en?.tags || ''}`),
        normalize(`${item.description || ''} ${item.en?.description || ''}`)];
    }
    // Separate the subject from request wording before scoring. "Python tutorial"
    // should not match unrelated tutorials, and "machine learning" is a field.
    function studySubject(q) {
      const request = q.replace(/^(?:(?:请问|请|我想要?|我要|我打算|想要|帮我|如何|怎么|推荐|从零开始|零基础|系统地?|快速|开始)\s*)+/, '')
        .replace(/^(?:(?:please|i (?:want|need) to|how (?:to|can i|do i)|help me|start)\s+)+/,'')
        .replace(/[。？?!.]+$/, '').trim();
      if (/^(?:机器|深度|强化|自主|资料)学习|^(?:machine|deep|reinforcement) learning\b/.test(request)) return null;
      const prefix = request.match(/^(?:学习(?!资料|工具|平台)|学会|自学|学(?!习|术|校|生|院|科|历|位|年|期|者|堂)|learn(?:ing)?\b|stud(?:y|ying)\b)\s*(.*)$/);
      const subject = prefix ? prefix[1] : request.match(/^(.+?)\s*(?:入门|教程|课程|学习|\b(?:tutorials?|courses?|learning))$/)?.[1];
      if (subject == null) return null;
      return subject.split(/[,，。;；]/)[0].replace(/^(?:一下|从零开始)\s*|\s*(?:入门|教程|课程|的?方法|的?工具|for beginners)$/g,'').trim();
    }
    // "无需学习 Blender" and "without learning Blender" describe a shortcut,
    // not a lesson. Keep affirmative clauses elsewhere in the same field.
    function teachingText(text) {
      return text.replace(/(?:无需|无须|不必|不用|不需要|免去|\b(?:without|no need to|do not need to|don't need to)\b)[^，。；,;!！?\n]*/g, ' ');
    }
    function teachesSubject(item, subject, direct) {
      if (!subject) return false;
      const [title, tags, description] = itemText(item).map(teachingText);
      // Require the topic in the educational resource's identity. A language
      // used to implement a tool or a GitHub star count is not its curriculum.
      const education = /练习|陪练|背单词|课程|教材|教程|教学|入门|\b(?:tutors?|courses?|tutorials?|lessons?|textbooks?|trainer|practice)\b/;
      if (education.test(title + ' ' + tags) && (hasTerm(title, subject) || hasTerm(tags, subject))) return true;
      const fields = [title, tags, description];
      // A language and skill are often separate tags, e.g. 英语学习 / 听力拼写.
      const focus = subject.match(/^英语(听力|口语|单词|阅读|写作|拼写)$/);
      if (focus && education.test(title + ' ' + tags) && (title + tags).includes('英语') &&
          fields.some(f => f.includes(focus[1]))) return true;
      return fields.some(field => direct.test(field));
    }
    function lessonPattern(subject) {
      const escaped = subject.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const topic = /^[a-z0-9_.+-]+$/.test(subject) ? '(?<![a-z0-9])' + escaped + '(?![a-z0-9])' : escaped;
      return new RegExp('(?:学习|练习|教授|学会|\\b(?:learn|study|course on|introduction to) )\\s*' + topic +
        '|' + topic + '\\s*(?:教程|课程|入门|教学|陪练|学习(?!资料)|(?:tutorials?|courses?|lessons?)\\b)');
    }
    // Teaching, learning and building a site have different deliverables.
    // Retain the subject even when it has zero hits in the index.
    function lessonRequest(q) {
      const text = q.replace(/(?:不要|不用|不需要|不做|排除|without\b|no\b)[^,，。;；]*/g, ' ').trim();
      const prefix = text.replace(/^(?:(?:我想要?|我要|想要?|请帮忙|请问|请|如何|怎么|帮我|给我|需要|我打算|我准备|i want to |please |help me )\s*)+/, '');
      const create = /^(?:做|制作|设计|准备|录制|开发|策划|编写|生成|安排|创建|拍|出|create\b|make\b|plan\b|record\b)/.test(prefix);
      const teach = /^(?:教(?:会|授)?(?!程|材|学)|teach\b)|教(?:小朋友|孩子|学生|儿童)|(?:^|\s)teach\b/.test(prefix);
      const marker = /教学|授课|备课|教案|公开课|示范课|(?:画画|绘画|美术|素描|简笔画|手绘|速写|水彩|油画|国画)课|\b(?:teaching|lesson plans?|prepare .+ lessons?)\b/;
      if (!teach && !marker.test(text) && !(create && /课程|教程|课件|网课|视频课|\b(?:lessons?|tutorials?|courses?)\b/.test(text))) return null;
      const topic = prefix
        .replace(/^(?:制作|设计|准备|录制|开发|策划|编写|生成|安排|创建|做|拍|出|create\b|make\b|plan\b|record\b|teaching\b|teach\b|教(?:会|授)?(?!学))\s*/, '')
        .replace(/^(?:一个|一套|一节|一堂|一份|一门|一些|一期|一段|a |an )/, '')
        .replace(/^(?:给|面向|适合|针对|为)?(?:零基础|初学者|新手|儿童|幼儿|小学生|学生|小朋友|孩子|少儿|kids |children |beginners )的?\s*/g, '')
        .split(/教学|入门课|网课|教案|教材|授课|备课|公开课|示范课|教程|课程|课件|视频课|[,，。;；!?？]|\b(?:lessons?|teaching|courses?|tutorials?)\b/)[0]
        .replace(/(?:的|入门|基础|零基础|在线|视频|课| for kids| for beginners)+$/,'').trim();
      const drawing = /画画|绘画|美术|素描|简笔画|速写|水彩|油画|国画|手绘|学画|画一|画小|\b(?:drawing|painting|sketching|draw|paint)\b/.test(topic)
        && !/^(?:我|自学|学习|学|教我|me |learn )|(?:ai|机器)\s*绘画|美术史|(?:网站|软件|平台|工具|app)$/.test(topic)
        && !/教我|teach me|绘画教学(?:网站|平台|软件)|画画教学(?:网站|平台|软件)/.test(text);
      const video = /视频|录屏|录制|微课|\b(?:video|record)\b/.test(text);
      const slides = /ppt|幻灯片|课件|slides/.test(text);
      const excluded = [...q.matchAll(/(?:不要|不用|不需要|不做|排除|without\b|no\b)([^,，。;；]*)/g)].map(m=>m[1]).join(' ');
      return {topic, drawing, video, slides, text, excluded};
    }

    // Explicit task capabilities override the general catalog stage only for
    // this request. Neither a generic course nor a drawing style is a lesson.
    function drawingRole(item, request) {
      const [title,tags,desc] = itemText(item).map(teachingText);
      const identity = title+' '+tags;
      if ((/白板|whiteboard/.test(request.excluded) && /白板|whiteboard/.test(identity)) ||
          (/ai|人工智能/.test(request.excluded) && /\bai\b|智能体/.test(identity)) ||
          request.excluded.split(/[^a-z0-9]+/).some(word=>word.length>2 && hasTerm(title,word))) return null;
      const role = (st,score,zh,en)=>({st,score,reasons:[cfg.getLang()==='en'?en:zh]});
      if (/白板|whiteboard/.test(identity) && /自由画笔|自由绘制|freehand/.test(desc))
        return role(1,100,'自由画笔 · 分步示范起形、轮廓和上色，每一步留一张示范图','Freehand board · demonstrate basic shapes, outlines and color in separate frames');
      if (/手绘风.*白板|白板.*手绘风/.test(identity) && /协作/.test(desc))
        return role(1,76,'协作白板 · 师生分区画草图，逐步对照纠正比例','Shared whiteboard · compare student and teacher sketches side by side');
      if (/课程生成|互动课堂/.test(identity) && /讲义/.test(desc) && /测验/.test(desc))
        return role(0,80,'讲义与测验 · 按学生年龄准备观察、示范、跟画和点评环节','Lesson materials · plan age-appropriate observation, demonstration, practice and feedback');
      if (request.slides && /可编辑 pptx/.test(identity) && /幻灯片/.test(desc))
        return role(2,85,'可编辑课件 · 每张示范图单独一页，标注笔顺和练习要求','Editable slides · one drawing step per slide with practice notes');
      if (request.video && /录屏/.test(title) && /录制/.test(desc) && /导出视频/.test(desc) &&
          /macos/.test(identity) && !/windows|安卓|linux|ipad|手机|android|iphone/.test(request.text))
        return role(3,70,'macOS 录屏 · 录制画笔操作，放大难点并导出视频','macOS recording · capture the drawing, zoom into details and export');
      return null;
    }
    function workflowMeta(item,intent) {
      const meta=indexById.get(item.id);
      if (!meta || !intent.drawingRoles) return meta;
      const role=intent.drawingRoles.get(item.id);
      return role ? {...meta,st:role.st} : null;
    }
    function detectIntent(query) {
      const q = normalize(query).trim(), domains = cfg.workflowData.domains || [];
      const buildingSite = /(开发|搭建|构建|制作|做|build|develop|create).*(网站|网页|应用|教学平台|website|frontend|(?<![a-z0-9])app\b)/i.test(q);
      const teaching = buildingSite ? null : lessonRequest(q);
      const subject = buildingSite ? null : teaching?.topic ?? studySubject(q);
      const drawingRoles = teaching?.drawing ? new Map() : null;
      if (drawingRoles) {
        for (const item of cfg.getItems()) {
          const role = drawingRole(item,teaching);
          if (role && indexById.has(item.id)) drawingRoles.set(item.id,role);
        }
        // A planner or recorder alone cannot demonstrate how to draw.
        if (![...drawingRoles.values()].some(role=>role.st===1)) drawingRoles.clear();
      }
      // Keep technical compounds intact: splitting 机器学习 into 机器 admits bots.
      const compound = /^(?:machine|deep|reinforcement) learning$/.test(q);
      const tokens = compound ? [q] : tokenizeQuery(subject ?? q);
      const texts = cfg.getItems().map(itemText);
      // Corpus frequency makes specific capabilities outrank ubiquitous implementation words.
      const weights = new Map(tokens.map(t => [t, Math.log(1 + texts.length / (1 + texts.filter(fields => fields.some(f => hasTerm(f, t))).length))]));
      let domainScores = domains.map(dom => {
        const hits = dom.kws.filter(kw => !STOP.has(kw) && hasTerm(q, kw));
        return { ...dom, score: hits.reduce((sum, kw) => sum + (weights.get(kw) || 1), 0) };
      }).filter(d => d.score > 0).sort((a, b) => b.score - a.score);
      if (buildingSite) {
        const frontend = domains.find(d => d.id === 'frontend');
        domainScores = [{ ...frontend, score: 100 }, ...domainScores.filter(d => d.id !== 'frontend')];
      }
      // No arbitrary default domain, and no inference from prompt bodies or repository boilerplate.
      if (teaching) domainScores = [{id:'teaching', score:100,
        zh: (teaching.drawing?'绘画':subject || '未指定学科')+(teaching.video?'教学视频':'教学'),
        en: (teaching.drawing?'Drawing':subject || 'Unspecified subject')+(teaching.video?' video lesson':' lesson')}];
      return { query: q, tokens, weights, teaching, drawingRoles, primary: domainScores[0] || null,
        secondary: domainScores[1]?.score >= domainScores[0]?.score * .65 ? domainScores[1] : null,
        allDomains: domainScores.slice(0, 2), buildingSite, learning: subject !== null, subject, lesson: subject ? lessonPattern(subject) : null };
    }
    function relevance(item, intent) {
      if (intent.drawingRoles) return intent.drawingRoles.get(item.id) || {score:0,reasons:[]};
      const fields = itemText(item);
      const hits = intent.tokens.filter(t => fields.some(f => hasTerm(f, t)));
      // Count a phrase once, rather than inflating scores with every overlapping Chinese bigram.
      const distinct = hits.filter(t => !hits.some(longer => longer.length > t.length && longer.includes(t)));
      // Explicit instruction in the description is stronger evidence than
      // an incidental mention, even in a small pool of similar resources.
      const lessonInDescription = intent.lesson?.test(teachingText(fields[2]));
      const scored = distinct.map(t => ({ term: t, score: (intent.weights.get(t) || 1) *
        (hasTerm(fields[0], t) || (lessonInDescription && t === intent.subject) ? 12 : hasTerm(fields[1], t) ? 9 : 5) }));
      scored.sort((a, b) => b.score - a.score);
      return { score: scored.reduce((sum, hit) => sum + hit.score, 0), reasons: scored.slice(0, 3).map(h => h.term) };
    }
    function scoreItemForIntent(item, meta, intent, kindBoost) {
      const match = relevance(item, intent);
      // Domain, preview completeness and content type can rank relevant tools; none can admit an unrelated tool.
      if (match.score < 8) return 0;
      if (intent.drawingRoles) return match.score;
      if (intent.teaching) {
        const evidence = itemText(item).map(teachingText).join(' ');
        return /授课|教案|备课|教学|教程|课程|教材|讲义|\b(?:teach|teaching|courses?|tutorials?|lessons?)\b/.test(evidence)
          && teachesSubject(item,intent.subject,intent.lesson) ? match.score : 0;
      }
      if (intent.primary && (meta.d?.[intent.primary.id] || 0) < 4) return 0;
      if (intent.learning && !teachesSubject(item, intent.subject, intent.lesson)) return 0;
      if (intent.buildingSite && (meta.d?.frontend || 0) < 6) return 0;
      const domainFit = intent.primary ? Math.min(8, meta.d?.[intent.primary.id] || 0) : 0;
      return (match.score + domainFit) * (kindBoost[meta.k] || 1);
    }

    function buildSingleRecipe(profile, intent, bannedCoreIds, bannedCoreGroups, usedAcrossFirst) {
      const items = cfg.getItems();
      const scoredByStage = [[], [], [], []];

      for (const item of items) {
        const meta = workflowMeta(item,intent);
        if (!meta) continue;
        const sc = scoreItemForIntent(item, meta, intent, profile.kindBoost);
        if (sc < 6) continue;
        const entry = { item, meta, sc };
        scoredByStage[meta.st]?.push(entry);
      }

      const relevanceFloor = Math.max(6, ...scoredByStage.flat().map(c => c.sc * .32));
      for (const bucket of scoredByStage) {
        bucket.splice(0, bucket.length, ...bucket.filter(c => c.sc >= relevanceFloor));
        bucket.sort((a, b) => b.sc - a.sc || a.item.id.localeCompare(b.item.id));
      }

      const usedIds = new Set();
      const usedCgs = new Set();
      const steps = [null, null, null, null];
      const isolatedConflicts = new Set();

      const pickForStage = (stIdx, diversifyCore = false) => {
        const pool = scoredByStage[stIdx];
        let chosen = null;

        // Pass 1: try fresh item + fresh conflict group (+ diversified core engine across recipes)
        for (const cand of pool) {
          if (usedIds.has(cand.item.id)) continue;
          if (cand.meta.cg && usedCgs.has(cand.meta.cg)) {
            isolatedConflicts.add(cand.meta.cg);
            continue;
          }
          if (diversifyCore && (bannedCoreIds.has(cand.item.id) || (cand.meta.cg && bannedCoreGroups.has(cand.meta.cg)))) {
            continue;
          }
          // Light novelty nudge across recipes for non-core stages
          if (!diversifyCore && usedAcrossFirst.has(cand.item.id) && pool.some(alt => !usedIds.has(alt.item.id) && !usedAcrossFirst.has(alt.item.id) && (!alt.meta.cg || !usedCgs.has(alt.meta.cg)) && alt.sc >= cand.sc * 0.72)) {
            continue;
          }
          chosen = cand;
          break;
        }

        // Pass 2: relax cross-recipe novelty if needed, NEVER relax within-recipe conflict group!
        if (!chosen) {
          for (const cand of pool) {
            if (usedIds.has(cand.item.id)) continue;
            if (cand.meta.cg && usedCgs.has(cand.meta.cg)) {
              isolatedConflicts.add(cand.meta.cg);
              continue;
            }
            if (diversifyCore && bannedCoreIds.has(cand.item.id)) continue;
            chosen = cand;
            break;
          }
        }

        if (!chosen) return;
        usedIds.add(chosen.item.id);
        if (chosen.meta.cg) usedCgs.add(chosen.meta.cg);

        steps[stIdx] = {
          stageIdx: stIdx,
          item: chosen.item,
          meta: chosen.meta,
          score: chosen.sc,
          reasons: relevance(chosen.item, intent).reasons,
          alternatives: [],
        };
      };

      // Pick Core Engine (stage 1) first to anchor the entire stack, then Plan (0), Polish (2), Ship (3)
      pickForStage(1, true);
      if (scoredByStage[1].length && !steps[1]) return {steps: []};
      pickForStage(0, false);
      pickForStage(2, false);
      pickForStage(3, false);

      const finalSteps = steps.filter(Boolean);
      // Compute alternatives AFTER every slot is filled. Earlier slots must not suggest
      // a replacement that is already selected or conflicts with a later slot.
      for (const step of finalSteps) {
        const others = finalSteps.filter(s => s !== step);
        step.alternatives = scoredByStage[step.stageIdx].filter(c => c.item.id !== step.item.id &&
          !others.some(o => o.item.id === c.item.id || (c.meta.cg && c.meta.cg === o.meta.cg))).slice(0, 4);
      }
      const skillCount = finalSteps.filter(s => s.meta.k === 's').length;
      const activeCgs = finalSteps.map(s => s.meta.cg).filter(Boolean);
      const hasConflict = new Set(activeCgs).size !== activeCgs.length;

      return {
        profile,
        steps: finalSteps,
        intent,
        relevanceFloor,
        missingStages: (intent.drawingRoles ? [1, ...(intent.teaching.slides?[2]:[]), ...(intent.teaching.video?[3]:[])] : [0, 1, 2, 3]).filter(st => !steps[st]),
        skillCount,
        isolatedConflictGroups: [...isolatedConflicts],
        conflictFree: !hasConflict,
      };
    }

    function synthesizeWorkflows(query) {
      const intent = detectIntent(query);
      const recipes = [];
      const bannedCoreIds = new Set();
      const bannedCoreGroups = new Set();
      const usedAcrossFirst = new Set();

      for (let i = 0; i < RECIPE_PROFILES.length; i++) {
        if (i && intent.drawingRoles) break; // Other boards are replacements, not new plans.
        const rec = buildSingleRecipe(
          intent.drawingRoles ? {...RECIPE_PROFILES[i],
            subZh:'绘画教学辅助工具，非现成课程。先定学生年龄与绘画主题，再备课和示范。',
            subEn:'Drawing lesson tools, not a ready-made course. Set the audience and subject before planning and demonstrating.'} : RECIPE_PROFILES[i],
          intent,
          i > 0 ? bannedCoreIds : new Set(),
          i === 1 ? bannedCoreGroups : new Set(),
          usedAcrossFirst
        );
        if (!rec.steps.length) continue;
        const uniqueIds = rec.steps.map(s => s.item.id).sort().join('|');
        if (recipes.some(r => r.steps.map(s => s.item.id).sort().join('|') === uniqueIds)) continue;
        // Avoid identical duplicate recipes
        const sig = rec.steps.map(s => s.item.id).join('|');
        if (recipes.some(r => r.steps.map(s => s.item.id).join('|') === sig)) continue;

        const coreStep = rec.steps.find(s => s.stageIdx === 1) || rec.steps[0];
        if (coreStep) {
          bannedCoreIds.add(coreStep.item.id);
          if (coreStep.meta.cg) bannedCoreGroups.add(coreStep.meta.cg);
        }
        rec.steps.forEach(s => usedAcrossFirst.add(s.item.id));
        recipes.push(rec);
      }
      return { intent, recipes };
    }

    function kindLabel(item) {
      if (item.kind === 'website') return cfg.getLang() === 'en' ? 'Website' : '实用网站';
      if (item.kind === 'skill') return 'Skill';
      return cfg.getLang() === 'en' ? 'Prompt' : '提示词';
    }

    function stageMeta(idx,intent) {
      if (intent?.drawingRoles) return {name: (cfg.getLang()==='en'
        ? ['Plan the lesson','Demonstrate drawing','Create slides','Record and export']
        : ['备课与练习设计','绘画分步示范','整理课件','录屏与导出'])[idx]};
      const st = cfg.workflowData.stages[idx] || cfg.workflowData.stages[1];
      return cfg.getLang() === 'en'
        ? { name: st.en, hint: st.hintEn }
        : { name: st.zh, hint: st.hintZh };
    }

    function conflictText(cgId) {
      const meta = cfg.workflowData.conflictGroups?.[cgId];
      if (!meta) return '';
      return cfg.getLang() === 'en' ? meta.en : meta.zh;
    }

    function buildShell() {
      const lang = cfg.getLang();
      const presets = cfg.workflowData.presets || [];
      hostEl.innerHTML = `
        <section class="wf-hero" id="wfHero">
          <div class="wf-beam" aria-hidden="true"></div>
          <div class="wf-hero-head">
            <div>
              <h2 class="wf-title" data-wi="描述你的项目需求，搭配相关工具与工作流"></h2>
              <p class="wf-sub" data-wi="基于收录内容的标题、标签与用途匹配；只组合相关工具，缺少的阶段保持空缺，并检查已知互斥规则。"></p>
            </div>
          </div>
          <form class="wf-form" id="wfForm">
            <div class="wf-input-wrap">
              <svg class="wf-input-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l1.9 5.6L19.5 10.5l-5.6 1.9L12 18l-1.9-5.6-5.6-1.9 5.6-1.9L12 3z"/></svg>
              <input id="wfInput" type="search" autocomplete="off" value="${esc(currentQuery)}" placeholder="${esc(cfg.tr('例如：我想做口播视频剪辑，自动加字幕并发布；或开发一个高颜值 React 后台…'))}" aria-label="${esc(cfg.tr('输入你的项目工作需求'))}">
              <button type="submit" class="primary wf-submit" id="wfSubmit">${esc(cfg.tr('生成搭配'))}</button>
            </div>
          </form>
          ${window.SHIJU_WORKER ? '<div style="display:flex;gap:8px 16px;flex-wrap:wrap;align-items:center;font-size:13px;margin:10px 0"><label><input type="checkbox" id="wfCloud" checked> <span id="wfCloudLabel"></span></label><span id="wfCloudStatus" role="status"></span></div>' : ''}
          <div class="wf-presets" id="wfPresets" role="group" aria-label="${esc(cfg.tr('快捷场景'))}">
            ${presets.map(p => `<button type="button" class="wf-preset-chip" data-wf-preset="${esc(p.id)}">${esc(lang === 'en' ? p.en : p.zh)}</button>`).join('')}
          </div>
        </section>
        <div class="wf-diagnosis" id="wfDiagnosis" aria-live="polite"></div>
        <div class="wf-recipes" id="wfRecipes"></div>
      `;
      translateStatic();
      bindEvents();
    }

    function translateStatic() {
      if (!hostEl) return;
      const lang = cfg.getLang();
      hostEl.querySelectorAll('[data-wi]').forEach(el => {
        el.textContent = cfg.tr(el.dataset.wi);
      });
      const input = hostEl.querySelector('#wfInput');
      if (input) {
        input.placeholder = cfg.tr('例如：我想做口播视频剪辑，自动加字幕并发布；或开发一个高颜值 React 后台…');
        input.setAttribute('aria-label', cfg.tr('输入你的项目工作需求'));
      }
      const submit = hostEl.querySelector('#wfSubmit');
      const label=hostEl.querySelector('#wfCloudLabel');
      const intro=hostEl.querySelector('.wf-sub');
      if(intro&&label) intro.textContent=lang==='en'?'Describe the outcome and constraints. Cloud AI plans the steps, tools and handoffs.':'写下想做的成品、已有素材和限制。云端 AI 会按不同目标规划路线。选一条查看每步产出、协作限制和验收方法。';
      if (label) label.textContent=lang==='en'?'Cloud AI · Submit sends this description to Cloudflare. Omit sensitive information.':'云端 AI · 提交时将需求发送至 Cloudflare，请勿填写敏感信息';
      if (submit) submit.textContent = cfg.tr('生成搭配');
      const presetsBox = hostEl.querySelector('#wfPresets');
      if (presetsBox) {
        presetsBox.setAttribute('aria-label', cfg.tr('快捷场景'));
        const presets = cfg.workflowData.presets || [];
        presetsBox.querySelectorAll('[data-wf-preset]').forEach(btn => {
          const p = presets.find(x => x.id === btn.dataset.wfPreset);
          if (p) btn.textContent = lang === 'en' ? p.en : p.zh;
        });
      }
    }

    // Only explicit requests from the workflow form may leave the browser.
    const memory=new Map();
    let pending=null, cooldown=0;
    function cloudStatus(zh='',en='') {
      const statusEl=hostEl?.querySelector('#wfCloudStatus');
      if (statusEl) statusEl.textContent=cfg.getLang()==='en'?en:zh;
    }
    function cancelCloud() {
      pending?.abort();
      pending=null;
      cloudStatus();
    }
    function checkedRecipe(result,intent) {
      if (!Array.isArray(result?.steps)||result.steps.length<2||result.steps.length>4||
          typeof result.goal!=='string'||!result.goal.trim()||result.goal.length>100) return null;
      const items=new Map(cfg.getItems().map(item=>[item.id,item]));
      const ids=new Set(),groups=new Set(),stages=new Set(),steps=[];
      for (const {id,stage,why,task,output,basis} of result.steps) {
        const item=items.get(id), meta=item && workflowMeta(item,intent);
        if (![task,output].every(v=>typeof v==='string'&&v.trim()&&v.length<=120&&!/https?:|[<>\r\n]/i.test(v))) return null;
        if (!meta||!Number.isInteger(stage)||stage<0||stage>3||stages.has(stage)||
            (meta.cg && groups.has(meta.cg)&&!ids.has(id))||typeof why!=='string'||!why.trim()||why.length>180||
            /https?:|[<>\r\n]/i.test(why)) return null;
        // Do not override explicit subject, platform, drawing or website constraints.
        if (intent.learning && !scoreItemForIntent(item,meta,intent,{})) return null;
        if (intent.drawingRoles && stage!==meta.st) return null;
        ids.add(id); stages.add(stage); groups.add(meta.cg);
        steps.push({item,meta,stageIdx:stage,task,output,basis:typeof basis==='string'?basis.slice(0,80):'',reasons:[why],alternatives:[]});
      }
      if(intent.buildingSite&&!steps.some(s=>s.meta.d?.frontend>=6||/全栈开发|前端开发/.test(s.item.tags)))return null;
      if (ids.size<2||!stages.has(1)) return null;
      if (intent.drawingRoles && [...intent.drawingRoles.values()].some(role=>!stages.has(role.st))) return null;
      return {cloud:true,profile:{badgeZh:'AI 工作流',badgeEn:'AI workflow',subZh:result.goal,subEn:result.goal},
        steps:steps.sort((a,b)=>a.stageIdx-b.stageIdx),intent,conflictFree:true,isolatedConflictGroups:[],
        missingStages:[],skillCount:steps.filter(s=>s.meta.k==='s').length};
    }
    async function refine(intent,route) {
      const query=currentQuery, lang=cfg.getLang();
      if (!window.SHIJU_WORKER || !hostEl.querySelector('#wfCloud')?.checked || !query) return;
      const track=route?.steps.map(s=>s.item.id);
      const key=JSON.stringify({query,lang,track,brief:route?.steps.map(s=>(s.task+' → '+s.output+' · '+s.reasons[0]).slice(0,220))});
      const cached=memory.get(key);
      if (!cached && (Date.now()<cooldown || query.length>500)) {
        cloudStatus('当前使用本地推荐','Using local suggestions');return;
      }
      const request=pending=new AbortController();
      const timer=setTimeout(()=>request.abort(),24000);
      cloudStatus('正在拆解目标、搭配工具，先显示本地推荐…','Refining local suggestions…');
      try {
        let result=cached;
        if (!result) {
          const res=await fetch(window.SHIJU_WORKER+'/recommend',{method:'POST',headers:{'Content-Type':'application/json'},
            credentials:'omit',referrerPolicy:'no-referrer',signal:request.signal,body:key});
          if (pending!==request) return;
          if (res.status===429) cooldown=Date.now()+300000;
          if (!res.ok) throw Error('offline');
          result=await res.json();
        }
        if (pending!==request||request.signal.aborted) return;
        if(track){
          const clean=v=>typeof v==='string'&&v.trim()&&v.length<=180&&!/[<>\r\n]|https?:/i.test(v);
          if(!currentRecipes.includes(route)||JSON.stringify(result.track)!==JSON.stringify(track)||
              !clean(result.goal)||!clean(result.check)||!Array.isArray(result.actions)||
              result.actions.length!==track.length||!result.actions.every(clean))throw Error('invalid');
          if(!cached){if(memory.size>=32)memory.delete(memory.keys().next().value);memory.set(key,result)}
          route.profile.subZh=route.profile.subEn=result.goal+' · '+route.profile.subZh;
          route.personalized=true;
          route.steps.forEach((step,i)=>{step.reasons.push(result.actions[i])});
          route.check=result.check+' '+route.check;
          renderRecipesDOM(false);
          cloudStatus('已按项目细化路线 · 其他路线可单独细化','Personalized route · select another to refine');
          return;
        }
        const recipes=[];
        for(const candidate of [result,...(Array.isArray(result.alternatives)?result.alternatives.slice(0,2):[])]){
          const rec=checkedRecipe(candidate,intent);
          if(!rec||![candidate.title,candidate.note,candidate.check].every(v=>typeof v==='string'&&v.trim()&&v.length<=180))continue;
          rec.profile.badgeEn=rec.profile.badgeZh=candidate.title;
          rec.check=candidate.check;rec.note=candidate.note;rec.generated=true;
          recipes.push(rec);
        }
        if(!recipes.length)throw Error('invalid');
        if (!cached) {
          if (memory.size>=32) memory.delete(memory.keys().next().value);
          memory.set(key,result);
        }
        const label={zh:'按项目目标规划',en:'Planned for this project'};
        renderResults(false,{intent:{...intent,allDomains:[label]},recipes});
        cloudStatus('已按执行顺序搭配 · 取消勾选可看本地方案','AI workflow · uncheck to restore local results');
      } catch {
        if (pending===request) cloudStatus(cooldown>Date.now()?'云端已限流或额度用完，已切回本地推荐':'云端未返回可用组合，已保留本地推荐','Cloud unavailable or no valid matches. Showing local results.');
      } finally {
        clearTimeout(timer);
        if (pending===request) pending=null;
      }
    }

    // Editorial specializations reuse real catalog entries and survive cloud outages.
    function projectRoutes(query,intent) {
      if(intent.drawingRoles||intent.learning||intent.buildingSite)return [];
      const game=/游戏|game\b/i.test(query)&&/做|制作|开发|设计|建模|原型|动捕|美术|动作捕捉|build|create|make|develop|design/i.test(query)&&
        !/游戏(?:视频|直播|剪辑|攻略|网站|测评|广告|宣传片)|不要游戏|不做游戏|game (?:video|review|trailer)/i.test(query);
      const interview=/访谈|口播|interview/i.test(query)&&/剪|短片|短视频|视频|clip|edit/i.test(query);
      if(!game&&!interview)return [];
      const en=cfg.getLang()==='en',items=new Map(cfg.getItems().map(i=>[i.id,i])),routes=[];
      const excluded=[...query.matchAll(/(?:不要|不用|排除|不做|不需要|without |no )([^，,。；;]+)/gi)].map(m=>m[1].toLowerCase()).join(' ');
      const add=(title,brief,check,note,rows)=>{
        const steps=rows.map(([id,task,why,output],stage)=>({id,stage,task,why,output}));
        if(steps.some(({id})=>!items.has(id)||excluded.split(/[^a-z0-9]+/).some(w=>w.length>=3&&id.replaceAll('-','').includes(w))))return;
        const rec=checkedRecipe({goal:brief,steps},intent);
        if(!rec)return;
        rec.curated=true;rec.check=check;rec.note=note;
        rec.profile.badgeZh=rec.profile.badgeEn=title;
        routes.push(rec);
      };
      if(interview&&!game){
        if(/不用字幕|不要字幕|without subtitles/i.test(query))return [];
        add(en?'Interview · transcript edit':'访谈剪辑 · 从逐字稿到短片',en?'Start with a source recording. Edit by meaning before polishing captions.':'已有访谈素材，先按语义选段，再处理字幕和节奏。',
          en?'Check speaker names, clip boundaries and caption sync.':'逐条回看开头和结尾，核对人名、字幕同步与原意。',en?'Use a single editor.':'剪辑主工具只用一套，避免重复切片和字幕漂移。',[
          ['website-whisperx',en?'Transcribe':'转写定位',en?'Transcribe the source and verify speaker changes.':'对原片做带时间戳转写，抽查说话人切换和专有名词。',en?'Timed transcript':'带时间码和说话人的逐字稿'],
          ['skill-video-editing',en?'Cut by topic':'按主题剪辑',en?'Mark self-contained answers in the transcript. Cut the source and align subtitles.':'从逐字稿标出独立问答的起止点，按需求数量用原片剪辑，去掉重复句，逐条校对字幕。',en?'Captioned rough cuts':'带字幕的分段粗剪与剪点清单']]);
        add(en?'Interview · local export':'访谈剪辑 · 本地批量交付',en?'Best with approved cut points.':'适合已有选段方案，需要统一画幅和字幕的素材。',
          en?'Check duration, crop, audio and readability on the target screen.':'在目标设备复查时长、人物裁切、响度和字幕安全区。',en?'Do not run a second cut engine.':'与上一条是两种剪辑方案，任选一条。',[
          ['website-whisperx',en?'Align captions':'生成字幕',en?'Transcribe the approved clips separately so each timeline starts at zero.':'对已选片段逐条转写，校正同音字，时间码从片头起算。',en?'Clips and subtitles':'片段与同名字幕文件'],
          ['skill-ffmpeg-skill',en?'Export':'统一导出',en?'Reframe each clip for the requested aspect ratio, add subtitles and normalize audio.':'按目标画幅重构画面，检查人脸位置，合入同名字幕并统一响度。',en?'Encoded clips and QA report':'成片与质检记录']]);
        return routes;
      }
      if(!game)return [];
      const art=/像素|2d|pixel|美术/i,model=/建模|模型|3d|模型制作|modeling/i,motion=/动捕|动作捕捉|mocap|motion capture/i;
      if(!/只要|只做|仅做|only /i.test(query)||!([art,model,motion].some(r=>r.test(query))))
        add(en?'Playable prototype':'玩法原型 · 先做出能玩的一局',en?'Start here without a design document. Keep one mechanic, one level and one win condition.':'只有一个想法时从这里开始。首版限定一种操作、一个关卡和一条胜负规则。',
          en?'Complete a round, lose, restart twice and verify the score resets.':'分别跑通胜利、失败和连续重开两次，确认分数和计时器清零。',
          en?'Game Studios plans. OpenGame implements. Do not let both modify the same files.':'Game Studios 和 OpenGame 都能主导开发。前者只出方案，后者负责实现，避免两个 Agent 同时改同一份代码。',[
          ['skill-claude-code-game-studios',en?'Define the loop':'定玩法',en?'Write controls, feedback and win conditions. Pick one interaction to test.':'写出玩家操作、即时反馈、胜负条件。未定题材时先用躲避障碍验证手感。',en?'One-page rules and test cases':'一页玩法规格与胜负用例'],
          ['website-opengame',en?'Build a level':'搭一关',en?'Implement the rules with placeholders. Wire start, play, game over and restart.':'把规格交给工作台，用占位图实现开始、操作、结算与重开，保留可修改的工程。',en?'Playable project and launch steps':'可玩工程与启动方法'],
          ['skill-tdd',en?'Test rules':'验证规则',en?'Write failing cases for double scoring and restart state. Fix the logic and rerun.':'在工程里为重复计分、碰撞边界和重开残留写失败用例，修复后跑回归。',en?'Tested build and regression report':'可试玩版本与回归记录']]);
      if(!art.test(excluded)&&!(/3d|三维/i.test(query)&&!model.test(excluded)&&!art.test(query)))
        add(en?'Pixel art & FX':'游戏美术 · 像素角色与反馈',en?'For a 2D game with placeholder art.':'适合有占位角色的 2D 游戏。先统一比例，再做动作和反馈。',
          en?'Check feet and hit timing at native scale.':'按原始像素倍率回放，脚底不能漂移，关键帧与特效同步，关闭特效后仍能看清碰撞。',en?'Use a single palette and anchor.':'特效示例需按引擎重写或适配，不能假设源码可直接导入。',[
          ['skill-agent-sprite-forge',en?'Draw sprites':'绘制动作帧',en?'Choose a grid and palette. Align idle, walk and attack poses to one foot anchor.':'先锁定网格与色板，按同一脚底锚点生成待机、移动与核心动作序列，标出交互关键帧。',en?'Sprite sheet with timing':'角色图集、锚点和帧时长表'],
          ['website-pixelfx',en?'Match effects':'匹配特效',en?'Preview feedback against the hit frame and record timing and colors.':'对照关键帧挑选拾取、落地或打击反馈示例，记录持续时间、色值与触发条件。',en?'Sprite sheet and FX cue sheet':'图集与特效触发表'],
          ['website-opengame',en?'Integrate':'接入试玩关',en?'Replace placeholders and trigger effects on hit, not on key press.':'在试玩关替换占位素材，按触发表绑定事件，只在实际交互发生时触发。',en?'Playable art sample':'可操作的角色演示关']]);
      if(!model.test(excluded)&&!(/2d|像素/i.test(query)&&!model.test(query)))
        add(en?'3D assets · web preview':'3D 建模 · 从灰模到网页预览',en?'Prepare a prop in Blender. Use Three.js as an independent viewer.':'以单件道具为例，在 Blender 中制作，用 Three.js 独立检查导出结果。',
          en?'Reimport and check scale, normals, texture links and frame rate.':'重新导入核对尺寸、法线、贴图路径，在目标设备记录面数和帧率。',en?'MCP connects Blender. Skills direct the operations.':'Blender MCP 负责连接，Blender Skills 负责编排操作。先备份场景，确认连接权限和版本。',[
          ['website-blender-mcp',en?'Set up':'搭建灰模',en?'Connect to a test scene. Set units and block out a prop to scale.':'连接 Blender 测试场景，确定单位和轴向，用基础体块对照参考尺寸。',en?'Scaled blockout':'带尺寸的灰模场景'],
          ['skill-blender-skills',en?'Model and export':'建模与导出',en?'Refine the silhouette, unwrap UVs, assign materials and export GLB.':'按灰模细化轮廓，清理拓扑、展开 UV、绑定材质，应用变换后导出 GLB。',en?'GLB and source file':'GLB 模型和源工程'],
          ['skill-threejs-skills',en?'Preview':'独立预览',en?'Load the GLB in a simple viewer and inspect under neutral light.':'编写最小查看器加载 GLB，旋转观察接缝和背面，记录加载错误。',en?'Viewer and inspection notes':'模型预览页与问题清单']]);
      if(!motion.test(excluded)&&!/3d|三维/i.test(excluded)&&!(/2d|像素/i.test(query)&&!motion.test(query)))
        add(en?'Motion capture · retargeting':'动作捕捉 · 素材整理与重定向',en?'Requires a rigged character and solved motion. No video-to-skeleton solver is indexed.':'需要已绑定角色。库内缺少视频转骨骼的动捕解算器，需另备已解算的 BVH 或 FBX。',
          en?'Check foot sliding, joint flips and loop seams.':'检查脚底滑动、关节翻转、根位移和循环接缝。只有视频时停在素材整理，不能交付骨骼动画。',
          en?'The editor trims reference video only. Supply matching solved motion before step two.':'LosslessCut 只处理参考视频。第二步前需用外部解算器或已有动捕文件补齐同一段骨骼数据。',[
          ['website-losslesscut',en?'Trim reference':'整理参考片段',en?'Trim one complete motion cycle and note timecodes and FPS.':'按完整动作周期截取参考视频，记录入出点和帧率。已有动作数据可直接核对帧区间。',en?'Reference and frame range':'动作参考与帧区间'],
          ['skill-blender-skills',en?'Retarget':'映射骨骼',en?'Import the matching solved motion. Map joints to the target rig, align rest poses and bake.':'另行导入对应 BVH 或 FBX，手动核对骨骼映射、静止姿势和比例，按帧区间烘焙并导出动画 GLB。',en?'Baked animation GLB':'已烘焙的动画 GLB'],
          ['skill-threejs-skills',en?'Verify loop':'循环验收',en?'Build a playback test and inspect the first and last frames at half speed.':'加载动画片段，半速循环对照首尾姿态，记录脚滑帧号供返修。',en?'Playback test and defect list':'动作预览与返修帧清单']]);
      if(!/只要|只做|仅做|only |不用浏览器|不要网页|原生|Unity|Godot|Unreal/i.test(query))
        add(en?'Web playtest & review':'网页游戏 · 试玩与回归',en?'For a running web build with editable source.':'适合已有网页版和源码，需要在交付前复查的项目。',
          en?'Reproduce each issue, fix and rerun the same path.':'每个问题附复现步骤，修复后用同一操作路径复测。',
          en?'Use gstack or pstack for review, not both (same review group).':'gstack 与 pstack 同属代码审查互斥组。此处选择 gstack 做浏览器验收，若改用 pstack 做变更审查，需另外安排试玩。',[
          ['skill-tdd',en?'Regression tests':'锁定规则',en?'Test win conditions and restart behavior before fixes.':'围绕胜负、重复结算和重新开局建立回归用例，记录初始状态和预期结果。',en?'Test cases':'规则测试与预期结果'],
          ['skill-gstack',en?'Browser QA':'浏览器试玩',en?'Run the same paths in a browser and log discrepancies.':'用 /qa 在浏览器按用例走完开局和重开，检查键盘焦点、触控和窗口缩放，记录差异。',en?'QA report':'试玩记录和缺陷清单']]);
      const priority=motion.test(query)?'website-losslesscut':/建模|模型|modeling/i.test(query)?'website-blender-mcp':/美术|素材|精灵|角色图|game art|sprite/i.test(query)?'skill-agent-sprite-forge':'';
      const specific=routes.find(r=>r.steps[0].item.id===priority);
      if(specific&&/只要|只做|仅做|only /i.test(query))return [specific];
      if(specific)routes.unshift(...routes.splice(routes.indexOf(specific),1));
      return routes;
    }

    function renderResults(animate = true,selection) {
      if (!hostEl) return;
      const lang = cfg.getLang();
      const diagEl = hostEl.querySelector('#wfDiagnosis');
      const listEl = hostEl.querySelector('#wfRecipes');
      if (!diagEl || !listEl) return;

      const { intent, recipes } = selection || synthesizeWorkflows(currentQuery);
      const routes=projectRoutes(currentQuery,intent);
      if(routes.length){
        if(!selection)recipes.length=0;
        const signature=r=>r.steps.map(s=>s.item.id).sort().join('|');
        for(const route of routes)if(!recipes.some(r=>signature(r)===signature(route)))recipes.push(route);

        if(!selection)intent.allDomains=[{zh:'按任务选择路线',en:'Choose a production track'}];
      }
      currentRecipes = recipes;
      openSwapKey = null;
      openShieldIdx = null;

      const domainChips = intent.allDomains.map(d => `<span class="wf-diag-tag">${esc(lang === 'en' ? d.en : d.zh)}</span>`).join('');
      const totalItems = cfg.getItems().length;
      diagEl.innerHTML = `
        <div class="wf-diag-left">
          <span class="wf-diag-dot" aria-hidden="true"></span>
          ${domainChips ? '<span>'+esc(cfg.tr('已识别方向'))+'</span>' : ''}
          ${domainChips || esc(lang === 'en' ? 'No confident category — direct matches only' : '暂未识别明确方向，仅按具体词匹配')}
        </div>
        <div class="wf-diag-right">
          ${esc(cfg.tr('从 {n} 项内容中匹配 {m} 套相关组合').replace('{n}', totalItems).replace('{m}', recipes.length))}
        </div>
      `;

      renderRecipesDOM(animate,intent);
      return intent;
    }

    function renderRecipesDOM(animate = false,intent) {
      const listEl = hostEl?.querySelector('#wfRecipes');
      if (!listEl) return;
      const lang = cfg.getLang();

      if (!currentRecipes.length) {
        const hint = intent?.teaching
          ? (lang==='en'?'No verified teaching match. Specify the subject, audience and lesson format.':'没有匹配该学科的教学资源。请说明教什么、教谁，以及需要教案、课堂演示还是录课。')
          : (lang==='en'?'Add a concrete task, output or tool name.':'请补充具体任务、目标产物或工具名称。当前内容库可能尚未覆盖这个需求，不会用无关工具补齐。');
        listEl.innerHTML = `<section class="wf-recipe"><h3>${esc(lang === 'en' ? 'No relevant tools found' : '暂未找到相关工具')}</h3><p>${esc(hint)}</p></section>`;
        return;
      }
      const nav=currentRecipes.length>1&&currentRecipes.some(r=>r.cloud)?`<nav style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:16px">${currentRecipes.map((r,i)=>`<button type="button" class="wf-copy-btn" data-wf-route="${i}">${esc(lang==='en'?r.profile.badgeEn:r.profile.badgeZh)}</button>`).join('')}</nav>`:'';
      const bundle=new Map(),owners=new Map(),warnings=new Set();
      for(const rec of currentRecipes.filter(r=>r.cloud)){
        for(const {item,task,meta} of rec.steps){
          if(!bundle.has(item.id))bundle.set(item.id,{item,tasks:new Set()});
          bundle.get(item.id).tasks.add(task);
          if(!meta.cg)continue;
          const first=owners.get(meta.cg);
          if(first&&first.id!==item.id)warnings.add(cfg.tx(first,'title').split('（')[0]+' / '+cfg.tx(item,'title').split('（')[0]+' · '+conflictText(meta.cg));
          else owners.set(meta.cg,item);
        }
      }
      const kit=bundle.size?`<details class="wf-recipe" style="margin-bottom:16px">
        <summary style="cursor:pointer;font-weight:650">${lang==='en'?'Toolkit & conflicts':'工具清单与冲突检查'} · ${bundle.size} ${lang==='en'?'resources':'项'}${warnings.size?' · '+(lang==='en'?'Choose one per group':'有互斥项，按组选择'):''}</summary>
        <p style="font-size:14px;margin:12px 0">${lang==='en'?'Pick a route. These tools are alternatives, not a bulk install list.':'先选一条路线，按需使用其中的工具。不同路线可以共用资源，无需全部安装。'}</p>
        ${[...warnings].map(w=>`<p style="font-size:14px;margin:8px 0"><b>${lang==='en'?'Choose one':'二选一'}</b> · ${esc(w)}</p>`).join('')}
        ${[...bundle.values()].map(({item,tasks})=>`<div style="display:flex;gap:8px 16px;flex-wrap:wrap;align-items:center;padding:8px 0;border-top:1px solid #8883;font-size:14px">
          <button type="button" class="wf-step-detail" data-wf-open="${esc(item.id)}" style="white-space:normal;height:auto;text-align:left">${esc(cfg.tx(item,'title').split('（')[0])}</button>
          <span>${esc(kindLabel(item))} · ${esc([...tasks].join(' / '))}</span></div>`).join('')}
        <small>${lang==='en'?'Only catalog rules were checked. Verify dependencies and formats.':'仅检查已收录的互斥规则。版本、权限和文件格式仍需在项目中验证。'}</small>
      </details>`:'';
      listEl.innerHTML = nav+kit+currentRecipes.map((rec, rIdx) => {
        const badge = lang === 'en' ? rec.profile.badgeEn : rec.profile.badgeZh;
        const sub = lang === 'en' ? rec.profile.subEn : rec.profile.subZh;
        const isolatedN = rec.isolatedConflictGroups.length;
        const shieldLabel = lang === 'en' ? 'No known rule conflicts' : '未发现已知规则冲突';
        const shieldOpen = openShieldIdx === rIdx;

        const shieldDetailHtml = shieldOpen ? `
          <div class="wf-shield-note">
            <strong>${esc(cfg.tr('冲突检测报告'))}</strong>
            <p>${esc(lang === 'en' ? 'Checked against curated exclusion groups only. Execution compatibility is not verified.' : '仅检查收录的互斥分组，不代表已验证实际运行兼容性。')}</p>
            ${isolatedN ? `<ul>${rec.isolatedConflictGroups.map(cg => `<li>${esc(conflictText(cg))}</li>`).join('')}</ul>`
            : `<p>${esc(cfg.tr('未命中已收录的互斥分组；工具间的数据格式、依赖和实际运行仍需确认。'))}</p>`}
          </div>
        ` : '';

        const stepsHtml = rec.steps.map((st, sIdx) => {
          const item = st.item;
          const title = cfg.tx(item, 'title');
          const desc = cfg.tx(item, 'description') || cfg.tr('一条新收录的灵感。');
          const cover = cfg.coverOf(item) || (item.preview?.type === 'image' && /^assets\/[a-zA-Z0-9_./-]+$/.test(item.preview.src) && !item.preview.src.includes('..') ? item.preview.src : '');
          const sm = stageMeta(st.stageIdx,rec.intent);
          const swapKey = `${rIdx}:${sIdx}`;
          const isSwapOpen = openSwapKey === swapKey;
          const hasAlts = st.alternatives && st.alternatives.length > 0;
          const kindCls = item.kind === 'skill' ? 'is-skill' : item.kind === 'website' ? 'is-web' : 'is-prompt';

          const swapHtml = isSwapOpen && hasAlts ? `
            <div class="wf-swap-pop" role="dialog" aria-label="${esc(cfg.tr('安全替换备选'))}">
              <div class="wf-swap-head">
                <span>${esc(cfg.tr('替换为同阶段不冲突备选'))}</span>
                <button type="button" class="wf-swap-close" data-wf-swap-close aria-label="${esc(cfg.tr('关闭面板'))}">×</button>
              </div>
              <div class="wf-swap-list">
                ${st.alternatives.map((alt, aIdx) => {
                  const isPeerMutex = alt.meta.cg && alt.meta.cg === st.meta.cg;
                  return `
                    <button type="button" class="wf-swap-opt" data-wf-pick="${rIdx}:${sIdx}:${aIdx}">
                      <span class="wf-swap-opt-title">${esc(cfg.tx(alt.item, 'title'))}</span>
                      <small class="wf-swap-opt-tag">${esc(isPeerMutex ? cfg.tr('互斥替换') : kindLabel(alt.item))}</small>
                    </button>
                  `;
                }).join('')}
              </div>
            </div>
          ` : '';

          const connectorHtml = sIdx < rec.steps.length - 1
            ? `<div class="wf-conn" aria-hidden="true"><span class="wf-conn-line"><i></i></span></div>`
            : '';

          return `
            <div class="wf-step-wrap" style="--si:${sIdx}">
              <article class="wf-step ${kindCls}" draggable="true" data-drag-card="${esc(item.id)}" data-wf-step="${swapKey}">
                <div class="wf-step-top">
                  <span class="wf-stage-pill"><b>0${sIdx + 1}</b> ${esc(st.task||sm.name)}</span>
                  <span class="wf-kind-pill ${kindCls}">${esc(kindLabel(item))}</span>
                </div>
                ${cover ? `<div class="wf-step-thumb"><img src="${esc(cover)}" draggable="false" alt="${esc(title)}" loading="lazy"></div>` : `<div class="wf-step-thumb wf-step-thumb-text"><span>${esc(kindLabel(item))}</span><strong>${esc(title.slice(0, 18))}</strong></div>`}
                <div class="wf-step-body">
                  <h4 class="wf-step-title">${esc(title)}</h4>
                  ${rec.cloud ? `
                  <div style="font-size:14px;line-height:1.65;overflow-wrap:anywhere">
                    ${sIdx ? `<div><b>${lang==='en'?'Input':'接收'}</b> · ${esc(rec.steps[sIdx-1].output)}</div>` : ''}
                    ${st.basis?`<small>${lang==='en'?'Capability':'收录能力'} · ${esc(st.basis)}</small>`:''}
                    <p style="margin:8px 0">${esc(st.reasons[0])}</p>
                    ${st.reasons[1]?`<p style="margin:8px 0"><b>AI</b> · ${esc(st.reasons[1])}</p>`:''}
                    <div><b>${lang==='en'?'Output':'产出'}</b> · ${esc(st.output)}</div>
                  </div>` : `
                  <p class="wf-step-desc">${esc(desc)}</p>
                  <p class="wf-recipe-sub">${esc(lang === 'en' ? 'Matches: ' : '匹配依据：')}${esc(st.reasons.join(' · '))}</p>`}
                </div>
                <div class="wf-step-foot">
                  <button type="button" class="wf-step-detail" data-wf-open="${esc(item.id)}">${esc(cfg.tr('查看详情'))}</button>
                  ${hasAlts ? `<button type="button" class="wf-step-swap" data-wf-swap="${swapKey}" aria-expanded="${isSwapOpen}">${esc(cfg.tr('替换'))} (${st.alternatives.length})</button>` : ''}
                </div>
                ${swapHtml}
              </article>
              ${connectorHtml}
            </div>
          `;
        }).join('');

        return `
          <section class="wf-recipe${animate ? ' is-entering' : ''}" style="--ri:${rIdx}" data-wf-recipe="${rIdx}">
            <header class="wf-recipe-head">
              <div class="wf-recipe-meta">
                <span class="wf-recipe-badge">${rec.personalized||rec.generated?'AI · ':''}${esc(badge)}</span>
                <p class="wf-recipe-sub">${esc(sub)}</p>
                ${rec.missingStages.length ? `<p class="wf-recipe-sub">${esc(lang === 'en' ? 'No suitable match for: ' : '未找到合适条目的阶段：')}${esc(rec.missingStages.map(idx => stageMeta(idx,rec.intent).name).join(' · '))}</p>` : ''}
              </div>
              <div class="wf-recipe-acts">
                ${rec.cloud&&!rec.personalized&&hostEl.querySelector('#wfCloud')?.checked?`<button type="button" class="wf-copy-btn" data-wf-refine="${rIdx}">${lang==='en'?'Personalize with AI':'AI 细化本路线'}</button>`:''}
                <button type="button" class="wf-shield-btn" data-wf-shield="${rIdx}" aria-expanded="${shieldOpen}">
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l7 3v6c0 4.5-3 7.8-7 9-4-1.2-7-4.5-7-9V6l7-3z"/><path d="m9 12 2 2 4-4"/></svg>
                  <span>${esc(shieldLabel)}</span>
                </button>
                <button type="button" class="wf-copy-btn" data-wf-copy="${rIdx}">
                  <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
                  <span>${esc(cfg.tr('复制整套流程'))}</span>
                </button>
              </div>
            </header>
            ${rec.note?`<p class="wf-recipe-sub" style="margin:0 0 12px"><b>${lang==='en'?'Before starting':'协作与限制'}</b> · ${esc(rec.note)}</p>`:''}
            ${shieldDetailHtml}
            <div class="wf-pipeline">${stepsHtml}</div>
            ${rec.check?`<p style="font-size:14px;margin:14px 0 0"><b>${lang==='en'?'Acceptance':'验收'}</b> · ${esc(rec.check)}</p>`:''}
          </section>
        `;
      }).join('');
    }

    function runCompose(query,explicit=false) {
      cancelCloud();
      currentQuery = (query || '').trim();
      const input = hostEl?.querySelector('#wfInput');
      if (input && input.value !== currentQuery) input.value = currentQuery;

      const presets = cfg.workflowData.presets || [];
      hostEl?.querySelectorAll('[data-wf-preset]').forEach(btn => {
        const p = presets.find(x => x.id === btn.dataset.wfPreset);
        const matched = p && (currentQuery === p.queryZh || currentQuery === p.queryEn);
        btn.classList.toggle('active', !!matched);
        btn.setAttribute('aria-pressed', String(!!matched));
      });

      // Results are computed immediately; do not hold fresh recommendations behind a cosmetic timer.
      const intent=renderResults(!window.matchMedia('(prefers-reduced-motion: reduce)').matches);
      if (explicit && intent) refine(intent);
    }

    async function copyRecipeMarkdown(rIdx, btnEl) {
      const rec = currentRecipes[rIdx];
      if (!rec) return;
      const lang = cfg.getLang();
      const header = lang === 'en' ? rec.profile.badgeEn : rec.profile.badgeZh;
      const lines = [
        `# ${header}${currentQuery ? ` — ${currentQuery}` : ''}`,
        '',
        lang === 'en'
          ? `Known exclusion groups checked only; runtime compatibility is not verified.`
          : `仅检查已知互斥分组，未验证实际运行兼容性。`,
        '',
      ];
      if (rec.cloud) lines.push(lang==='en'?'Execute in order. Pass each output to the next step. Check the final result against the original request and report any blocked steps.':'请按顺序执行，逐步交接产物。最后对照原始需求验收，列出实际成果及未完成的步骤。','');
      if (rec.cloud || rec.intent.drawingRoles) lines.push(lang === 'en' ? rec.profile.subEn : rec.profile.subZh, '');
      rec.steps.forEach((st, idx) => {
        const sm = stageMeta(st.stageIdx,rec.intent);
        const title = cfg.tx(st.item, 'title');
        const desc = cfg.tx(st.item, 'description') || '';
        const links = cfg.resourceLinks(st.item);
        const url = links[0]?.url ? ` (${links[0].url})` : '';
        lines.push(`${idx + 1}. **[${st.task||sm.name}] ${title}** [${kindLabel(st.item)}]${url}`);
        if (rec.cloud) {
          if(st.basis)lines.push('   '+(lang==='en'?'Capability':'收录能力')+' · '+st.basis);
          if(idx) lines.push('   '+(lang==='en'?'Input':'接收')+' · '+rec.steps[idx-1].output);
          lines.push('   '+st.reasons.join('\n   AI · '),'   '+(lang==='en'?'Output':'产出')+' · '+st.output,'');
          return;
        }
        if (desc) lines.push(`   ${desc}`);
        lines.push(`   ${lang === 'en' ? 'Matches' : '匹配依据'}: ${st.reasons.join(' · ')}`);
      });
      if(rec.note)lines.push((lang==='en'?'Constraints':'协作与限制')+' · '+rec.note);
      if(rec.check)lines.push((lang==='en'?'Acceptance':'验收')+' · '+rec.check);
      if (rec.missingStages.length) lines.push('', `${lang === 'en' ? 'Unfilled stages' : '未匹配阶段'}: ${rec.missingStages.map(idx => stageMeta(idx,rec.intent).name).join(' · ')}`);
      try {
        await navigator.clipboard.writeText(lines.join('\n'));
        cfg.toast(cfg.tr('✓ 已复制推荐组合与匹配依据'));
        if (btnEl) {
          const span = btnEl.querySelector('span');
          const orig = cfg.tr('复制整套流程');
          btnEl.classList.add('is-copied');
          if (span) span.textContent = lang === 'en' ? '✓ Copied' : '✓ 已复制';
          clearTimeout(btnEl._copyTimer);
          btnEl._copyTimer = setTimeout(() => {
            btnEl.classList.remove('is-copied');
            if (span) span.textContent = orig;
          }, 1800);
        }
      } catch {
        cfg.toast(cfg.tr('复制失败，请手动复制。'));
      }
    }

    function swapStep(rIdx, sIdx, aIdx) {
      const rec = currentRecipes[rIdx];
      const st = rec?.steps[sIdx];
      const picked = st?.alternatives[aIdx];
      if (!rec || !st || !picked) return;

      const others = rec.steps.filter(s => s !== st);
      if (picked.meta.st !== st.stageIdx || others.some(s => s.item.id === picked.item.id || (picked.meta.cg && s.meta.cg === picked.meta.cg))) return;
      st.item = picked.item;
      st.meta = picked.meta;
      st.score = picked.sc;
      st.reasons = relevance(picked.item, rec.intent).reasons;

      // Rebuild safe alternatives against the final selection after every swap.
      for (const step of rec.steps) {
        step.alternatives = cfg.getItems().map(item => ({item, meta: workflowMeta(item,rec.intent)}))
          .filter(c => c.meta?.st === step.stageIdx && c.item.id !== step.item.id &&
            !rec.steps.some(o => o !== step && (o.item.id === c.item.id || (c.meta.cg && c.meta.cg === o.meta.cg))))
          .map(c => ({...c, sc: scoreItemForIntent(c.item, c.meta, rec.intent, rec.profile.kindBoost)}))
          .filter(c => c.sc >= rec.relevanceFloor).sort((a, b) => b.sc - a.sc || a.item.id.localeCompare(b.item.id)).slice(0, 4);
      }
      // Recompute conflict-free check
      const cgs = rec.steps.map(s => s.meta.cg).filter(Boolean);
      rec.conflictFree = new Set(cgs).size === cgs.length;
      rec.skillCount = rec.steps.filter(s => s.meta.k === 's').length;
      openSwapKey = null;
      renderRecipesDOM(false);

      const card = hostEl?.querySelector(`[data-wf-step="${rIdx}:${sIdx}"]`);
      if (card && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        card.animate([
          { opacity: 0.4, transform: 'translateY(8px) scale(0.98)' },
          { opacity: 1, transform: 'none' },
        ], { duration: 280, easing: 'cubic-bezier(.22,1,.36,1)' });
      }
    }

    function bindEvents() {
      const form = hostEl.querySelector('#wfForm');
      const input = hostEl.querySelector('#wfInput');
      input?.addEventListener('input',cancelCloud);
      hostEl.querySelector('#wfCloud')?.addEventListener('change',()=>{
        cancelCloud();
        renderResults(false);
      });
      form?.addEventListener('submit', e => {
        e.preventDefault();
        runCompose(input.value, true);
      });

      // Subtle tactile pointer spotlight on hero & recipe cards
      hostEl.addEventListener('pointermove', e => {
        if (e.pointerType !== 'mouse') return;
        const card = e.target.closest('.wf-hero, .wf-recipe');
        if (!card) return;
        const r = card.getBoundingClientRect();
        card.style.setProperty('--mx', `${e.clientX - r.left}px`);
        card.style.setProperty('--my', `${e.clientY - r.top}px`);
      });

      hostEl.addEventListener('click', e => {
        if (pending && e.target.closest('#wfRecipes')&&!e.target.closest('[data-wf-route]')) cancelCloud();
        const customize=e.target.closest('[data-wf-refine]');
        if(customize){
          const target=currentRecipes[Number(customize.dataset.wfRefine)];
          if(target?.cloud&&!target.personalized)refine(target.intent,target);
          return;
        }
        const route=e.target.closest('[data-wf-route]');
        if(route){const section=hostEl.querySelector('[data-wf-recipe="'+route.dataset.wfRoute+'"]');section?.scrollIntoView({block:'start'});return}
        const presetBtn = e.target.closest('[data-wf-preset]');
        if (presetBtn) {
          const p = (cfg.workflowData.presets || []).find(x => x.id === presetBtn.dataset.wfPreset);
          if (p) runCompose(cfg.getLang() === 'en' ? p.queryEn : p.queryZh, true);
          return;
        }
        const openBtn = e.target.closest('[data-wf-open]');
        if (openBtn) {
          const it = cfg.getItems().find(x => x.id === openBtn.dataset.wfOpen);
          if (it) cfg.openDetail(it);
          return;
        }
        const swapBtn = e.target.closest('[data-wf-swap]');
        if (swapBtn) {
          const k = swapBtn.dataset.wfSwap;
          openSwapKey = openSwapKey === k ? null : k;
          renderRecipesDOM(false);
          return;
        }
        if (e.target.closest('[data-wf-swap-close]')) {
          openSwapKey = null;
          renderRecipesDOM(false);
          return;
        }
        const pickBtn = e.target.closest('[data-wf-pick]');
        if (pickBtn) {
          const [r, s, a] = pickBtn.dataset.wfPick.split(':').map(Number);
          swapStep(r, s, a);
          return;
        }
        const shieldBtn = e.target.closest('[data-wf-shield]');
        if (shieldBtn) {
          const idx = Number(shieldBtn.dataset.wfShield);
          openShieldIdx = openShieldIdx === idx ? null : idx;
          renderRecipesDOM(false);
          return;
        }
        const copyBtn = e.target.closest('[data-wf-copy]');
        if (copyBtn) {
          copyRecipeMarkdown(Number(copyBtn.dataset.wfCopy), copyBtn);
          return;
        }
        // Clicking step card body opens detail unless clicking inside swap popover
        if (!e.target.closest('.wf-swap-pop') && !e.target.closest('button')) {
          const stepEl = e.target.closest('.wf-step');
          const detailBtn = stepEl?.querySelector('[data-wf-open]');
          if (detailBtn) {
            const it = cfg.getItems().find(x => x.id === detailBtn.dataset.wfOpen);
            if (it) cfg.openDetail(it);
          }
        }
      });

      document.addEventListener('keydown', e => {
        if (!active || e.key !== 'Escape') return;
        if (openSwapKey || openShieldIdx !== null) {
          openSwapKey = null;
          openShieldIdx = null;
          renderRecipesDOM(false);
        }
      });
    }

    return {
      init(options) {
        cfg = options;
        hostEl = options.stageEl;
        indexById = new Map((cfg.workflowData.items || []).map(x => [x.id, x]));
        const firstPreset = cfg.workflowData.presets?.[0];
        currentQuery = firstPreset ? (cfg.getLang() === 'en' ? firstPreset.queryEn : firstPreset.queryZh) : '我想做视频剪辑';
        buildShell();
      },

      setActive(on) {
        active = !!on;
        if (!active) cancelCloud();
        if (active) {
          const presets = cfg.workflowData.presets || [];
          const firstPreset = presets[0];
          if (!currentQuery && firstPreset) {
            currentQuery = cfg.getLang() === 'en' ? firstPreset.queryEn : firstPreset.queryZh;
          }
          runCompose(currentQuery, false);
        }
      },

      syncFromGlobalSearch(q) {
        const trimmed = (q || '').trim();
        if (!active || !trimmed || trimmed === currentQuery) return;
        runCompose(trimmed, false);
      },

      refreshLanguage() {
        cancelCloud();
        translateStatic();
        if (active) renderResults(false);
      },
    };
  }

  window.ShijuWorkflow = createWorkflowStudio();
})();
