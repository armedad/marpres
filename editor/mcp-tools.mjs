import { captionAnchors } from '../engine/edit-options.mjs'
import { shapeTypes } from '../engine/shapes.mjs'
import { MarpresEditor } from './mcp-editor.mjs'

const numeric = new Set(['dx', 'dy', 'width', 'height', 'rotate', 'font', 'stroke_width', 'stage', 'layer', 'wrap_margin', 'letter_spacing', 'line_height', 'space_before', 'space_after', 'caption_inset', 'background_opacity'])
const flags = new Set(['bold', 'italic', 'underline', 'strike', 'wrap'])

const patchDescription = `Patch keys are the same options a person sets by dragging, rotating, or using the inspector. dx and dy are the top-left of the unrotated frame, in slide pixels. The slide is 1280 by 720 and y grows downward. rotate is clockwise degrees from -360 to 360 about the center of that frame. Set position to "absolute" for free placement, or "flow" to return text or a figure to layout. A null value removes that option. width and height are pixels; figures have no height, so resize them with width. crop is four percentages, [left, top, width, height], and fits inside the image. mask is an optional closed shape name (e.g. "star", "ellipse", "heart", "rounded-rect") that clips a figure to its crop window without drawing a stroke; set null to remove. layer is an integer from -99 to 99; a higher layer draws above. Text keys: font (px, 1–400), font_family (comma-separated font names, e.g. "Georgia, serif"), bold, italic, underline, strike, color (#rgb or #rrggbb), highlight (hex text highlight, or "none"), align (left, center, right, justify), letter_spacing (character spacing, -20 to 100 px), caps (none, upper, lower, title, small-caps; changes display only), line_height (0.5–5, a multiple of the font size), space_before and space_after (0–400 px around each paragraph), valign (top, center, bottom; visible when the box has a height), padding (inner margins: one number, or [top, right, bottom, left], each 0–200 px), wrap (boolean: wrap text tightly around visible pixels of overlapping images and shapes on both sides regardless of layer depth), wrap_margin (0–200 px gap around obstacles, default 16), background (hex fill behind the text box, or null for none), background_opacity (0–100, default 100; 0 is fully transparent). Shape keys: shape, stroke, stroke_width, fill (hex or "none"). Caption keys link a text object to an image on the same slide, so it moves, rotates, and layers with that image: caption_for (the figure id; null unlinks, and then set position "absolute" with dx and dy), anchor (${captionAnchors.join(', ')}; default below-center; two captions of one image cannot share an anchor), caption_width (match the image width, hug the text, or fixed to width), caption_inset (0–200 px gap from the image edge, default 8), caption_rotate (true turns the caption with a rotated image, false keeps it upright; by default embedded anchors turn and outside anchors stay upright). Text colour, background, and padding are ordinary text keys on the caption. A linked caption ignores dx, dy, rotate, and layer. Its stage can be later than the image's but not earlier.`

