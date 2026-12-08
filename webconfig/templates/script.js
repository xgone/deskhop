const mgmtReportId = 6;
var device;

const packetType = {
  keyboardReportMsg: 1, mouseReportMsg: 2, outputSelectMsg: 3, firmwareUpgradeMsg: 4, switchLockMsg: 7,
  syncBordersMsg: 8, flashLedMsg: 9, wipeConfigMsg: 10, readConfigMsg: 16, writeConfigMsg: 17, saveConfigMsg: 18,
  rebootMsg: 19, getValMsg: 20, setValMsg: 21, getValAllMsg: 22, proxyPacketMsg: 23
};

function calcChecksum(report) {
  let checksum = 0;
  for (let i = 3; i < 11; i++)
    checksum ^= report[i];

  return checksum;
}

async function sendReport(type, payload = [], sendBoth = false) {
  if (!device || !device.opened)
    return;

  /* First send this one, if the first one gets e.g. rebooted */
  if (sendBoth) {
    var reportProxy = makeReport(type, payload, true);
    await device.sendReport(mgmtReportId, reportProxy);
    }

    var report = makeReport(type, payload, false);
    await device.sendReport(mgmtReportId, report);
}

function makeReport(type, payload, proxy=false) {
  var dataOffset = proxy ? 4 : 3;
  report = new Uint8Array([0xaa, 0x55, type, ...new Array(9).fill(0)]);

  if (proxy)
    report = new Uint8Array([0xaa, 0x55, packetType.proxyPacketMsg, type, ...new Array(7).fill(0), type]);

  if (payload) {
    report.set([...payload], dataOffset);
    report[report.length - 1] = calcChecksum(report);
  }
  return report;
}

/* How many of the units the device stores go into one of the units the form shows, so
   a field can be presented in something a person thinks in and still be sent as what the
   firmware expects. Set from form.py; 1 for everything that needs no conversion. */
function scaleOf(element) {
  return Number(element.getAttribute('data-scale')) || 1;
}

function packValue(element, key, dataType, buffer) {
  const dataOffset = 1;
  var buffer = new ArrayBuffer(8);
  var view = new DataView(buffer);

  const methods = {
    "uint32": view.setUint32,
    "uint64": view.setUint32, /* Yes, I know. :-| */
    "int32": view.setInt32,
    "uint16": view.setUint16,
    "uint8": view.setUint8,
    "int16": view.setInt16,
    "int8": view.setInt8
  };

  if (dataType in methods) {
    const method = methods[dataType];
    if (element.type === 'checkbox')
      view.setUint8(dataOffset, element.checked ? 1 : 0, true);
    else
      method.call(view, dataOffset, element.value * scaleOf(element), true);
  }

  view.setUint8(0, key);
  return new Uint8Array(buffer);
}

