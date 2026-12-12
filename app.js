const sourceInput = document.querySelector("#source");
const resultBox = document.querySelector("#result");
const analyzeButton = document.querySelector("#analyze");
const pasteButton = document.querySelector("#paste");

function escapeHtml(value) {
  return String(value == null ? "" : value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function extractUrl(value) {
  const match = String(value || "").match(/https?:\/\/[^\s"'<>]+/i);
  return match ? match[0].replace(/[，。！？、）】]+$/, "") : "";
}

function cleanSharedTitle(value, url) {
  return String(value || "")
    .replace(url, "")
    .replace(/复制.*?打开.*?抖音/gi, "")
    .replace(/https?:\/\/\S+/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

function classify(text) {
  const categories = [];
  const groups = [
    [["github", "开源", "源码"], "开源项目"],
    [["ai", "agent", "智能体", "大模型", "chatgpt"], "AI 工具"],
    [["esp32", "arduino", "树莓派", "机器人", "硬件"], "硬件 DIY"],
    [["iphone", "ios", "苹果", "siri"], "苹果生态"],
    [["网站", "网页", "web", "浏览器"], "网站工具"],
    [["教程", "教学", "方法", "保姆级"], "教程"],
    [["自动化", "脚本", "批量", "rpa"], "自动化"],
    [["免费", "替代", "白嫖"], "低成本替代"],
  ];
  for (const [needles, category] of groups) {
    if (needles.some((needle) => text.includes(needle))) categories.push(category);
  }
  return [...new Set(categories)].length ? [...new Set(categories)] : ["视频内容"];
}

function fetchBilibili(bvid) {
  return new Promise((resolve, reject) => {
    const callback = `bili_${Date.now()}_${Math.floor(Math.random() * 100000)}`;
    const script = document.createElement("script");
    const timeout = setTimeout(() => {
      cleanup();
      reject(new Error("B站信息读取超时"));
    }, 12000);

    function cleanup() {
      clearTimeout(timeout);
      delete window[callback];
      script.remove();
    }

    window[callback] = (payload) => {
      cleanup();
      if (payload && payload.code === 0 && payload.data) {
        resolve({
          source: "Bilibili",
          title: payload.data.title,
          uploader: payload.data.owner && payload.data.owner.name
            ? payload.data.owner.name
            : "",
          duration: payload.data.duration || 0,
          thumbnail: payload.data.pic || "",
          description: payload.data.desc || "",
          publishDate: payload.data.pubdate
            ? new Date(payload.data.pubdate * 1000).toLocaleDateString("zh-CN")
            : "",
          stats: payload.data.stat || {},
        });
      } else {
        reject(new Error("B站没有返回视频信息"));
      }
    };

    script.onerror = () => {
      cleanup();
      reject(new Error("B站信息读取失败"));
    };
    script.src = `https://api.bilibili.com/x/web-interface/view?bvid=${encodeURIComponent(
      bvid,
    )}&jsonp=jsonp&callback=${callback}`;
    document.head.appendChild(script);
  });
}

async function getMetadata(url, sharedTitle) {
  const bvidMatch = url.match(/\/video\/(BV[a-zA-Z0-9]+)/i);
  const bvid = bvidMatch ? bvidMatch[1] : "";
  if (bvid) {
    try {
      return await fetchBilibili(bvid);
    } catch (error) {
      // Fall through to the shared text.
    }
  }
  return {
    source: "分享信息",
    title: sharedTitle || (url ? new URL(url).hostname : "这个视频"),
    uploader: "",
    duration: 0,
    thumbnail: "",
    description: "",
    publishDate: "",
    stats: {},
  };
}

function formatNumber(value) {
  const number = Number(value) || 0;
  if (number >= 100000000) return `${(number / 100000000).toFixed(1)}亿`;
  if (number >= 10000) return `${(number / 10000).toFixed(1)}万`;
  return String(number);
}

function formatDuration(seconds) {
  const total = Number(seconds) || 0;
  if (!total) return "未知";
  const minutes = Math.floor(total / 60);
  const remain = total % 60;
  return minutes ? `${minutes}分${remain}秒` : `${remain}秒`;
}

function buildDetailedReading(categories, info) {
  const audience = [];
  if (categories.includes("开源项目")) audience.push("想找源码、拆解实现或二次开发的开发者");
  if (categories.includes("AI 工具")) audience.push("想把 AI 接入生产流程的内容创作者和产品人员");
  if (categories.includes("硬件 DIY")) audience.push("有开发板、机器人或嵌入式基础的玩家");
  if (categories.includes("自动化")) audience.push("希望减少重复操作、搭建自动化流程的人");
  if (categories.includes("教程")) audience.push("想按步骤复刻结果的新手");
  if (categories.includes("苹果生态")) audience.push("关注 iPhone、iOS 或苹果生态技巧的用户");
  if (!audience.length) audience.push("对视频展示的工具、方法或结果感兴趣的普通用户");

  const insights = [];
  if (categories.includes("开源项目")) {
    insights.push("重点确认项目是否给出 GitHub 地址、许可证、安装命令和可运行演示。");
    insights.push("判断价值时优先看最近提交时间、Issue 回复和是否还在维护。");
  }
  if (categories.includes("AI 工具")) {
    insights.push("重点看输入是什么、输出质量如何、调用成本多少，以及能否稳定重复。");
    insights.push("演示容易只挑成功案例，需要关注失败情况、提示词依赖和模型限制。");
  }
  if (categories.includes("硬件 DIY")) {
    insights.push("重点记录开发板型号、外设清单、供电方式、固件入口和接线图。");
    insights.push("先计算硬件成本与调试时间，再判断是否值得复刻。");
  }
  if (categories.includes("自动化")) {
    insights.push("把流程拆成触发条件、输入、处理、输出和失败重试五部分。");
    insights.push("先做单次稳定运行，再考虑批量和定时任务。");
  }
  if (categories.includes("教程")) {
    insights.push("建议边看边记录前置条件、关键命令和容易卡住的步骤。");
  }
  if (!insights.length) {
    insights.push("先确认视频最后真正交付了什么，再判断是否值得收藏。");
    insights.push("把标题里的卖点与演示结果分开看，避免只被宣传语影响。");
  }

  let score = 6;
  const scoreReasons = [];
  if (categories.includes("开源项目")) {
    score += 1;
    scoreReasons.push("有源码复刻空间");
  }
  if (categories.includes("教程") || categories.includes("自动化")) {
    score += 1;
    scoreReasons.push("有可执行步骤");
  }
  if (
    Number((info.stats && info.stats.like) || 0) >= 5000 ||
    Number((info.stats && info.stats.favorite) || 0) >= 2000
  ) {
    score += 1;
    scoreReasons.push("收藏和互动数据较高");
  }
  if (/震惊|稳赚|暴利|零门槛|白嫖/.test(info.title || "")) {
    score -= 1;
    scoreReasons.push("标题营销感较强");
  }
  score = Math.max(1, Math.min(10, score));

  const watchFocus =
    Number(info.duration || 0) > 600
      ? "先看前 1 分钟确认项目结果，再跳到安装、演示和总结部分；中间过程可二倍速。"
      : Number(info.duration || 0) > 180
        ? "重点看工具入口、实际操作、最终结果和提到的限制，跳过重复铺垫。"
        : "直接记录工具名称、原始链接、最终效果，以及视频没有讲清楚的限制。";

  return { audience, insights, score, scoreReasons, watchFocus };
}

function buildProjectPlan(categories, info) {
  if (categories.includes("硬件 DIY")) {
    return {
      name: "硬件演示与远程控制台",
      positioning: "把视频里的硬件玩法做成“设备接入 + 实时状态 + 远程操作 + 日志记录”的完整小项目。",
      users: "硬件玩家、嵌入式学生、机器人爱好者",
      features: [
        "记录设备型号、接线方式、供电和固件版本",
        "实时显示在线状态、传感器数据与报警",
        "提供一键烧录、重启和参数配置入口",
        "保存调试日志并支持导出",
        "手机端查看设备状态和远程操作",
      ],
      stack: ["ESP32/Arduino", "MQTT 或 WebSocket", "Python FastAPI", "SQLite", "响应式 Web 控制台"],
      data: ["设备 ID", "传感器数据", "固件版本", "操作记录", "异常日志"],
      phases: [
        "第 1 天：确认硬件清单、接线和最小可运行示例",
        "第 2-3 天：让设备上报状态并能接收控制命令",
        "第 4-5 天：做 Web 控制台、日志与异常提醒",
        "第 2 周：补烧录说明、稳定性测试和部署文档",
      ],
      acceptance: "设备断线可恢复、控制命令有反馈、数据能保存，手机可完成主要操作。",
      cost: "主要成本是开发板和外设；软件可全部本地运行。",
    };
  }

  if (categories.includes("AI 工具")) {
    return {
      name: "AI 工作流助手",
      positioning: "把视频里的 AI 能力收敛成一个单任务输入输出工具，先保证结果稳定，再扩展自动化。",
      users: "内容创作者、运营、产品经理和需要重复处理资料的人",
      features: [
        "单一输入入口：链接、文字、图片或文件",
        "结构化输出：摘要、分类、步骤、风险和结果",
        "提示词与模型参数保存为模板",
        "任务历史和结果对比",
        "一键复制、导出 Markdown 或 JSON",
      ],
      stack: ["静态前端或 React", "Python FastAPI", "大模型 API 或本地模型", "SQLite", "Docker"],
      data: ["用户输入", "模型输出", "模板配置", "调用耗时", "失败原因"],
      phases: [
        "第 1 天：固定一个真实输入和期望输出",
        "第 2-3 天：接通模型、模板和结构化 JSON",
        "第 4-5 天：增加历史、重试、导出与错误提示",
        "第 2 周：补调用成本统计、并发限制和部署",
      ],
      acceptance: "同一输入重复执行结果稳定，失败可重试，输出可以直接用于下一步工作。",
      cost: "MVP 主要是模型调用费；可通过限制长度、使用小模型和缓存降低成本。",
    };
  }

  if (categories.includes("自动化")) {
    return {
      name: "重复流程自动化助手",
      positioning: "把视频中的操作拆成可监控、可重试、可人工接管的自动流程。",
      users: "运营、电商、行政、内容团队和独立开发者",
      features: [
        "流程配置：触发条件、输入和执行步骤",
        "任务队列：运行、暂停、重试和取消",
        "人工确认节点，避免账号操作失控",
        "运行日志和失败截图",
        "结果通知与数据统计",
      ],
      stack: ["Python", "FastAPI", "SQLite/PostgreSQL", "任务队列", "Web 控制台"],
      data: ["任务输入", "执行状态", "错误原因", "人工确认记录", "运行时长"],
      phases: [
        "第 1 天：只自动化一个重复动作并记录人工步骤",
        "第 2-3 天：加入队列、重试和异常捕获",
        "第 4-5 天：增加人工确认、通知和日志页面",
        "第 2 周：做权限、频率限制和稳定性测试",
      ],
      acceptance: "失败不会静默、危险操作有人工确认、每次运行都能追溯。",
      cost: "软件成本低；主要成本是平台合规、账号风控和异常处理。",
    };
  }

  if (categories.includes("开源项目")) {
    return {
      name: "开源项目评估与复刻台",
      positioning: "把视频中出现的开源项目转成可筛选、可比较、可执行复刻清单的工具。",
      users: "开发者、独立产品作者和需要寻找现成方案的人",
      features: [
        "导入视频链接或 GitHub 仓库地址",
        "读取项目简介、许可证、更新时间和热度",
        "生成功能拆解与最小复刻步骤",
        "对比同类开源项目",
        "收藏并标记“试用、可用、放弃”",
      ],
      stack: ["静态前端", "Python FastAPI", "GitHub API", "SQLite", "GitHub Pages/Vercel"],
      data: ["仓库地址", "许可证", "技术栈", "最近更新", "评分与备注"],
      phases: [
        "第 1 天：做项目录入和基础信息卡片",
        "第 2-3 天：接入 GitHub API 并生成复刻清单",
        "第 4-5 天：增加收藏、比较和筛选",
        "第 2 周：补自动更新、标签和导出",
      ],
      acceptance: "输入一个仓库后，能在 30 秒内判断技术栈、维护状态和是否值得继续研究。",
      cost: "公开 API 基本免费；主要投入是信息清洗和用户筛选逻辑。",
    };
  }

  return {
    name: "视频灵感转项目方案工具",
    positioning: "把视频标题和公开信息转成结构化项目机会清单，帮助判断能不能做、先做什么。",
    users: "想从视频里找项目机会、做产品验证或内容创作的人",
    features: [
      "视频链接与分享文字录入",
      "识别项目类型、适用人群和核心功能",
      "生成技术栈、MVP 步骤与验收标准",
      "保存项目想法并标记优先级",
      "导出项目方案 Markdown",
    ],
    stack: ["HTML/CSS/JavaScript", "可选 Python FastAPI", "SQLite", "Markdown 导出"],
    data: ["视频链接", "项目摘要", "功能清单", "技术方案", "优先级"],
    phases: [
      "第 1 天：完成输入、分类和方案模板",
      "第 2-3 天：增加保存、比较和导出",
      "第 4-5 天：接入更完整的视频与网页信息",
      "第 2 周：补用户反馈和项目进展跟踪",
    ],
    acceptance: "看完一个视频后，能直接得到一份可以交给开发执行的项目说明。",
    cost: "静态版零服务器成本；增加自动抓取和 AI 分析后再考虑后端费用。",
  };
}

function parseAiJson(content) {
  const cleaned = String(content || "")
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start < 0 || end <= start) {
    throw new Error("AI 没有返回结构化方案");
  }
  return JSON.parse(cleaned.slice(start, end + 1));
}

async function requestAIPlan(info, categories, raw, url) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 80000);
  const prompt = {
    video: {
      title: info.title,
      author: info.uploader,
      duration_seconds: info.duration,
      description: String(info.description || "").slice(0, 600),
      platform: info.source,
      url,
      shared_text: String(raw || "").slice(0, 800),
      detected_categories: categories,
      stats: info.stats || {},
    },
    instructions:
      "如果公开信息不足，要明确写出假设，不要虚构具体源码、价格或功能。方案要能直接交给一名开发者开始做。",
  };

  try {
    let lastError = null;
    for (const referrer of ["video-share-inbox", "iphone-project-plan"]) {
      const response = await fetch(
        `https://text.pollinations.ai/openai?referrer=${encodeURIComponent(referrer)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            model: "openai-fast",
            temperature: 0.35,
            max_tokens: 500,
            messages: [
              {
                role: "system",
                content:
                  "你是资深产品经理和技术架构师。根据视频公开信息，直接给出最终项目方案。全部中文，总字数不超过800字。只输出JSON对象，不要代码块。字段：project_name, one_sentence, target_users(3项), core_problem, solution, core_features(4个{name,details}), tech_stack(4项), architecture(3项), data_objects(3项), mvp_plan(3个{phase,duration,tasks(2项),deliverable}), acceptance_criteria(3项), cost_estimate{time,money,main_cost}, risks(3项), next_action(3项), recommendation_score, recommendation_reason。除core_features和mvp_plan外，列表字段必须是字符串数组。",
              },
              { role: "user", content: JSON.stringify(prompt, null, 2) },
            ],
          }),
        },
      );
      if (!response.ok) {
        lastError = new Error(`AI 服务返回 ${response.status}`);
        if (response.status === 402) {
          await new Promise((resolve) => setTimeout(resolve, 25000));
          continue;
        }
        throw lastError;
      }
      const data = await response.json();
      const choice = data.choices && data.choices[0];
      const content =
        choice && choice.message ? choice.message.content : "";
      return parseAiJson(content);
    }
    throw lastError || new Error("AI 服务暂不可用");
  } finally {
    clearTimeout(timeout);
  }
}

function renderAiPlan(plan) {
  const score = Math.max(1, Math.min(10, Number(plan.recommendation_score) || 7));
  const features = Array.isArray(plan.core_features) ? plan.core_features : [];
  const phases = Array.isArray(plan.mvp_plan) ? plan.mvp_plan : [];
  const cost =
    plan.cost_estimate && typeof plan.cost_estimate === "object"
      ? plan.cost_estimate
      : {};
  const asList = (items) => {
    if (Array.isArray(items)) return items;
    if (typeof items === "string") return [items];
    if (items && typeof items === "object") {
      return Object.entries(items).flatMap(([key, value]) => {
        if (Array.isArray(value)) return value.map((item) => `${key}：${item}`);
        if (value && typeof value === "object") {
          return Object.entries(value).map(([subKey, subValue]) => `${key}·${subKey}：${subValue}`);
        }
        return `${key}：${value}`;
      });
    }
    return [];
  };
  const list = (items) =>
    asList(items)
      .map((item) => `<li>${escapeHtml(item)}</li>`)
      .join("");

  return `
    <div class="ai-plan-head">
      <div>
        <p class="eyebrow">AI FINAL PROJECT PLAN</p>
        <h3>${escapeHtml(plan.project_name || "最终项目方案")}</h3>
      </div>
      <div class="ai-score">${score}<span>/10</span></div>
    </div>
    <p class="ai-summary">${escapeHtml(plan.one_sentence || "")}</p>
    <h4>项目定位</h4>
    <p><strong>要解决的问题：</strong>${escapeHtml(plan.core_problem || "")}</p>
    <p><strong>解决方案：</strong>${escapeHtml(plan.solution || "")}</p>
    <h4>目标用户</h4>
    <ul>${list(plan.target_users)}</ul>
    <h4>核心功能</h4>
    <ul>${features
      .map(
        (item) =>
          `<li><strong>${escapeHtml(item.name || "功能")}</strong>：${escapeHtml(item.details || item.description || "")}</li>`,
      )
      .join("")}</ul>
    <h4>技术方案</h4>
    <div class="chips">${asList(plan.tech_stack)
      .map((item) => `<span class="chip">${escapeHtml(item)}</span>`)
      .join("")}</div>
    <h4>系统结构</h4>
    <ol>${list(plan.architecture)}</ol>
    <h4>数据对象</h4>
    <ul>${list(plan.data_objects)}</ul>
    <h4>MVP 开发计划</h4>
    <div class="phase-list">${phases
      .map(
        (phase) => `
          <div class="phase">
            <div class="phase-title">
              <strong>${escapeHtml(phase.phase || "阶段")}</strong>
              <span>${escapeHtml(phase.duration || "")}</span>
            </div>
            <ul>${list(phase.tasks)}</ul>
            <p><b>交付：</b>${escapeHtml(phase.deliverable || "")}</p>
          </div>`,
      )
      .join("")}</div>
    <h4>验收标准</h4>
    <ul>${list(plan.acceptance_criteria)}</ul>
    <h4>成本估算</h4>
    <p><strong>时间：</strong>${escapeHtml(cost.time || "待评估")}</p>
    <p><strong>资金：</strong>${escapeHtml(cost.money || "待评估")}</p>
    <p><strong>主要成本：</strong>${escapeHtml(cost.main_cost || "待评估")}</p>
    <h4>风险与规避</h4>
    <ul>${list(plan.risks)}</ul>
    <h4>现在先做什么</h4>
    <ul>${list(plan.next_action)}</ul>
    <h4>推荐理由</h4>
    <p>${escapeHtml(plan.recommendation_reason || "")}</p>
    <p class="muted">方案由 AI 根据视频公开信息生成，涉及具体源码、价格和平台能力时仍需人工核验。</p>
  `;
}

async function analyze() {
  const raw = sourceInput.value.trim();
  const url = extractUrl(raw);
  const sharedTitle = cleanSharedTitle(raw, url);
  if (!raw || (!url && !sharedTitle)) {
    resultBox.innerHTML = '<p class="error">没有找到视频链接或分享文字。</p>';
    return;
  }

  analyzeButton.disabled = true;
  analyzeButton.textContent = "正在分析…";
  resultBox.innerHTML = '<p class="placeholder">正在读取公开分享信息…</p>';

  try {
    const info = await getMetadata(url, sharedTitle);
    const text = `${info.title} ${info.description} ${info.uploader}`.toLowerCase();
    const categories = classify(text);
    const values = [];
    if (categories.includes("开源项目")) values.push("可能找到源码，适合拆解和复刻");
    if (categories.includes("AI 工具")) values.push("可能接入现有工作流，先验证实际效果");
    if (categories.includes("硬件 DIY")) values.push("需要确认开发板、接线和固件成本");
    if (categories.includes("自动化")) values.push("适合整理成能重复执行的流程");
    if (categories.includes("教程")) values.push("建议先按最小步骤跑通一次");
    if (!values.length) values.push("先看完整演示，再判断是否值得投入时间");

    const risky = /破解|绕过|免登录|搬运|降级/.test(text);
    const difficulty = categories.includes("硬件 DIY")
      ? "中高：需要硬件和环境调试"
      : categories.includes("开源项目")
        ? "中：需要安装依赖并复刻一次"
        : "低到中：可以先按视频步骤试做";
    const detail = buildDetailedReading(categories, info);
    const project = buildProjectPlan(categories, info);
    const stats = info.stats || {};
    const statChips = [
      stats.view ? `<span class="chip">播放 ${formatNumber(stats.view)}</span>` : "",
      stats.like ? `<span class="chip">点赞 ${formatNumber(stats.like)}</span>` : "",
      stats.favorite
        ? `<span class="chip">收藏 ${formatNumber(stats.favorite)}</span>`
        : "",
      info.publishDate ? `<span class="chip">${escapeHtml(info.publishDate)}</span>` : "",
    ]
      .filter(Boolean)
      .join("");

    resultBox.innerHTML = `
      <h2>${escapeHtml(info.title)}</h2>
      <div class="chips">
        ${categories.map((item) => `<span class="chip">${escapeHtml(item)}</span>`).join("")}
        ${info.duration ? `<span class="chip">${formatDuration(info.duration)}</span>` : ""}
        ${info.uploader ? `<span class="chip">${escapeHtml(info.uploader)}</span>` : ""}
        <span class="chip">${escapeHtml(info.source)}</span>
        ${statChips}
      </div>
      ${info.thumbnail ? `<img class="thumb" src="${escapeHtml(info.thumbnail)}" alt="" />` : ""}
      <div class="score-row">
        <div class="score">${detail.score}<span>/10</span></div>
        <div>
          <strong>推荐指数</strong>
          <p>${escapeHtml(detail.scoreReasons.join("；") || "信息有限，建议先看完整演示")}</p>
        </div>
      </div>
      <div class="project-plan" id="project-plan-box">
        <p class="eyebrow">AI 正在生成最终方案</p>
        <h3>${escapeHtml(project.name)}</h3>
        <p>${escapeHtml(project.positioning)}</p>
        <h4>目标用户</h4>
        <p>${escapeHtml(project.users)}</p>
        <h4>核心功能</h4>
        <ul>${project.features.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>
        <h4>建议技术栈</h4>
        <div class="chips">${project.stack.map((item) => `<span class="chip">${escapeHtml(item)}</span>`).join("")}</div>
        <h4>MVP 实施步骤</h4>
        <ol>${project.phases.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ol>
        <h4>验收标准</h4>
        <p>${escapeHtml(project.acceptance)}</p>
        <h4>成本判断</h4>
        <p>${escapeHtml(project.cost)}</p>
      </div>
      <h3>视频判断</h3>
      <p>这是一个偏「${escapeHtml(categories.slice(0, 3).join("、"))}」的内容。${
        categories.includes("开源项目")
          ? "最值得确认的是源码是否公开、维护是否活跃。"
          : categories.includes("硬件 DIY")
            ? "最值得确认的是硬件清单、固件和实际调试成本。"
            : "最值得确认的是视频演示能否稳定复现。"
      }</p>
      <h3>适合谁</h3>
      <ul>${detail.audience.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>
      <h3>核心亮点与注意点</h3>
      <ul>${detail.insights.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>
      <h3>可能的价值</h3>
      <ul>${values.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>
      <h3>复刻难度</h3>
      <p>${escapeHtml(difficulty)}</p>
      <h3>观看重点</h3>
      <p>${escapeHtml(detail.watchFocus)}</p>
      <h3>风险提醒</h3>
      <p class="risk">${risky ? "涉及破解、搬运或第三方账号，需要先确认授权和平台规则。" : "仍需注意版权、隐私和账号权限。"}</p>
      <h3>下一步</h3>
      <p>先确认是否有公开源码、教程或完整演示，再把它拆成最小可运行版本。</p>
      <h3>分析边界</h3>
      <p class="muted">当前解读基于公开标题、简介、作者与统计数据，未逐帧观看或转写整段口播；涉及实际效果时仍需打开原视频核验。</p>
      ${url ? `<p><a href="${escapeHtml(url)}" target="_blank" rel="noreferrer">打开原视频</a></p>` : ""}
    `;
    try {
      const aiPlan = await requestAIPlan(info, categories, raw, url);
      document.querySelector("#project-plan-box").innerHTML = renderAiPlan(aiPlan);
    } catch (error) {
      const box = document.querySelector("#project-plan-box");
      if (box) {
        box.insertAdjacentHTML(
          "afterbegin",
          `<p class="error">AI 最终方案暂时不可用，已保留本地方案：${escapeHtml(error.message)}</p>`,
        );
      }
    }
  } catch (error) {
    resultBox.innerHTML = `<p class="error">${escapeHtml(error.message)}</p>`;
  } finally {
    analyzeButton.disabled = false;
    analyzeButton.textContent = "开始分析";
  }
}

pasteButton.addEventListener("click", async () => {
  try {
    sourceInput.value = await navigator.clipboard.readText();
    analyze();
  } catch (error) {
    sourceInput.focus();
    resultBox.innerHTML = '<p class="placeholder">请长按输入框粘贴分享内容。</p>';
  }
});

analyzeButton.addEventListener("click", analyze);

const params = new URLSearchParams(location.search);
const incoming = params.get("q") || params.get("text") || params.get("url") || "";
if (incoming) {
  sourceInput.value = incoming;
  analyze();
}
