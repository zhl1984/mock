/* global window, document, performance */
/** 无框架启动反馈；进度只表达等待节奏，完成必须由真实首屏就绪通知。 */
(function initializeStartup() {
  const root = document.getElementById("app-startup");
  if (!root) return;
  const progress = root.querySelector(".app-startup-progress");
  const label = root.querySelector("span");
  // 启动文案不能依赖尚未下载完成的应用语言包。
  const messages = [
    "正在准备工作环境…",
    "正在初始化工作台…",
    "正在准备界面内容…",
    "首次加载可能需要一点时间，请稍候…",
  ];
  const start = performance.now();
  let stage = -1;
  /** 单次前进且不循环；长等待保持低于完成值，不显示虚构百分比。 */
  function update() {
    const elapsed = performance.now() - start;
    const value =
      elapsed <= 4000
        ? 0.85 * (1 - (1 - elapsed / 4000) ** 2)
        : 0.85 + 0.1 * (1 - Math.exp(-(elapsed - 4000) / 6000));
    progress.style.transform = `scaleX(${value})`;
    const nextStage =
      elapsed >= 8000 ? 3 : elapsed >= 3500 ? 2 : elapsed >= 1500 ? 1 : 0;
    if (stage !== nextStage) {
      stage = nextStage;
      label.textContent = messages[stage];
    }
  }
  update();
  const timer = window.setInterval(update, 150);
  /** 首屏就绪即补满并退出，清理计时与监听，不限制快速启动。 */
  function finish() {
    window.clearInterval(timer);
    window.removeEventListener("app:ready", finish);
    window.removeEventListener("pagehide", finish);
    progress.style.transform = "scaleX(1)";
    window.setTimeout(() => {
      root.classList.add("app-startup--done");
      window.setTimeout(() => root.remove(), 180);
    }, 120);
  }
  window.addEventListener("app:ready", finish, { once: true });
  window.addEventListener("pagehide", finish, { once: true });
})();
