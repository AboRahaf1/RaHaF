const { app, BrowserWindow, shell } = require('electron');
const path = require('path');

const APP_URL = 'https://rahaf-soft.ai.studio/';

const ALLOWED_POPUP_HOSTS = [
  'rahaf-soft.ai.studio',
  'accounts.google.com',
  'apis.google.com',
  'firebaseapp.com',
  'web.app',
  'googleapis.com',
];

function isAllowedPopupHost(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return ALLOWED_POPUP_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));
  } catch {
    return false;
  }
}

function isSafeExternalHttps(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' || parsed.protocol === 'mailto:';
  } catch {
    return false;
  }
}

function createWindow() {
  const iconPath = path.join(__dirname, '../public/pwa-512x512.png');

  const win = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 1024,
    minHeight: 640,
    title: 'RaHaF_Soft - نظام إدارة المخازن',
    icon: iconPath,
    autoHideMenuBar: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
    },
  });

  // Handle Google Sign-In popups internally; open WhatsApp/external links in the OS browser
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isAllowedPopupHost(url)) {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          width: 520,
          height: 680,
          autoHideMenuBar: true,
          webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
            sandbox: true,
          },
        },
      };
    }
    if (isSafeExternalHttps(url)) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  win.webContents.on('did-fail-load', (_event, _errorCode, _errorDescription, validatedURL, isMainFrame) => {
    if (!isMainFrame || validatedURL.startsWith('data:')) return;
    const fallbackHtml = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8" />
  <title>RaHaF_Soft - تعذر الاتصال</title>
  <style>
    body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: #13101C; color: #f8fafc; display: flex; align-items: center; justify-content: center; height: 100vh; text-align: center; }
    .card { max-width: 420px; padding: 32px; border: 1px solid #2e2640; border-radius: 16px; background: #1a1525; }
    h1 { margin: 0 0 10px; font-size: 20px; }
    p { margin: 0 0 22px; font-size: 13px; color: #cbd5e1; line-height: 1.7; }
    button { background: #7c3aed; color: #fff; border: 0; border-radius: 10px; padding: 10px 24px; font-size: 14px; font-weight: 600; cursor: pointer; }
  </style>
</head>
<body>
  <div class="card">
    <h1>تعذر الاتصال بخادم RaHaF_Soft</h1>
    <p>تأكد من اتصال الإنترنت على الجهاز ثم اضغط إعادة المحاولة لفتح النظام.</p>
    <button onclick="location.href='${APP_URL}'">إعادة المحاولة</button>
  </div>
</body>
</html>`;
    win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(fallbackHtml)}`);
  });

  win.loadURL(APP_URL);
}

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
