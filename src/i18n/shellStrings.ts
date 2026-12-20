import type { Locale, TranslationKey } from './translations';

export const LOCALE_STORAGE_KEY = 'feltlab_locale_v1';

const SHELL_STRINGS: Record<Locale, Partial<Record<TranslationKey, string>>> = {
  en: {
    'common.close': 'Close',
    'pwa.install': 'Install',
    'pwa.installAria': 'Install TurnRiver app on your device',
    'pwa.offlineBadge': 'Offline mode · Playing locally',
    'pwa.updateReady': 'New version ready',
    'pwa.reload': 'Reload',
    'pwa.iosTitle': 'Install TurnRiver',
    'pwa.iosSubtitle': 'Full-screen offline play on iPhone & iPad',
    'pwa.iosStep1': 'Tap the Share button in Safari’s toolbar',
    'pwa.iosStep2': 'Scroll down and tap “Add to Home Screen”',
    'pwa.gotIt': 'Got it',
    'error.title': 'Session Interrupted',
    'error.desc':
      'Something went wrong while rendering the table. Your saved local progress is intact.',
    'error.chunkDesc':
      'A newer version of TurnRiver was just published. Reload to refresh the table — your saved progress is intact.',
    'error.retry': 'Return to Table',
    'error.reload': 'Reload Page',
    'error.details': 'Technical details',
  },
  'zh-CN': {
    'common.close': '关闭',
    'pwa.install': '安装',
    'pwa.installAria': '将 TurnRiver 安装到设备主屏幕',
    'pwa.offlineBadge': '离线模式 · 本地训练可用',
    'pwa.updateReady': '发现新版本',
    'pwa.reload': '刷新',
    'pwa.iosTitle': '安装 TurnRiver',
    'pwa.iosSubtitle': '在 iPhone / iPad 上全屏离线训练',
    'pwa.iosStep1': '轻点 Safari 工具栏底部的“分享”按钮',
    'pwa.iosStep2': '向下滑动并轻点“添加到主屏幕”',
    'pwa.gotIt': '知道了',
    'error.title': '本次训练已中断',
    'error.desc': '渲染当前牌桌时遇到异常，你已保存的本地训练记录不受影响。',
    'error.chunkDesc':
      'TurnRiver 刚刚发布了新版本，请刷新页面加载最新牌桌，你已保存的本地记录不受影响。',
    'error.retry': '返回牌桌',
    'error.reload': '刷新页面',
    'error.details': '查看异常详情',
  },
};

export function translateShellKey(locale: Locale, key: TranslationKey): string {
  return SHELL_STRINGS[locale][key] ?? SHELL_STRINGS.en[key] ?? key;
}