export const toolDefinitions = [
  {
    name: 'get_deck',
    description: 'Read the deck open in the Marpres editor: slides, notes, panels, editable objects, comments, and the theme. Omits rendered HTML. The editor must already be running. Slide coordinates are 1280 by 720, y grows downward, and rotate is clockwise about the center of the unrotated frame. comments are pins a person dropped in comment mode. x and y are slide pixels. objectId is the editable object under the pin, or null when the pin is on the slide background. resolved is true after the comment has been addressed. A figure with linked captions lists them as captions: [{ id, anchor }]; each caption object carries caption_for and its caption options.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        includeSource: { type: 'boolean', description: 'Include the Markdown source. Leave this false unless the Markdown itself is needed.' }
      }
    }
  },
  {
    name: 'edit_objects',
    description: `Change one or more objects. This is how a person moves, resizes, rotates, crops, restyles, and reorders. ${patchDescription}`,
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['edits'],
      properties: {
        edits: {
          type: 'array',
          minItems: 1,
          maxItems: 100,
          items: {
            type: 'object',
            additionalProperties: false,
            required: ['id', 'patch'],
            properties: {
              id: { type: 'string' },
              patch: { type: 'object' }
            }
          }
        }
      }
    }
  },
  {
    name: 'set_text',
    description: 'Replace the Markdown inside a leaf text object (box, caption, or reference). This is the same change as editing the text in the inspector. The id stays the same.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['id', 'content'],
      properties: {
        id: { type: 'string' },
        content: { type: 'string', description: 'Markdown for that block, at most 16000 characters. Do not include the surrounding ::: fences.' }
      }
    }
  },
  {
    name: 'insert_text',
    description: 'Insert a text box. Omit panel for free placement at the center of the slide. Pass panel as the 1-based index of a top-level panel on that slide to insert into its flow. get_deck lists those panels. Pass caption_for with a figure id on that slide to insert the box as that image\'s caption instead; panel is then ignored. anchor picks where it sits and must not already be used by another caption of that image.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['slide', 'content'],
      properties: {
        slide: { type: 'integer', minimum: 1 },
        content: { type: 'string' },
        panel: { type: 'integer', minimum: 1 },
        caption_for: { type: 'string', description: 'Figure id to link the new box to as a caption.' },
        anchor: { type: 'string', enum: [...captionAnchors], description: 'Caption anchor. Defaults to below-center.' }
      }
    }
  },
  {
    name: 'insert_shape',
    description: `Insert a shape on a slide, free on the canvas. Shapes cannot go in a panel. shape is one of: ${shapeTypes.join(', ')}.`,
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['slide', 'shape'],
      properties: {
        slide: { type: 'integer', minimum: 1 },
        shape: { type: 'string', enum: [...shapeTypes] }
      }
    }
  },
  {
    name: 'insert_image',
    description: 'Insert an image from a local file, the same as choosing a file in the editor. PNG, JPEG, SVG, GIF, or WebP, at most 10 MB. Omit panel for free placement. The file is copied into the deck\'s figures/imported folder.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['slide', 'path'],
      properties: {
        slide: { type: 'integer', minimum: 1 },
        path: { type: 'string', description: 'Absolute path of the image file.' },
        panel: { type: 'integer', minimum: 1 }
      }
    }
  },
  {
    name: 'delete_object',
    description: 'Delete a shape, a figure, or a leaf text object. When the figure has captions (get_deck lists them on the figure), captions is required: delete removes them too, keep turns them into free text boxes.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['id'],
      properties: {
        id: { type: 'string' },
        captions: { type: 'string', enum: ['delete', 'keep'] }
      }
    }
  },
  {
    name: 'edit_slide',
    description: 'Add, duplicate, delete, move, or rename a slide. slide is 1-based. add inserts the new slide after that one. move-up and move-down swap with the neighbor. delete refuses to remove the last slide. duplicate gives the copy new object ids. rename and add take title.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['action', 'slide'],
      properties: {
        action: { type: 'string', enum: ['add', 'duplicate', 'delete', 'move-up', 'move-down', 'rename'] },
        slide: { type: 'integer', minimum: 1 },
        title: { type: 'string' }
      }
    }
  },
  {
    name: 'set_notes',
    description: 'Replace a slide\'s speaker notes. Pass an empty string to clear them. Notes cannot contain the HTML comment terminator.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['slide', 'notes'],
      properties: {
        slide: { type: 'integer', minimum: 1 },
        notes: { type: 'string' }
      }
    }
  },
  {
    name: 'set_theme',
    description: 'Change the deck theme or custom CSS. Pass only the theme fields that should change; the rest stay as they are. Theme fields include font_family, title_size, body_size, caption_size, reference_size, footer_size, page_number_size, title_dx, title_dy, footer_dx, footer_dy, page_number_dx, page_number_dy, title_font_family, title_weight, cover_title_size, cover_title_font_family, cover_title_weight, show_page_numbers, appearance (light or dark), and palettes.light / palettes.dark with background, text, title, muted, accent, and rule hex colours. css replaces the deck\'s custom CSS. This is one undoable change.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        theme: { type: 'object' },
        css: { type: 'string' }
      }
    }
  },
  {
    name: 'set_appearance',
    description: 'Set one slide\'s appearance to inherit, light, or dark. inherit follows the deck theme.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['slide', 'appearance'],
      properties: {
        slide: { type: 'integer', minimum: 1 },
        appearance: { type: 'string', enum: ['inherit', 'light', 'dark'] }
      }
    }
  },
  {
    name: 'resolve_comment',
    description: 'Mark a comment addressed after changing the deck to match it. An optional reply is shown on the pin the next time comment mode is on. The comment stays in the deck as resolved.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['id'],
      properties: {
        id: { type: 'string' },
        reply: { type: 'string', description: 'Short note of what changed. Omit it to resolve without a reply.' }
      }
    }
  },
  {
    name: 'reopen_comment',
    description: 'Mark a resolved comment open again.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['id'],
      properties: { id: { type: 'string' } }
    }
  },
  {
    name: 'undo',
    description: 'Undo the last saved edit, the same as the editor\'s Undo button.',
    inputSchema: { type: 'object', additionalProperties: false, properties: {} }
  },
  {
    name: 'redo',
    description: 'Redo the last undone edit.',
    inputSchema: { type: 'object', additionalProperties: false, properties: {} }
  },
  {
    name: 'open_deck',
    description: 'Open a Markdown deck in the running editor. The path must already exist. The browser asks the person to reload, or reloads by itself when they chose that and the page has no unsaved text or notes.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['path'],
      properties: { path: { type: 'string', description: 'Absolute path of the Markdown file.' } }
    }
  },
  {
    name: 'new_deck',
    description: 'Create a blank one-slide deck at a new path and open it in the editor. Refuses when that file already exists.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['path'],
      properties: { path: { type: 'string', description: 'Absolute path of the new Markdown file. The parent folder must exist.' } }
    }
  }
]

