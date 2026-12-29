import test from 'node:test';
import assert from 'node:assert/strict';
import { MESSAGES, createI18n } from '../src/i18n.js';

const savedDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
const savedNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');

function setGlobal(name, value, saved) {
  Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
}

test.afterEach(() => {
  for (const [name, saved] of [['document', savedDocument], ['navigator', savedNavigator]]) {
    if (saved) Object.defineProperty(globalThis, name, saved);
    else delete globalThis[name];
  }
});

function fakeDocument(lang) {
  return { documentElement: { getAttribute: (key) => (key === 'lang' ? lang : null) } };
}

test('zh and en message tables have identical, non-empty keys', () => {
  const zhKeys = Object.keys(MESSAGES.zh).sort();
  const enKeys = Object.keys(MESSAGES.en).sort();
  assert.deepEqual(zhKeys, enKeys);
  assert.ok(zhKeys.length >= 60, 'expected the full settings vocabulary');
  for (const key of zhKeys) {
    assert.equal(typeof MESSAGES.zh[key], 'string', `zh ${key}`);
    assert.equal(typeof MESSAGES.en[key], 'string', `en ${key}`);
    assert.ok(MESSAGES.zh[key].trim().length > 0, `zh ${key} is empty`);
    assert.ok(MESSAGES.en[key].trim().length > 0, `en ${key} is empty`);
  }
  for (const id of ['spring', 'summer', 'autumn', 'winter']) {
    for (const suffix of ['name', 'meta']) {
      assert.ok(MESSAGES.zh[`season.${id}.${suffix}`]);
      assert.ok(MESSAGES.en[`season.${id}.${suffix}`]);
    }
  }
});

test('host locale service takes precedence over document and navigator', () => {
  setGlobal('document', fakeDocument('zh-CN'), savedDocument);
  setGlobal('navigator', { language: 'zh-CN' }, savedNavigator);
  const ctx = {
    get(name) {
      if (name !== 'locale') return undefined;
      return { getLocale: () => ({ active: 'en-US' }) };
    },
  };
  const i18n = createI18n(ctx);
  assert.equal(i18n.getLang(), 'en');
  assert.equal(i18n.t('nav.label'), 'Seasonal Accents');
  assert.equal(i18n.t('season.spring.name'), 'Spring Blossom');
});

test('document language is used when the locale service is unavailable; navigator is the next fallback', () => {
  setGlobal('document', fakeDocument('zh-Hans'), savedDocument);
  setGlobal('navigator', { language: 'en-GB' }, savedNavigator);
  assert.equal(createI18n({ get: () => undefined }).getLang(), 'zh');
  setGlobal('document', fakeDocument(''), savedDocument);
  assert.equal(createI18n({}).getLang(), 'en');
  setGlobal('document', undefined, savedDocument);
  setGlobal('navigator', { language: 'zh-TW' }, savedNavigator);
  assert.equal(createI18n({}).getLang(), 'zh');
  setGlobal('navigator', undefined, savedNavigator);
  assert.equal(createI18n({}).getLang(), 'zh');
});

test('service returning a bare locale string / missing getLocale falls back safely', () => {
  setGlobal('document', fakeDocument('en'), savedDocument);
  const bareCtx = { get: () => ({ getLocale: () => ({ active: undefined }) }) };
  assert.equal(createI18n(bareCtx).getLang(), 'en');
  const badCtx = { get: () => ({ getLocale: () => { throw new Error('not ready'); } }) };
  assert.equal(createI18n(badCtx).getLang(), 'en');
});

test('setLang and refresh notify only on real changes; listener errors are isolated', () => {
  setGlobal('document', fakeDocument('zh-CN'), savedDocument);
  let active = 'zh-CN';
  const ctx = { get: (name) => (name === 'locale' ? { getLocale: () => ({ active }) } : undefined) };
  const i18n = createI18n(ctx);
  const seen = [];
  const off = i18n.subscribe((lang) => seen.push(lang));
  i18n.subscribe(() => { throw new Error('listener isolation'); });
  assert.equal(i18n.getLang(), 'zh');
  assert.equal(i18n.setLang('zh-CN'), false);
  assert.equal(i18n.setLang('en-US'), true);
  assert.equal(i18n.getLang(), 'en');
  assert.equal(i18n.setLang('de'), false, 'unknown locale normalizes to en and is unchanged');
  assert.equal(i18n.setLang('zh'), true);
  active = 'en';
  assert.equal(i18n.refresh(ctx), true);
  assert.equal(i18n.refresh(ctx), false);
  active = 'en-GB';
  assert.equal(i18n.refresh(ctx), false, 'same normalized language is not re-emitted');
  assert.deepEqual(seen, ['en', 'zh', 'en']);
  off();
  i18n.setLang('zh');
  assert.deepEqual(seen, ['en', 'zh', 'en'], 'unsubscribe stops updates');
  i18n.subscribe('not a function');
});

test('interpolation, missing keys and placeholders behave predictably', () => {
  setGlobal('document', fakeDocument('zh'), savedDocument);
  const i18n = createI18n({});
  assert.equal(i18n.t('status.live', { season: '冬雪' }), '运行中 · 冬雪');
  assert.equal(i18n.t('status.live', { season: 0 }), '运行中 · 0');
  assert.equal(i18n.t('status.live', { other: 'x' }), '运行中 · {season}');
  assert.equal(i18n.t('status.live'), '运行中 · {season}');
  assert.equal(i18n.t('does.not.exist'), 'does.not.exist');
  i18n.setLang('en');
  assert.equal(i18n.t('status.live', { season: 'Snow' }), 'Live · Snow');
  assert.equal(i18n.t('actions.saved').includes('localStorage'), true);
});
