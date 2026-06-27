// TidyTab Popup 核心逻辑

let currentView = 'tabs'; // 'tabs' | 'sessions'
let tabGroups = {};       // AI 分组结果
let allTabs = [];          // 当前窗口所有标签

// DOM 元素
const tabList = document.getElementById('tabList');
const emptyState = document.getElementById('emptyState');
const loadingState = document.getElementById('loadingState');
const sessionList = document.getElementById('sessionList');
const statusBar = document.getElementById('statusBar');
const searchInput = document.getElementById('searchInput');

const btnAIGroup = document.getElementById('btnAIGroup');
const btnDiscard = document.getElementById('btnDiscard');
const btnSaveSession = document.getElementById('btnSaveSession');
const btnSessions = document.getElementById('btnSessions');
const btnSettings = document.getElementById('btnSettings');
const tabStats = document.getElementById('tabStats');

// 初始化
document.addEventListener('DOMContentLoaded', async () => {
  // 更新标签访问时间（用于休眠判断）
  chrome.runtime.sendMessage({ action: 'updateLastActive' });

  // 加载标签
  await loadTabs();

  // 加载统计
  await loadTabStats();

  // 绑定事件
  btnAIGroup.addEventListener('click', runAIGrouping);
  btnDiscard.addEventListener('click', runDiscard);
  btnSaveSession.addEventListener('click', saveCurrentSession);
  btnSessions.addEventListener('click', toggleSessionsView);
  btnSettings.addEventListener('click', () => {
    chrome.runtime.openOptionsPage();
  });
  searchInput.addEventListener('input', handleSearch);

  // 检查是否有待执行操作（快捷键触发）
  const pendingResult = await chrome.storage.local.get(['pendingAction']);
  if (pendingResult.pendingAction === 'ai-group') {
    chrome.storage.local.remove('pendingAction');
    const keyResult = await chrome.storage.local.get(['deepseekApiKey']);
    if (keyResult.deepseekApiKey) {
      await runAIGrouping();
      return;
    }
    // 无 API Key 时显示提示后不再继续
    showStatus('请先在设置页配置 API Key', 'error');
    return;
  }

  // 检查触发模式
  const result = await chrome.storage.local.get(['triggerMode']);
  if (result.triggerMode === 'auto') {
    await runAIGrouping();
  }
});

// 加载所有标签页
function loadTabs() {
  return new Promise((resolve) => {
    chrome.tabs.query({ currentWindow: true }, (tabs) => {
      allTabs = tabs;
      if (tabs.length === 0) {
        showEmptyState();
      } else {
        renderUngrouped(tabs);
      }
      resolve();
    });
  });
}

// 执行 AI 分组
async function runAIGrouping() {
  if (allTabs.length === 0) return;

  btnAIGroup.disabled = true;
  showLoading();

  try {
    tabGroups = await aiGroupTabs(allTabs);
    renderGroups(tabGroups);

    // 同步到 Chrome 标签栏原生分组
    chrome.runtime.sendMessage(
      { action: 'createGroups', groups: tabGroups },
      (response) => {
        if (response && response.success) {
          showStatus('分组完成，已在标签栏生效', 'success');
        } else {
          showStatus('分组完成（弹窗内）', 'success');
        }
      }
    );
  } catch (err) {
    showStatus(err.message, 'error');
    renderUngrouped(allTabs);
  } finally {
    btnAIGroup.disabled = false;
    hideLoading();
  }
}

// 渲染分组视图
function renderGroups(groups) {
  currentView = 'tabs';
  hideAllViews();
  tabList.classList.remove('hidden');

  if (Object.keys(groups).length === 0) {
    showEmptyState();
    return;
  }

  tabList.innerHTML = '';

  for (const [groupName, tabs] of Object.entries(groups)) {
    const groupEl = createGroupElement(groupName, tabs);
    tabList.appendChild(groupEl);
  }
}

