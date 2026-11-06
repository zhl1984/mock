import { describe, expect, it } from "vitest";
import { rewritePlatformHtml } from "./platformProxy";

describe("demo 侧平台开发页面代理", () => {
  it("只重写根路径资源入口，不改变路由、查询或外部地址", () => {
    const html = `<script type="module" src="/@vite/client"></script><script src='/src/main.ts?x=1'></script><link href="/images/logo.png"><a href="/login">登录</a><script src="https://cdn.example/a.js"></script><img src="//cdn.example/a.png">`;
    const result = rewritePlatformHtml(html, "http://localhost:3000");
    expect(result).toContain('src="http://localhost:3000/@vite/client"');
    expect(result).toContain("src='http://localhost:3000/src/main.ts?x=1'");
    expect(result).toContain('href="http://localhost:3000/images/logo.png"');
    expect(result).toContain('<a href="/login">');
    expect(result).toContain('src="https://cdn.example/a.js"');
    expect(result).toContain('src="//cdn.example/a.png"');
  });
});
