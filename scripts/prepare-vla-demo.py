"""Build two complete, attributed 40-keyframe nuScenes demonstration samples.

Usage: python3 scripts/prepare-vla-demo.py /path/to/official_nuscenes_mini_val_2scenes
Source files remain untouched. Re-running deliberately replaces the three task seeds.
Language and confirmation state are platform demonstration annotations, not DriveLM answers.
"""
import itertools
import json
import shutil
import sys
from collections import defaultdict
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
SOURCE = Path(sys.argv[1])
DEST = ROOT / "public/media/vla-drivelm"
CHANNELS = ["CAM_FRONT_LEFT", "CAM_FRONT", "CAM_FRONT_RIGHT", "CAM_BACK", "CAM_BACK_LEFT", "CAM_BACK_RIGHT"]
CAMERA_NAMES = ["左前", "前视", "右前", "后视", "左后", "右后"]


def table(name):
    """Read an official nuScenes metadata table without changing the source."""
    return json.loads((SOURCE / "v1.0-mini" / (name + ".json")).read_text())


def rotation(q):
    """Convert nuScenes w/x/y/z quaternions to sensor-to-parent rotation matrices."""
    w, x, y, z = np.array(q) / np.linalg.norm(q)
    return np.array([[1-2*(y*y+z*z), 2*(x*y-z*w), 2*(x*z+y*w)],
                     [2*(x*y+z*w), 1-2*(x*x+z*z), 2*(y*z-x*w)],
                     [2*(x*z-y*w), 2*(y*z+x*w), 1-2*(x*x+y*y)]])


scenes = {s["name"]: s for s in table("scene")}
samples = table("sample")
calibrations = {v["token"]: v for v in table("calibrated_sensor")}
sensors = {v["token"]: v for v in table("sensor")}
poses = {v["token"]: v for v in table("ego_pose")}
instances = {v["token"]: v for v in table("instance")}
categories = {v["token"]: v for v in table("category")}
annotations = defaultdict(list)
records_by_sample = defaultdict(dict)
for ann in table("sample_annotation"):
    annotations[ann["sample_token"]].append(ann)
for rec in table("sample_data"):
    # Use only genuine keyframes; sweeps are not substituted for missing channels.
    if rec["is_key_frame"]:
        channel = sensors[calibrations[rec["calibrated_sensor_token"]]["sensor_token"]]["channel"]
        records_by_sample[rec["sample_token"]][channel] = rec


def project_object(sample, camera_record, camera_index, offset):
    """Choose a visible participant using its original 3D annotation and calibration.

    World -> camera-ego -> calibrated camera; reject near-plane crossings, clip
    boxes to image bounds, and retain the annotation and instance tokens.
    """
    cal = calibrations[camera_record["calibrated_sensor_token"]]
    pose = poses[camera_record["ego_pose_token"]]
    candidates = []
    for ann in annotations[sample["token"]]:
        category = categories[instances[ann["instance_token"]]["category_token"]]["name"]
        if not category.startswith(("vehicle.car", "vehicle.truck", "vehicle.bus", "human.pedestrian")):
            continue
        width, length, height = ann["size"]
        corners = np.array(list(itertools.product([-length/2, length/2], [-width/2, width/2], [-height/2, height/2]))).T
        world = rotation(ann["rotation"]) @ corners + np.array(ann["translation"])[:, None]
        ego = rotation(pose["rotation"]).T @ (world - np.array(pose["translation"])[:, None])
        cam = rotation(cal["rotation"]).T @ (ego - np.array(cal["translation"])[:, None])
        if cam[2].min() <= 1:
            continue
        pixels = np.array(cal["camera_intrinsic"]) @ cam
        pixels = pixels[:2] / pixels[2]
        x1, y1 = np.maximum(pixels.min(axis=1), [0, 0])
        x2, y2 = np.minimum(pixels.max(axis=1), [camera_record["width"], camera_record["height"]])
        if x2-x1 < 16 or y2-y1 < 16:
            continue
        candidates.append(((x2-x1)*(y2-y1), ann, category, [x1, y1, x2-x1, y2-y1]))
    if not candidates:
        return None
    _, ann, category, box = max(candidates, key=lambda item: item[0])
    pedestrian = category.startswith("human")
    vehicle_type = "货车" if category.startswith("vehicle.truck") else "公交车" if category.startswith("vehicle.bus") else "小轿车"
    attributes = {"visibility": "清晰可见" if ann["visibility_token"] == "4" else "部分遮挡"}
    attributes.update({"observed-motion": "无法判断"} if pedestrian else {"vehicle-type": vehicle_type, "object-note": "由官方3D标注逐帧投影；未进行人工精修"})
    return {"name": "行人" if pedestrian else vehicle_type, "labelId": "pedestrian" if pedestrian else "vehicle",
            "attributes": attributes, "sourceAnnotationToken": ann["token"], "instanceToken": ann["instance_token"],
            "box": {"camera": camera_index, "time": offset, "x": float(box[0]/camera_record["width"]*100),
                    "y": float(box[1]/camera_record["height"]*100), "w": float(box[2]/camera_record["width"]*100),
                    "h": float(box[3]/camera_record["height"]*100), "source": "nuscenes_3d_projection",
                    "sourceAnnotationToken": ann["token"]}}


