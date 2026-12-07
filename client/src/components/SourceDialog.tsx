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
        <p className="empty">音源是外挂的。某个接口坏了，可以先关掉，搜索仍会使用其他音源。</p>
        <ul className="source-list">
          {sources.map((source) => (
            <li key={source.id}>
              <div>
                <strong>{source.name}</strong>
                <span className={source.stability === 'demo' ? 'badge demo' : 'badge'}>
                  {source.stability === 'demo' ? '演示' : '非官方 · 不稳定'}
                </span>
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
