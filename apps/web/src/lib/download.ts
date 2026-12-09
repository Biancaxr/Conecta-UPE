/** Baixa um arquivo gerado no navegador (com BOM, para o Excel reconhecer UTF-8, como no app atual). */
export function downloadText(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob(['﻿', content], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
