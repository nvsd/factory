import type { DesktopIpcRequest, DesktopIpcResponse } from "@field-notes/contracts"
import { contextBridge, ipcRenderer } from "electron"

contextBridge.exposeInMainWorld("fieldNotesDesktop", {
  invoke(request: DesktopIpcRequest): Promise<DesktopIpcResponse> {
    return ipcRenderer.invoke("field-notes:ipc", request) as Promise<DesktopIpcResponse>
  }
})