const names = new Set(toolDefinitions.map(tool => tool.name))

export function presentDeck(deck, { ids, includeSource = false, scope = 'full' } = {}) {
  const objects = (deck.objects ?? []).map(presentObject)
  for (const figure of objects.filter(object => object.kind === 'figure')) {
    const captions = objects.filter(object => object.options.caption_for === figure.id).map(caption => ({ id: caption.id, anchor: caption.options.anchor ?? 'below-center' }))
    if (captions.length) figure.captions = captions
  }
  const view = {
    sourcePath: deck.sourcePath,
    editingError: deck.editingError ?? null,
    history: deck.history,
    ...(deck.selectedId ? { selectedId: deck.selectedId } : {}),
    ...(deck.selectedSlide ? { selectedSlide: deck.selectedSlide } : {})
  }
  if (scope === 'full' || scope === 'slides') {
    view.slides = (deck.slides ?? []).map(slide => ({
      slide: slide.slide,
      title: slide.title,
      notes: slide.notes ?? '',
      appearance: slide.appearance ?? 'inherit'
    }))
    view.panels = deck.panels ?? []
  }
  if (scope === 'full' || scope === 'objects') {
    view.objects = ids ? objects.filter(object => ids.includes(object.id)) : objects
  }
  if (scope === 'full' || scope === 'theme') {
    view.theme = deck.design?.theme ?? null
    view.css = deck.design?.css ?? ''
  }
  if (scope === 'full' || scope === 'comments') view.comments = deck.comments ?? []
  if (includeSource) view.source = deck.source
  return view
}

