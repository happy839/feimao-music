/** 给不会写代码的人用的接口表。填地址和字段位置，就能接上一个音乐软件。 */

import { useEffect, useState } from 'react';
import type { CustomCapability, CustomSourceConfig, CustomTestResult } from '../../../shared/types';
import {
  customExamples,
  deleteCustomSource,
  importCustomSources,
  listCustomSources,
  saveCustomSource,
  testCustomSource,
} from '../api';

type CapKey = 'search' | 'getPlayUrl' | 'getLyric' | 'getCover' | 'getPlaylist';

const CAPS: { key: CapKey; title: string; hint: string; list?: boolean; url?: boolean; lyric?: boolean; cover?: boolean; name?: boolean; song?: boolean }[] = [
  { key: 'search', title: '搜索', hint: '用关键词向这个软件要歌曲列表。', list: true, song: true, cover: true },
  { key: 'getPlayUrl', title: '播放地址', hint: '用歌曲编号要可播放的文件地址。没有地址就当这首歌不能播。', url: true },
  { key: 'getLyric', title: '歌词', hint: '可以是带时间的 LRC 文本，也可以是歌词数组。', lyric: true },
  { key: 'getCover', title: '封面', hint: '封面图片的网址。搜索结果里的 cover、pic、artwork 也会认。', cover: true },
  { key: 'getPlaylist', title: '歌单', hint: '用歌单编号一次取出很多首歌。导入功能以后会用到。', list: true, song: true, name: true },
];

function blank(): CustomSourceConfig {
  return { id: '', name: '', enabled: true, baseUrl: '', headers: {} };
}

function headersToText(headers: Record<string, string>): string {
  return Object.entries(headers)
    .map(([key, value]) => `${key}: ${value}`)
    .join('\n');
}

