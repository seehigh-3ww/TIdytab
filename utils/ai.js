// TidyTab - DeepSeek API 调用

const DEEPSEEK_API_URL = 'https://api.deepseek.com/chat/completions';

// API Key 存储在 chrome.storage.local 中
async function getApiKey() {
  const result = await chrome.storage.local.get(['deepseekApiKey']);
  return result.deepseekApiKey || '';
}

async function setApiKey(key) {
  await chrome.storage.local.set({ deepseekApiKey: key });
}

// 调用 DeepSeek API 对标签进行智能分组
async function aiGroupTabs(tabs) {
  const apiKey = await getApiKey();
  if (!apiKey) {
    throw new Error('请先在设置中配置 DeepSeek API Key');
  }

  // 构建标签列表
  const tabList = tabs.map((tab, index) => ({
    index,
    title: tab.title || '',
    url: tab.url || ''
  }));

  const prompt = `你是一个标签页管理助手。请分析以下浏览器标签页的标题和URL，将它们按主题分组。

要求：
1. 分组名称用中文，简洁明了（如：工作、购物、阅读、娱乐、社交、技术、视频等）
2. 只返回纯 JSON 格式，不要有任何其他文字
3. 每个标签只能属于一个分组
4. 无法归类的标签归入「其他」

标签列表：
${JSON.stringify(tabList, null, 2)}

请返回如下格式的 JSON：
{
  "分组名1": [索引号1, 索引号2, ...],
  "分组名2": [索引号3, 索引号4, ...],
  ...
}`;

  try {
    const response = await fetch(DEEPSEEK_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: 'deepseek-chat',
        messages: [
          { role: 'system', content: '你是一个标签页管理助手，只返回纯 JSON，不要任何其他文字。' },
          { role: 'user', content: prompt }
        ],
        temperature: 0.3,
        max_tokens: 2000
      })
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`API 请求失败: ${response.status} ${errorText}`);
    }

    const data = await response.json();
    const content = data.choices[0].message.content.trim();

    // 提取 JSON（处理可能的 markdown 代码块包裹）
    let jsonStr = content;
    const jsonMatch = content.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (jsonMatch) {
      jsonStr = jsonMatch[1].trim();
    }

    const groups = JSON.parse(jsonStr);

    // 将索引映射回完整的 tab 对象
    const result = {};
    for (const [groupName, indices] of Object.entries(groups)) {
      result[groupName] = indices.map(i => tabs[i]).filter(t => t);
    }

    return result;
  } catch (err) {
    if (err instanceof SyntaxError) {
      throw new Error('AI 返回格式解析失败，请重试');
    }
    throw err;
  }
}