const I18N = {
  en: {
    page_title: "DeskHop Config",
    title_suffix: "Config",
    warn_title: "Oh, no!",
    warn_body: "Unfortunately, your browser does not support WebHID or the Permissions Policy is blocking its usage. Please try Chromium or Chrome.",
    btn_connect: "Connect",
    btn_read: "Read",
    btn_save: "Save",
    btn_exit: "Exit",
    btn_blink: "Blink",
    btn_blink_both: "Blink both",
    btn_bootloader: "Bootloader",
    btn_wipe: "Wipe Config",
    tip_connect: "Select and connect to DeskHop via WebHID",
    tip_read: "Read current configuration from device",
    tip_save: "Save changes permanently to flash",
    tip_exit: "Exit config mode and reboot into normal mode",
    tip_blink: "Blink LED on the connected board",
    tip_blink_both: "Blink LEDs on both boards (verifies UART isolator link)",
    tip_bootloader: "Reboot into RPI-RP2 UF2 bootloader mode",
    tip_wipe: "Erase saved configuration and restore defaults",
    output_a: "Output A",
    output_b: "Output B",
    common_config: "Common Config",
    device_status: "Device Status",
    "Screen Count": "Screen Count",
    "Speed X": "Speed X",
    "Speed Y": "Speed Y",
    "Operating System": "Operating System",
    "Cursor Park Position": "Cursor Park Position",
    "Screensaver": "Screensaver",
    "Mode": "Mode",
    "Only If Inactive": "Only If Inactive",
    "Idle Time (sec)": "Idle Time (sec)",
    "Max Time (sec)": "Max Time (sec)",
    "Mouse": "Mouse",
    "Force Mouse Boot Mode": "Force Mouse Boot Mode",
    "Enable Acceleration": "Enable Acceleration",
    "Jump Threshold": "Jump Threshold",
    "layout_title": "Display Layout (Windows-style 2D)",
    "layout_hint": "Drag screens to align them. Cyan edge bars show active crossover spans; click a screen to resize or rotate.",
    "btn_layout_preset": "Preset (A1 + Vert A2 + B1)",
    "btn_layout_reset": "Reset",
    "btn_rotate": "Rotate 90°",
    "lbl_width": "W",
    "lbl_height": "H",
    "lbl_size_presets": "Size presets:",
    "preset_24_vert": "24\" Vertical (1080×1920)",
    "preset_10_tab": "10\" Tablet (960×600)",
    "legend_a": "PC A",
    "legend_b": "PC B",
    "legend_link": "Crossover edge",
    "screen_count_a": "PC A Screens",
    "screen_count_b": "PC B Screens",
    "Keyboard": "Keyboard",
    "Force KBD Boot Protocol": "Force KBD Boot Protocol",
    "KBD LED as Indicator": "KBD LED as Indicator",
    "Enforce Ports": "Enforce Ports",
    "Running FW version": "Running FW version",
    "Running FW checksum": "Running FW checksum",
    "opt_Operating System_Linux": "Linux",
    "opt_Operating System_MacOS": "macOS",
    "opt_Operating System_Windows": "Windows",
    "opt_Operating System_Android": "Android",
    "opt_Operating System_ChromeOS": "ChromeOS",
    "opt_Operating System_Other": "Other",
    "opt_Cursor Park Position_Hide": "Hide",
    "opt_Cursor Park Position_Previous": "Keep in place",
    "opt_Mode_Disabled": "Disabled",
    "opt_Mode_Pong": "Pong",
    "opt_Mode_Jitter": "Jitter"
  },
  zh: {
    page_title: "DeskHop 配置工具",
    title_suffix: "配置工具",
    warn_title: "浏览器不支持 WebHID",
    warn_body: "当前浏览器不支持 WebHID 或权限策略阻止了访问，请使用 Chrome、Edge 或 Chromium 内核浏览器打开本页面。",
    btn_connect: "连接设备",
    btn_read: "读取配置",
    btn_save: "保存配置",
    btn_exit: "退出配置模式",
    btn_blink: "本板闪灯",
    btn_blink_both: "双板闪灯",
    btn_bootloader: "进入刷机模式",
    btn_wipe: "恢复出厂配置",
    tip_connect: "通过 WebHID 选择并连接处于配置模式的 DeskHop",
    tip_read: "从设备重新读取当前全部参数",
    tip_save: "将当前修改永久写入设备 Flash",
    tip_exit: "退出配置模式并重启恢复正常键鼠切换",
    tip_blink: "让当前连接的一侧 Pico 闪烁板载 LED",
    tip_blink_both: "同时让 A/B 两块 Pico 闪烁 LED（可测试板间隔离串口）",
    tip_bootloader: "重启进入 RPI-RP2 固件刷写模式",
    tip_wipe: "清除 Flash 中保存的配置并恢复出厂默认",
    output_a: "输出 A（电脑 A）",
    output_b: "输出 B（电脑 B）",
    common_config: "通用配置",
    device_status: "设备状态",
    "Screen Count": "显示器数量",
    "Speed X": "鼠标水平速度 X",
    "Speed Y": "鼠标垂直速度 Y",
    "Operating System": "操作系统",
    "Cursor Park Position": "切出后光标停靠位置",
    "Screensaver": "防休眠屏保",
    "Mode": "屏保模式",
    "Only If Inactive": "仅在未激活端生效",
    "Idle Time (sec)": "空闲触发时间（秒）",
    "Max Time (sec)": "最长运行时间（秒，0 为不限）",
    "Mouse": "鼠标设置",
    "Force Mouse Boot Mode": "强制鼠标 Boot 模式（兼容特殊鼠标）",
    "Enable Acceleration": "启用鼠标加速度",
    "Jump Threshold": "跨屏防误触阈值",
    "layout_title": "窗口布局（2D 显示器排列）",
    "layout_hint": "像 Windows 显示设置一样拖拽屏幕对齐（支持磁吸）。亮青色边线表示可跨屏连通的区间，保存配置后生效。",
    "btn_layout_preset": "套用推荐布局 (A1+竖屏A2+B1)",
    "btn_layout_reset": "重置排列",
    "btn_rotate": "旋转 90°",
    "lbl_width": "宽",
    "lbl_height": "高",
    "lbl_size_presets": "常用尺寸预设：",
    "preset_24_vert": "24\" 竖屏 (1080×1920)",
    "preset_10_tab": "10\" 平板 (960×600)",
    "legend_a": "电脑 A",
    "legend_b": "电脑 B",
    "legend_link": "可跨屏连通边",
    "screen_count_a": "电脑 A 显示器数量",
    "screen_count_b": "电脑 B 显示器数量",
    "Keyboard": "键盘设置",
    "Force KBD Boot Protocol": "强制键盘 Boot 协议（兼容特殊键盘）",
    "KBD LED as Indicator": "用键盘指示灯显示当前激活电脑",
    "Enforce Ports": "强制固定接口（A 口键盘 / B 口鼠标）",
    "Running FW version": "当前固件版本",
    "Running FW checksum": "固件校验和 (CRC32)",
    "tip_Screen Count": "该电脑连接的显示器数量（横向多屏填实际数量，单屏填 1）",
    "tip_Speed X": "鼠标水平移动速度倍率",
    "tip_Speed Y": "鼠标垂直移动速度倍率",
    "tip_Operating System": "影响锁屏快捷键与鼠标/多屏适配（ChromeOS 请选 ChromeOS，将自动使用相对鼠标模式防止光标隐藏）",
    "tip_Cursor Park Position": "鼠标切去另一台电脑后，选择隐藏本机光标还是留在原位",
    "tip_Jump Threshold": "跨越另一台电脑边界所需的额外推动阈值（0 表示到达边缘即切换）",
    "tip_KBD LED as Indicator": "借用键盘 Caps Lock 等指示灯提示当前所在电脑",
    "tip_Enforce Ports": "开启后固定 A 口仅接键盘、B 口仅接鼠标",
    "opt_Operating System_Linux": "Linux",
    "opt_Operating System_MacOS": "macOS",
    "opt_Operating System_Windows": "Windows",
    "opt_Operating System_Android": "Android",
    "opt_Operating System_ChromeOS": "ChromeOS",
    "opt_Operating System_Other": "其他",
    "opt_Cursor Park Position_Hide": "隐藏",
    "opt_Cursor Park Position_Previous": "留在原位",
    "opt_Mode_Disabled": "关闭",
    "opt_Mode_Pong": "弹球移动 (Pong)",
    "opt_Mode_Jitter": "微幅抖动 (Jitter)"
  }
};

