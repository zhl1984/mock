# 多模态大模型服务与配置 Implementation Plan

**Goal:** 在演示机部署Qwen2.5-VL-7B-Instruct-AWQ，提供独立图文API与检索服务配置。

**Architecture:** 新增multimodal配置及固定本地桥接。独立Python环境复用现有CUDA/PyTorch，不改动三个运行中的模型。服务只监听127.0.0.1:8769，经平台API转发；保存配置不执行推理。

**Spec:** src/views/search-settings/requirements.md 的v0.9多模态配置。

- [x] 核实资源和官方模型文件，下载时固定每个文件revision、大小及SHA256，隔离安装AWQ依赖。
- [x] 先补测试，再实现multimodal.py、multimodal_server.py及app.py配置/接口；验证受控图文输入、超时、模型身份、真实视觉探针、旧配置保留。
- [x] 新增前端类型、API、配置分组及语言包；测试默认关闭兼容、保存/重置、必填、禁用及过期响应。
- [x] 备份演示代码和SQLite，启动独立worker；全量后端回归、真实视觉推理、现有模型健康及显存检查后更新API。
- [x] 同步部署记录，运行格式、ESLint、定向测试、类型检查和构建；不做浏览器验收，不推送分支。

验证记录见deploy/semantic-search/README.md。类型检查存在仓库既有错误；中文纯色图问答误判已记录，不将连通性验收等同于标注精度验收。
