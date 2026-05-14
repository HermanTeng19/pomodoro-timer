# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 项目概述

基于 Electron 的番茄钟桌面应用（macOS）。无边框透明窗口 + SVG 圆形进度环 + 系统托盘 + 桌面通知。

## 常用命令

```bash
npm start              # 启动应用
pkill -9 -f "cc-demo1" # 彻底杀死残留 Electron 进程
```

## 架构

```
main.js          -- Electron 主进程：窗口创建、系统托盘、IPC 处理、通知
preload.js       -- contextBridge 暴露安全 API 给渲染进程
index.html       -- 界面结构（SVG 进度环 + 控制按钮 + 设置面板）
style.css        -- 深色主题、圆形进度环样式、布局
renderer.js      -- 计时状态机、DOM 更新、音频通知
assets/          -- 图标和背景图片
```

### Electron 进程模型

- **主进程** (`main.js`)：Node.js 环境，可调用系统 API。创建 BrowserWindow（无边框 `frame: false` + 透明 `transparent: true` 实现圆角窗口）。窗口关闭时拦截 close 事件，隐藏到托盘而非退出。
- **预加载** (`preload.js`)：`contextBridge.exposeInMainWorld` 暴露三个 IPC 方法 — `setAlwaysOnTop`、`sendNotification`、`updateTray`。
- **渲染进程** (`renderer.js`)：纯浏览器环境，`contextIsolation: true` + `nodeIntegration: false`。通过 `window.electronAPI` 调用主进程功能。

### 计时状态机

状态：`IDLE → RUNNING / PAUSED`。模式：`WORK (25m) → SHORT_BREAK (5m) / LONG_BREAK (15m)`。每 4 个番茄自动进入长休。`setInterval` 每秒 tick，归零时播放音频 + 桌面通知 + 自动切换模式。

### SVG 进度环

CSS 中 `stroke-dasharray: 565.49`（圆周长 `2π × 90`）。JS 通过 `setAttribute('stroke-dashoffset', value)` 动态更新进度。**务必使用 `setAttribute` 而非 `style.strokeDashoffset`**，前者在不同 Electron/Chromium 版本中更稳定。

### 系统托盘

托盘图标用内联 SVG 生成（16x16 红色圆点）。右键菜单每次通过 `Menu.buildFromTemplate` 完整重建，**不要用 `getContextMenu()` 修改已有菜单**（兼容性问题）。

## 注意事项

- 所有 `tick()`、`playSound()`、`notify()` 均包裹 try/catch，防止单次异常导致弹窗刷屏
- 背景图通过 CSS `linear-gradient` 半透明遮罩叠在图片上，保证文字可读
- 用户自定义背景图放在 `assets/bg.png`
- `.claude/settings.local.json` 包含项目的 statusLine 和权限配置
