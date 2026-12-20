import assert from 'node:assert/strict'
import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-chromium'
import { createDraftServer } from '../editor/server.mjs'
import { renderFile, documentHTML } from '../scripts/render.mjs'

const words = 'Wrapped text keeps every word in reading order while it flows around the picture on both sides of the obstacle. '.repeat(9).trim()
const dir = await mkdtemp(join(tmpdir(), 'marpres-wrap-')), file = join(dir, 'deck.md')
const source = `---
marp: true
theme: marpres
---
# Wrap and masks

::: figure id=pic position=absolute dx=480 dy=230 width=320
![Square](square.svg)
:::

::: box id=story position=absolute dx=160 dy=180 width=960 height=440 font=18 wrap=true wrap_margin=4
${words}
:::

::: box id=plain position=absolute dx=40 dy=40 width=200
Plain
:::
`
await writeFile(file, source)
await writeFile(join(dir, 'square.svg'), '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="320"><rect width="320" height="320" fill="#1565c0"/></svg>')

const segments = (page, scope = '#deck .current-slide') => page.evaluate(scope => {
  const root = document.querySelector(scope), pic = root.querySelector('[data-edit-id="pic"]')
  const frame = (pic.matches('.figure-frame') ? pic : pic.querySelector('.figure-frame') ?? pic).getBoundingClientRect()
  const segs = [...root.querySelectorAll('[data-edit-id="story"] .marpres-wrap-seg')].map(seg => {
    const r = seg.getBoundingClientRect()
    return { text: seg.textContent, left: r.left, right: r.right, top: r.top, bottom: r.bottom }
  })
  return { frame: { left: frame.left, right: frame.right, top: frame.top, bottom: frame.bottom }, segs }
}, scope)
const overlaps = (a, b, inset = 0) => a.left < b.right - inset && a.right > b.left + inset && a.top < b.bottom - inset && a.bottom > b.top + inset
const normalized = text => text.replace(/\s+/g, ' ').trim()

