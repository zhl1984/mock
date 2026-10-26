# Page PRD 2.0.0 安装

解压 ZIP 后运行：

```sh
node /解压目录/page-prd/scripts/install.mjs --target ~/.codex/skills/page-prd
```

跨工具共用技能时也可把目标改为 `~/.agents/skills/page-prd`。重装前会备份旧版至 `~/.page-prd-backups/` 并保留已有符号链接。安装后刷新技能列表。

仓库源文件：`skills/page-prd/`。验证：`node --test skills/page-prd/tests/*.node.mjs`。
