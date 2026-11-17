# 目标检测提示词对比

## 范围

2026-11-10，按用户要求仅优化新旧两份提示词的目标检测部分；18项标签和caption的业务要求保留。试验直接调用既有模型，输出正文不保存，仅记录结果数量、格式状态及耗时。当前选择中文检测优先版，不新增页面切换或自动补请求。

## 旧英文版的检测优化

将JSON字段顺序改为objects、tags、caption。目标检测追加指令如下，其余提示词保留原内容：

```text
First localize identifiable cars, traffic_signs and barriers in the actual supplied image. Return objects FIRST, then all 18 tags and a nonempty caption; all three groups are required. One tight xyxy box per object, never duplicate the same object. Use null for uncertain self-assessment rather than discarding a clearly identified object. Only use [] when no target is visually identifiable. Check visible cars mentioned in caption for localization; never fabricate boxes from text alone.
```

两张相同图片重试：第一张返回两个重复汽车框，第二张返回目标坐标但JSON语法不合法，不能将其记为稳定检测成功。未采用该版本覆盖现有服务。

## 中文版的检测优化

完整运行提示词见annotation.py的build_annotation_prompt。仅检测部分改变：先输出objects，使用合法数字坐标示例并禁止复制；bbox仅四数，关闭数组后再输出score；逐个检查可辨识目标、同物体不重复、自评分不确定可用null，只有无目标时才返回[]。

模型按实际送入图片宽高定位，服务端按真实尺寸换算回原图，对外bbox仍为原图绝对像素xyxy。禁止在提示词同时要求模型对未提供的高清原图进行定位；原图尺寸较大不能作为接受超出输入图边界坐标的依据。

三图提示词试验分别返回1、1、7个汽车框，均含18项标签和有效caption，三组格式校验通过。第一张框在缩放图中与可见前车位置相符；这不是所有图片检测精度验收，远处小目标、漏检、误检及自评分仍需人工抽检。英文优化版结果不能与中文版数量合并宣传。

## 保留边界

最多10个实际可辨识目标，空结果不补类别占位；不宽松猜测非法坐标，不按caption生成框。检测、描述、标签仍独立报错；不修改前端或持久化标注正文。
