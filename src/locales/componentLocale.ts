import { dateZhCN, zhCN, dateEnUS, enUS } from 'naive-ui';
import type { NDateLocale, NLocale } from 'naive-ui';
import type { LocaleType } from './types';

interface ComponentLocaleConfig {
  locale: NLocale;
  dateLocale: NDateLocale;
}

/** naive-ui 语言包与当前 i18n 语言保持一致 */
export const componentLocales: Record<LocaleType, ComponentLocaleConfig> = {
  'zh-CN': { locale: zhCN, dateLocale: dateZhCN },
  'en-US': { locale: enUS, dateLocale: dateEnUS },
};