def prepare_frame(scene_name, sample, first_timestamp, index):
    """Write six resized real images and a deterministic LiDAR subset for one frame."""
    offset = round((sample["timestamp"] - first_timestamp) / 1000)
    records = records_by_sample[sample["token"]]
    cameras = []
    for camera_index, channel in enumerate(CHANNELS):
        rec = records[channel]
        target = f"{scene_name}/cam-{camera_index}-{index}.jpg"
        (DEST / target).parent.mkdir(parents=True, exist_ok=True)
        with Image.open(SOURCE / rec["filename"]) as image:
            image.resize((960, 540)).save(DEST / target, quality=86)
        cameras.append({"channel": channel, "path": target, "token": rec["token"], "timestampUs": rec["timestamp"],
                        "originalPath": rec["filename"], "width": rec["width"], "height": rec["height"],
                        "calibration": calibrations[rec["calibrated_sensor_token"]], "egoPose": poses[rec["ego_pose_token"]]})
    lidar = records["LIDAR_TOP"]
    raw = (SOURCE / lidar["filename"]).read_bytes()
    # The supplied subset uses uncompressed PCD headers around the original five float fields.
    payload = raw.split(b"DATA binary\n", 1)[1] if raw.startswith(b"# .PCD") else raw
    cloud = np.frombuffer(payload, dtype=np.float32).reshape(-1, 5)
    cloud = cloud[::max(1, int(np.ceil(len(cloud)/18000))), :4].copy()
    target = f"{scene_name}/points-{index}.bin"
    cloud.tofile(DEST / target)
    return {"sampleToken": sample["token"], "timestampUs": sample["timestamp"], "offsetMs": offset, "cameras": cameras,
            "lidar": {"path": target, "token": lidar["token"], "timestampUs": lidar["timestamp"], "originalPath": lidar["filename"],
                      "pointCount": len(cloud), "coordinateFrame": "LIDAR_TOP", "calibration": calibrations[lidar["calibrated_sensor_token"]],
                      "egoPose": poses[lidar["ego_pose_token"]]}}


