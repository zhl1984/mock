import { expect, it } from "vitest";
import type { WorkflowGraph } from "@/api/ops-workflows";
import type { PromptTemplate } from "@/api/prompt-templates";
import { connect } from "./canvas-model";
import { connectedTemplate, platformNodes } from "./platform-workflow";
import { mapWorkflowResponse } from "./workflow-result-mapping";

const templates: PromptTemplate[] = [
  {
    id: "describe",
    name: "中文描述",
    prompt: "描述图像",
    description: "",
    types: ["imageDescription"],
  },
  {
    id: "detect",
    name: "目标检测",
    prompt: "输出目标坐标",
    description: "",
    types: ["objectDetection"],
  },
];

/** Model and output instances have the same definition in both independent drafts. */
function draft(templateId: string): WorkflowGraph {
  return {
    nodes: [
      {
        id: "template",
        type: "WorkflowPrompt",
        x: 0,
        y: 0,
        params: { templateId },
      },
      {
        id: "model",
        type: "WorkflowMultimodal",
        x: 1,
        y: 0,
        params: { modelId: "vision" },
      },
      { id: "output", type: "WorkflowOutput", x: 2, y: 0, params: {} },
    ],
    links: [
      { from: "template", output: "PROMPT", to: "model", input: "PROMPT" },
      {
        from: "model",
        output: "WORKFLOW_RESULT",
        to: "output",
        input: "WORKFLOW_RESULT",
      },
    ],
  };
}

it("resolves each workflow's own template and clears derived output when disconnected", () => {
  const first = draft("describe");
  const second = draft("detect");
  expect(connectedTemplate(first, first.nodes[2]!, templates)).toEqual(
    templates[0],
  );
  expect(connectedTemplate(second, second.nodes[2]!, templates)).toEqual(
    templates[1],
  );
  expect(
    connect(first, {
      from: "template",
      output: "PROMPT",
      to: "output",
      input: "WORKFLOW_RESULT",
    }),
  ).toBeUndefined();
  first.links = first.links.slice(1);
  expect(connectedTemplate(first, first.nodes[2]!, templates)).toBeUndefined();
  expect(connectedTemplate(second, second.nodes[2]!, templates)).toEqual(
    templates[1],
  );
});

it("maps selected label IDs and input coordinates into an editable 2D draft", () => {
  const config = {
    ...platformNodes.WorkflowMapResult.defaults,
    coordinateSpace: "normalized",
    labelTemplateId: "0001",
    templateMappings: '{"car":"car-label"}',
  };
  const output = mapWorkflowResponse(
    JSON.stringify({
      objects: [
        { label: "car", bbox: [0.1, 0.2, 0.4, 0.6] },
        { label: "unknown", bbox: [0.1, 0.2, 0.4, 0.6] },
      ],
    }),
    config,
    100,
    50,
    { width: 200, height: 200 },
  );
  expect(output.objects).toMatchObject([
    { mappedLabel: "car-label", bbox: [20, 40, 80, 120] },
  ]);
  expect(output.unmapped).toEqual(["unknown"]);
  expect(() =>
    mapWorkflowResponse(
      '{"objects":[{"label":"car","bbox":[0.1,0.2,1.1,0.6]}]}',
      config,
      100,
      50,
    ),
  ).toThrow();
});