// 渲染未分组视图（默认状态）
function renderUngrouped(tabs) {
  currentView = 'tabs';
  hideAllViews();

  if (tabs.length === 0) {
    showEmptyState();
    return;
  }

  tabList.classList.remove('hidden');
  tabList.innerHTML = '';

  const ungroupedDiv = document.createElement('div');
  ungroupedDiv.className = 'ungrouped';

  tabs.forEach(tab => {
    ungroupedDiv.appendChild(createTabElement(tab));
  });

  tabList.appendChild(ungroupedDiv);
}

// 创建分组元素
function createGroupElement(groupName, tabs) {
  const group = document.createElement('div');
  group.className = 'group';

  const header = document.createElement('div');
  header.className = 'group-header';

  const title = document.createElement('div');
  title.className = 'group-title';
  title.innerHTML = `<span>📁</span> ${escapeHtml(groupName)} <span class="group-count">(${tabs.length})</span>`;

  const actions = document.createElement('div');
  actions.className = 'group-actions';

  const closeBtn = document.createElement('button');
  closeBtn.className = 'group-action-btn';
  closeBtn.title = '关闭整组';
  closeBtn.textContent = '✕';
  closeBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    closeGroup(tabs, group);
  });

  actions.appendChild(closeBtn);
  header.appendChild(title);
  header.appendChild(actions);

  // 折叠/展开
  header.addEventListener('click', () => {
    const content = group.querySelector('.group-content');
    content.classList.toggle('hidden');
  });

  const content = document.createElement('div');
  content.className = 'group-content';
  tabs.forEach(tab => {
    content.appendChild(createTabElement(tab));
  });

  group.appendChild(header);
  group.appendChild(content);
  return group;
}

// 创建单个标签元素
function createTabElement(tab) {
  const item = document.createElement('div');
  item.className = 'tab-item';
  if (tab.active) item.classList.add('active');

  // Favicon
  if (tab.favIconUrl && !tab.favIconUrl.startsWith('chrome://')) {
    const img = document.createElement('img');
    img.className = 'tab-favicon';
    img.src = tab.favIconUrl;
    img.onerror = () => {
      img.replaceWith(createFaviconPlaceholder());
    };
    item.appendChild(img);
  } else {
    item.appendChild(createFaviconPlaceholder());
  }

  // 标题和 URL
  const info = document.createElement('div');
  info.className = 'tab-info';
  
  const title = document.createElement('div');
  title.className = 'tab-title';
  title.textContent = tab.title || '无标题';
  
  const url = document.createElement('div');
  url.className = 'tab-url';
  url.textContent = tab.url || '';

  info.appendChild(title);
  info.appendChild(url);
  item.appendChild(info);

  // 关闭按钮
  const closeBtn = document.createElement('button');
  closeBtn.className = 'tab-close';
  closeBtn.textContent = '×';
  closeBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    chrome.tabs.remove(tab.id);
    item.remove();
    // 从 allTabs 中移除
    allTabs = allTabs.filter(t => t.id !== tab.id);
    if (allTabs.length === 0) showEmptyState();
  });
  item.appendChild(closeBtn);

  // 点击跳转
  item.addEventListener('click', () => {
    chrome.tabs.update(tab.id, { active: true });
  });

  return item;
}

function createFaviconPlaceholder() {
  const div = document.createElement('div');
  div.className = 'tab-favicon-placeholder';
  div.textContent = '🌐';
  return div;
}

// 关闭整组标签
function closeGroup(tabs, groupElement) {
  const tabIds = tabs.map(t => t.id).filter(id => id !== undefined);
  chrome.tabs.remove(tabIds, () => {
    groupElement.remove();
    allTabs = allTabs.filter(t => !tabIds.includes(t.id));
    if (allTabs.length === 0) showEmptyState();
  });
}

// 搜索过滤
function handleSearch() {
  const query = searchInput.value.toLowerCase().trim();

  if (!query) {
    // 恢复显示
    if (Object.keys(tabGroups).length > 0) {
      renderGroups(tabGroups);
    } else {
      renderUngrouped(allTabs);
    }
    return;
  }

  const matched = allTabs.filter(tab =>
    (tab.title || '').toLowerCase().includes(query) ||
    (tab.url || '').toLowerCase().includes(query)
  );

  renderUngrouped(matched);
}

