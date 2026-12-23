import { app, BrowserWindow, ipcMain } from 'electron'
import { join } from 'node:path'

import type { PrototypeWindowAction } from '../shared/prototype-bridge'

function createWindow(): BrowserWindow {
  const window = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1080,
    minHeight: 680,
    show: false,
    frame: false,
    backgroundColor: '#0f1618',
    title: 'CatCut — Dashboard prototype',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    },
  })

  window.once('ready-to-show', () => window.show())

  if (process.env.ELECTRON_RENDERER_URL) {
    void window.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    void window.loadFile(join(__dirname, '../renderer/index.html'))
  }

  return window
}

function registerPrototypeIpc(): void {
  ipcMain.handle('prototype:version', () => app.getVersion())
  ipcMain.handle('prototype:window-action', (event, action: unknown) => {
    const window = BrowserWindow.fromWebContents(event.sender)
    if (!window) return false

    const validAction = action as PrototypeWindowAction
    if (validAction === 'minimize') {
      window.minimize()
      return true
    }
    if (validAction === 'maximize') {
      if (window.isMaximized()) window.unmaximize()
      else window.maximize()
      return true
    }
    if (validAction === 'close') {
      window.close()
      return true
    }
    return false
  })
}

app.whenReady().then(() => {
  registerPrototypeIpc()
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
