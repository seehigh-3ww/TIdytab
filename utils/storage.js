// TidyTab - 存储工具

// 保存当前会话
async function saveSession(name) {
  const tabs = await chrome.tabs.query({ currentWindow: true });
  const session = {
    name: name || `会话 ${new Date().toLocaleString('zh-CN')}`,
    createdAt: Date.now(),
    tabs: tabs.map(t => ({ title: t.title, url: t.url, favIconUrl: t.favIconUrl }))
  };

  const result = await chrome.storage.local.get(['savedSessions']);
  const sessions = result.savedSessions || [];
  sessions.unshift(session);

  // 最多保存 20 个会话
  const trimmed = sessions.slice(0, 20);
  await chrome.storage.local.set({ savedSessions: trimmed });
  return session;
}

// 获取所有保存的会话
async function getSessions() {
  const result = await chrome.storage.local.get(['savedSessions']);
  return result.savedSessions || [];
}

// 删除会话
async function deleteSession(index) {
  const result = await chrome.storage.local.get(['savedSessions']);
  const sessions = result.savedSessions || [];
  sessions.splice(index, 1);
  await chrome.storage.local.set({ savedSessions: sessions });
}

// 恢复会话（在新窗口中打开所有标签）
async function restoreSession(index) {
  const result = await chrome.storage.local.get(['savedSessions']);
  const sessions = result.savedSessions || [];
  if (index >= sessions.length) return;

  const session = sessions[index];
  const urls = session.tabs.map(t => t.url);
  await chrome.windows.create({ url: urls });
}

// 获取触发模式
async function getTriggerMode() {
  const result = await chrome.storage.local.get(['triggerMode']);
  return result.triggerMode || 'manual';
}

// 设置触发模式
async function setTriggerMode(mode) {
  await chrome.storage.local.set({ triggerMode: mode });
}
