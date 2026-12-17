/** 触发浏览器下载一段文本（JSON 存档 / 诊断数据） */
export function downloadText(filename: string, text: string, mime = 'application/json'): void {
  try {
    const blob = new Blob([text], { type: `${mime};charset=utf-8` });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch {
    /* 下载失败不影响游戏 */
  }
}
