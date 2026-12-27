/**
 * pdfShare.js — Chave 10
 *
 * Utilitários para gerar PDFs em blob e compartilhar via navigator.share.
 * Reutiliza a lógica existente de jsPDF.html() para gerar o PDF
 * e oferece compartilhamento nativo em dispositivos que suportam.
 */

import { ensureJsPDF } from './comprovanteOS';

// Proteção contra cliques repetidos em compartilharPDF
let compartilhandoAgora = false;

/**
 * Converte HTML para Blob de PDF usando html2canvas + jsPDF.
 * Evita jsPDF.html() que cria overlay bloqueante e permanente se falhar.
 * Fatia em páginas A4 com escala adaptativa.
 *
 * @param {string} html - HTML completo para converter em PDF
 * @param {object} options - { widthPx: 760 } largura do container em px
 * @returns {Promise<Blob>} Blob do PDF gerado
 */
export async function htmlParaPDFBlob(html, { widthPx = 760 } = {}) {
  const jsPDF = await ensureJsPDF();
  
  const container = document.createElement('div');
  container.style.cssText = `position:fixed;left:-9999px;top:0;width:${widthPx}px;background:#fff;font-family:Arial,sans-serif`;
  container.innerHTML = html.replace(/^<!DOCTYPE[^>]*>[\s\S]*?<body[^>]*>/, '').replace(/<\/body>[\s\S]*$/, '');
  document.body.appendChild(container);

  let timeoutId = null;
  const tempCanvases = [];

  return new Promise((resolve, reject) => {
    timeoutId = setTimeout(() => {
      reject(new Error('Tempo esgotado ao gerar PDF'));
    }, 30000);

    (async () => {
      try {
        // Calcula escala ANTES de renderizar (sem re-renderizar)
        const alturaPx = container.scrollHeight || container.offsetHeight || 1;
        let scale = 2;
        while (scale > 1 && (widthPx * scale) * (alturaPx * scale) > 12_000_000) scale -= 0.25;
        scale = Math.max(1, scale);

        // Renderiza uma única vez com a escala calculada
        const canvas = await window.html2canvas(container, {
          scale,
          backgroundColor: '#fff',
          useCORS: true,
          logging: false,
          windowWidth: widthPx,
        });

        // Dimensões em mm (A4 portrait)
        const marginMm = 10;
        const pageWidthMm = 210;
        const pageHeightMm = 297;
        const usableWidthMm = pageWidthMm - 2 * marginMm; // 190 mm
        const usableHeightMm = pageHeightMm - 2 * marginMm; // 277 mm

        // Altura da fatia em pixels (proporção ao canvas)
        const sliceHeightPx = Math.floor((usableHeightMm / usableWidthMm) * canvas.width);

        const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
        let yOffset = 0;
        let pageNum = 0;

        while (yOffset < canvas.height) {
          if (pageNum > 0) doc.addPage();

          // Altura efetiva da fatia (cabe na página ou é o restante)
          const sliceHeight = Math.min(sliceHeightPx, canvas.height - yOffset);

          // Desenha fatia do canvas
          const sliceCanvas = document.createElement('canvas');
          tempCanvases.push(sliceCanvas);
          sliceCanvas.width = canvas.width;
          sliceCanvas.height = sliceHeight;
          const ctx = sliceCanvas.getContext('2d');
          ctx.drawImage(canvas, 0, yOffset, canvas.width, sliceHeight, 0, 0, canvas.width, sliceHeight);

          const sliceDataURL = sliceCanvas.toDataURL('image/jpeg', 0.92);
          const sliceHeightMm = (sliceHeight / canvas.width) * usableWidthMm;

          doc.addImage(sliceDataURL, 'JPEG', marginMm, marginMm, usableWidthMm, sliceHeightMm);

          yOffset += sliceHeight;
          pageNum++;
        }

        clearTimeout(timeoutId);
        resolve(doc.output('blob'));
      } catch (err) {
        clearTimeout(timeoutId);
        reject(err);
      }
    })();
  }).finally(() => {
    // Libera canvases temporários
    tempCanvases.forEach(c => {
      c.width = 0;
      c.height = 0;
    });
    // Remove container
    if (document.body.contains(container)) {
      try { document.body.removeChild(container); } catch { /* ok */ }
    }
  });
}

/**
 * Verifica se o navegador suporta navigator.share com arquivos.
 *
 * @returns {boolean} true se canShare com files é suportado
 */
export function podeCompartilharArquivos() {
  if (!navigator.canShare) return false;
  try {
    const testFile = new File(['x'], 'x.pdf', { type: 'application/pdf' });
    return navigator.canShare({ files: [testFile] });
  } catch {
    return false;
  }
}

/**
 * Compartilha PDF via navigator.share (mobile + PWA).
 * Nunca lança exceção — sempre retorna um objeto de resultado.
 * navigator.share é a PRIMEIRA operação assíncrona.
 * Protegido contra cliques repetidos.
 *
 * @param {object} options - { blob, filename, titulo, texto }
 * @returns {Promise<{ok:boolean, cancelado?:boolean, fallback?:boolean}>}
 */
export async function compartilharPDF({ blob, filename, titulo, texto }) {
  // Protege contra cliques repetidos
  if (compartilhandoAgora) {
    return { cancelado: true };
  }

  const file = new File([blob], filename, { type: 'application/pdf' });

  if (!navigator.share || !navigator.canShare || !navigator.canShare({ files: [file] })) {
    return { fallback: true };
  }

  try {
    compartilhandoAgora = true;
    await navigator.share({ files: [file], title: titulo, text: texto });
    return { ok: true };
  } catch (err) {
    if (err && (err.name === 'AbortError' || err.name === 'InvalidStateError')) {
      return { cancelado: true };
    }
    console.error('[PDF Share]', err);
    return { fallback: true };
  } finally {
    compartilhandoAgora = false;
  }
}
