# TidyTab

AI 一键整理 Chrome 标签页，自动按主题分组归类 + 智能休眠释放内存。

## 功能

- **AI 智能分组** — 基于 DeepSeek AI 分析标签页标题/URL，自动归类并在 Chrome 标签栏创建原生颜色分组
- **智能休眠** — 定时检查不活跃标签，自动释放内存（5-120 分钟可配）
- **快捷键** — `Ctrl+Shift+9` 一键分组，`Ctrl+Shift+0` 一键休眠
- **搜索过滤** — 弹窗内实时搜索定位标签
- **会话管理** — 保存/恢复标签页会话
- **右键菜单** — 标签页右键快速分组/休眠

## 安装

1. 下载本仓库（Code → Download ZIP 或 git clone）
2. 打开 Chrome，地址栏输入 `chrome://extensions`
3. 右上角开启「开发者模式」
4. 点击「加载已解压的扩展程序」，选择本目录
5. 点击扩展图标 → 设置 → 填入 DeepSeek API Key

## 配置 API Key

1. 前往 [DeepSeek 开放平台](https://platform.deepseek.com/) 注册并获取 API Key
2. 右键 TidyTab 图标 → 选项，或点击弹窗内设置按钮
3. 粘贴 API Key，保存

## 快捷键

| 快捷键 | 功能 |
|--------|------|
| `Ctrl+Shift+9` | AI 一键分组 |
| `Ctrl+Shift+0` | 休眠不活跃标签 |

可在 `chrome://extensions/shortcuts` 自定义。

## 技术栈

Manifest V3 · HTML/CSS/JS · DeepSeek API

## License

MIT
