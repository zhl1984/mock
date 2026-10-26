// @vitest-environment node
import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { JSDOM } from "jsdom";
import messages from "../src/locales/messages/zh-CN";

type LoginSpec = {
  system: { preview: { mode: string; entry: string } };
  modules: { id: string; revisions: unknown[] }[];
  menus: { id: string; moduleId: string }[];
};

/** 运行交付HTML，只替换预览环境，保留真实说明与渲染逻辑。 */
async function render(mode = "mock", entry = "/login", registered = true) {
  const source = await readFile("prototypes/数清标注平台/index.html", "utf8");
  const html = source.replace(
    /(<script id="page-prd-spec"[^>]*>)([\s\S]*?)(<\/script>)/,
    (_match, start: string, text: string, end: string) => {
      const spec: LoginSpec = JSON.parse(text);
      spec.system.preview = { mode, entry };
      // 未登记登录页仍须作为鉴权拦截处理，不能借新文档绕过原遮罩。
      if (!registered) {
        spec.menus = spec.menus.filter((page) => page.moduleId !== "login");
        spec.modules = spec.modules.filter((module) => module.id !== "login");
      }
      return start + JSON.stringify(spec) + end;
    },
  );
  return new JSDOM(html, {
    url: "http://localhost/prototypes/platform/index.html",
    runScripts: "dangerously",
    pretendToBeVisual: true,
  });
}

describe("登录功能 PRD", () => {
  it("独立三节说明包含真实提示、新增校验要求及完整号段表", async () => {
    const dom = await render();
    try {
      const d = dom.window.document;
      d.querySelector<HTMLButtonElement>('[data-menu="login-page"]')!.click();
      d.querySelector<HTMLButtonElement>("#btn-toggle")!.click();
      const body = d.querySelector("#spec-body")!;
      expect(d.querySelector("#prd-title")?.textContent).toBe("登录 PRD");
      expect(
        [...body.querySelectorAll("h5")].map((item) =>
          item.textContent?.split(" ").at(-1),
        ),
      ).toEqual(["功能说明", "交互逻辑", "规则与限制"]);
      const copy = [
        messages.login.phonePlaceholder,
        messages.login.verificationCodePlaceholder,
        messages.login.accountPlaceholder,
        messages.login.passwordPlaceholder,
        ...Object.values(messages.login.validation),
        ...Object.values(messages.login.errors),
        ...Object.values(messages.login.feedback),
        messages.login.verificationCodeCountdown,
      ];
      const rules = [...body.querySelectorAll(".spec-table")]
        .map((table) => table.textContent)
        .join("\n");
      for (const text of copy) expect(rules).toContain(text);
      for (const text of [
        "999999",
        "13966669999",
        "12311111111",
        "1354321123",
        "134123443241",
        "中国移动",
        "中国联通",
        "中国广电",
        "中国电信",
        "虚拟号段",
        "1610",
        "未注册",
        "待接入",
      ])
        expect(body.textContent).toContain(text);
      expect(body.querySelector(".prd-revisions")).toBeNull();
      expect(body.textContent).not.toContain("原型图");
      expect(d.querySelectorAll("[data-prd-page]")).toHaveLength(1);
      // 导出使用同一份规则正文，不能混入项目管理说明或伪造修订。
      const spec: LoginSpec = JSON.parse(
        d.querySelector("#page-prd-spec")!.textContent!,
      );
      const core = (
        dom.window as unknown as {
          PagePrdCore: {
            renderMarkdown: (
              spec: LoginSpec,
              options: { moduleId: string },
            ) => string;
          };
        }
      ).PagePrdCore;
      const md = core.renderMarkdown(spec, { moduleId: "login" });
      expect(md).toMatch(/^# 登录 PRD/);
      for (const text of copy) expect(md).toContain(text);
      expect(md).toContain("13966669999");
      expect(md).not.toContain("新建项目配置说明");
      expect(
        spec.modules.find((module) => module.id === "login")?.revisions,
      ).toEqual([]);
    } finally {
      dom.window.close();
    }
  });

  it.each(["/login", "/admin/login"])(
    "登记入口 %s 正常绑定同一PRD，切页恢复跟随",
    async (entry) => {
      const dom = await render("live", entry);
      try {
        const d = dom.window.document;
        const frame = d.querySelector<HTMLIFrameElement>("#live-frame")!;
        const doc = frame.contentDocument!;
        // 使用真实同源iframe和load事件验证绑定，不导出内部函数供测试。
        doc.open();
        doc.write(
          '<main class="login-page"><button class="login-mode-tab">验证码登录</button><button class="submit-button">登录</button></main>',
        );
        doc.close();
        frame.dispatchEvent(new dom.window.Event("load"));
        d.querySelector<HTMLButtonElement>("#btn-toggle")!.click();
        expect(d.querySelector<HTMLElement>("#live-cover")?.hidden).toBe(true);
        expect(d.querySelector("#prd-title")?.textContent).toBe("登录 PRD");
        expect(
          d
            .querySelector('[aria-current="page"]')
            ?.getAttribute("data-prd-page"),
        ).toBe("login-page");
        expect(d.querySelector("#coverage-badge")?.textContent).not.toContain(
          "待登录",
        );
        // 不同登录入口不生成虚假的二级页；离开登录后继续真实路由跟随。
        expect(d.querySelectorAll("[data-prd-page]")).toHaveLength(1);
        doc.defaultView!.history.replaceState(null, "", "/project-management");
        doc.body.append(doc.createElement("div"));
        await new Promise((resolve) => setTimeout(resolve, 300));
        expect(d.querySelector("#prd-title")?.textContent).toBe("项目管理 PRD");
      } finally {
        dom.window.close();
      }
    },
  );

  it("未登记的登录拦截页继续提示登录，不把它当作业务页面", async () => {
    const dom = await render("live", "/login", false);
    try {
      const d = dom.window.document;
      d.querySelector<HTMLIFrameElement>("#live-frame")!.dispatchEvent(
        new dom.window.Event("load"),
      );
      expect(d.querySelector<HTMLElement>("#live-cover")?.hidden).toBe(false);
      expect(d.querySelector("#live-cover")?.textContent).toContain(
        "预览需要登录",
      );
    } finally {
      dom.window.close();
    }
  });
});