function detectLanguage() {
  try {
    const saved = localStorage.getItem('deskhop_lang');
    if (saved === 'zh' || saved === 'en')
      return saved;
  } catch (e) {}

  const sysLang = ((navigator.languages && navigator.languages[0]) || navigator.language || 'en').toLowerCase();
  return sysLang.startsWith('zh') ? 'zh' : 'en';
}

function applyLanguage(lang) {
  const activeLang = (lang === 'zh') ? 'zh' : 'en';
  const dict = I18N[activeLang];

  document.documentElement.lang = (activeLang === 'zh') ? 'zh-CN' : 'en';
  document.title = dict.page_title;

  document.querySelectorAll('[data-i18n]').forEach(el => {
    const key = el.getAttribute('data-i18n');
    const suffix = el.getAttribute('data-i18n-suffix') || '';
    if (key in dict) {
      const text = dict[key] + suffix;
      if (el.tagName === 'INPUT' && el.type === 'submit')
        el.value = text;
      else
        el.textContent = text;
    }
  });

  document.querySelectorAll('[data-i18n-title]').forEach(el => {
    const tKey = el.getAttribute('data-i18n-title');
    if (tKey in dict)
      el.title = dict[tKey];
    else
      el.removeAttribute('title');
  });

  document.querySelectorAll('.lang-btn').forEach(btn => {
    btn.classList.toggle('active', btn.getAttribute('data-lang') === activeLang);
  });

  try {
    localStorage.setItem('deskhop_lang', activeLang);
  } catch (e) {}
}