let app, browser
try {
  app = await createDraftServer({ file, port: 0, ui: 'gui' })
  browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' })
  const page = await browser.newPage({ viewport: { width: 1500, height: 980 } })
  const errors = []; page.on('pageerror', error => errors.push(error.message))
  await page.goto(app.url)
  await page.waitForSelector('#deck .current-slide [data-edit-id="story"][data-wrap-applied="true"] .marpres-wrap-seg')
  const object = id => page.locator('#deck .current-slide [data-edit-id="' + id + '"]')
  const saved = async action => {
    const response = page.waitForResponse(r => r.request().method() === 'POST' && r.url().includes('/api/'))
    await action(); const result = await response
    assert.equal(result.status(), 200, await result.text())
    await page.waitForFunction(() => !document.body.classList.contains('saving'))
  }
  const select = async id => {
    await page.click('#layers-tab')
    await page.locator('#layer-list [data-layer-id="' + id + '"]').click()
    await page.click('#format-tab')
  }

  let layout = await segments(page)
  assert.equal(normalized(layout.segs.map(seg => seg.text).join(' ')), normalized(words), 'Wrapped segments keep every word in order')
  assert.deepEqual(layout.segs.filter(seg => overlaps(seg, layout.frame, 1)), [], 'No wrapped text overlaps the opaque image')
  const beside = layout.segs.filter(seg => seg.bottom > layout.frame.top && seg.top < layout.frame.bottom)
  assert.ok(beside.some(seg => seg.right <= layout.frame.left) && beside.some(seg => seg.left >= layout.frame.right), 'Text flows on both sides of a centred obstacle')

  await select('story')
  assert.equal(await page.locator('#wrap-around').isChecked(), true)
  assert.equal(await page.locator('#wrap-margin').inputValue(), '4')
  for (const id of ['#bring-front', '#bring-forward', '#send-backward', '#send-back']) assert.equal(await page.locator(id).isDisabled(), true, `${id} is disabled while Wrap around is on`)
  await saved(() => page.locator('#wrap-around').uncheck())
  assert.doesNotMatch(await readFile(file, 'utf8'), /wrap=true/, 'Unchecking removes wrap from the source')
  assert.equal(await object('story').locator('.marpres-wrap-seg').count(), 0, 'Unwrapped text is restored to normal flow')
  assert.equal(await page.locator('#bring-front').isDisabled(), false, 'Layer buttons return when wrap is off')
  await saved(() => page.click('#undo'))
  assert.equal(await readFile(file, 'utf8'), source, 'Wrap toggle is one undo step')
  await page.waitForSelector('#deck .current-slide [data-edit-id="story"] .marpres-wrap-seg')

  await select('pic')
  assert.equal(await page.locator('#mask-current-label').textContent(), 'None')
  await page.click('#mask-menu-toggle')
  await saved(() => page.click('#mask-groups [data-mask-shape="star"]'))
  assert.match(await readFile(file, 'utf8'), /id=pic[^\n]*mask=star/, 'Choosing a mask writes it to the figure')
  assert.equal(await page.locator('#mask-current-label').textContent(), 'Star')
  const frame = page.locator('#deck .current-slide .figure-frame[data-edit-id="pic"]')
  assert.equal(await frame.getAttribute('data-mask'), 'star')
  assert.match(await frame.evaluate(el => getComputedStyle(el).maskImage || getComputedStyle(el).webkitMaskImage), /url\("data:image\/svg\+xml/, 'The mask clips the frame without drawing the shape')
  await page.waitForFunction(() => {
    const root = document.querySelector('#deck .current-slide'), f = root.querySelector('[data-edit-id="pic"]').getBoundingClientRect()
    return [...root.querySelectorAll('[data-edit-id="story"] .marpres-wrap-seg')].some(seg => {
      const r = seg.getBoundingClientRect()
      return r.left < f.right && r.right > f.left && r.top < f.bottom && r.bottom > f.top
    })
  }, null, { timeout: 5000 })
  layout = await segments(page)
  const core = { left: layout.frame.left + (layout.frame.right - layout.frame.left) * .35, right: layout.frame.right - (layout.frame.right - layout.frame.left) * .35, top: layout.frame.top + (layout.frame.bottom - layout.frame.top) * .35, bottom: layout.frame.bottom - (layout.frame.bottom - layout.frame.top) * .35 }
  assert.deepEqual(layout.segs.filter(seg => overlaps(seg, core)), [], 'Text stays out of the star body')
  assert.equal(normalized(layout.segs.map(seg => seg.text).join(' ')), normalized(words), 'Masked wrap keeps every word')

  const masked = await readFile(file, 'utf8')
  await saved(() => page.click('#clear-mask'))
  assert.doesNotMatch(await readFile(file, 'utf8'), /mask=/, 'Remove clears the mask')
  assert.equal(await page.locator('#deck .current-slide [data-mask]').count(), 0)
  await saved(() => page.click('#undo'))
  assert.equal(await readFile(file, 'utf8'), masked, 'Removing a mask is one undo step')

  const html = join(dir, 'export.html')
  await writeFile(html, documentHTML(await renderFile(file)))
  const exported = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  await exported.goto(pathToFileURL(html).href)
  await exported.waitForFunction(() => window.__marpWrapReady === true)
  const exportedLayout = await segments(exported, 'section')
  assert.ok(exportedLayout.segs.length > 0, 'Exported HTML runs the wrap layout')
  assert.equal(normalized(exportedLayout.segs.map(seg => seg.text).join(' ')), normalized(words))
  const exportedFrame = exportedLayout.frame, w = exportedFrame.right - exportedFrame.left, h = exportedFrame.bottom - exportedFrame.top
  assert.deepEqual(exportedLayout.segs.filter(seg => overlaps(seg, { left: exportedFrame.left + w * .35, right: exportedFrame.right - w * .35, top: exportedFrame.top + h * .35, bottom: exportedFrame.bottom - h * .35 })), [], 'Exported wrap follows the mask')
  await exported.close()

  if (process.env.WRAP_SCREENSHOT) await page.screenshot({ path: process.env.WRAP_SCREENSHOT })
  assert.deepEqual(errors, [])
  console.log('Wrap and mask browser checks passed: word order, both-side flow, layer lock, toggle undo, star mask clip, wrap following the mask, mask removal undo, exported HTML.')
} finally { await browser?.close(); await app?.close(); await rm(dir, { recursive: true, force: true }) }
