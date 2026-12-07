import { expect, it, vi } from "vitest";
import { loadRemoteState, remoteRequest } from "@/api/semantic-search/remote";
import { runPromptTemplateTrial } from "./prompt-template-trial";

vi.mock("@/api/semantic-search/remote", () => ({
  liveSearchRoot: "https://example.invalid/platform",
  loadRemoteState: vi.fn(),
  remoteRequest: vi.fn(),
}));

const image = "data:image/jpeg;base64,YQ==";

it("rejects an empty prompt or invalid image before contacting the service", async () => {
  await expect(runPromptTemplateTrial("", image)).rejects.toThrow();
  await expect(
    runPromptTemplateTrial("描述", "https://remote/image.jpg"),
  ).rejects.toThrow();
  expect(loadRemoteState).not.toHaveBeenCalled();
});

it.each([
  ["Qwen4-35B-A3B-UD-IQ4_XS", true, 1000],
  ["Qwen4-35B-A3B-UD-IQ4_XS", false, undefined],
  ["Qwen2.5-VL-7B-Instruct-AWQ", true, undefined],
] as const)(
  "uses the requested coordinate contract for %s (detection: %s)",
  async (model, detection, grid) => {
    vi.mocked(loadRemoteState).mockResolvedValue({
      schema: 1,
      datasets: [],
      images: [],
      candidates: [],
      histories: [],
      settings: {
        endpoint: "https://example.invalid/platform",
        model: "embedding-model",
        threshold: 0.5,
        historyDays: 30,
        connections: [],
        multimodal: {
          enabled: true,
          model,
          endpoint: "https://example.invalid/platform/multimodal",
        },
      },
    });
    vi.mocked(remoteRequest).mockResolvedValue({
      model,
      choices: [{ message: { content: "[]" } }],
    });
    const result = await runPromptTemplateTrial(
      "标注车辆",
      image,
      undefined,
      undefined,
      detection,
    );
    expect(result.detectionGrid).toBe(grid);
    expect(remoteRequest).toHaveBeenLastCalledWith(
      "POST",
      "/multimodal/v1/chat/completions",
      expect.objectContaining({
        model,
        messages: [
          {
            role: "user",
            content: [
              {
                type: "text",
                text: grid ? expect.stringContaining("0 到 1000") : "标注车辆",
              },
              { type: "image_url", image_url: { url: image } },
            ],
          },
        ],
      }),
      expect.any(Object),
    );
  },
);
