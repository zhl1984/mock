# Management Pages Restructure Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move model, label, rule, and quality-plan pages into the confirmed local information architecture and rebuild their visible differences from the prototype using the formal Vue/TypeScript/API conventions without copying prototype code.

**Architecture:** Keep the existing route paths, permission keys, API modules, stores, DTO conversions, and business validation. Add a development-only menu projection for the local design account, update route group metadata and i18n labels, then adjust each page's existing Vue components to match the confirmed prototype fields and interactions. GPU resources remain a disabled, non-requesting entry because no formal API exists.

**Tech Stack:** Vue 3 Composition API, TypeScript, Vue Router, Pinia, Axios API modules, Ant Design Vue, `DmAppTable`, Vue I18n, Vitest, Vite.

**Spec:** `docs/superpowers/specs/2026-09-20-management-pages-restructure-design.md`

## Global Constraints

- Prototype source files are reference material only; do not copy React, HTML, CSS, or JavaScript implementation.
- Preserve `/model-config`, `/label-management`, `/rule-center`, and `/quality-plan` route paths and permission keys.
- Use the formal `src/api/` modules for every request; pages and components must not call Axios directly.
- Do not add dependencies or hard-code mock data to cover missing interfaces.
- The GPU resources entry must be visibly disabled, show “功能待接入”, and issue no request.
- User-visible copy belongs in `src/locales/messages/zh-CN.ts`.
- Tables must use `DmAppTable` and the project's table/action-column requirements.
- Dialogs must follow the project's scrollable body and fixed footer form-modal requirements.
- Update relevant requirements documents before changing the corresponding implementation.
- Preserve unrelated user changes in the dirty worktree; only stage files belonging to this feature.
- Validate with targeted tests, `yarn test`, `yarn type-check`, `yarn lint`, `yarn build`, and browser checks after restarting the dev server.

---

### Task 1: Update Requirements and Local Navigation Projection

**Files:**
- Modify: `docs/requirements/navigation/dynamic-menu.md`
- Modify: `src/views/model-config/requirements.md`
- Modify: `src/views/label-management/requirements.md`
- Modify: `src/views/rule-center/requirements.md`
- Modify: `docs/requirements/quality-plan/quality-plan.md`
- Modify: `src/router/index.ts`
- Modify: `src/router/menuTree.ts`
- Modify: `src/layouts/main/menu.ts`
- Modify: `src/stores/user.ts`
- Modify: `src/locales/messages/zh-CN.ts`
- Test: `src/stores/user.test.ts`
- Test: `src/layouts/main/menu.test.ts`

**Interfaces:**
- Consumes: Existing `MemberInfo.menuTree`, `MenuRoute`, `getGroupedMenus`, and `useUserStore`.
- Produces: A development-only effective menu tree for the local design account, route metadata grouped under production/operations, and translated labels “生产中心”, “运维管理”, “模型管理”, and “规则管理”. Production builds continue to consume the server menu tree.

- [ ] **Step 1: Extend the requirements documents before code changes.**
  - Record the target tree: production contains project/annotation/quality/dataset plus label/rule/quality-plan; operations contains merchant plus model; configuration retains only unmigrated pages.
  - Record that local development uses the target menu projection while production still uses server menus.
  - Record the disabled GPU entry and the four page field/interaction requirements already confirmed in the spec.

- [ ] **Step 2: Add failing navigation tests.**
  - Add a test for `getEffectiveMenuTree` or the exported local menu helper proving a development `admin` menu contains `label-management`, `rule-center`, `quality-plan`, and `model-config` under the target synthetic parent keys.
  - Add a test proving a non-development environment or non-`admin` user returns the server menu tree unchanged.
  - Add a `getGroupedMenus` test that maps the synthetic groups to translated titles and the expected route paths.

- [ ] **Step 3: Implement the smallest local menu projection.**
  - Keep the existing `system-management` local behavior intact.
  - Add stable local group nodes for `production-center` and `operations-management` only in development for `admin`.
  - Project existing permission leaves into those groups without changing their permission keys or route names.
  - Ensure the projection does not duplicate a leaf when the backend already returns it.
  - Keep all production code paths based on `member.menuTree`.

- [ ] **Step 4: Update route metadata and translated labels.**
  - Set the four route `groupKey` values to the new target groups and retain their current `permissionKeys`.
  - Change the route title key for model and rule pages to the confirmed management labels.
  - Change the top-level group translations from “项目生产” to “生产中心” and “商户管理” to “运维管理”; retain the existing translation keys if that avoids unrelated route churn.
  - Give the new group permission keys icons through the existing `menuGroupIcons` map.