window.addEventListener('load', function () {
  applyLanguage(detectLanguage());

  document.querySelectorAll('.lang-btn').forEach(btn => {
    btn.addEventListener('click', function () {
      applyLanguage(this.getAttribute('data-lang'));
    });
  });

  if (!("hid" in navigator)) {
    document.getElementById('warning').style.display = 'block';
  }

  this.document.getElementById('menu-buttons').addEventListener('click', function (event) {
    const btn = event.target.closest('[data-handler]');
    if (btn)
      window[btn.dataset.handler]();
  })
});

document.getElementById('submitButton').addEventListener('click', async () => { await saveHandler(); });

async function connectHandler() {
  if (device && device.opened)
    return;

  var devices = await navigator.hid.requestDevice({
    filters: [{ vendorId: 0x2e8a, productId: 0x107c, usagePage: 0xff00, usage: 0x10 }]
  });

  device = devices[0];
  device.open().then(async () => {
    device.addEventListener('inputreport', handleInputReport);
    document.querySelectorAll('.online').forEach(element => { element.style.opacity = 1.0; });
    await readHandler();
  });
}

async function blinkHandler() {
  await sendReport(packetType.flashLedMsg, []);
}

async function blinkBothHandler() {
  await sendReport(packetType.flashLedMsg, [], true);
}

function getValue(element) {
  if (element.type === 'checkbox')
    return element.checked ? 1 : 0;
  else
    return element.value;
}

function setValue(element, value) {
  element.setAttribute('fetched-value', value);

  if (element.type === 'checkbox')
    element.checked = value;
  else
    element.value = value;
    element.dispatchEvent(new Event('input', { bubbles: true }));
}


function updateElement(key, event) {
  var dataOffset = 4;
  var element = document.querySelector(`[data-key="${key}"]`);

  if (!element)
    return;

  const methods = {
    "uint32": event.data.getUint32,
    "uint64": event.data.getUint32, /* Yes, I know. :-| */
    "int32": event.data.getInt32,
    "uint16": event.data.getUint16,
    "uint8": event.data.getUint8,
    "int16": event.data.getInt16,
    "int8": event.data.getInt8
  };

  dataType = element.getAttribute('data-type');

  if (dataType in methods) {
    var value = methods[dataType].call(event.data, dataOffset, true) / scaleOf(element);
    if ((key == 18 || key == 48) && value === 1)
      value = 0;
    setValue(element, value);

    if (element.hasAttribute('data-hex'))
      setValue(element, parseInt(value).toString(16));

    if (element.hasAttribute('data-fw-ver')) {
      /* u16 version = major * 1000 + minor + 100; */
      const major = Math.floor((value - 100) / 1000);
      const minor = (value - 100) % 1000;
      setValue(element, `v${major}.${minor}`);
    }
  }
}

async function readHandler() {
  if (!device || !device.opened)
    await connectHandler();

  await sendReport(packetType.getValAllMsg);
}

async function handleInputReport(event) {
  var data = new Uint8Array(event.data.buffer);
  var key = data[3];

  updateElement(key, event);
}

async function rebootHandler() {
  await sendReport(packetType.rebootMsg);
}

async function enterBootloaderHandler() {
  await sendReport(packetType.firmwareUpgradeMsg, true, true);
}

async function valueChangedHandler(element) {
  var key = element.getAttribute('data-key');
  var dataType = element.getAttribute('data-type');

  var origValue = element.getAttribute('fetched-value');
  var newValue = getValue(element);

  if (origValue != newValue) {
    uintBuffer = packValue(element, key, dataType);

    /* Send to both devices */
    await sendReport(packetType.setValMsg, uintBuffer, true);

    /* Set this as the current value */
    element.setAttribute('fetched-value', newValue);
  }
}

