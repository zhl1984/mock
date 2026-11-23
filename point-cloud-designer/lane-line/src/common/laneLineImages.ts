const imageRoot = `${import.meta.env.BASE_URL}lane-images`;

export const laneLineMainImage = `${imageRoot}/main.png`;

// 保持原相机通道顺序，按方向匹配用户提供的图片。
export const laneLineCameras = [
    `${imageRoot}/front.png`,
    `${imageRoot}/front-right.png`,
    `${imageRoot}/front-left.png`,
    `${imageRoot}/rear-left.png`,
    `${imageRoot}/rear-right.png`,
    `${imageRoot}/rear.png`,
] as const;

/** 原相机图左上角的 36×24 像素包含完整的方位字样。 */
export const cameraDirectionPatch = { width: 36, height: 24 };

export function isLaneLineCameraImage(url: string | undefined): boolean {
    return laneLineCameras.some((source) => source === url);
}
