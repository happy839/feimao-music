/** 网易云扫码登录。cookie 只留在本机。 */

import { useEffect, useState } from 'react';
import { logoutNetease, neteaseSession, pollNeteaseQr, startNeteaseQr } from '../api';

interface Status {
  code: number;
  message: string;
  loggedIn: boolean;
}

export function NeteaseLogin({ onClose }: { onClose: () => void }) {
  const [qrimg, setQrimg] = useState('');
  const [key, setKey] = useState('');
  const [status, setStatus] = useState<Status | null>(null);
  const [loggedIn, setLoggedIn] = useState(false);
  const [message, setMessage] = useState('登录后，播放会使用你自己的网易云账号权限。不会使用解锁或灰色音源。');

  useEffect(() => {
    void neteaseSession().then((body) => setLoggedIn(Boolean(body.loggedIn))).catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!key || loggedIn) return undefined;
    const timer = window.setInterval(() => {
      void pollNeteaseQr(key)
        .then((body: Status) => {
          setStatus(body);
          setMessage(body.message);
          if (body.loggedIn) setLoggedIn(true);
        })
        .catch(() => setMessage('暂时连不上登录接口'));
    }, 2000);
    return () => window.clearInterval(timer);
  }, [key, loggedIn]);

  async function start() {
    setMessage('正在生成二维码…');
    setStatus(null);
    const body = await startNeteaseQr().catch((error: unknown) => {
      setMessage(error instanceof Error ? error.message : '二维码生成失败');
      return null;
    });
    if (!body?.qrimg || !body.key) return;
    setKey(body.key);
    setQrimg(body.qrimg);
    setMessage(body.message || '请用网易云音乐 App 扫码');
  }

  async function logout() {
    await logoutNetease();
    setLoggedIn(false);
    setQrimg('');
    setKey('');
    setStatus(null);
    setMessage('已退出网易云账号，本机保存的登录信息已删除。');
  }

  return (
    <section className="custom-page">
      <div className="detail-head">
        <h2>网易云登录</h2>
        <button type="button" className="ghost-button" onClick={onClose}>返回</button>
      </div>
      <p className="empty">用你自己的网易云账号扫码。登录信息加密后只保存在这台设备上，用来向网易云请求这个账号可以播放的地址。</p>
      {loggedIn && <p className="test-result ok">当前已登录。</p>}
      {qrimg && !loggedIn && <img className="qr-image" src={qrimg} alt="网易云登录二维码" width={280} height={280} />}
      <p>{message}</p>
      {status && !loggedIn && <p className="empty">状态码 {status.code}</p>}
      <div className="track-actions">
        <button type="button" className="primary-button" onClick={() => void start()}>生成登录二维码</button>
        <button type="button" className="danger-button" onClick={() => void logout()} disabled={!loggedIn}>退出登录</button>
      </div>
    </section>
  );
}
