import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { JSDOM } from "jsdom";

/** Exercise real annotation handlers against DOM events without a browser or production data. */
test("模板选类后画框产生独立对象，完善属性后移除并撤销能恢复", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const html = await readFile(new URL("./index.html", import.meta.url), "utf8");
  const dom = new JSDOM(html, { url: "http://localhost/" });
  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
  dom.window.HTMLCanvasElement.prototype.getContext = () => null;
  await import("./app.mjs");
  const checkButton = document.querySelector(
    '.header-right [data-action="check"]',
  );
  const submitButton = document.querySelector("#submit");
  assert.equal(checkButton.textContent.trim(), "");
  assert.equal(checkButton.getAttribute("aria-label"), "检查");
  assert.equal(submitButton.textContent.trim(), "");
  assert.equal(submitButton.getAttribute("aria-label"), "提交审核");
  const click = (selector) => {
    const element = document.querySelector(selector);
    assert.ok(element, selector);
    element.click();
  };
  assert.equal(
    document.querySelector("#image-stage").hidden,
    false,
    "默认显示主相机",
  );
  const originalTime = document.querySelector("#player-time").textContent;
  click('.camera-thumb[data-camera="0"]');
  assert.ok(document.querySelector("#main-image").src.endsWith("cam-0-06.jpg"));
  assert.equal(
    document.querySelector("#player-time").textContent,
    originalTime,
    "切换视角保留时间",
  );
  click('[data-action="next-frame"]');
  assert.ok(document.querySelector("#main-image").src.endsWith("cam-0-07.jpg"));
  click('[data-action="previous-frame"]');
  click('.camera-thumb[data-camera="1"]');
  click('[data-action="focus-scene"]');
  assert.equal(document.querySelector("#image-stage").hidden, true);
  assert.equal(document.querySelectorAll(".camera-thumb").length, 6);
  click('[data-action="focus-front"]');
  assert.equal(document.querySelector("#image-stage").hidden, false);
  assert.equal(document.querySelectorAll(".camera-thumb").length, 5);
  click('[data-action="draw"]');
  click('[data-action="choose-label"][data-id="vehicle"]');
  const stage = document.querySelector("#image-stage");
  stage.getBoundingClientRect = () => ({
    left: 0,
    top: 0,
    width: 640,
    height: 360,
  });
  stage.setPointerCapture = () => {};
  stage.dispatchEvent(
    new dom.window.MouseEvent("pointerdown", {
      bubbles: true,
      button: 0,
      clientX: 100,
      clientY: 100,
    }),
  );
  stage.dispatchEvent(
    new dom.window.MouseEvent("pointermove", {
      bubbles: true,
      clientX: 220,
      clientY: 190,
    }),
  );
  stage.dispatchEvent(
    new dom.window.MouseEvent("pointerup", {
      bubbles: true,
      clientX: 220,
      clientY: 190,
    }),
  );
  assert.ok(document.querySelector("#drawer").textContent.includes("T03"));
  assert.equal(
    document.querySelectorAll(".segment-objects .object-card").length,
    3,
  );
  const vehicleType = document.querySelector(
    '[data-object-attribute="vehicle-type"]',
  );
  vehicleType.value = "货车";
  vehicleType.dispatchEvent(new dom.window.Event("change", { bubbles: true }));
  click('[data-action="close-drawer"]');
  click('[data-action="unlink"][data-id="T03"]');
  assert.equal(
    document.querySelectorAll(".segment-objects .object-card").length,
    2,
  );
  click('[data-action="undo"]');
  assert.equal(
    document.querySelectorAll(".segment-objects .object-card").length,
    3,
  );
  click('[data-action="object"][data-id="T03"]');
  assert.equal(
    document.querySelector('[data-object-attribute="vehicle-type"]').value,
    "货车",
  );
  assert.equal(
    submitButton.textContent.trim(),
    "",
    "业务重绘后仍只显示提交图标",
  );
  click('[data-action="close-drawer"]');
  checkButton.click();
  assert.ok(
    document.querySelector("#drawer").textContent.includes("提交前检查"),
  );
  t.mock.timers.tick(3000);
  dom.window.close();
  delete globalThis.window;
  delete globalThis.document;
});
