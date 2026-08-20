// LeetCode 提交通过提示音（弹出面板）
const enabledEl = document.getElementById('enabled');
const volumeEl = document.getElementById('volume');
const volumeValEl = document.getElementById('volumeVal');
const testBtn = document.getElementById('test');
const chooseBtn = document.getElementById('choose');
const resetBtn = document.getElementById('reset');
const fileEl = document.getElementById('file');
const audioNameEl = document.getElementById('audioName');

function getSource() {
  return new Promise((resolve) => {
    chrome.storage.local.get({ customAudio: null }, (items) => {
      resolve(items.customAudio || chrome.runtime.getURL('accepted.mp3'));
    });
  });
}

function renderAudioName(customName) {
  audioNameEl.textContent = customName ? '当前：' + customName : '当前：默认音频';
  resetBtn.style.display = customName ? 'block' : 'none';
}

function isSupportedFile(file) {
  // 常见音频 MIME（MP3、WAV、OGG、M4A/AAC 等）
  if (file.type && file.type.startsWith('audio/')) return true;
  // MP4 容器（video/mp4 或 audio/mp4）
  if (file.type === 'video/mp4' || file.type === 'audio/mp4') return true;
  // 某些系统不提供 MIME，按扩展名兜底
  const name = (file.name || '').toLowerCase();
  const dot = name.lastIndexOf('.');
  const ext = dot >= 0 ? name.slice(dot) : '';
  return ['.mp3', '.mp4', '.m4a', '.aac', '.wav', '.ogg', '.flac', '.webm', '.oga'].includes(ext);
}

function load() {
  chrome.storage.local.get({ enabled: true, volume: 100, customAudioName: null }, (items) => {
    enabledEl.checked = !!items.enabled;
    volumeEl.value = items.volume;
    volumeValEl.textContent = items.volume + '%';
    renderAudioName(items.customAudioName || null);
  });
}

function save() {
  chrome.storage.local.set({
    enabled: enabledEl.checked,
    volume: Number(volumeEl.value)
  });
}

enabledEl.addEventListener('change', save);

volumeEl.addEventListener('input', () => {
  volumeValEl.textContent = volumeEl.value + '%';
  save();
});

testBtn.addEventListener('click', async () => {
  const volume = Number(volumeEl.value) / 100;
  const src = await getSource();
  const audio = new Audio(src);
  audio.volume = volume;
  audio.play().catch(() => {});
});

chooseBtn.addEventListener('click', () => fileEl.click());

fileEl.addEventListener('change', () => {
  const file = fileEl.files && fileEl.files[0];
  if (!file) return;

  if (!isSupportedFile(file)) {
    alert('请选择 MP3 / MP4 / M4A 等音频文件');
    fileEl.value = '';
    return;
  }
  if (file.size > 50 * 1024 * 1024) {
    alert('文件过大，请选择 50MB 以内的文件');
    fileEl.value = '';
    return;
  }

  const reader = new FileReader();
  reader.onload = () => {
    chrome.storage.local.set(
      { customAudio: reader.result, customAudioName: file.name },
      () => {
        fileEl.value = '';
        audioNameEl.textContent = '已保存，立即生效：' + file.name;
        setTimeout(() => renderAudioName(file.name), 2500);
      }
    );
  };
  reader.onerror = () => {
    alert('读取文件失败，请重试');
    fileEl.value = '';
  };
  reader.readAsDataURL(file);
});

resetBtn.addEventListener('click', () => {
  chrome.storage.local.remove(['customAudio', 'customAudioName'], () => {
    renderAudioName(null);
  });
});

load();