export async function callTool(name, args = {}, editor = new MarpresEditor()) {
  if (!names.has(name)) throw new Error(`Unknown tool: ${name}`)
  const input = args && typeof args === 'object' && !Array.isArray(args) ? args : {}
  if (name === 'get_deck') return presentDeck(await editor.deck(), { includeSource: input.includeSource === true })
  if (name === 'edit_objects') {
    const edits = input.edits
    if (!Array.isArray(edits) || edits.length < 1) throw new Error('edits must contain at least one object.')
    const deck = await editor.edit(edits)
    return presentDeck(deck, { scope: 'objects', ids: edits.map(edit => edit.id) })
  }
  if (name === 'set_text') return presentDeck(await editor.setText(requiredString(input.id, 'id'), requiredString(input.content, 'content', true)), { scope: 'objects', ids: [input.id] })
  if (name === 'insert_text') {
    const captionFor = input.caption_for == null ? undefined : requiredString(input.caption_for, 'caption_for')
    const anchor = input.anchor == null ? undefined : requiredString(input.anchor, 'anchor')
    const deck = await editor.insertText(requiredSlide(input.slide), requiredString(input.content, 'content', true), captionFor ? undefined : optionalPanel(input.panel), { captionFor, anchor })
    return presentDeck(deck, { scope: 'objects', ids: deck.selectedId ? [deck.selectedId] : undefined })
  }
  if (name === 'insert_shape') {
    const deck = await editor.insertShape(requiredSlide(input.slide), requiredString(input.shape, 'shape'))
    return presentDeck(deck, { scope: 'objects', ids: deck.selectedId ? [deck.selectedId] : undefined })
  }
  if (name === 'insert_image') {
    const deck = await editor.insertImage(requiredSlide(input.slide), requiredString(input.path, 'path'), optionalPanel(input.panel))
    return presentDeck(deck, { scope: 'objects', ids: deck.selectedId ? [deck.selectedId] : undefined })
  }
  if (name === 'delete_object') {
    const id = requiredString(input.id, 'id')
    if (input.captions != null && !['delete', 'keep'].includes(input.captions)) throw new Error('captions must be "delete" or "keep".')
    return { ...presentDeck(await editor.deleteObject(id, input.captions ?? undefined), { scope: 'slides' }), deleted: id }
  }
  if (name === 'edit_slide') return presentDeck(await editor.editSlide(requiredString(input.action, 'action'), requiredSlide(input.slide), input.title), { scope: 'slides' })
  if (name === 'set_notes') return presentDeck(await editor.setNotes(requiredSlide(input.slide), requiredString(input.notes, 'notes', true)), { scope: 'slides' })
  if (name === 'set_theme') {
    if (input.theme === undefined && input.css === undefined) throw new Error('Pass a theme, css, or both.')
    return presentDeck(await editor.setTheme(input.theme, input.css), { scope: 'theme' })
  }
  if (name === 'set_appearance') return presentDeck(await editor.setAppearance(requiredSlide(input.slide), requiredString(input.appearance, 'appearance')), { scope: 'slides' })
  if (name === 'resolve_comment') return presentDeck(await editor.resolveComment(requiredString(input.id, 'id'), input.reply), { scope: 'comments' })
  if (name === 'reopen_comment') return presentDeck(await editor.reopenComment(requiredString(input.id, 'id')), { scope: 'comments' })
  if (name === 'undo') return presentDeck(await editor.undo())
  if (name === 'redo') return presentDeck(await editor.redo())
  if (name === 'open_deck') return presentDeck(await editor.openDeck(requiredString(input.path, 'path')))
  if (name === 'new_deck') return presentDeck(await editor.newDeck(requiredString(input.path, 'path')))
  throw new Error(`Unknown tool: ${name}`)
}

function presentObject(object) {
  const options = {}
  for (const [key, value] of Object.entries(object.options ?? {})) {
    if (key === 'crop') options.crop = String(value).split(',').map(Number)
    else if (key === 'padding') { const sides = String(value).split(',').map(Number); options.padding = sides.length === 1 ? sides[0] : sides }
    else if (numeric.has(key) && value !== '' && Number.isFinite(Number(value))) options[key] = Number(value)
    else if (flags.has(key)) options[key] = value === true || value === 'true'
    else options[key] = value
  }
  return {
    id: object.id,
    kind: object.kind,
    slide: object.slide,
    content: object.content,
    contentEditable: object.contentEditable,
    options
  }
}

function requiredString(value, name, allowEmpty = false) {
  if (typeof value !== 'string' || (!allowEmpty && !value.trim())) throw new Error(`${name} must be a string.`)
  return value
}

function requiredSlide(value) {
  if (!Number.isInteger(value) || value < 1) throw new Error('slide must be an integer of 1 or more.')
  return value
}

function optionalPanel(value) {
  if (value == null) return undefined
  if (!Number.isInteger(value) || value < 1) throw new Error('panel must be an integer of 1 or more.')
  return value
}
