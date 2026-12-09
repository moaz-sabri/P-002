// Translations: src/i18n/<lang>.json, through the Foundation module.
// The game passes the language explicitly (t(lang, key)), so there is one instance per language.
import { createI18n } from './foundation/i18n.js';
import { modelOf } from './engine/blocks/models.js';
import ar from '../i18n/ar.json' with { type: 'json' };
import en from '../i18n/en.json' with { type: 'json' };

const messages = { ar, en };
const byLang = Object.fromEntries(Object.keys(messages).map((lang) => [lang, createI18n({ messages, defaultLang: lang, fallback: 'en' })]));

export const t = (lang, key, params) => (byLang[lang] ?? byLang.ar).t(key, params);

export const blockName = (lang, { shape, material }) => shape === 'model' ? modelOf(material).name[lang] : lang === 'ar' ? `${t(lang, shape)} ${t(lang, material)}` : `${t(lang, material)} ${t(lang, shape)}`;
