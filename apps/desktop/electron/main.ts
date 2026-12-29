import { app, BrowserWindow, Menu, ipcMain, dialog } from "electron";
import path from "node:path";
import { ensureUserDataDirs, getPaths } from "./ipc/paths.js";
import { ensureEnvFile, getEnvStatus } from "./ipc/env.js";
import { getAppInfo, openLogsDir, openExternalUrl, openUserDataDir } from "./ipc/shell.js";
import { initializeDatabase, migrateImageUrls } from "./migrations.js";
import { startNextServer, stopNextServer } from "./next-server.js";

let mainWindow: BrowserWindow | null = null;
let serverUrl: string | undefined;

async function bootstrap(): Promise<void> {
  await ensureUserDataDirs();
  const env = await ensureEnvFile();
  const devUrl = !app.isPackaged && process.env.NEXT_DEV_URL;
  if (devUrl) {
    if (devUrl !== "http://127.0.0.1:3001") throw new Error("Invalid development URL");
    serverUrl = devUrl;
  } else {
    await initializeDatabase();
    serverUrl = (await startNextServer(env)).url;
    await migrateImageUrls(serverUrl);
  }
  mainWindow = createMainWindow(serverUrl);
}

function createMainWindow(serverUrl: string): BrowserWindow {
  const win = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 900,
    minHeight: 600,
    show: false,
    backgroundColor: "#0b2038",
    title: "Forge Studio",
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      preload: path.join(__dirname, "preload.js"),
    },
  });

  win.once("ready-to-show", () => {
    win.show();
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    void openExternalUrl(url);
    return { action: "deny" };
  });

  win.webContents.on("will-navigate", (event, url) => {
    if (new URL(url).origin !== new URL(serverUrl).origin) {
      event.preventDefault();
      void openExternalUrl(url);
    }
  });
  void win.loadURL(serverUrl);

  win.on("closed", () => {
    if (mainWindow === win) mainWindow = null;
  });

  return win;
}

function buildAppMenu(): void {
  const isMac = process.platform === "darwin";
  const template: Electron.MenuItemConstructorOptions[] = [
    ...(isMac
      ? ([
          {
            label: app.getName(),
            submenu: [
              { role: "about" },
              { type: "separator" },
              { role: "services" },
              { type: "separator" },
              { role: "hide" },
              { role: "hideOthers" },
              { role: "unhide" },
              { type: "separator" },
              { role: "quit" },
            ],
          },
        ] as Electron.MenuItemConstructorOptions[])
      : []),
    {
      label: "Datei",
      submenu: [isMac ? { role: "close" } : { role: "quit" }],
    },
    {
      label: "Bearbeiten",
      submenu: [
        { role: "undo" },
        { role: "redo" },
        { type: "separator" },
        { role: "cut" },
        { role: "copy" },
        { role: "paste" },
        { role: "selectAll" },
      ],
    },
    {
      label: "Ansicht",
      submenu: [
        { role: "reload" },
        { role: "forceReload" },
        { role: "toggleDevTools" },
        { type: "separator" },
        { role: "resetZoom" },
        { role: "zoomIn" },
        { role: "zoomOut" },
        { type: "separator" },
        { role: "togglefullscreen" },
      ],
    },
    {
      label: "Hilfe",
      submenu: [
        {
          label: "App-Daten öffnen",
          click: () => void openUserDataDir(),
        },
        {
          label: "Protokolle öffnen",
          click: () => void openLogsDir(),
        },
        {
          label: "Über Forge Studio",
          click: () => {
            const info = getAppInfo();
            void dialog.showMessageBox({
              type: "info",
              title: "Über Forge Studio",
              message: `Forge Studio · ${info.version}`,
              detail: `Electron ${info.electron}\nNode ${info.node}`,
            });
          },
        },
      ],
    },
  ];

  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function registerIpc(): void {
  ipcMain.handle("app:getEnvStatus", () => getEnvStatus());
  ipcMain.handle("app:getInfo", () => getAppInfo());
  ipcMain.handle("app:openUserDataDir", () => openUserDataDir());
  ipcMain.handle("app:openLogsDir", () => openLogsDir());
  ipcMain.handle("app:openExternal", (_e, url: string) => {
    if (typeof url !== "string") return;
    return openExternalUrl(url);
  });
}

// Single-instance lock so two app launches don't race on dev.db.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    registerIpc();
    buildAppMenu();
    void bootstrap().catch((error) => {
      dialog.showErrorBox("Start fehlgeschlagen", `${String(error)}\nLogs: ${getPaths().logsDir}`);
      app.quit();
    });
    app.on("activate", () => {
      if (!mainWindow && serverUrl) mainWindow = createMainWindow(serverUrl);
    });
  });

  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
  });

  app.once("before-quit", (event) => {
    event.preventDefault();
    void stopNextServer().finally(() => app.quit());
  });
}
