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
    "Border Top": "Border Top",
    "Border Bottom": "Border Bottom",
    "Operating System": "Operating System",
    "Screen Position": "Screen Position",
    "Cursor Park Position": "Cursor Park Position",
    "Right Edge Target": "Right Edge Target",
    "tip_Right Edge Target": "Choose which screen to jump to when moving past this output's right edge (A1/A2/B1/B2), or Default for standard layout.",
    "Screensaver": "Screensaver",
    "Mode": "Mode",
    "Only If Inactive": "Only If Inactive",
    "Idle Time (sec)": "Idle Time (sec)",
    "Max Time (sec)": "Max Time (sec)",
    "Mouse": "Mouse",
    "Force Mouse Boot Mode": "Force Mouse Boot Mode",
    "Enable Acceleration": "Enable Acceleration",
    "Jump Threshold": "Jump Threshold",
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
    "opt_Screen Position_Left": "Left",
    "opt_Screen Position_Right": "Right",
    "opt_Screen Position_Top": "Top",
    "opt_Screen Position_Bottom": "Bottom",
    "opt_Cursor Park Position_Top": "Top",
    "opt_Cursor Park Position_Bottom": "Bottom",
    "opt_Cursor Park Position_Previous": "Previous",
    "opt_Right Edge Target_Default": "Default",
    "opt_Right Edge Target_A1": "A1 (Output A - Screen 1)",
    "opt_Right Edge Target_A2": "A2 (Output A - Screen 2)",
    "opt_Right Edge Target_B1": "B1 (Output B - Screen 1)",
    "opt_Right Edge Target_B2": "B2 (Output B - Screen 2)",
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
    "Border Top": "边界起始偏移",
    "Border Bottom": "边界结束偏移",
    "Operating System": "操作系统",
    "Screen Position": "屏幕摆放位置",
    "Cursor Park Position": "切出后光标停靠位置",
    "Right Edge Target": "右边缘切换目标",
    "Screensaver": "防休眠屏保",
    "Mode": "屏保模式",
    "Only If Inactive": "仅在未激活端生效",
    "Idle Time (sec)": "空闲触发时间（秒）",
    "Max Time (sec)": "最长运行时间（秒，0 为不限）",
    "Mouse": "鼠标设置",
    "Force Mouse Boot Mode": "强制鼠标 Boot 模式（兼容特殊鼠标）",
    "Enable Acceleration": "启用鼠标加速度",
    "Jump Threshold": "跨屏防误触阈值",
    "Keyboard": "键盘设置",
    "Force KBD Boot Protocol": "强制键盘 Boot 协议（兼容特殊键盘）",
    "KBD LED as Indicator": "用键盘指示灯显示当前激活电脑",
    "Enforce Ports": "强制固定接口（A 口键盘 / B 口鼠标）",
    "Running FW version": "当前固件版本",
    "Running FW checksum": "固件校验和 (CRC32)",
    "tip_Screen Count": "该电脑连接的显示器数量（横向多屏填实际数量，单屏填 1）",
    "tip_Speed X": "鼠标水平移动速度倍率",
    "tip_Speed Y": "鼠标垂直移动速度倍率",
    "tip_Border Top": "用于不同尺寸显示器对齐（左右布局为上边界，上下布局为左边界）",
    "tip_Border Bottom": "用于不同尺寸显示器对齐（左右布局为下边界，上下布局为右边界）",
    "tip_Operating System": "影响锁屏快捷键与鼠标/多屏适配（ChromeOS 请选 ChromeOS，将自动使用相对鼠标模式防止光标隐藏）",
    "tip_Screen Position": "选择该屏幕相对另一台电脑的位置：支持左右跨屏（左/右）或上下跨屏（上/下）",
    "tip_Cursor Park Position": "鼠标切去另一台电脑后，本机光标的隐藏停靠位置",
    "tip_Jump Threshold": "跨越共享屏幕边缘切到另一台电脑所需的额外推动阈值（0 表示到达边缘即切换）",
    "tip_Right Edge Target": "设置鼠标移到该电脑右侧边缘时直接切换到的目标屏幕（A1/A2/B1/B2）；选“默认”则按屏幕摆放位置自动切换。",
    "tip_KBD LED as Indicator": "借用键盘 Caps Lock 等指示灯提示当前所在电脑",
    "tip_Enforce Ports": "开启后固定 A 口仅接键盘、B 口仅接鼠标",
    "opt_Operating System_Linux": "Linux",
    "opt_Operating System_MacOS": "macOS",
    "opt_Operating System_Windows": "Windows",
    "opt_Operating System_Android": "Android",
    "opt_Operating System_ChromeOS": "ChromeOS",
    "opt_Operating System_Other": "其他",
    "opt_Screen Position_Left": "左侧（左右跨屏）",
    "opt_Screen Position_Right": "右侧（左右跨屏）",
    "opt_Screen Position_Top": "上方（上下跨屏）",
    "opt_Screen Position_Bottom": "下方（上下跨屏）",
    "opt_Cursor Park Position_Top": "顶部隐藏",
    "opt_Cursor Park Position_Bottom": "底部隐藏",
    "opt_Cursor Park Position_Previous": "留在原位",
    "opt_Right Edge Target_Default": "默认（按布局自动）",
    "opt_Right Edge Target_A1": "A1（电脑 A 第 1 屏）",
    "opt_Right Edge Target_A2": "A2（电脑 A 第 2 屏）",
    "opt_Right Edge Target_B1": "B1（电脑 B 第 1 屏）",
    "opt_Right Edge Target_B2": "B2（电脑 B 第 2 屏）",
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