async function saveHandler() {
  const elements = document.querySelectorAll('.api');

  if (!device || !device.opened)
    return;

  for (const element of elements) {
    var origValue = element.getAttribute('fetched-value')

    if (element.hasAttribute('readonly'))
      continue;

    if (origValue != getValue(element))
      await valueChangedHandler(element);
  }
  await sendReport(packetType.saveConfigMsg, [], true);
}

async function wipeConfigHandler() {
  await sendReport(packetType.wipeConfigMsg, [], true);
}

/* ==================================================== *
 * 2D Visual Display Layout Editor
 * ==================================================== */
const DEFAULT_LAYOUT_RECTS = [
  { id: 'A1', group: 'a', x: 0,     y: 100,  w: 2560, h: 1440 },
  { id: 'A2', group: 'a', x: 2560,  y: 0,    w: 1080, h: 1920 },
  { id: 'A3', group: 'a', x: 3640,  y: 100,  w: 1920, h: 1080 },
  { id: 'B1', group: 'b', x: 800,   y: 1540, w: 960,  h: 600  },
  { id: 'B2', group: 'b', x: -160,  y: 1540, w: 960,  h: 600  },
  { id: 'B3', group: 'b', x: -1120, y: 1540, w: 960,  h: 600  }
];

let layoutRects = DEFAULT_LAYOUT_RECTS.map(r => ({ ...r }));
let selectedLayoutIdx = 0;
let dragState = null;
let frozenView = null;
let layoutRenderPending = false;

function packXY(x, y) {
  const ix = Math.max(-30000, Math.min(30000, Math.round(x)));
  const iy = Math.max(-30000, Math.min(30000, Math.round(y)));
  return (((iy & 0xFFFF) << 16) | (ix & 0xFFFF)) >>> 0;
}

function unpackXY(u32) {
  const v = Number(u32) >>> 0;
  return { x: (v << 16) >> 16, y: (v >> 16) };
}

function packWH(w, h) {
  const iw = Math.max(320, Math.min(10000, Math.round(w)));
  const ih = Math.max(240, Math.min(10000, Math.round(h)));
  return (((ih & 0xFFFF) << 16) | (iw & 0xFFFF)) >>> 0;
}

function unpackWH(u32) {
  const v = Number(u32) >>> 0;
  return { w: v & 0xFFFF, h: (v >>> 16) & 0xFFFF };
}

function getActiveLayoutIndices() {
  const selA = document.querySelector('[data-key="11"]');
  const selB = document.querySelector('[data-key="41"]');
  const cntA = Math.min(3, Math.max(1, Number(selA && selA.value) || 2));
  const cntB = Math.min(3, Math.max(1, Number(selB && selB.value) || 1));
  const active = [];
  for (let i = 0; i < cntA; i++) active.push(i);
  for (let i = 0; i < cntB; i++) active.push(3 + i);
  return active;
}

function syncLayoutToInputs() {
  for (let i = 0; i < 6; i++) {
    const r = layoutRects[i];
    const elXY = document.querySelector(`[data-key="${90 + i * 2}"]`);
    const elWH = document.querySelector(`[data-key="${91 + i * 2}"]`);
    if (elXY) elXY.value = packXY(r.x, r.y);
    if (elWH) elWH.value = packWH(r.w, r.h);
  }
}

function syncInputsToLayout() {
  for (let i = 0; i < 6; i++) {
    const elXY = document.querySelector(`[data-key="${90 + i * 2}"]`);
    const elWH = document.querySelector(`[data-key="${91 + i * 2}"]`);
    if (elXY && elXY.value !== '') {
      const xy = unpackXY(elXY.value);
      layoutRects[i].x = xy.x;
      layoutRects[i].y = xy.y;
    }
    if (elWH && elWH.value !== '') {
      const wh = unpackWH(elWH.value);
      if (wh.w >= 320 && wh.h >= 240) {
        layoutRects[i].w = wh.w;
        layoutRects[i].h = wh.h;
      }
    }
  }
  scheduleLayoutRender();
}

