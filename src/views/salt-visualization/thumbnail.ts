import type { ClipSample } from "./model";
/** 本地BEV关键帧示意：12种道路构图，点/框与ID绑定，环境色对应天气和光照。 */
export function thumbnail(sample: ClipSample, index: number): string {
  let seed = index + 31;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const dark = sample.timeOfDay === "夜间" || sample.lighting === "弱光";
  const bg = dark ? "#0b1420" : sample.weather === "雪" ? "#263544" : "#162434";
  const tilt = ((index % 12) - 6) * 3;
  const points = Array.from({ length: 100 }, () => {
    const x = 12 + rand() * 216,
      y = 16 + rand() * 108;
    return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(0.5 + rand()).toFixed(1)}" fill="${rand() > 0.6 ? "#e4c46d" : "#69abb4"}" opacity="${(0.2 + rand() * 0.6).toFixed(2)}"/>`;
  }).join("");
  const boxes = Array.from(
    {
      length:
        sample.vehicleDensity === "高"
          ? 9
          : sample.vehicleDensity === "中"
            ? 5
            : 2,
    },
    () =>
      `<rect x="${(60 + rand() * 116).toFixed(1)}" y="${(22 + rand() * 90).toFixed(1)}" width="10" height="19" rx="1" fill="#54cdb71c" stroke="#54cdb7" stroke-width="1"/>`,
  ).join("");
  // 六类道路的几何示意独立于12种相机朝向，维度与缩略图表达保持一致。
  const road: Record<string, string> = {
    城市道路: '<path d="M45 0V140M195 0V140M95 0V140M145 0V140"/>',
    高速道路:
      '<path d="M30 0V140M210 0V140M88 0V140M152 0V140M118 0V140M122 0V140"/>',
    乡村道路:
      '<path d="M65 0Q100 65 60 140M175 0Q210 65 170 140M120 0Q155 65 115 140"/>',
    路口: '<path d="M65 0V45H0M175 0V45H240M65 140V95H0M175 140V95H240"/><path d="M0 65H240M120 0V140" stroke-dasharray="7 6"/>',
    隧道: '<path d="M50 0V140M55 0V140M185 0V140M190 0V140M120 0V140"/><path d="M35 18H50M190 18H205M35 60H50M190 60H205M35 102H50M190 102H205" stroke="#f1ce79" stroke-width="3"/>',
    停车场:
      '<path d="M40 20H90V40H40M40 50H90V70H40M40 80H90V100H40M150 20H200V40H150M150 50H200V70H150M150 80H200V100H150"/>',
  };
  const roadDrawing = `<g fill="none" stroke="#728ba3" stroke-width="1">${road[sample.roadType]}</g>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="140" viewBox="0 0 240 140"><rect width="240" height="140" fill="${bg}"/><g stroke="#31485b" stroke-width=".5"><path d="M0 35H240M0 70H240M0 105H240M60 0V140M120 0V140M180 0V140"/></g><g transform="rotate(${tilt} 120 70)">${roadDrawing}${points}${boxes}<rect x="114" y="103" width="12" height="24" rx="2" fill="#5b9cff"/></g></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
