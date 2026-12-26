import messages from './messages.json';
import errors from './errors.json';

const languageNames = {
    en: 'English', 'zh-CN': '简体中文', 'zh-TW': '繁體中文', ja: '日本語', ko: '한국어',
    fr: 'Français', es: 'Español', it: 'Italiano', ru: 'Русский', uk: 'Українська', cs: 'Čeština'
};
const codes = Object.keys(languageNames);
const { managerLanguage = 'auto' } = await chrome.storage.local.get('managerLanguage');
const browser = new Intl.Locale(chrome.i18n.getUILanguage().replace('_', '-'));
const automatic = browser.language === 'zh'
    ? (browser.maximize().script === 'Hant' ? 'zh-TW' : 'zh-CN')
    : codes.includes(browser.language) ? browser.language : 'en';
export const locale = managerLanguage === 'auto' ? automatic : String(managerLanguage);
const index = codes.indexOf(locale);
export const zh = locale === 'zh-CN';
export const t = (en: string, cn: string) => {
    if (index < 2) return zh ? cn : en;
    return Object.hasOwn(messages, en) ? messages[en as keyof typeof messages][index - 2] : en;
};
export const languages = [
    { value: 'auto', label: t('Automatic', '自动') },
    ...Object.entries(languageNames).map(([value, label]) => ({ value, label }))
];
export function errorDescription(code = '1') {
    const key = Object.hasOwn(errors, code) ? code as keyof typeof errors : '1';
    return '#' + code + ' · ' + errors[key][index];
}
export const labels = {
    all: t('All downloads', '全部任务'),
    downloading: t('Active', '下载中'),
    waiting: t('Queue', '队列'),
    stopped: t('History', '历史记录'),
    settings: t('Server settings', '服务器设置'),
    new: t('New download', '新建下载'),
    detail: t('Task details', '任务详情')
};
export const status = {
    active: t('Downloading', '下载中'),
    waiting: t('Waiting', '等待中'),
    paused: t('Paused', '已暂停'),
    complete: t('Completed', '已完成'),
    error: t('Failed', '失败'),
    removed: t('Removed', '已移除')
};

export function bytes(size: string | number = 0) {
    const n = Number(size);
    const k = Math.max(0, Math.min(5, Math.floor(Math.log2(n || 1) / 10)));
    const value = n / 1024 ** k;
    return value.toFixed(k && value < 100 ? 1 : 0) + ' ' + ['B', 'KB', 'MB', 'GB', 'TB', 'PB'][k];
}

export function eta(seconds: number) {
    if (!Number.isFinite(seconds) || seconds <= 0) return '';
    if (seconds < 60) return Math.ceil(seconds) + t('s', ' 秒');
    if (seconds < 3600) return Math.ceil(seconds / 60) + t('m', ' 分钟');
    return Math.floor(seconds / 3600) + t('h ', ' 小时 ') + Math.floor(seconds % 3600 / 60) + t('m', ' 分钟');
}
