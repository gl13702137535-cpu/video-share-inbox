const sourceInput = document.querySelector("#source");
const resultBox = document.querySelector("#result");
const analyzeButton = document.querySelector("#analyze");
const pasteButton = document.querySelector("#paste");

function escapeHtml(value) {
  return String(value ?? "")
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
      if (payload?.code === 0 && payload.data) {
        resolve({
          source: "Bilibili",
          title: payload.data.title,
          uploader: payload.data.owner?.name || "",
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
  const bvid = url.match(/\/video\/(BV[a-zA-Z0-9]+)/i)?.[1];
  if (bvid) {
    try {
      return await fetchBilibili(bvid);
    } catch {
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
  if (Number(info.stats?.like || 0) >= 5000 || Number(info.stats?.favorite || 0) >= 2000) {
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
      <h3>一句话判断</h3>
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
  } catch {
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