// 保存当前会话
async function saveCurrentSession() {
  try {
    const session = await saveSession();
    showStatus(`已保存「${session.name}」`, 'success');
  } catch (err) {
    showStatus('保存失败', 'error');
  }
}

// 切换会话视图
async function toggleSessionsView() {
  if (currentView === 'sessions') {
    // 切回标签视图
    if (Object.keys(tabGroups).length > 0) {
      renderGroups(tabGroups);
    } else {
      renderUngrouped(allTabs);
    }
    return;
  }

  // 显示会话列表
  currentView = 'sessions';
  hideAllViews();
  sessionList.classList.remove('hidden');

  const sessions = await getSessions();
  renderSessions(sessions);
}

// 渲染会话列表
function renderSessions(sessions) {
  sessionList.innerHTML = '';

  if (sessions.length === 0) {
    sessionList.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">📂</div>
        <p>还没有保存过会话</p>
      </div>`;
    return;
  }

  sessions.forEach((session, index) => {
    const item = document.createElement('div');
    item.className = 'session-item';

    const info = document.createElement('div');
    info.className = 'session-info';
    info.innerHTML = `
      <div class="session-name">${escapeHtml(session.name)}</div>
      <div class="session-meta">${session.tabs.length} 个标签 · ${formatTime(session.createdAt)}</div>
    `;

    const deleteBtn = document.createElement('button');
    deleteBtn.className = 'session-delete';
    deleteBtn.textContent = '×';
    deleteBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      await deleteSession(index);
      const updated = await getSessions();
      renderSessions(updated);
    });

    item.appendChild(info);
    item.appendChild(deleteBtn);

    // 点击恢复
    item.addEventListener('click', () => {
      restoreSession(index);
    });

    sessionList.appendChild(item);
  });
}

// 工具函数
function showEmptyState() {
  hideAllViews();
  emptyState.classList.remove('hidden');
}

function showLoading() {
  hideAllViews();
  loadingState.classList.remove('hidden');
}

function hideLoading() {
  loadingState.classList.add('hidden');
}

function hideAllViews() {
  tabList.classList.add('hidden');
  emptyState.classList.add('hidden');
  loadingState.classList.add('hidden');
  sessionList.classList.add('hidden');
}

function showStatus(message, type) {
  statusBar.textContent = message;
  statusBar.className = `status-bar ${type}`;
  statusBar.classList.remove('hidden');
  setTimeout(() => {
    statusBar.classList.add('hidden');
  }, 3000);
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function formatTime(timestamp) {
  const d = new Date(timestamp);
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

// 休眠不活跃标签
async function runDiscard() {
  btnDiscard.disabled = true;
  btnDiscard.textContent = '⏳ 休眠中...';

  try {
    const response = await chrome.runtime.sendMessage({ action: 'discardInactive' });
    btnDiscard.textContent = '💤 休眠';
    if (response && response.discarded) {
      showStatus(`已休眠 ${response.discarded} 个标签页`, 'success');
      await loadTabs();
      await loadTabStats();
    } else {
      showStatus('没有需要休眠的标签页', 'success');
    }
  } catch (err) {
    showStatus('休眠失败: ' + err.message, 'error');
    btnDiscard.textContent = '💤 休眠';
  } finally {
    btnDiscard.disabled = false;
  }
}

// 加载标签统计
function loadTabStats() {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage({ action: 'getTabStats' }, (stats) => {
      if (stats) {
        tabStats.classList.remove('hidden');
        const inactive = stats.inactiveCount + stats.discardedCount;
        tabStats.innerHTML = `
          <span class="stat-item">📑 ${stats.total} 个标签</span>
          ${inactive > 0 ? `<span class="stat-item stat-inactive">💤 ${inactive} 个可休眠</span>` : ''}
        `;
      }
      resolve();
    });
  });
}