- [ ] **Step 5: Run targeted navigation tests and commit.**
  - Run: `yarn vitest run src/stores/user.test.ts src/layouts/main/menu.test.ts`
  - Expected: all local projection and grouping tests pass.
  - Commit only the requirement, navigation, store, menu, and i18n files with `feat: restructure local management navigation`.

---

### Task 2: Rebuild Model Management List and Disabled GPU Entry

**Files:**
- Modify: `src/views/model-config/index.vue`
- Modify: `src/views/model-config/components/ModelListPanel.vue`
- Modify: `src/views/model-config/components/ConnectModelModal.vue`
- Modify: `src/views/model-config/components/EditModelModal.vue`
- Modify: `src/views/model-config/requirements.md`
- Modify: `src/locales/messages/zh-CN.ts`
- Create: `src/views/model-config/model-management.test.ts`

**Interfaces:**
- Consumes: `getModelConfigPageApi`, `getModelConfigDetailApi`, `createModelConfigApi`, `updateModelConfigApi`, `deleteModelConfigApi`, existing model form types, and formal label APIs used by the model dialogs.
- Produces: A searchable/filterable model list with the confirmed columns and actions, a disabled GPU resource control with no request, and the existing real CRUD flow unchanged at the API boundary.

- [ ] **Step 1: Write failing model-list tests.**
  - Mount the list with a model fixture and assert the columns expose model name, purpose, self-iteration status, access time, confidence, and actions.
  - Trigger the GPU control and assert it is disabled and emits no page event/request; assert the localized “功能待接入” tooltip/message is present.
  - Assert search input changes the page query keyword and resets the page to one.

- [ ] **Step 2: Add keyword and self-iteration query state in `index.vue`.**
  - Add typed `keyword` and self-iteration filter refs.
  - Pass both values to `getModelConfigPageApi` and reset `pageNo` on search/filter changes.
  - Keep error, loading, delete confirmation, and page correction behavior already implemented.

- [ ] **Step 3: Recompose `ModelListPanel.vue` to match the prototype fields.**
  - Add the search control, self-iteration filter, disabled GPU button, and “接入模型” primary button in the table title tool slot.
  - Use `DmAppTable` service mode and the existing table action classes.
  - Keep row operations as text links in one non-wrapping horizontal action group.
  - Display status through localized labels and existing display mapping, without replacing the API model.

- [ ] **Step 4: Remove prototype-like GPU data and make the entry inert.**
  - Do not render `GpuComputeResources.vue` or any queue/history fixture.
  - Render a disabled action with an accessible label and tooltip using the localized “功能待接入” copy.
  - Verify the disabled control has no click handler that can call an API.

- [ ] **Step 5: Align connect/edit/view dialogs with the formal modal rules.**
  - Keep the existing create/update API payload mapping and label option loading.
  - Ensure the model name, protocol, and service address are disabled in edit mode; all controls are disabled in view mode.
  - Keep body scrolling inside the modal and footer actions visible; retain submit loading and duplicate-submit protection.

- [ ] **Step 6: Run targeted model tests and commit.**
  - Run: `yarn vitest run src/views/model-config/model-management.test.ts`
  - Expected: list fields, filters, disabled GPU behavior, and modal mode tests pass.
  - Commit with `feat: align model management with design`.

---

### Task 3: Rebuild Label Management as the Confirmed Two-Column Workspace

**Files:**
- Modify: `src/views/label-management/index.vue`
- Modify: `src/views/label-management/components/LabelTreePanel.vue`
- Modify: `src/views/label-management/components/LabelTreeNode.vue`
- Modify: `src/views/label-management/components/LabelDetailPanel.vue`
- Modify: `src/views/label-management/components/LabelGroupModal.vue`
- Modify: `src/views/label-management/components/LabelModal.vue`
- Modify: `src/views/label-management/components/LabelPropertyModal.vue`
- Modify: `src/views/label-management/components/LabelPropertyToolAssociationModal.vue`
- Modify: `src/views/label-management/requirements.md`
- Modify: `src/locales/messages/zh-CN.ts`
- Test: `src/views/label-management/index.test.ts`
- Test: Existing label API/component tests as needed for changed conversion behavior

**Interfaces:**
- Consumes: `getLabelTreeNodeListApi`, node CRUD APIs, label detail/property CRUD APIs, tool-binding APIs, `useAnnotationToolStore`, and the existing tree/detail component event contracts.
- Produces: A two-column label workspace whose visible fields and actions match the confirmed design while preserving the formal label data model and API calls.

