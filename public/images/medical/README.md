# 医疗原型CT参考序列

- 来源：用户提供的医疗查看器 `http://sc.whdei.com/health/viewer?taskId=53&itemId=134&StudyInstanceUIDs=1.3.6.1.4.1.14519.5.2.1.6279.6001.178055839088630125000227320316` 中公开LIDC胸部CT序列。
- `chest-ct/001.jpg` 至 `113.jpg` 是按层顺序预渲染的512×512图像，供同源医疗设计原型按需加载和演示切层、矩形标注。
- `hu/001.png` 至 `113.png` 来自相同序列的原始DICOM像素，与JPEG按InstanceNumber 85至197一一对应；先以Slope=1、Intercept=-1024换算HU，再无损编码成RGBA PNG：`HU = R + G × 256 - 32768`，B=0，A=255。它们用于ROI强度统计，不能作为普通图片替换或做有损压缩。解码后保留负值及超过255的强度。
- 标定记录在 `src/api/medical-reference.json`：512×512，PixelSpacing为0.703125×0.703125mm。长度/面积使用该间距，强度读取经既有API层按层加载同源PNG，未引入DICOM运行库、额外服务、依赖或构建入口。
- 各原型样本共用此参考序列，未绑定真实患者样本；此目录不包含登录凭证或DICOM后台接入。
