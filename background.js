// LeetCode 提交通过提示音（后台 Service Worker）
let creating = null;

async function ensureOffscreen() {
  const url = chrome.runtime.getURL('offscreen.html');

  try {
    const contexts = await chrome.runtime.getContexts({
      contextTypes: ['OFFSCREEN_DOCUMENT'],
      documentUrls: [url]
    });
    if (contexts && contexts.length > 0) return;
  } catch (e) {
    // getContexts 不可用时忽略，继续尝试创建
  }

  if (creating) {
    await creating;
    return;
  }

  creating = chrome.offscreen.createDocument({
    url: 'offscreen.html',
    reasons: ['AUDIO_PLAYBACK'],
    justification: 'LeetCode 提交通过时播放提示音'
  });
  try {
    await creating;
  } catch (e) {
    // 可能已存在，忽略
  } finally {
    creating = null;
  }
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message && (message.type === 'play-accepted' || message.type === 'play-test')) {
    const volume = typeof message.volume === 'number' ? message.volume : 1;
    ensureOffscreen()
      .then(() => chrome.runtime.sendMessage({ type: 'audio-play', volume }))
      .catch(() => {});
    sendResponse({ ok: true });
  }
  return false;
});
