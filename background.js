// TidyTab - Service Worker
// 处理标签事件、快捷键、右键菜单、标签休眠

importScripts('utils/ai.js');

// ============ 安装初始化 ============
chrome.runtime.onInstalled.addListener(() => {
  console.log('TidyTab 已安装');

  // 设置默认配置
  chrome.storage.local.get(
    ['triggerMode', 'savedSessions', 'sleepMinutes', 'sleepEnabled'],
    (result) => {
      const defaults = {};
      if (!result.triggerMode) defaults.triggerMode = 'manual';
      if (!result.savedSessions) defaults.savedSessions = [];
      if (!result.sleepMinutes) defaults.sleepMinutes = 30;
      if (result.sleepEnabled === undefined) defaults.sleepEnabled = true;
      if (Object.keys(defaults).length > 0) {
        chrome.storage.local.set(defaults);
      }
    }
  );

  // 创建右键菜单
  createContextMenus();

  // 启动休眠定时检查
  startSleepAlarm();

  // 验证快捷键注册
  chrome.commands.getAll((cmds) => {
    console.log('[TidyTab] 已注册命令:', cmds.map(c => `${c.name}=${c.shortcut}`).join(', '));
  });
});

// ============ 消息监听 ============
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'getTabs') {
    chrome.tabs.query({ currentWindow: true }, (tabs) => {
      sendResponse({ tabs });
    });
    return true;
  }

  if (message.action === 'createGroups') {
    const { groups } = message;
    createTabGroups(groups).then(() => {
      sendResponse({ success: true });
    }).catch((err) => {
      sendResponse({ success: false, error: err.message });
    });
    return true;
  }

  if (message.action === 'closeGroup') {
    const { tabIds } = message;
    chrome.tabs.remove(tabIds, () => {
      sendResponse({ success: true });
    });
    return true;
  }

  if (message.action === 'activateTab') {
    chrome.tabs.update(message.tabId, { active: true });
    sendResponse({ success: true });
    return true;
  }

  if (message.action === 'discardInactive') {
    discardInactiveTabs().then(count => {
      sendResponse({ success: true, discarded: count });
    }).catch(err => {
      sendResponse({ success: false, error: err.message });
    });
    return true;
  }

  if (message.action === 'getTabStats') {
    getTabStats().then(stats => {
      sendResponse(stats);
    });
    return true;
  }

  if (message.action === 'updateLastActive') {
    updateLastActiveTimes().then(() => {
      sendResponse({ success: true });
    });
    return true;
  }
});

// ============ 快捷键监听 ============
chrome.commands.onCommand.addListener((command) => {
  console.log('[TidyTab] 快捷键触发:', command);
  if (command === 'ai-group') {
    handleAIGroupCommand();
  }
  if (command === 'discard-inactive') {
    handleDiscardCommand();
  }
});

// ============ 右键菜单 ============
function createContextMenus() {
  // 清除旧菜单避免重复
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: 'tidy-group',
      title: '🤖 一键整理所有标签',
      contexts: ['action']
    });
    chrome.contextMenus.create({
      id: 'tidy-sleep',
      title: '💤 休眠不活跃标签',
      contexts: ['action']
    });
  });
}

chrome.contextMenus.onClicked.addListener((info) => {
  if (info.menuItemId === 'tidy-group') {
    handleAIGroupCommand();
  }
  if (info.menuItemId === 'tidy-sleep') {
    handleDiscardCommand();
  }
});

// ============ 标签休眠 ============

// 启动定时器
function startSleepAlarm() {
  chrome.alarms.create('sleepCheck', { periodInMinutes: 5 });
}

// 定时检查并休眠
chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === 'sleepCheck') {
    const result = await chrome.storage.local.get(['sleepEnabled']);
    if (result.sleepEnabled) {
      await discardInactiveTabs();
    }
  }
});

// 休眠不活跃标签页
async function discardInactiveTabs() {
  const result = await chrome.storage.local.get(['sleepMinutes']);
  const sleepMinutes = result.sleepMinutes || 30;
  const now = Date.now();
  const threshold = sleepMinutes * 60 * 1000;

  const tabs = await chrome.tabs.query({ currentWindow: true });
  let discardedCount = 0;

  for (const tab of tabs) {
    // 跳过活跃标签、固定标签、已休眠标签、无 URL 标签
    if (tab.active) continue;
    if (tab.pinned) continue;
    if (tab.discarded) continue;
    if (!tab.url || tab.url.startsWith('chrome://')) continue;
    if (tab.url.startsWith('chrome-extension://')) continue;

    // 通过 storage 记录上次访问时间
    const key = `lastActive_${tab.id}`;
    const stored = await chrome.storage.local.get([key]);
    const lastActive = stored[key] || 0;

    if (lastActive === 0) {
      // 首次记录，标记当前时间
      await chrome.storage.local.set({ [key]: now });
      continue;
    }

    if (now - lastActive > threshold) {
      try {
        await chrome.tabs.discard(tab.id);
        await chrome.storage.local.remove(key);
        discardedCount++;
      } catch (e) {
        // 忽略单个失败
      }
    }
  }

  return discardedCount;
}

