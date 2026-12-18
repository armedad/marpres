// Enter print layout before capturing. Reveals hide other slides on screen;
// Marp's ResizeObserver must resize their code blocks once they become visible.
export async function preparePrintPage(page) {
  await page.emulateMedia({ media: 'print' })
  await page.waitForFunction(() => window.__marpStagesReady === true)
  await page.waitForFunction(() => window.__marpWrapReady === true)
  await page.evaluate(() => document.fonts.ready)
  await page.evaluate(async () => { if (window.__marpWrap) await window.__marpWrap.layoutAll(document) })
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
}
