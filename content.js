// LeetCode 提交通过提示音（内容脚本）
const DEFAULT_AUDIO_URL = chrome.runtime.getURL('accepted.mp3');
const ACCEPTED_TEXTS = ['accepted', '通过', '解答成功'];
const RESULT_SELECTORS = [
  '[data-e2e-locator="submission-result"]',
  '[data-e2e-locator="console-submission-result"]',
  '.text-green-s',
  '.text-green-60'
];

let lastAccepted = false;
let checkTimer = null;
let pageAudio = null;
let pageAudioSrc = null;

// ---------- 设置与音频源 ----------
function getPlayConfig() {
  return new Promise((resolve) => {
    chrome.storage.local.get({ enabled: true, volume: 100, customAudio: null }, (items) => {
      resolve({
        enabled: !!items.enabled,
        volume: Math.max(0, Math.min(1, (items.volume ?? 100) / 100)),
        src: items.customAudio || DEFAULT_AUDIO_URL
      });
    });
  });
}

// ---------- 文本匹配 ----------
function normalize(text) {
  return (text || '').replace(/\s+/g, ' ').trim().toLowerCase();
}

function isAcceptedText(text) {
  const t = normalize(text);
  if (!t) return false;
  if (t === 'accepted' || t === '通过' || t === '解答成功') return true;
  // 兼容带额外说明的情况，例如「通过 (2 ms)」「解答成功」
  return t.startsWith('通过') || t.startsWith('解答成功');
}

// ---------- 检测 ----------
function findAccepted() {
  for (const sel of RESULT_SELECTORS) {
    const nodes = document.querySelectorAll(sel);
    for (const el of nodes) {
      if (isAcceptedText(el.textContent)) return true;
    }
  }
  return false;
}

function check() {
  const currentAccepted = findAccepted();
  if (currentAccepted && !lastAccepted) {
    lastAccepted = true;
    playAudio();
  } else if (!currentAccepted) {
    // 结果被清除（例如开始新的提交），重置状态，方便下一次通过时再次播放
    lastAccepted = false;
  }
}

function scheduleCheck() {
  if (checkTimer) return;
  checkTimer = setTimeout(() => {
    checkTimer = null;
    check();
  }, 250);
}

// ---------- 播放 ----------
function playViaElement(volume, src) {
  if (!pageAudio) pageAudio = new Audio();
  if (pageAudioSrc !== src) {
    pageAudio.src = src;
    pageAudioSrc = src;
  }
  pageAudio.volume = volume;
  pageAudio.currentTime = 0;
  return pageAudio.play();
}

// Web Audio 兜底：用户与页面交互（点击「提交」等）后即可稳定播放
let audioCtx = null;
let audioBuffer = null;
let audioBufferSrc = null;

function tryUnlockAudio() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    if (!audioCtx) audioCtx = new Ctx();
    if (audioCtx.state === 'suspended') audioCtx.resume();
  } catch (e) {
    // ignore
  }
}

async function playViaWebAudio(volume, src) {
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) throw new Error('no AudioContext');
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    await audioCtx.resume();
  }
  if (audioCtx.state !== 'running') throw new Error('audio context not running');

  if (audioBufferSrc !== src) {
    const resp = await fetch(src);
    const arrayBuf = await resp.arrayBuffer();
    audioBuffer = await audioCtx.decodeAudioData(arrayBuf);
    audioBufferSrc = src;
  }

  const bufferSource = audioCtx.createBufferSource();
  bufferSource.buffer = audioBuffer;
  const gain = audioCtx.createGain();
  gain.gain.value = volume;
  bufferSource.connect(gain);
  gain.connect(audioCtx.destination);
  bufferSource.start(0);
}

async function playAudio() {
  const cfg = await getPlayConfig();
  if (!cfg.enabled) return;
  const volume = cfg.volume;
  const src = cfg.src;

  // 1) Web Audio（被用户手势解锁后最可靠）
  if (audioCtx && audioCtx.state === 'running') {
    try {
      await playViaWebAudio(volume, src);
      return;
    } catch (e) {
      // 继续尝试其他方式
    }
  }

  // 2) HTMLAudioElement 直接播放
  try {
    await playViaElement(volume, src);
    return;
  } catch (e) {
    // 继续尝试其他方式
  }

  // 3) offscreen 后备
  try {
    chrome.runtime.sendMessage({ type: 'play-accepted', volume });
  } catch (e) {
    // ignore
  }
}

// ---------- 监听 ----------
const observer = new MutationObserver(scheduleCheck);
observer.observe(document.documentElement, {
  childList: true,
  subtree: true,
  characterData: true
});

// 轮询兜底，防止 MutationObserver 漏掉变化
setInterval(scheduleCheck, 1000);

// 用户交互时尽量解锁音频播放
document.addEventListener('pointerdown', tryUnlockAudio, { capture: true, passive: true });
document.addEventListener('keydown', tryUnlockAudio, { capture: true, passive: true });

// 自定义音频变化时清空缓存，确保下次播放使用新音频
chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName === 'local' && changes.customAudio) {
    pageAudioSrc = null;
    audioBuffer = null;
    audioBufferSrc = null;
  }
});

check();
window.addEventListener('load', check);