function computeCanvasView(activeIndices, canvas) {
  if (frozenView)
    return frozenView;

  const cw = canvas.clientWidth || 640;
  const ch = canvas.clientHeight || 380;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;

  for (const idx of activeIndices) {
    const r = layoutRects[idx];
    if (r.x < minX) minX = r.x;
    if (r.y < minY) minY = r.y;
    if (r.x + r.w > maxX) maxX = r.x + r.w;
    if (r.y + r.h > maxY) maxY = r.y + r.h;
  }

  const padWorld = 320;
  const ww = Math.max(1000, (maxX - minX) + padWorld * 2);
  const wh = Math.max(800, (maxY - minY) + padWorld * 2);
  const scale = Math.min((cw - 24) / ww, (ch - 24) / wh);
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  return { scale, originX: cw / 2 - cx * scale, originY: ch / 2 - cy * scale };
}

function updateInspectorUI() {
  const active = getActiveLayoutIndices();
  if (!active.includes(selectedLayoutIdx))
    selectedLayoutIdx = active[0];

  const r = layoutRects[selectedLayoutIdx];
  const badge = document.getElementById('sel-screen-name');
  if (badge) {
    badge.textContent = r.id;
    badge.className = `sel-badge group-${r.group}`;
  }

  const ix = document.getElementById('inp-rect-x');
  const iy = document.getElementById('inp-rect-y');
  const iw = document.getElementById('inp-rect-w');
  const ih = document.getElementById('inp-rect-h');
  if (ix && document.activeElement !== ix) ix.value = r.x;
  if (iy && document.activeElement !== iy) iy.value = r.y;
  if (iw && document.activeElement !== iw) iw.value = r.w;
  if (ih && document.activeElement !== ih) ih.value = r.h;
}

function computeConnectedSegments(srcIdx, dir, active) {
  const src = layoutRects[srcIdx];
  const srcLo = (dir === 'left' || dir === 'right') ? src.y : src.x;
  const srcHi = srcLo + ((dir === 'left' || dir === 'right') ? src.h : src.w);
  const intervals = [];

  for (const otherIdx of active) {
    if (otherIdx === srcIdx) continue;
    const o = layoutRects[otherIdx];
    let gap = 0, cLo = 0, cHi = 0;
    if (dir === 'right') {
      gap = o.x - (src.x + src.w); cLo = o.y; cHi = o.y + o.h;
    } else if (dir === 'left') {
      gap = src.x - (o.x + o.w); cLo = o.y; cHi = o.y + o.h;
    } else if (dir === 'bottom') {
      gap = o.y - (src.y + src.h); cLo = o.x; cHi = o.x + o.w;
    } else {
      gap = src.y - (o.y + o.h); cLo = o.x; cHi = o.x + o.w;
    }
    if (gap < -80) continue;
    const lo = Math.max(srcLo, cLo);
    const hi = Math.min(srcHi, cHi);
    if (hi > lo) intervals.push([lo, hi]);
  }

  intervals.sort((a, b) => a[0] - b[0]);
  const merged = [];
  for (const iv of intervals) {
    if (!merged.length || iv[0] > merged[merged.length - 1][1])
      merged.push(iv);
    else
      merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], iv[1]);
  }
  return { srcLo, srcSpan: srcHi - srcLo, segments: merged };
}

