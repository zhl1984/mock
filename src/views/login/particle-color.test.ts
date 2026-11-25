import { expect, it } from "vitest";
import { tsParticles, rangeColorToHsl } from "@tsparticles/engine";
import { loadHexColorPlugin } from "@tsparticles/plugin-hex-color";

/** 真实颜色解析回归：模拟引擎测试无法发现无颜色导致的透明画布。 */
it("resolves particle and link hex colors through the real engine", async () => {
  await loadHexColorPlugin(tsParticles, false);
  for (const value of ["#5687f5", "#91bbff"]) {
    expect(rangeColorToHsl(tsParticles, { value })).toEqual({
      h: expect.any(Number),
      s: expect.any(Number),
      l: expect.any(Number),
    });
  }
});
