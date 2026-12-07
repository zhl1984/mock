import { beforeEach, expect, it, vi } from "vitest";
import {
  liveSearchRoot,
  testGenerationConnection,
  testMultimodalConnection,
  testRerankerConnection,
  testVectorConnection,
} from "./remote";

const { request } = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock("axios", () => ({
  default: { create: () => ({ request }), isAxiosError: () => false },
}));

beforeEach(() => request.mockReset());

const config = { enabled: true, model: "" };
const deployedRoot = liveSearchRoot.replace(".com/", ".com:8443/");
const probes = {
  vector: () => testVectorConnection(liveSearchRoot),
  generation: () => testGenerationConnection(`${liveSearchRoot}/generation`),
  multimodal: () =>
    testMultimodalConnection({
      ...config,
      endpoint: `${liveSearchRoot}/multimodal`,
    }),
  reranker: () =>
    testRerankerConnection({
      ...config,
      endpoint: `${liveSearchRoot}/reranker`,
    }),
};

it.each(Object.entries(probes))(
  "%s sends the installed address and discovers the model when needed",
  async (service, probe) => {
    const result = {
      ok: true,
      model: "installed",
      revision: "v1",
      score: 0.8,
      elapsedMs: 2,
    };
    const vector = service === "vector";
    const endpoint = vector ? deployedRoot : `${deployedRoot}/${service}`;
    if (!vector) {
      request.mockResolvedValueOnce({
        data: { code: "0", data: { model: "reported-model" } },
      });
    }
    request.mockResolvedValueOnce({ data: { code: "0", data: result } });

    await expect(probe()).resolves.toEqual(result);
    expect(request).toHaveBeenCalledTimes(vector ? 1 : 2);
    if (!vector) {
      expect(request).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({ method: "GET", url: `/${service}` }),
      );
    }
    expect(request).toHaveBeenLastCalledWith(
      expect.objectContaining({
        method: "POST",
        url: `/test/${service}`,
        data: vector
          ? { endpoint }
          : { ...config, endpoint, model: "reported-model" },
      }),
    );
  },
);
