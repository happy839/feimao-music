/** 搜索去重和演示曲库共用的文本整理。 */

export function normalizeText(input: string): string {
  return input
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s\u3000]+/g, '')
    .replace(/[【】[\]（）()「」『』〈〉《》·・,，.。!！?？、/／\\|_+＋\-~～'’"“”]/g, '');
}

export function toMessage(error: unknown): string {
  if (error instanceof Error) {
    if (error.name === 'AbortError') return '请求超时，已跳过该音源';
    if (/fetch failed|ENOTFOUND|ECONNREFUSED|ETIMEDOUT|EAI_AGAIN|network/i.test(error.message)) {
      return '网络不可用或接口无法连接';
    }
    const message = error.message.trim();
    if (message) return message.slice(0, 200);
  }
  return '音源请求失败';
}

export function escapeXml(input: string): string {
  return input.replace(/[&<>'"]/g, (char) => {
    switch (char) {
      case '&':
        return '&amp;';
      case '<':
        return '&lt;';
      case '>':
        return '&gt;';
      case "'":
        return '&apos;';
      default:
        return '&quot;';
    }
  });
}
