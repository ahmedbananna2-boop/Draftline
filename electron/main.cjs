const { app, BrowserWindow, Menu, dialog, ipcMain, session } = require('electron');
const path = require('node:path');
const fs = require('node:fs/promises');

const devUrl = process.env.DRAFTLINE_DEV_URL;
let mainWindow = null;

function isAllowedLocalUrl(url) {
  return (
    url.startsWith('file:') ||
    url.startsWith('data:') ||
    url.startsWith('blob:') ||
    url.startsWith('devtools:')
  );
}

function filterFor(filename) {
  const ext = path.extname(filename).slice(1).toLowerCase();
  const names = {
    pdf: ['PDF document', 'pdf'],
    docx: ['Word document', 'docx'],
    md: ['Markdown', 'md'],
    txt: ['Plain text', 'txt'],
    draftline: ['Draftline backup', 'draftline'],
  };
  const match = names[ext];
  return match ? [{ name: match[0], extensions: [match[1]] }] : [];
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1380,
    height: 900,
    minWidth: 900,
    minHeight: 620,
    show: false,
    backgroundColor: '#070a0f',
    title: 'Draftline',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: true,
    },
  });

  mainWindow.once('ready-to-show', () => mainWindow.show());
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', (event, url) => {
    const current = mainWindow.webContents.getURL();
    if (url !== current) event.preventDefault();
  });

  if (devUrl) {
    mainWindow.loadURL(devUrl);
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  });

  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);

    // In the packaged app, everything is local. Only bundled files, object
    // URLs, and data URLs are allowed to load; there is no network path.
    session.defaultSession.webRequest.onBeforeRequest((details, callback) => {
      if (devUrl) {
        const allowed = isAllowedLocalUrl(details.url) || details.url.startsWith(devUrl);
        callback({ cancel: !allowed });
        return;
      }
      callback({ cancel: !isAllowedLocalUrl(details.url) });
    });
    session.defaultSession.setPermissionRequestHandler((_webContents, _permission, callback) => {
      callback(false);
    });

    ipcMain.handle('file:save', async (_event, payload) => {
      const filename = path.basename(String(payload?.filename || 'draftline-export'));
      const data = payload?.data;
      if (!(data instanceof Uint8Array) || data.byteLength === 0) {
        throw new Error('Nothing to save.');
      }
      const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
        title: 'Save from Draftline',
        defaultPath: path.join(app.getPath('documents'), filename),
        filters: filterFor(filename),
      });
      if (canceled || !filePath) return { saved: false, canceled: true };
      await fs.writeFile(filePath, Buffer.from(data));
      return { saved: true, path: filePath };
    });

    createWindow();
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
