import { useState } from 'react';
import { CustomSources } from '../components/CustomSources';
import { useLibrary } from './library';

/** 「音源」里同时保留已添加列表和新建表单。 */
export function SourcesPage({ startOn, forceHelp = false }: { startOn: 'list' | 'edit'; forceHelp?: boolean }) {
  const library = useLibrary();
  const [tab, setTab] = useState<'list' | 'edit'>(startOn);
  const [help, setHelp] = useState(forceHelp);
  const added = library.sources.filter((source) => source.id !== 'local');

  return (
    <div className="sources-page">
      {tab === 'edit' && (
        <p className="crumb">
          <button type="button" onClick={() => setTab('list')}>音源</button>
          <span> / 添加音源</span>
        </p>
      )}
      {tab === 'list' ? (
        <div className="sources-list">
          {added.length === 0 && <p className="sources-empty">还没有保存过自定义音源。</p>}
          <ul>
            {library.sources.map((source) => (
              <li key={source.id}>
                <div>
                  <strong>{source.name}</strong>
                  <span>{source.id === 'local' ? '本地' : source.enabled ? '开启' : '关闭'}</span>
                </div>
                <button type="button" className="ghost-button" onClick={() => void library.toggleSource(source.id, !source.enabled)}>
                  {source.enabled ? '关闭' : '开启'}
                </button>
              </li>
            ))}
          </ul>
          <button type="button" className="primary-button" onClick={() => setTab('edit')}>
            新建音源
          </button>
        </div>
      ) : (
        <CustomSources
          onChanged={() => void library.reloadSources().catch(() => undefined)}
          onHelp={() => setHelp(true)}
        />
      )}
      {help && (
        <div className="dialog-backdrop" onClick={() => setHelp(false)}>
          <div className="dialog help-panel" role="dialog" aria-labelledby="help-title" onClick={(event) => event.stopPropagation()}>
            <h2 id="help-title">音源说明</h2>
            <p>音源是一个你自己的 HTTP 接口。飞猫音乐只请求你填的地址，并按你写的字段位置取出歌名、歌手和播放地址。</p>
            <p>根地址例如 http://127.0.0.1:3000。路径里可以用 {'{keyword}'}、{'{id}'}、{'{page}'}。播放地址这一项必填；没有返回地址的歌会显示为不可播。</p>
            <p>不要填写带解锁、破解或会员绕过的路径。也可以把配置导出成 JSON，再在「导入 JSON」里加回来。</p>
            <button type="button" className="ghost-button" onClick={() => setHelp(false)}>
              关闭
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
