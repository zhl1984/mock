# 设计依据与边界

核对日期：2026-10-24。以下为方法参考，不表示所有 VLA 任务必须采用相同字段。

- DriveLM 官方仓库 docs/data_details.md 将驾驶标注拆为关键帧选择、影响自车行为的关键对象选择、感知/预测/规划问答。https://github.com/OpenDriveLab/DriveLM/blob/main/docs/data_details.md
- DriveLM docs/gvqa.md 用关联关系组织感知、预测、规划问答；因此原型将语言记录与观察时刻、对象证据及片段关联，而非孤立页签。https://github.com/OpenDriveLab/DriveLM/blob/main/docs/gvqa.md
- OpenVLA 官方说明以视觉、指令为输入并预测机器人动作，不能将机器人 7-DoF 直接套为驾驶标注格式。驾驶控制量、轨迹坐标系、采样率必须由实际任务契约确定。https://github.com/openvla/openvla

## 本次设计判断

观察事实、人工预测、建议动作、采集动作区分来源。用于决策的证据不能晚于该决策的观察截止时刻；回看结果单独呈现。任务不提供动作流时不能将手工语义或 AI 建议伪装为实际控制数据。此原型明确显示动作流未提供，并允许按当前语言监督任务提交，不声称产生完整控制训练数据。

## 素材

四路图像使用项目 public/point-cloud-designer/trial/camera_image_0–3 下的既有图像，复制缩略版至本目录 assets。相机使用 CAM 编号，不推测外参对应的方向。共16组源图像，原始时间戳未从数据中取得，原型使用示例时间刻度说明交互；不可作为实际采样率或时间同步证据。标注内容及对象框均为交互示例，不写回项目样本。