def prepare_segment(index, frame_group, scene_samples, objects, complete, end):
    """Create one eight-frame annotation group; pending groups contain no inferred labels."""
    start, cutoff = frame_group[0]["offsetMs"], frame_group[-1]["offsetMs"]
    segment = {"id": f"A{index+1:02}", "start": start, "end": end, "cutoff": cutoff if complete else start,
               "title": "待标注片段", "confirmed": complete, "objects": [], "evidence": [],
               "values": {key: "" for key in ["behavior", "observation", "instruction", "reason", "prediction"]},
               "qa": [], "checks": {"grounded": complete, "noFuture": complete, "source": complete}, "review": ""}
    if not complete:
        return segment
    for frame, sample in zip(frame_group, scene_samples):
        records = records_by_sample[sample["token"]]
        # Prefer front-view participants; use actual side/rear evidence if none is visible in front.
        participant = None
        for camera_index in [1, 0, 2, 3, 4, 5]:
            participant = project_object(sample, records[CHANNELS[camera_index]], camera_index, frame["offsetMs"])
            if participant:
                break
        if not participant:
            raise ValueError("No visible participant in six views: " + sample["token"])
        instance = participant["instanceToken"]
        if instance not in objects:
            oid = f"T{len(objects)+1:02}"
            objects[instance] = {key: value for key, value in participant.items() if key != "box"}
            objects[instance].update({"id": oid, "name": f"{participant['name']} {oid}", "frames": []})
        obj = objects[instance]
        obj["frames"].append(participant["box"])
        if obj["id"] not in segment["objects"]:
            segment["objects"].append(obj["id"])
        segment["evidence"].append({"id": f"E{index+1}{len(segment['evidence'])+1:02}", "camera": camera_index,
                                    "time": frame["offsetMs"], "object": obj["id"]})
    names = "、".join(next(obj["name"] for obj in objects.values() if obj["id"] == oid) for oid in segment["objects"])
    views = "、".join(dict.fromkeys(CAMERA_NAMES[e["camera"]] for e in segment["evidence"]))
    values = {"behavior": "路口通行观察", "observation": f"本片段{views}画面可见{names}，位置与可见范围参见逐帧对象框。",
              "prediction": "参与者可能继续移动；其运动方向与意图需持续观察，不能仅凭单帧确定。",
              "instruction": "保持对可见参与者及道路通行空间的观察，依据实际交通规则决定通行或让行。",
              "reason": f"判断仅使用片段观察截止时刻及之前的{len(segment['evidence'])}条真实图像证据，关注对象为{'、'.join(segment['objects'])}。"}
    segment.update({"values": values, "title": values["behavior"]})
    for j, (kind, question, answer, deps) in enumerate([
        ("感知问答", "当前片段需要关注哪些交通参与者？", f"关注{names}，位置与身份见片段对象及其逐帧证据。", []),
        ("预测问答", "这些参与者接下来可能如何运动？", values["prediction"], [f"Q{index+1}1"]),
        ("规划问答", "自车应如何应对，依据是什么？", values["instruction"] + values["reason"], [f"Q{index+1}1", f"Q{index+1}2"])]):
        segment["qa"].append({"id": f"Q{index+1}{j+1}", "kind": kind, "time": cutoff, "question": question, "answer": answer, "dependsOn": deps})
    return segment


result = {"schemaVersion": 2, "samples": []}
for number, scene_name in enumerate(["scene-0103", "scene-0796"], 1):
    scene = scenes[scene_name]
    sequence = sorted([sample for sample in samples if sample["scene_token"] == scene["token"]], key=lambda sample: sample["timestamp"])
    if len(sequence) != 40:
        raise ValueError(f"{scene_name}: expected 40 genuine frames, got {len(sequence)}")
    frames = [prepare_frame(scene_name, sample, sequence[0]["timestamp"], index) for index, sample in enumerate(sequence)]
    objects = {}
    # Equal eight-frame groups preserve the existing confirmed-segment progress calculation.
    segments = [prepare_segment(index, frames[index*8:(index+1)*8], sequence[index*8:(index+1)*8], objects,
                                number == 1 or index < 4, frames[(index+1)*8]["offsetMs"] - 1 if index < 4 else frames[-1]["offsetMs"])
                for index in range(5)]
    # Use the existing road-driving label for the second scene rather than inventing a new enum.
    if number == 2:
        for segment in segments:
            if segment["confirmed"]:
                segment["title"] = segment["values"]["behavior"] = "保持行驶"
    result["samples"].append({"itemId": f"project-sample-{number}", "episodeId": f"DriveLM-demo-{number:03}",
        "name": f"{scene_name} · 完整40帧", "submitted": False, "durationMs": frames[-1]["offsetMs"],
        "source": {"dataset": "nuScenes mini / DriveLM-style demo", "sceneName": scene_name, "sceneToken": scene["token"],
                   "description": scene["description"], "annotationSource": "platform_demo_not_official_drivelm",
                   "reference": "https://github.com/OpenDriveLab/DriveLM", "mediaSource": SOURCE.name,
                   "notice": "真实nuScenes传感器数据；问答为按DriveLM方法补充的平台演示标注，非官方DriveLM答案。"},
        "context": {"scene": "城市路口" if number == 1 else "城市道路", "weather": "阴" if number == 1 else "晴", "light": "白天",
                    "goal": "观察完整场景，关联关键对象、证据及感知/预测/规划问答。"},
        "media": {"frames": frames}, "segments": segments, "objects": list(objects.values())})
for task in ["project-task-1", "project-task-3", "project-task-5"]:
    target = ROOT / "src/mock/fixtures" / f"vla-annotation%3APJLOCAL9009%3A{task}.json"
    target.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n")
# Remove only the five obsolete media directories owned by the previous generator.
for index in range(1, 6):
    old = DEST / f"sample-{index}"
    if old.is_dir():
        shutil.rmtree(old)
print("Prepared two scenes: 80 frames, 480 camera images, 80 LiDAR frames; progress 100% / 80%.")
