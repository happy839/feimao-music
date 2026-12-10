import type { SourceMeta } from '../../../shared/types';

interface Props {
  open: boolean;
  sources: SourceMeta[];
  onClose: () => void;
  onToggle: (id: string, enabled: boolean) => void;
}

export function SourceDialog({ open, sources, onClose, onToggle }: Props) {
  if (!open) return null;
  return (
    <div className="dialog-backdrop" role="presentation" onClick={onClose}>
      <div
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="source-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="detail-head">
          <h2 id="source-title">音源</h2>
          <button type="button" className="ghost-button" onClick={onClose}>
            关闭
          </button>
        </div>
        <p className="empty">在线音源需要自己添加。这里列出已添加的音源和本地音乐，坏了可以先关掉。</p>
        <ul className="source-list">
          {sources.map((source) => (
            <li key={source.id}>
              <div>
                <strong>{source.name}</strong>
                <span className="badge">{source.id === 'local' ? '本地' : '自定义'}</span>
                {!source.configured && <span className="badge bad">未配置</span>}
                <p>{source.stabilityNote}</p>
              </div>
              <button
                type="button"
                className={source.enabled ? 'primary-button' : 'ghost-button'}
                onClick={() => onToggle(source.id, !source.enabled)}
                disabled={!source.configured && !source.enabled}
              >
                {source.enabled ? '已开启' : '已关闭'}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