// 更新标签访问时间（popup 关闭时调用）
async function updateLastActiveTimes() {
  const tabs = await chrome.tabs.query({ currentWindow: true });
  const now = Date.now();
  for (const tab of tabs) {
    if (tab.id) {
      const key = `lastActive_${tab.id}`;
      await chrome.storage.local.set({ [key]: now });
    }
  }
}

// ============ 快捷键处理 ============

async function handleAIGroupCommand() {
  try {
    const tabs = await chrome.tabs.query({ currentWindow: true });
    if (tabs.length === 0) return;

    const result = await chrome.storage.local.get(['deepseekApiKey']);
    if (!result.deepseekApiKey) {
      chrome.action.setBadgeText({ text: 'KEY' });
      chrome.action.setBadgeBackgroundColor({ color: '#ef4444' });
      setTimeout(() => chrome.action.setBadgeText({ text: '' }), 4000);
      // 同时设置 pendingAction，用户打开弹窗后会看到提示
      chrome.storage.local.set({ pendingAction: 'ai-group' });
      return;
    }

    // 直接执行 AI 分组
    const groups = await aiGroupTabs(tabs);
    await createTabGroups(groups);

    // 成功反馈
    const groupCount = Object.keys(groups).length;
    chrome.action.setBadgeText({ text: String(groupCount) });
    chrome.action.setBadgeBackgroundColor({ color: '#4f46e5' });
    setTimeout(() => chrome.action.setBadgeText({ text: '' }), 5000);
  } catch (err) {
    console.error('handleAIGroupCommand error:', err);
    chrome.action.setBadgeText({ text: 'ERR' });
    chrome.action.setBadgeBackgroundColor({ color: '#ef4444' });
    setTimeout(() => chrome.action.setBadgeText({ text: '' }), 3000);
  }
}

async function handleDiscardCommand() {
  try {
    const count = await discardInactiveTabs();
    if (count > 0) {
      chrome.action.setBadgeText({ text: String(count) });
      chrome.action.setBadgeBackgroundColor({ color: '#22c55e' });
      setTimeout(() => chrome.action.setBadgeText({ text: '' }), 3000);
    }
  } catch (err) {
    console.error('handleDiscardCommand error:', err);
  }
}

// ============ 标签统计 ============
async function getTabStats() {
  const tabs = await chrome.tabs.query({ currentWindow: true });
  const result = await chrome.storage.local.get(['sleepMinutes']);
  const sleepMinutes = result.sleepMinutes || 30;

  const now = Date.now();
  let activeCount = 0;
  let inactiveCount = 0;
  let discardedCount = 0;
  let totalMemory = 0;

  for (const tab of tabs) {
    if (tab.active) {
      activeCount++;
    } else if (tab.discarded) {
      discardedCount++;
    } else {
      const key = `lastActive_${tab.id}`;
      const stored = await chrome.storage.local.get([key]);
      const lastActive = stored[key] || 0;
      if (lastActive > 0 && now - lastActive > sleepMinutes * 60 * 1000) {
        inactiveCount++;
      }
    }
  }

  return {
    total: tabs.length,
    activeCount,
    inactiveCount,
    discardedCount,
    sleepMinutes
  };
}

// ============ 创建 Chrome 原生标签组 ============
async function createTabGroups(groups) {
  const colors = ['grey', 'blue', 'red', 'yellow', 'green', 'pink', 'purple', 'cyan', 'orange'];
  let colorIndex = 0;

  for (const [groupName, tabs] of Object.entries(groups)) {
    if (tabs.length === 0) continue;

    const tabIds = tabs.map(t => t.id).filter(id => id !== undefined);
    if (tabIds.length === 0) continue;

    try {
      const groupId = await chrome.tabs.group({ tabIds });
      await chrome.tabGroups.update(groupId, {
        title: groupName,
        color: colors[colorIndex % colors.length]
      });
      colorIndex++;
    } catch (err) {
      console.error(`分组 "${groupName}" 失败:`, err);
    }
  }
}
