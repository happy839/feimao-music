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
  { key: 'getCover', title: '封面', hint: '封面图片的网址。', cover: true },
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

export function CustomSources({ onChanged }: { onChanged: () => void }) {
  const [sources, setSources] = useState<CustomSourceConfig[]>([]);
  const [draft, setDraft] = useState<CustomSourceConfig>(blank());
  const [headerText, setHeaderText] = useState('');
  const [keyword, setKeyword] = useState('晚风');
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<CustomTestResult | null>(null);
  const [message, setMessage] = useState('先点「载入演示示例」，再点「测试连接」。能看到歌曲，就说明这种接法是通的。');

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
      setMessage(body.ok ? `测试完成，解析到 ${body.tracks?.length ?? 0} 首。` : '测试没有成功，看下面的说明。');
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
    setMessage(kind === 'demo' ? '已填入本机演示接口。点「测试连接」，关键词用「晚风」。' : '已填入网易云模板。请先自己启动社区接口，再把根地址改成你的地址。这个模板默认关闭，也不会走解锁接口。');
  }

  return (
    <section className="custom-page">
      <div className="detail-head">
        <div>
          <h2>自定义音源</h2>
          <p className="empty">不用写代码。把对方软件的 HTTP 接口地址和返回字段填在这里，飞猫音乐就会像内置音源一样去搜索和播放。</p>
        </div>
      </div>
      <p className="footer-note">只播放接口自己返回的地址。地址为空、或路径里带解锁字样，都不会播放。</p>
      <div className="custom-layout">
        <aside className="playlist-list">
          <div className="track-actions">
            <button type="button" className="primary-button" onClick={() => open(blank())}>
              新建
            </button>
            <button type="button" className="ghost-button" onClick={() => void loadExample('demo')}>
              载入演示示例
            </button>
            <button type="button" className="ghost-button" onClick={() => void loadExample('netease')}>
              载入网易云模板
            </button>
          </div>
          {sources.length === 0 && <p className="empty">还没有保存过自定义音源。</p>}
          <ul>
            {sources.map((source) => (
              <li key={source.id}>
                <button type="button" className={draft.id === source.id ? 'playlist-item active' : 'playlist-item'} onClick={() => open(source)}>
                  <strong>{source.name}</strong>
                  <span>{source.enabled ? '开启' : '关闭'}</span>
                </button>
              </li>
            ))}
          </ul>
          <label className="ghost-button file-button">
            导入 JSON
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
                }).catch((error: unknown) => {
                  setMessage(error instanceof Error ? error.message : '导入失败');
                });
              }}
            />
          </label>
        </aside>
        <form
          className="custom-form"
          onSubmit={(event) => {
            event.preventDefault();
            void persist();
          }}
        >
          <label className="field">
            <span>名称</span>
            <input value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} placeholder="例如：我的网易云接口" maxLength={20} />
          </label>
          <label className="check-line">
            <input type="checkbox" checked={draft.enabled} onChange={(event) => setDraft({ ...draft, enabled: event.target.checked })} />
            启用。关掉后，搜索会跳过它。
          </label>
          <label className="field">
            <span>接口根地址</span>
            <input value={draft.baseUrl} onChange={(event) => setDraft({ ...draft, baseUrl: event.target.value })} placeholder="http://127.0.0.1:3000" />
          </label>
          <label className="field">
            <span>请求头，可选。一行一个，用来放密钥。例如 Authorization: Bearer 你的密钥</span>
            <textarea value={headerText} onChange={(event) => setHeaderText(event.target.value)} rows={3} placeholder="Authorization: Bearer 你的密钥" />
          </label>
          {CAPS.map((cap) => {
            const value = draft[cap.key];
            return (
              <fieldset className="cap" key={cap.key}>
                <legend>{cap.title}</legend>
                <p className="empty">{cap.hint}</p>
                {!value && (
                  <button type="button" className="ghost-button" onClick={() => withCap(cap.key, emptyCap())}>
                    填写这项
                  </button>
                )}
                {value && (
                  <>
                    <div className="create-row">
                      <select
                        aria-label={`${cap.title}方法`}
                        value={value.method}
                        onChange={(event) => withCap(cap.key, { ...value, method: event.target.value === 'POST' ? 'POST' : 'GET' })}
                      >
                        <option value="GET">GET</option>
                        <option value="POST">POST</option>
                      </select>
                      <button type="button" className="ghost-button" onClick={() => withCap(cap.key, undefined)}>
                        不使用这项
                      </button>
                    </div>
                    <label className="field">
                      <span>路径。{'{keyword}'} 是搜索词，{'{id}'} 是编号，{'{page}'} 是页码</span>
                      <input
                        value={value.path}
                        onChange={(event) => withCap(cap.key, { ...value, path: event.target.value })}
                        placeholder="/search?keywords={keyword}"
                      />
                    </label>
                    {value.method === 'POST' && (
                      <label className="field">
                        <span>POST 正文，同样可以用占位符</span>
                        <textarea rows={2} value={value.body ?? ''} onChange={(event) => withCap(cap.key, { ...value, body: event.target.value })} />
                      </label>
                    )}
                    {cap.list && (
                      <label className="field">
                        <span>列表位置</span>
                        <input value={value.listPath ?? ''} onChange={(event) => withCap(cap.key, { ...value, listPath: event.target.value })} placeholder="result.songs" />
                      </label>
                    )}
                    {cap.name && (
                      <label className="field">
                        <span>歌单名称位置</span>
                        <input value={value.namePath ?? ''} onChange={(event) => withCap(cap.key, { ...value, namePath: event.target.value })} placeholder="playlist.name" />
                      </label>
                    )}
                    {cap.song && (
                      <div className="field-grid">
                        <label className="field"><span>编号</span><input value={value.idPath ?? ''} onChange={(event) => withCap(cap.key, { ...value, idPath: event.target.value })} placeholder="id" /></label>
                        <label className="field"><span>歌名</span><input value={value.titlePath ?? ''} onChange={(event) => withCap(cap.key, { ...value, titlePath: event.target.value })} placeholder="name" /></label>
                        <label className="field"><span>歌手</span><input value={value.artistPath ?? ''} onChange={(event) => withCap(cap.key, { ...value, artistPath: event.target.value })} placeholder="artists.0.name" /></label>
                        <label className="field"><span>专辑</span><input value={value.albumPath ?? ''} onChange={(event) => withCap(cap.key, { ...value, albumPath: event.target.value })} placeholder="album.name" /></label>
                        <label className="field"><span>时长</span><input value={value.durationPath ?? ''} onChange={(event) => withCap(cap.key, { ...value, durationPath: event.target.value })} placeholder="duration" /></label>
                        <label className="field">
                          <span>时长单位</span>
                          <select value={value.durationUnit ?? 'ms'} onChange={(event) => withCap(cap.key, { ...value, durationUnit: event.target.value === 's' ? 's' : 'ms' })}>
                            <option value="ms">毫秒</option>
                            <option value="s">秒</option>
                          </select>
                        </label>
                      </div>
                    )}
                    {cap.cover && (
                      <label className="field">
                        <span>封面地址位置</span>
                        <input value={value.coverPath ?? ''} onChange={(event) => withCap(cap.key, { ...value, coverPath: event.target.value })} placeholder="cover" />
                      </label>
                    )}
                    {cap.url && (
                      <label className="field">
                        <span>播放地址位置。这里空着，这首歌就显示为不可播</span>
                        <input value={value.urlPath ?? ''} onChange={(event) => withCap(cap.key, { ...value, urlPath: event.target.value })} placeholder="data.0.url" />
                      </label>
                    )}
                    {cap.lyric && (
                      <label className="field">
                        <span>歌词位置</span>
                        <input value={value.lyricPath ?? ''} onChange={(event) => withCap(cap.key, { ...value, lyricPath: event.target.value })} placeholder="lrc.lyric" />
                      </label>
                    )}
                  </>
                )}
              </fieldset>
            );
          })}
          <div className="track-actions">
            <button className="primary-button" type="submit" disabled={saving}>{saving ? '保存中' : '保存'}</button>
            {draft.id && (
              <button
                type="button"
                className="danger-button"
                onClick={() => {
                  void deleteCustomSource(draft.id).then(async () => {
                    setDraft(blank());
                    setHeaderText('');
                    setMessage('已删除。');
                    await reload();
                  }).catch((error: unknown) => setMessage(error instanceof Error ? error.message : '删除失败'));
                }}
              >
                删除
              </button>
            )}
          </div>
          <div className="test-box">
            <h3>测试连接</h3>
            <p className="empty">用一个关键词试一次搜索，并按你填的位置把结果解出来。还没保存也可以测。</p>
            <div className="create-row">
              <input aria-label="测试关键词" value={keyword} onChange={(event) => setKeyword(event.target.value)} />
              <button type="button" className="primary-button" onClick={() => void test()} disabled={testing}>
                {testing ? '测试中' : '测试连接'}
              </button>
            </div>
            {result && (
              <div className={result.ok ? 'test-result ok' : 'test-result bad'}>
                {result.ok && (result.tracks?.length ?? 0) === 0 && <p>连上了，但没有解析到歌曲。请检查列表位置、歌名和编号。</p>}
                {result.ok && (result.tracks?.length ?? 0) > 0 && (
                  <ul>
                    {result.tracks?.map((track) => (
                      <li key={track.id}>
                        <strong>{track.title}</strong>
                        <span> {track.artist}{track.album ? ` · ${track.album}` : ''}</span>
                      </li>
                    ))}
                  </ul>
                )}
                {!result.ok && <p>{result.error}</p>}
              </div>
            )}
          </div>
          {message && <p className="empty">{message}</p>}
        </form>
      </div>
    </section>
  );
}