function renderLayoutCanvas(guides = []) {
  const canvas = document.getElementById('layout-canvas');
  if (!canvas)
    return;

  const active = getActiveLayoutIndices();
  if (!active.includes(selectedLayoutIdx))
    selectedLayoutIdx = active[0];

  const view = computeCanvasView(active, canvas);
  const tip = document.getElementById('layout-drag-tip');
  canvas.querySelectorAll('.layout-screen, .layout-guide').forEach(n => n.remove());

  for (const g of guides) {
    const line = document.createElement('div');
    line.className = `layout-guide ${g.axis}`;
    if (g.axis === 'v')
      line.style.left = `${view.originX + g.val * view.scale}px`;
    else
      line.style.top = `${view.originY + g.val * view.scale}px`;
    canvas.appendChild(line);
  }

  for (const idx of active) {
    const r = layoutRects[idx];
    const div = document.createElement('div');
    div.className = `layout-screen group-${r.group}${idx === selectedLayoutIdx ? ' selected' : ''}`;
    div.style.left   = `${view.originX + r.x * view.scale}px`;
    div.style.top    = `${view.originY + r.y * view.scale}px`;
    div.style.width  = `${Math.max(24, r.w * view.scale)}px`;
    div.style.height = `${Math.max(20, r.h * view.scale)}px`;
    div.innerHTML = `<span class="scr-title">${r.id}</span><span class="scr-dim">${r.w}×${r.h}</span>`;

    ['left', 'right', 'top', 'bottom'].forEach(dir => {
      const info = computeConnectedSegments(idx, dir, active);
      for (const [lo, hi] of info.segments) {
        const edge = document.createElement('div');
        edge.className = `layout-link-edge ${dir}`;
        const startPct = ((lo - info.srcLo) / info.srcSpan) * 100;
        const sizePct = ((hi - lo) / info.srcSpan) * 100;
        if (dir === 'top' || dir === 'bottom') {
          edge.style.left = `${startPct}%`;
          edge.style.width = `${sizePct}%`;
        } else {
          edge.style.top = `${startPct}%`;
          edge.style.height = `${sizePct}%`;
        }
        div.appendChild(edge);
      }
    });

    div.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      selectedLayoutIdx = idx;
      frozenView = computeCanvasView(active, canvas);
      dragState = {
        idx,
        startClientX: e.clientX,
        startClientY: e.clientY,
        origX: r.x,
        origY: r.y,
        pointerId: e.pointerId
      };
      if (div.setPointerCapture)
        div.setPointerCapture(e.pointerId);
      updateInspectorUI();
      renderLayoutCanvas();
    });

    canvas.insertBefore(div, tip);
  }

  updateInspectorUI();
}

function scheduleLayoutRender() {
  if (layoutRenderPending)
    return;
  layoutRenderPending = true;
  requestAnimationFrame(() => {
    layoutRenderPending = false;
    renderLayoutCanvas();
  });
}

function snapRectPosition(idx, rawX, rawY, scale) {
  const r = layoutRects[idx];
  const active = getActiveLayoutIndices();
  const snapDist = 14 / scale;
  let bestX = rawX, bestDx = snapDist;
  let bestY = rawY, bestDy = snapDist;
  let guideX = null, guideY = null;

  for (const otherIdx of active) {
    if (otherIdx === idx)
      continue;
    const o = layoutRects[otherIdx];
    const xCandidates = [
      { target: o.x, guide: o.x },
      { target: o.x + o.w, guide: o.x + o.w },
      { target: o.x - r.w, guide: o.x },
      { target: o.x + o.w - r.w, guide: o.x + o.w }
    ];
    for (const c of xCandidates) {
      const d = Math.abs(rawX - c.target);
      if (d < bestDx) {
        bestDx = d;
        bestX = c.target;
        guideX = c.guide;
      }
    }

    const yCandidates = [
      { target: o.y, guide: o.y },
      { target: o.y + o.h, guide: o.y + o.h },
      { target: o.y - r.h, guide: o.y },
      { target: o.y + o.h - r.h, guide: o.y + o.h }
    ];
    for (const c of yCandidates) {
      const d = Math.abs(rawY - c.target);
      if (d < bestDy) {
        bestDy = d;
        bestY = c.target;
        guideY = c.guide;
      }
    }
  }

  const guides = [];
  if (guideX !== null) guides.push({ axis: 'v', val: guideX });
  if (guideY !== null) guides.push({ axis: 'h', val: guideY });

  return {
    x: Math.max(-30000, Math.min(30000, Math.round(bestX))),
    y: Math.max(-30000, Math.min(30000, Math.round(bestY))),
    guides
  };
}

function applyPresetLayout() {
  layoutRects = DEFAULT_LAYOUT_RECTS.map(r => ({ ...r }));
  const selA = document.querySelector('[data-key="11"]');
  const selB = document.querySelector('[data-key="41"]');
  if (selA) selA.value = '2';
  if (selB) selB.value = '1';
  selectedLayoutIdx = 0;
  frozenView = null;
  syncLayoutToInputs();
  renderLayoutCanvas();
}

