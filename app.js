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
  };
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

    resultBox.innerHTML = `
      <h2>${escapeHtml(info.title)}</h2>
      <div class="chips">
        ${categories.map((item) => `<span class="chip">${escapeHtml(item)}</span>`).join("")}
        ${info.duration ? `<span class="chip">${info.duration}s</span>` : ""}
        ${info.uploader ? `<span class="chip">${escapeHtml(info.uploader)}</span>` : ""}
        <span class="chip">${escapeHtml(info.source)}</span>
      </div>
      <p>这看起来是一个偏「${escapeHtml(categories.slice(0, 3).join("、"))}」的视频。</p>
      ${info.thumbnail ? `<img class="thumb" src="${escapeHtml(info.thumbnail)}" alt="" />` : ""}
      <h3>可能的价值</h3>
      <ul>${values.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>
      <h3>复刻难度</h3>
      <p>${escapeHtml(difficulty)}</p>
      <h3>风险提醒</h3>
      <p class="risk">${risky ? "涉及破解、搬运或第三方账号，需要先确认授权和平台规则。" : "仍需注意版权、隐私和账号权限。"}</p>
      <h3>下一步</h3>
      <p>先确认是否有公开源码、教程或完整演示，再把它拆成最小可运行版本。</p>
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