- [ ] **Step 1: Extend the existing page test with failing layout behavior tests.**
  - Keep the current selection propagation test.
  - Add assertions that tree search, add-group, add-label, and clear-selection events reach the page layer.
  - Add a test that a selected label renders attributes and that an empty selection renders the empty state.

- [ ] **Step 2: Update the tree panel without changing the API model.**
  - Add a localized search field and filter only the rendered tree projection.
  - Keep add group/add label and node edit/delete events typed and routed to existing modals/API actions.
  - Preserve node type and parent IDs from `LabelTreeNode`; do not introduce a second tree DTO.

- [ ] **Step 3: Align the detail panel fields and property actions.**
  - Render group metadata for groups and label metadata plus properties for labels.
  - Keep property add/view/edit/delete and tool-association actions wired to the existing API functions.
  - Keep empty, loading, detail-error, and conflict-error states explicit.

- [ ] **Step 4: Align the property modal to the supported type matrix.**
  - Support NUMBER, TEXT, DATE, BOOLEAN, ENUM, and JSON with the existing conversion helpers.
  - Preserve unit/min/max, default value, required/read-only, enum option editing, and enum multi-select behavior already represented by the API model.
  - Filter irrelevant type-specific fields before submit; do not add a backend field for multi-select.

- [ ] **Step 5: Verify tool association remains real and inert on failures.**
  - Load tool definitions through the existing store.
  - Save the complete binding array through `saveLabelPropertyToolBindingsApi` and refresh the selected detail after success.
  - Surface API failure messages and do not replace failed loads with prototype choices.

- [ ] **Step 6: Run focused label tests and commit.**
  - Run: `yarn vitest run src/views/label-management/index.test.ts src/api/label.test.ts`
  - Expected: selection, empty state, property conversion, and tool-binding tests pass.
  - Commit with `feat: align label management with design`.

---

### Task 4: Align Rule Management List and Condition Dialog

**Files:**
- Modify: `src/views/rule-center/index.vue`
- Modify: `src/views/rule-center/components/RuleModal.vue`
- Modify: `src/views/rule-center/components/RuleConditionPanel.vue`
- Modify: `src/views/rule-center/components/rule-condition-panel.ts`
- Modify: `src/views/rule-center/requirements.md`
- Modify: `src/locales/messages/zh-CN.ts`
- Test: `src/views/rule-center/components/rule-condition-panel.test.ts`
- Create: `src/views/rule-center/rule-management.test.ts`

**Interfaces:**
- Consumes: Rule Store, `getRuleDetailApi`, `createRuleApi`, `updateRuleApi`, `deleteRuleApi`, label tree/detail APIs, and existing condition conversion helpers.
- Produces: A rule list with columns rule/description/label/actions and a typed WHILE/THEN condition editor that submits only formal `RuleContent` structures.

- [ ] **Step 1: Add failing list and condition tests.**
  - Assert the list columns are rule, rule description, label name, and actions.
  - Assert a `THEN`-only rule does not submit a `while` group.
  - Assert switching labels clears conditions whose attribute IDs are no longer available.
  - Keep the existing zero/false/array condition validity tests.

- [ ] **Step 2: Update the rule list mapping and search.**
  - Keep the Store as the source of truth and filter by rule name, description, and label name for the local list search.
  - Remove the old conditions column from the visible list and add rule description.
  - Keep text-link view/edit/delete actions, danger styling, confirmation, and refresh behavior.

- [ ] **Step 3: Align `RuleModal.vue` with the prototype field order and modes.**
  - Keep create/view/edit mode behavior and loading states.
  - Render rule name, rule type, selected label, description, WHILE (when applicable), and THEN sections in that order.
  - Disable all controls in view mode and disable submit while detail loading or saving.

- [ ] **Step 4: Keep condition values type-aware and formal.**
  - Use label attribute types to select number, date, boolean, enum, JSON, or text controls.
  - Support AND/OR, add, and delete actions with localized labels.
  - Convert the UI discriminated value model into `RuleValue` at submit and omit an empty WHILE group for THEN-only rules.

- [ ] **Step 5: Run focused rule tests and commit.**
  - Run: `yarn vitest run src/views/rule-center/components/rule-condition-panel.test.ts src/views/rule-center/rule-management.test.ts`
  - Expected: list field, mode, label-switch cleanup, and condition conversion tests pass.
  - Commit with `feat: align rule management with design`.

