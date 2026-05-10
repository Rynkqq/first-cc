// Electron 核心模块导入
const { app, BrowserWindow, ipcMain, Tray, Menu, nativeImage, Notification } = require('electron');
// Node.js 内置模块
const path = require('path');  // 路径处理模块
const fs = require('fs');      // 文件系统模块

let mainWindow;  // 主窗口实例
let tray;         // 系统托盘图标实例

// 数据存储路径：使用 Electron 提供的 userData 目录（跨平台兼容）
const DATA_DIR = path.join(app.getPath('userData'), 'data');
const DATA_FILE = path.join(DATA_DIR, 'pomodoro.json');

// 应用默认数据结构
const defaultData = {
  tasks: [],                    // 用户任务列表
  completedPomodoros: [],       // 已完成的番茄钟记录
  settings: {
    workDuration: 25,           // 工作时长（分钟）
    breakDuration: 5,           // 短休息时长（分钟）
    longBreakDuration: 15,      // 长休息时长（分钟）
    autoStartBreak: false,      // 工作结束后是否自动开始休息
    autoStartWork: false,       // 休息结束后是否自动开始工作
    theme: 'light'              // 界面主题：light 或 dark
  }
};

// 确保数据目录和文件存在
function ensureDataDir() {
  // 检查数据目录是否存在，不存在则递归创建
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  // 检查数据文件是否存在，不存在则写入默认数据
  if (!fs.existsSync(DATA_FILE)) {
    fs.writeFileSync(DATA_FILE, JSON.stringify(defaultData, null, 2));
  }
}

// 从 JSON 文件加载数据
function loadData() {
  ensureDataDir();  // 先确保目录存在
  try {
    const data = fs.readFileSync(DATA_FILE, 'utf-8');
    return JSON.parse(data);  // 解析 JSON 并返回
  } catch (error) {
    // 读取失败时返回默认数据
    return defaultData;
  }
}

// 保存数据到 JSON 文件
function saveData(data) {
  ensureDataDir();  // 先确保目录存在
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));  // 格式化 JSON 并写入
}

// 创建应用主窗口
function createWindow() {
  mainWindow = new BrowserWindow({
    width: 500,           // 窗口宽度
    height: 700,          // 窗口高度
    minWidth: 400,        // 最小宽度
    minHeight: 600,       // 最小高度
    frame: true,          // 显示窗口标题栏
    resizable: true,      // 允许调整大小
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),  // 预加载脚本（暴露安全的 API 给渲染进程）
      nodeIntegration: false,                      // 禁用 Node.js 集成（安全措施）
      contextIsolation: true                        // 启用上下文隔离（安全措施）
    },
    titleBarStyle: 'default'  // 标题栏样式
  });

  mainWindow.loadFile('index.html');  // 加载应用主页

  // 最小化事件：隐藏窗口而不是真的最小化到任务栏
  mainWindow.on('minimize', (event) => {
    event.preventDefault();
    mainWindow.hide();
  });

  // 关闭事件：应用未真正退出时，只隐藏窗口
  mainWindow.on('close', (event) => {
    if (!app.isQuitting) {
      event.preventDefault();
      mainWindow.hide();
    }
  });
}

// 创建系统托盘图标
function createTray() {
  const iconPath = path.join(__dirname, 'assets', 'icon.png');
  const icon = nativeImage.createFromPath(iconPath);

  // 创建托盘图标：如果图标加载失败则使用空图标，否则调整为 16x16 大小
  tray = new Tray(icon.isEmpty() ? nativeImage.createEmpty() : icon.resize({ width: 16, height: 16 }));

  // 托盘右键菜单
  const contextMenu = Menu.buildFromTemplate([
    { label: 'Show', click: () => mainWindow.show() },  // 显示窗口
    { label: 'Quit', click: () => app.quit() }          // 退出应用
  ]);

  tray.setToolTip('Pomodoro Clock');  // 鼠标悬停时显示的提示
  tray.setContextMenu(contextMenu);    // 设置右键菜单
  tray.on('double-click', () => mainWindow.show());  // 双击显示窗口
}

// 应用就绪时执行
app.whenReady().then(() => {
  ensureDataDir();  // 确保数据目录存在
  createWindow();  // 创建主窗口
  createTray();    // 创建托盘图标

  // activate 事件：macOS 点击 Dock 图标时触发
  app.on('activate', () => {
    // 如果没有打开的窗口，则创建一个新窗口
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

// 所有窗口关闭时的事件
app.on('window-all-closed', () => {
  // 非 macOS 平台直接退出应用
  // macOS 习惯保持应用在后台运行
  if (process.platform !== 'darwin') app.quit();
});

// 应用退出前的事件
app.on('before-quit', () => {
  app.isQuitting = true;  // 设置退出标志，防止关闭窗口时误退出
});

// IPC 通信：渲染进程可以调用的主进程方法

// 获取所有数据
ipcMain.handle('get-data', () => loadData());

// 保存所有数据
ipcMain.handle('save-data', (event, data) => {
  saveData(data);
  return { success: true };
});

// 获取设置
ipcMain.handle('get-settings', () => {
  const data = loadData();
  return data.settings;
});

// 保存设置
ipcMain.handle('save-settings', (event, settings) => {
  const data = loadData();
  data.settings = settings;
  saveData(data);
  return { success: true };
});

// 显示系统通知
ipcMain.handle('show-notification', (event, { title, body }) => {
  // 检查系统是否支持通知
  if (Notification.isSupported()) {
    new Notification({ title, body }).show();
  }
  return { success: true };
});
