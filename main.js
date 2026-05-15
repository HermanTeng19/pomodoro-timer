/**
 * main.js — Electron 主进程
 * ===========================
 * 职责：
 *   1. 创建和管理应用窗口（BrowserWindow）
 *   2. 管理系统托盘图标（Tray）及右键菜单
 *   3. 处理渲染进程发来的 IPC 消息（置顶 / 通知 / 托盘更新）
 *   4. 管理应用生命周期（启动、关闭、退出）
 *
 * Electron 架构简介：
 *   - 主进程（Main Process）：运行在 Node.js 环境，可调用系统 API
 *   - 渲染进程（Renderer Process）：运行网页内容，默认不能访问 Node.js
 *   - 两者通过 IPC（进程间通信）交互，preload.js 是安全的桥梁
 */

// ---- 导入依赖 ----
const { app, BrowserWindow, Tray, Menu, ipcMain, Notification, nativeImage } = require('electron');
const path = require('path');

// ---- 全局状态 ----
let mainWindow = null;   // 主窗口实例
let tray = null;         // 系统托盘图标实例
let isQuitting = false;  // 是否正在退出（用于区分"关闭窗口"和"退出应用"）

// ============================================================
// 创建主窗口
// ============================================================
function createWindow() {
  mainWindow = new BrowserWindow({
    width: 380,          // 窗口宽度（像素）
    height: 560,         // 窗口高度（像素）
    resizable: false,    // 禁止拖拽调整大小
    frame: false,        // 无边框窗口（自定义标题栏）
    transparent: true,   // 背景透明（配合 CSS border-radius 实现圆角）
    alwaysOnTop: false,  // 默认不置顶，用户可在界面内开关
    skipTaskbar: false,  // 在任务栏中显示图标

    // 安全配置：开启上下文隔离，禁止渲染进程直接访问 Node.js
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'), // 预加载脚本路径
      contextIsolation: true,  // 渲染进程与主进程上下文隔离（安全必备）
      nodeIntegration: false,  // 渲染进程禁用 Node.js（安全必备）
    },
  });

  // 加载前端页面
  mainWindow.loadFile('index.html');

  // 让窗口在所有桌面空间和全屏应用之上可见
  mainWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });

  // 监听窗口关闭事件：
  //   - 如果用户只是点关闭按钮 → 隐藏窗口（最小化到托盘）
  //   - 如果用户选择了"退出" → 真正关闭
  mainWindow.on('close', (e) => {
    if (!isQuitting) {
      e.preventDefault();   // 阻止默认关闭行为
      mainWindow.hide();    // 改为隐藏到托盘
    }
  });
}

// ============================================================
// 创建系统托盘图标
// ============================================================
function createTray() {
  // 用内联 SVG 生成托盘图标（一个红色小圆点，代表番茄）
  const icon = nativeImage.createFromDataURL(
    'data:image/svg+xml;base64,' + Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><circle cx="8" cy="8" r="7" fill="#e74c3c"/></svg>'
    ).toString('base64')
  );

  // 创建托盘实例，图标缩放到 16x16（macOS 菜单栏标准尺寸）
  tray = new Tray(icon.resize({ width: 16, height: 16 }));
  tray.setToolTip('Pomodoro Timer');

  // 初始化托盘菜单
  updateTrayMenu('25:00');

  // 点击托盘图标 → 切换窗口显示/隐藏
  tray.on('click', () => {
    if (mainWindow.isVisible()) {
      mainWindow.hide();
    } else {
      mainWindow.show();
      mainWindow.focus();  // 同时让窗口获得焦点
    }
  });
}

// ============================================================
// 更新托盘右键菜单
// @param {string} label - 托盘菜单第一行显示的文本（通常为倒计时时间）
// ============================================================
function updateTrayMenu(label) {
  if (!tray) return;  // 托盘未创建则跳过（安全保护）

  // buildFromTemplate 每次调用都会创建全新的 Menu 对象
  // 这样做比修改已有菜单更可靠，避免 Electron 版本兼容问题
  const contextMenu = Menu.buildFromTemplate([
    {
      label: label,        // 例如 "24:59 - 专注"
      enabled: false,      // 禁用状态，仅作信息展示
    },
    { type: 'separator' }, // 分隔线
    {
      label: 'Show Window',
      click: () => {
        if (mainWindow) {
          mainWindow.show();
          mainWindow.focus();
        }
      },
    },
    { type: 'separator' },
    {
      label: 'Quit',
      click: () => {
        isQuitting = true;  // 标记为退出状态，防止 close 事件阻止退出
        app.quit();         // 真正退出应用
      },
    },
  ]);

  // 将菜单绑定到托盘
  tray.setContextMenu(contextMenu);
}

// ============================================================
// IPC 消息处理（渲染进程 ↔ 主进程通信）
// ============================================================

// 通道 1：设置窗口是否置顶
// 渲染进程通过 window.electronAPI.setAlwaysOnTop(true/false) 触发
ipcMain.on('set-always-on-top', (_event, flag) => {
  if (mainWindow) mainWindow.setAlwaysOnTop(flag);
});

// 通道 2：更新托盘标题和菜单
// 渲染进程每秒调用一次，让托盘菜单显示当前倒计时
// 例如 "24:59 - 专注"、"04:30 - 短休"
ipcMain.on('update-tray-title', (_event, title) => {
  if (tray) {
    tray.setToolTip(title);   // 鼠标悬停时的提示文字
    updateTrayMenu(title);    // 重建右键菜单以显示最新时间
  }
});

// 通道 3：发送系统通知
// 番茄计时归零时，渲染进程触发此通知
ipcMain.on('send-notification', (_event, { title, body }) => {
  try {
    // Notification.isSupported() 检查当前系统是否支持桌面通知
    // （macOS / Windows 10+ / Linux 桌面环境均支持）
    if (Notification.isSupported()) {
      const notif = new Notification({ title, body });
      notif.show();
    }
  } catch (_) {
    // 某些极端情况下通知可能失败（如系统权限未授予）
    // 静默忽略，不影响主流程
  }
});

// ============================================================
// 应用生命周期管理
// ============================================================

// 当 Electron 初始化完成、可以创建窗口时触发
// whenReady() 返回 Promise，用 .then() 处理
app.whenReady().then(() => {
  createWindow();  // 创建主窗口
  createTray();    // 创建托盘图标
});

// 所有窗口都关闭时触发
// macOS 下通常不退出应用（用户可能从 Dock 重新激活）
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();  // 非 macOS 平台直接退出
  }
});

// macOS 专属：用户点击 Dock 图标时，如果没窗口则重新显示
app.on('activate', () => {
  if (mainWindow) mainWindow.show();
});

// 应用即将退出前设置标志位
// 确保 before-quit 在任何退出路径（托盘 Quit / Cmd+Q / Dock 退出）都执行
app.on('before-quit', () => {
  isQuitting = true;  // 标记退出，让窗口关闭事件不再阻止
});