---

### Task 5: Align Quality Plan List and Multi-Level Modal

**Files:**
- Modify: `src/views/quality-plan/index.vue`
- Modify: `src/views/quality-plan/components/QualityPlanModal.vue`
- Modify: `src/locales/messages/zh-CN.ts`
- Test: Existing `src/api/quality-plan.test.ts`
- Create: `src/views/quality-plan/quality-plan.test.ts`

**Interfaces:**
- Consumes: Existing quality-plan Store, API DTO conversions, pagination query model, and modal form model.
- Produces: A design-aligned quality plan list and modal with real CRUD, continuous level ordering, scope/sample-rate linkage, and disabled current dictionary fields.

- [ ] **Step 1: Add failing modal interaction tests.**
  - Assert create mode starts with one “初检” level.
  - Assert adding a level appends the next order and deleting cannot remove the last level.
  - Assert switching full scope sets sample rate to 100 and disables the input; switching sampled clears it.
  - Assert view mode disables fields and hides mutation controls.

- [ ] **Step 2: Align list fields and search controls.**
  - Keep service pagination and level-count filtering through `DmAppTable`.
  - Render plan name, description, quality levels, and text-link actions exactly as confirmed.
  - Preserve retry, empty, deletion page correction, and Store refresh behavior.

- [ ] **Step 3: Align modal structure and level controls.**
  - Keep the standard modal header/body/footer; only the body scrolls.
  - Render plan name/description followed by ordered level sections with name, scope, sample rate, execution mode, and assignment mode.
  - Keep execution and assignment selects disabled with only the current formal dictionary values.
  - Preserve required validation, integer sample-rate bounds, minimum one level, confirmation before level removal, and submit loading.

- [ ] **Step 4: Run quality plan tests and commit.**
  - Run: `yarn vitest run src/api/quality-plan.test.ts src/views/quality-plan/quality-plan.test.ts`
  - Expected: API conversion and modal interaction tests pass.
  - Commit with `feat: align quality plan with design`.

---

### Task 6: Full Verification and Browser Acceptance

**Files:**
- Modify only any test or implementation files needed to resolve failures from Tasks 1-5.
- Do not stage unrelated pre-existing worktree changes.

**Interfaces:**
- Consumes: All completed navigation and page tasks.
- Produces: Verified local design build and a concise record of any remaining backend/interface limitation.

- [ ] **Step 1: Run the full automated suite.**
  - Run: `yarn test`
  - Expected: Vitest exits successfully with all existing and new tests passing.

- [ ] **Step 2: Run static checks and production build.**
  - Run: `yarn type-check`
  - Expected: `vue-tsc` exits with no diagnostics.
  - Run: `yarn lint`
  - Expected: ESLint exits with zero warnings or errors.
  - Run: `yarn build`
  - Expected: type-check and Vite production build complete successfully.

- [ ] **Step 3: Restart the local dev server.**
  - Stop any stale Vite process and run `yarn dev` from `/Users/zhl/Desktop/标注平台/fe-management`.
  - Record the actual local URL printed by Vite.

- [ ] **Step 4: Verify the browser flows.**
  - Log in with the local design account and confirm production/operations grouping and all four page entries.
  - Verify model search/filter/list/actions, the disabled GPU entry and its “功能待接入” message, and create/view/edit modal modes.
  - Verify label tree filtering, selection, property CRUD, enum configuration, and tool association.
  - Verify rule list fields, WHILE/THEN conditions, type-aware values, and CRUD.
  - Verify quality plan level add/remove, scope linkage, read-only dictionary controls, pagination, and CRUD.
  - Repeat key checks at a narrow viewport and in both theme modes; confirm no overlap or hidden footer actions.

- [ ] **Step 5: Review the final diff and report.**
  - Run: `git diff --check` and `git status --short`.
  - Confirm only intended feature files are staged or committed.
  - Report the dev URL, verification commands and results, and the remaining GPU API limitation.

## Plan Self-Review

- Navigation requirements are covered by Task 1, including local-only projection and production server-menu preservation.
- Model requirements and the GPU interface gap are covered by Task 2.
- Label tree, properties, enum configuration, and tool bindings are covered by Task 3.
- Rule list fields, WHILE/THEN conditions, type-aware values, and formal operators are covered by Task 4.
- Quality plan list, modal, level rules, dictionary constraints, and DTO conversions are covered by Task 5.
- Automated and browser verification requirements are covered by Task 6.
- The placeholder scan passed; the only intentional limitation is the explicit GPU interface gap.
