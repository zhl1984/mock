import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { findPage, directoryFor, createFileSession } from "./state.mjs";
const { pages } = JSON.parse(
  await readFile(new URL("./manifest.json", import.meta.url)),
);

test("真实路由只匹配已登记页面，目录限当前模块且按父子关系编号", () => {
  assert.equal(
    findPage(pages, "/admin/login?redirect=/project-management").id,
    "login",
  );
  assert.equal(findPage(pages, "/project-management/A/unknown"), null);
  assert.deepEqual(
    directoryFor(pages, "login").map((x) => [x.page.id, x.number]),
    [["login", "1"]],
  );
  const rows = directoryFor(pages, "project-list");
  assert.equal(
    rows.length,
    pages.filter((page) => page.module === "项目管理").length,
  );
  for (const id of ["project-embodied-workbench", "project-image-workbench"]) {
    assert.ok(!rows.some((row) => row.page.id === id));
    const directory = directoryFor(pages, id);
    assert.equal(directory.length, 1);
    assert.equal(directory[0].page.id, id);
    assert.equal(directory[0].page.parent, null);
    assert.equal(directory[0].number, "1");
    assert.equal(directory[0].depth, 0);
  }
  for (const path of [
    "/uitool/image-annotation?projectId=PJ01&taskId=T1&itemId=S1#canvas",
    "/uitool/image-annotation-quality?projectId=PJ01&taskId=T1",
  ]) {
    assert.equal(findPage(pages, path).id, "project-image-workbench");
  }
  assert.equal(findPage(pages, "/uitool/image-annotation-unknown"), null);
  assert.equal(
    rows.find((row) => row.page.id === "project-create").number,
    "1.1",
  );
  assert.equal(
    rows.find((row) => row.page.id === "project-review-records").depth,
    3,
  );
  assert.equal(
    findPage(pages, "/project-management/create").id,
    "project-create",
  );
  assert.equal(
    findPage(pages, "/project-management/PJ01/tasks/T1/review-records").id,
    "project-review-records",
  );
});

test("保存期间继续输入时串行保存最新文本，不将旧快照标为全部已保存", async () => {
  let finish;
  const calls = [];
  const session = createFileSession(async (...args) => {
    calls.push(args);
    if (calls.length === 1)
      await new Promise((resolve) => {
        finish = resolve;
      });
    return { version: "v" + calls.length };
  });
  session.reset("login", "初稿", "v0");
  session.change("第一版");
  const saving = session.save();
  session.change("第二版");
  finish();
  assert.equal(await saving, true);
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[1], ["login", "第二版", "v1"]);
  assert.equal(session.dirty, false);
  assert.equal(session.content, "第二版");
});

test("保存冲突保留修改，后续自动保存不继续覆盖，普通失败可重试", async () => {
  let conflict = true;
  let calls = 0;
  const session = createFileSession(async () => {
    calls++;
    if (conflict) throw Object.assign(new Error("文件已更新"), { status: 409 });
    return { version: "v1" };
  });
  session.reset("login", "初稿", "v0");
  session.change("修改");
  assert.equal(await session.save(), false);
  assert.equal(session.content, "修改");
  assert.equal(session.dirty, true);
  assert.equal(session.conflict, true);
  assert.equal(await session.save(), false);
  assert.equal(calls, 1);
  conflict = false;
  session.reset("login", "初稿", "v0");
  session.change("修改");
  assert.equal(await session.save(), true);
});

test("动态文档参数仅占一段，静态新增页优先，其他模块目录不混入", () => {
  assert.equal(
    findPage(pages, "/dataset-management/create").id,
    "dataset-create",
  );
  assert.equal(
    findPage(pages, "/merchant-management/create").id,
    "merchant-create",
  );
  assert.equal(
    findPage(pages, "/project-management/P1/tasks/T1/annotation").id,
    "project-annotation",
  );
  assert.equal(
    findPage(pages, "/project-management/P1/tasks/T1/unknown"),
    null,
  );
  assert.deepEqual(
    directoryFor(pages, "member-list").map((row) => row.page.id),
    ["member-list", "member-create", "member-edit"],
  );
});

test("任务管理五页独立成文，审核记录保持四级且不混入管理端", () => {
  const rows = directoryFor(pages, "task-list");
  assert.deepEqual(
    rows.map((row) => [row.page.id, row.number]),
    [
      ["task-list", "1"],
      ["task-project", "1.1"],
      ["task-annotation", "1.1.1"],
      ["task-review-records", "1.1.1.1"],
      ["task-review", "1.1.2"],
    ],
  );
  assert.equal(
    findPage(pages, "/task-management/P1/tasks/T1/review").id,
    "task-review",
  );
  assert.ok(rows.every((row) => row.page.module === "任务管理"));
});

test("服务器归属校正后采用权威内容，但不覆盖请求期间的新输入", async () => {
  const file = createFileSession(async () => ({
    version: "server",
    content: "权威归属正文",
  }));
  file.reset("page", "初始", "old");
  file.change("客户端正文");
  assert.equal(await file.save(), true);
  assert.equal(file.content, "权威归属正文");
});