function initLayoutEditor() {
  syncLayoutToInputs();

  window.addEventListener('pointermove', (e) => {
    if (!dragState || !frozenView)
      return;
    const rawX = dragState.origX + (e.clientX - dragState.startClientX) / frozenView.scale;
    const rawY = dragState.origY + (e.clientY - dragState.startClientY) / frozenView.scale;
    const snapped = snapRectPosition(dragState.idx, rawX, rawY, frozenView.scale);
    layoutRects[dragState.idx].x = snapped.x;
    layoutRects[dragState.idx].y = snapped.y;

    const tip = document.getElementById('layout-drag-tip');
    if (tip) {
      const r = layoutRects[dragState.idx];
      tip.textContent = `${r.id}: (${r.x}, ${r.y}) ${r.w}×${r.h}`;
      tip.style.display = 'block';
    }

    syncLayoutToInputs();
    renderLayoutCanvas(snapped.guides);
  });

  const endDrag = () => {
    if (!dragState)
      return;
    dragState = null;
    frozenView = null;
    const tip = document.getElementById('layout-drag-tip');
    if (tip) tip.style.display = 'none';
    renderLayoutCanvas();
  };
  window.addEventListener('pointerup', endDrag);
  window.addEventListener('pointercancel', endDrag);

  document.querySelectorAll('.layout-api').forEach(el => {
    el.addEventListener('input', syncInputsToLayout);
  });

  ['11', '41'].forEach(k => {
    const sel = document.querySelector(`[data-key="${k}"]`);
    if (sel) {
      sel.addEventListener('change', () => scheduleLayoutRender());
      sel.addEventListener('input', () => scheduleLayoutRender());
    }
  });

  const bindNum = (id, field, minVal, maxVal) => {
    const el = document.getElementById(id);
    if (!el) return;
    const apply = (clampInput) => {
      if (el.value === '' || el.value === '-') return;
      const n = Math.round(Number(el.value));
      if (Number.isNaN(n)) return;
      if (!clampInput && (n < minVal || n > maxVal)) return;
      const clamped = Math.max(minVal, Math.min(maxVal, n));
      if (clampInput) el.value = clamped;
      layoutRects[selectedLayoutIdx][field] = clamped;
      syncLayoutToInputs();
      renderLayoutCanvas();
    };
    el.addEventListener('input', () => apply(false));
    el.addEventListener('change', () => apply(true));
  };
  bindNum('inp-rect-x', 'x', -30000, 30000);
  bindNum('inp-rect-y', 'y', -30000, 30000);
  bindNum('inp-rect-w', 'w', 320, 10000);
  bindNum('inp-rect-h', 'h', 240, 10000);

  const btnRotate = document.getElementById('btnRotateScreen');
  if (btnRotate) {
    btnRotate.addEventListener('click', () => {
      const r = layoutRects[selectedLayoutIdx];
      const tmp = r.w;
      r.w = r.h;
      r.h = tmp;
      syncLayoutToInputs();
      renderLayoutCanvas();
    });
  }

  document.querySelectorAll('.size-preset-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      layoutRects[selectedLayoutIdx].w = Number(btn.getAttribute('data-w'));
      layoutRects[selectedLayoutIdx].h = Number(btn.getAttribute('data-h'));
      syncLayoutToInputs();
      renderLayoutCanvas();
    });
  });

  const btnPreset = document.getElementById('btnLayoutPreset');
  if (btnPreset) btnPreset.addEventListener('click', applyPresetLayout);

  const btnReset = document.getElementById('btnLayoutReset');
  if (btnReset) {
    btnReset.addEventListener('click', () => {
      layoutRects = DEFAULT_LAYOUT_RECTS.map(r => ({ ...r }));
      frozenView = null;
      syncLayoutToInputs();
      renderLayoutCanvas();
    });
  }

  window.addEventListener('resize', () => scheduleLayoutRender());
  renderLayoutCanvas();
}

window.addEventListener('load', initLayoutEditor);
