// TidyTab 设置页逻辑

document.addEventListener('DOMContentLoaded', async () => {
  const apiKeyInput = document.getElementById('apiKey');
  const toggleKeyBtn = document.getElementById('toggleKey');
  const saveKeyBtn = document.getElementById('saveKey');
  const keyStatus = document.getElementById('keyStatus');
  const triggerModeSelect = document.getElementById('triggerMode');
  const sleepEnabledCheck = document.getElementById('sleepEnabled');
  const sleepEnabledLabel = document.getElementById('sleepEnabledLabel');
  const sleepMinutesSlider = document.getElementById('sleepMinutes');
  const sleepMinutesValue = document.getElementById('sleepMinutesValue');

  // 加载已保存的设置
  const result = await chrome.storage.local.get([
    'deepseekApiKey',
    'triggerMode',
    'sleepEnabled',
    'sleepMinutes'
  ]);

  if (result.deepseekApiKey) {
    apiKeyInput.value = result.deepseekApiKey;
    keyStatus.textContent = '已配置';
    keyStatus.className = 'status success';
  }
  if (result.triggerMode) {
    triggerModeSelect.value = result.triggerMode;
  }

  // 休眠设置
  const sleepEnabled = result.sleepEnabled !== undefined ? result.sleepEnabled : true;
  const sleepMinutes = result.sleepMinutes || 30;
  sleepEnabledCheck.checked = sleepEnabled;
  sleepEnabledLabel.textContent = sleepEnabled ? '已启用' : '已禁用';
  sleepMinutesSlider.value = sleepMinutes;
  sleepMinutesValue.textContent = sleepMinutes + ' 分钟';

  // 切换密码可见性
  toggleKeyBtn.addEventListener('click', () => {
    const isPassword = apiKeyInput.type === 'password';
    apiKeyInput.type = isPassword ? 'text' : 'password';
    toggleKeyBtn.textContent = isPassword ? '🙈' : '👁';
  });

  // 保存 API Key
  saveKeyBtn.addEventListener('click', async () => {
    const key = apiKeyInput.value.trim();
    if (!key) {
      keyStatus.textContent = '请输入 API Key';
      keyStatus.className = 'status error';
      return;
    }
    await chrome.storage.local.set({ deepseekApiKey: key });
    keyStatus.textContent = '已保存';
    keyStatus.className = 'status success';
    setTimeout(() => { keyStatus.textContent = ''; }, 2000);
  });

  // 保存触发模式
  triggerModeSelect.addEventListener('change', async () => {
    await chrome.storage.local.set({ triggerMode: triggerModeSelect.value });
  });

  // 休眠开关
  sleepEnabledCheck.addEventListener('change', async () => {
    const enabled = sleepEnabledCheck.checked;
    sleepEnabledLabel.textContent = enabled ? '已启用' : '已禁用';
    await chrome.storage.local.set({ sleepEnabled: enabled });
  });

  // 休眠时长
  sleepMinutesSlider.addEventListener('input', async () => {
    const minutes = parseInt(sleepMinutesSlider.value);
    sleepMinutesValue.textContent = minutes + ' 分钟';
  });
  sleepMinutesSlider.addEventListener('change', async () => {
    const minutes = parseInt(sleepMinutesSlider.value);
    await chrome.storage.local.set({ sleepMinutes: minutes });
  });
});
