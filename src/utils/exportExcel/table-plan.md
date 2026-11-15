# DmTable 导出转换实现计划

目标：实现同步纯函数 tableToSheet，不请求接口、不下载、不执行渲染回调。

- [x] 扩展 DmTableColumn 的可选 excel 元数据及递归 children，定义 TableSheetOptions。
- [x] 先写行为测试并确认缺失转换导致失败：显隐、分组表头、路径、格式化、尺寸、合并、异常及真实 XLSX 集成。
- [x] 实现列树预处理、表头矩阵、原始叶子列到导出列映射、表体合并及转换，避免深拷贝输入和逐格样式计算。
- [x] 验证 Table 现有测试及工具测试、ESLint、格式、显式类型检查，记录范围及限制。

约束：Date 在调用方转换；列宽仅根据 width 换算；合并坐标相对 origin；不创建提交。自定义回调异常保留 cause 并附加 Sheet、行列位置。空列输出空 Sheet。
