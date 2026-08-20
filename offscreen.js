// LeetCode 提交通过提示音（offscreen 页面）
let audio = null;
let currentSrc = null;

// 自定义音频变化时清空缓存，确保下次播放使用新音频
chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName === 'local' && changes.customAudio) {
    currentSrc = null;
  }
});

function getSource() {
  return new Promise((resolve) => {
    chrome.storage.local.get({ customAudio: null }, (items) => {
      resolve(items.customAudio || chrome.runtime.getURL('accepted.mp3'));
    });
  });
}

chrome.runtime.onMessage.addListener((message) => {
  if (message && message.type === 'audio-play') {
    const volume = typeof message.volume === 'number' ? message.volume : 1;
    getSource().then((src) => {
      if (!audio) audio = new Audio();
      if (currentSrc !== src) {
        audio.src = src;
        currentSrc = src;
      }
      audio.volume = volume;
      audio.currentTime = 0;
      audio.play().catch(() => {});
    });
  }
});