function parseHeaders(text: string): Record<string, string> {
  const headers: Record<string, string> = {};
  for (const raw of text.split(/\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const index = line.indexOf(':');
    if (index <= 0) throw new Error(`请求头要写成「名称: 内容」。这一行不对：${line}`);
    headers[line.slice(0, index).trim()] = line.slice(index + 1).trim();
  }
  return headers;
}

function emptyCap(): CustomCapability {
  return { method: 'GET', path: '', durationUnit: 'ms' };
}

export function CustomSources({ onChanged, onHelp }: { onChanged: () => void; onHelp?: () => void }) {
  const [sources, setSources] = useState<CustomSourceConfig[]>([]);
  const [draft, setDraft] = useState<CustomSourceConfig>(blank());
  const [headerText, setHeaderText] = useState('');
  const [keyword, setKeyword] = useState('');
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<CustomTestResult | null>(null);
  const [message, setMessage] = useState('');
  const [advanced, setAdvanced] = useState(false);
  const [sheet, setSheet] = useState<CapKey | 'json' | null>(null);
  const [fieldError, setFieldError] = useState('');

  async function reload() {
    const body = await listCustomSources();
    setSources(body.sources);
    onChanged();
  }

  useEffect(() => {
    void reload().catch((error: unknown) => {
      setMessage(error instanceof Error ? error.message : '读取自定义音源失败');
    });
    // 只在打开页面时读一次。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function open(config: CustomSourceConfig) {
    setDraft(config);
    setHeaderText(headersToText(config.headers));
    setResult(null);
    setMessage(`正在编辑「${config.name}」。改完要点保存，搜索才会用新的设置。`);
  }

  function withCap(key: CapKey, capability: CustomCapability | undefined) {
    setDraft((current) => ({ ...current, [key]: capability }));
  }

  async function persist() {
    setSaving(true);
    setMessage('');
    try {
      const saved = await saveCustomSource({ ...draft, headers: parseHeaders(headerText) });
      setDraft(saved.source);
      setMessage(`已保存「${saved.source.name}」。${saved.source.enabled ? '现在会参与搜索。' : '目前是关闭的，搜索不会用它。'}`);
      await reload();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '保存失败');
    } finally {
      setSaving(false);
    }
  }

  async function test() {
    setTesting(true);
    setResult(null);
    try {
      const body = await testCustomSource({ ...draft, headers: parseHeaders(headerText) }, keyword);
      setResult(body);
      setMessage(body.ok ? '已连通，可以搜索了' : '测试没有成功，看下面的说明。');
      if (!body.ok) setFieldError(body.error || '测试没有成功');
    } catch (error) {
      const errorText = error instanceof Error ? error.message : '测试失败';
      setResult({ ok: false, error: errorText });
      setMessage(errorText);
    } finally {
      setTesting(false);
    }
  }

  async function loadExample(kind: 'demo' | 'netease') {
    const examples = await customExamples();
    open(kind === 'demo' ? examples.demo : examples.netease);
    setSheet(null);
    setMessage(kind === 'demo' ? '已填入示例接口，请检查地址后再保存。' : '已填入模板。把根地址改成你自己的接口，不要使用带解锁的地址。');
  }

  async function saveAndTest() {
    setFieldError('');
    if (!draft.name.trim() || !draft.baseUrl.trim()) {
      setFieldError('请填写名称和接口根地址');
      return;
    }
    if (!draft.getPlayUrl?.path) {
      setFieldError('请填写播放地址');
      setSheet('getPlayUrl');
      return;
    }
    await persist();
    await test();
  }

  function capFilled(key: CapKey): boolean {
    return Boolean(draft[key]?.path);
  }


  return (
    <section className="custom-page source-form">
      <header className="source-head">
        <h2>添加音源</h2>
        <p>填入接口地址，或导入 JSON。</p>
      </header>
      <p className="source-banner">只播放接口自己返回的地址。地址为空、或路径里带解锁字样，都不会播放。</p>
      <div className="sources-switch" role="tablist">
        <button type="button" className={sheet === 'json' ? '' : 'on'} onClick={() => setSheet(null)}>手动填写</button>
        <button type="button" className={sheet === 'json' ? 'on' : ''} onClick={() => setSheet('json')}>导入 JSON</button>
      </div>
      {sheet === 'json' ? (
        <div className="source-card">
          <p>选择以前导出的 JSON。</p>
          <label className="ghost-button file-button">
            选择文件
            <input
              type="file"
              accept="application/json,.json"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (!file) return;
                void file.text().then(async (text) => {
                  const parsed = JSON.parse(text) as { sources?: CustomSourceConfig[] } | CustomSourceConfig[];
                  const list = Array.isArray(parsed) ? parsed : parsed.sources;
                  if (!list) throw new Error('文件里没有 sources 列表');
                  await importCustomSources(list);
                  await reload();
                  setMessage(`已导入 ${list.length} 个音源。`);
                  setSheet(null);
                }).catch((error: unknown) => setMessage(error instanceof Error ? error.message : '导入失败'));
              }}
            />
          </label>
        </div>
      ) : (
        <form className="source-cards" onSubmit={(event) => { event.preventDefault(); void saveAndTest(); }}>
          <section className="source-card">
            <h3>基本信息</h3>
            <label className="field"><span>名称</span><input value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} placeholder="例如：我的接口" maxLength={20} /></label>
            <label className="field"><span>接口根地址</span><input value={draft.baseUrl} onChange={(event) => setDraft({ ...draft, baseUrl: event.target.value })} placeholder="http://127.0.0.1:3000" /></label>
            {fieldError && <p className="field-error">{fieldError}</p>}
            <div className="switch-row">
              <div>
                <strong>启用</strong>
                <p>关掉后搜索会跳过它</p>
              </div>
              <button type="button" className={draft.enabled ? 'gold-switch on' : 'gold-switch'} aria-pressed={draft.enabled} onClick={() => setDraft({ ...draft, enabled: !draft.enabled })} />
            </div>
            <button type="button" className="fold" onClick={() => setAdvanced((value) => !value)}>{advanced ? '高级设置 ▾' : '高级设置 ▸'}</button>
            {advanced && (
              <label className="field">
                <span>请求头</span>
                <textarea value={headerText} onChange={(event) => setHeaderText(event.target.value)} rows={3} placeholder="Authorization: Bearer 你的密钥" />
              </label>
            )}
          </section>
          <section className="source-card">
            <h3>接口字段</h3>
            <ul className="cap-rows">
              {CAPS.map((cap) => (
                <li key={cap.key}>
                  <button type="button" className="cap-row" onClick={() => setSheet(cap.key)}>
                    <span>
                      <strong>{cap.title}</strong>
                      {cap.key === 'getPlayUrl' && <em>必填</em>}
                      <small>{cap.hint}</small>
                    </span>
                    <b>{capFilled(cap.key) ? '已填写 ✓' : '未填写'}</b>
                  </button>
                </li>
              ))}
            </ul>
          </section>
          <div className="source-actions">
            <button type="button" className="ghost-button" onClick={() => { setDraft(blank()); setHeaderText(''); setResult(null); setFieldError(''); }}>取消</button>
            <button className="primary-button" type="submit" disabled={saving || testing}>{saving || testing ? '处理中' : '保存并测试'}</button>
            {draft.id && (
              <button type="button" className="danger-button" onClick={() => { void deleteCustomSource(draft.id).then(async () => { setDraft(blank()); setHeaderText(''); await reload(); }).catch((error: unknown) => setMessage(error instanceof Error ? error.message : '删除失败')); }}>删除</button>
            )}
          </div>
          <label className="field test-keyword"><span>测试用的歌名</span><input aria-label="测试关键词" value={keyword} onChange={(event) => setKeyword(event.target.value)} placeholder="一首你确定接口能返回的歌" /></label>
          {message === '已连通，可以搜索了' && <p className="test-result ok">已连通，可以搜索了</p>}
          {result && !result.ok && <p className="test-result bad">{result.error}</p>}
          {message && message !== '已连通，可以搜索了' && <p className="empty">{message}</p>}
        </form>
      )}
      {sheet && sheet !== 'json' && (
        <div className="cap-sheet" role="dialog" aria-label={CAPS.find((item) => item.key === sheet)?.title}>
          <button type="button" className="ghost-button" onClick={() => setSheet(null)}>完成</button>
          {(() => {
            const cap = CAPS.find((item) => item.key === sheet)!;
            const value = draft[cap.key] ?? emptyCap();
            return (
              <div className="source-card">
                <h3>{cap.title}</h3>
                <div className="create-row">
                  <select aria-label="方法" value={value.method} onChange={(event) => withCap(cap.key, { ...value, method: event.target.value === 'POST' ? 'POST' : 'GET' })}>
                    <option value="GET">GET</option>
                    <option value="POST">POST</option>
                  </select>
                  <button type="button" className="ghost-button" onClick={() => { withCap(cap.key, undefined); setSheet(null); }}>不使用这项</button>
                </div>
                <label className="field"><span>路径</span><input value={value.path} onChange={(event) => withCap(cap.key, { ...value, path: event.target.value })} placeholder="/search?keywords={keyword}" /></label>
                {cap.list && <label className="field"><span>列表位置</span><input value={value.listPath ?? ''} onChange={(event) => withCap(cap.key, { ...value, listPath: event.target.value })} placeholder="result.songs" /></label>}
                {cap.song && (
                  <div className="field-grid">
                    <label className="field"><span>编号</span><input value={value.idPath ?? ''} onChange={(event) => withCap(cap.key, { ...value, idPath: event.target.value })} placeholder="id" /></label>
                    <label className="field"><span>歌名</span><input value={value.titlePath ?? ''} onChange={(event) => withCap(cap.key, { ...value, titlePath: event.target.value })} placeholder="name" /></label>
                    <label className="field"><span>歌手</span><input value={value.artistPath ?? ''} onChange={(event) => withCap(cap.key, { ...value, artistPath: event.target.value })} placeholder="artists.0.name" /></label>
                  </div>
                )}
                {cap.url && <label className="field"><span>播放地址位置</span><input value={value.urlPath ?? ''} onChange={(event) => withCap(cap.key, { ...value, urlPath: event.target.value })} placeholder="data.0.url" /></label>}
                {cap.lyric && <label className="field"><span>歌词位置</span><input value={value.lyricPath ?? ''} onChange={(event) => withCap(cap.key, { ...value, lyricPath: event.target.value })} placeholder="lrc.lyric" /></label>}
                {cap.cover && <label className="field"><span>封面位置</span><input value={value.coverPath ?? ''} onChange={(event) => withCap(cap.key, { ...value, coverPath: event.target.value })} placeholder="cover" /></label>}
              </div>
            );
          })()}
        </div>
      )}
      <p className="source-help">
        <button type="button" onClick={() => onHelp?.()}>不知道怎么填？查看音源说明</button>
        <button type="button" onClick={() => void loadExample('demo')}>填入示例</button>
      </p>
    </section>
  );
}
