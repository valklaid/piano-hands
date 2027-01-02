// Print a compiled song. The score stays in OSMD's SVG units until we place it on paper.
{
const DPI = 300 / 72, MARGIN = 36, STEP = ['C', '', 'D', '', 'E', 'F', '', 'G', '', 'A', '', 'B'];
const pause = () => new Promise(resolve => setTimeout(resolve, 0));
const tick = beat => Math.round(beat * 960);
const fingerSize = 18, row = 17;

// Line up the numbers with the keys. For a chord, the highest note always goes on top.
function number(line, groups, hand) {
  const up = hand === 0, edge = up ? line.top : line.bottom;
  let rows = 0, last = -Infinity, nextRow = 0;
  for (const chord of groups.values()) {
    chord.sort((a, b) => up ? a.pitch - b.pitch : b.pitch - a.pitch);
    const x = chord.reduce((sum, h) => sum + h.x, 0) / chord.length;
    // Even a single very full bar must leave a gap between neighbouring digits.
    if (x - last >= 14) nextRow = 0;
    for (const h of chord) {
      line.numbers.push({ x, y: edge + (up ? -1 : 1) * (14 + nextRow * row), digit: h.finger });
      nextRow++;
    }
    last = x; rows = Math.max(rows, nextRow);
  }
  if (rows) {
    if (up) line.top -= rows * row + 5;
    else line.bottom += rows * row + 5;
  }
}

function systems(osmd, part, fingers, letters) {
  const starts = new Map(part.notes.map(n => [[n.hand, tick(n.t), n.midi].join(), n.finger]));
  const lines = [], pages = osmd.GraphicSheet.MusicPages;
  let bar = 0;
  for (const page of pages) {
    for (const sys of page.MusicSystems) {
      const measures = sys.GraphicalMeasures;
      const staff = measures[0][0].getSVGGElement().closest('.osmd-staffline');
      const elements = [staff, staff.nextElementSibling];
      // The brace and other marks are siblings, outside the two staff groups.
      for (let e = elements[1].nextElementSibling; e && !e.classList.contains('osmd-staffline'); e = e.nextElementSibling) elements.push(e);
      const bounds = elements.map(e => e.getBBox());
      const line = {
        elements, first: bar + 1, heads: [], numbers: [],
        top: Math.min(...bounds.map(b => b.y)), bottom: Math.max(...bounds.map(b => b.y + b.height)),
        left: Math.min(...bounds.map(b => b.x)), right: Math.max(...bounds.map(b => b.x + b.width)),
        staffY: sys.StaffLines[0].PositionAndShape.AbsolutePosition.y * 10
      };
      const groups = [new Map(), new Map()];
      for (const pair of measures) {
        pair.forEach((m, hand) => {
          for (const entry of m.staffEntries) {
            const time = tick(part.bars[bar] + entry.relInMeasureTimestamp.RealValue * 4);
            const chord = [];
            for (const voice of entry.graphicalVoiceEntries) for (const note of voice.notes) {
              const src = note.sourceNote;
              if (src.isRest()) continue;
              const head = note.getNoteheadSVGs()[note.vfnoteIndex ?? 0];
              const b = head.getBBox(), x = b.x + b.width / 2, pitch = src.halfTone + 12;
              chord.push({ head, x, y: b.y + b.height / 2, w: b.width, h: b.height,
                name: letters && Names.note(STEP[src.Pitch.FundamentalNote]), open: /^[hw]/.test(voice.vfStaveNote.duration) });
              const finger = starts.get([Lesson.HANDS[hand], time, pitch].join());
              if (!fingers || !finger || (src.NoteTie && src.NoteTie.StartNote !== src)) continue;
              const group = groups[hand];
              if (!group.has(time)) group.set(time, []);
              group.get(time).push({ x, pitch, finger });
            }
            // As on the practice sheet, leave a sliver of paper between close chord notes.
            for (const h of chord) {
              const gap = Math.min(...chord.filter(o => o !== h && Math.abs(o.x - h.x) < h.w / 2).map(o => Math.abs(o.y - h.y)));
              if (gap > 1 && gap < h.h + 1) {
                const scale = Math.max(8, gap - 1) / h.h;
                h.head.setAttribute('transform', `translate(0 ${h.y * (1 - scale)}) scale(1 ${scale})`);
                h.h *= scale;
              }
              if (letters) line.heads.push(h);
            }
          }
        });
        bar++;
      }
      groups.forEach((g, hand) => number(line, g, hand));
      lines.push(line);
    }
  }
  if (!bar || bar !== part.bars.length) throw new Error('Some bars could not fit on the sheet.');
  return lines;
}

// Repack complete systems using their actual ink bounds, including stems, ties and our numbers.
function paginate(lines, width, height, scale) {
  const pages = [];
  let page;
  for (const line of lines) {
    line.scale = Math.min(scale, (width - 2 * MARGIN) / (line.right - line.left));
    line.height = (line.bottom - line.top) * line.scale;
    if (!page || page.used + line.height + 19 > page.room) {
      const top = pages.length ? MARGIN : 105;
      page = { lines: [], top, used: 0, room: height - top - 58 };
      pages.push(page);
    }
    if (line.height > page.room) throw new Error('This line is too tall for the paper.');
    if (page.lines.length) page.used += 19;
    page.lines.push(line); page.used += line.height;
  }
  for (const page of pages) {
    const extra = Math.min(58, (page.room - page.used) / page.lines.length);
    let y = page.top + extra / 2;
    for (const line of page.lines) {
      line.x = MARGIN - line.left * line.scale;
      line.y = y - line.top * line.scale;
      y += line.height + 19 + extra;
    }
  }
  return pages;
}

// Keep the original SVG paths intact, including VexFlow's arcs and quadratic curves.
async function draw(ctx, page, song, index, count, width, height) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.setAttribute('width', ctx.canvas.width); svg.setAttribute('height', ctx.canvas.height);
  for (const line of page.lines) {
    const group = document.createElementNS(svg.namespaceURI, 'g');
    group.setAttribute('transform', `translate(${line.x} ${line.y}) scale(${line.scale})`);
    group.append(...line.elements); svg.append(group);
  }
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' }));
  try {
    const img = new Image();
    await new Promise((resolve, reject) => {
      img.onload = resolve; img.onerror = () => reject(new Error('The sheet could not be drawn.'));
      img.src = url;
    });
    ctx.fillStyle = 'white'; ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
  } finally { URL.revokeObjectURL(url); }
  ctx.fillStyle = 'black';
  ctx.textAlign = 'center';
  const room = width - MARGIN * 2;
  if (!index) {
    ctx.font = 'bold 24px Georgia, serif';
    ctx.fillText(song.title, width / 2, 56, room);
    ctx.font = '12px Georgia, serif';
    ctx.fillText(song.by || '', width / 2, 77, room);
  }
  ctx.fillRect(MARGIN, height - 43, room, 0.5);
  ctx.font = '9px Arial, sans-serif';
  ctx.textAlign = 'left'; ctx.fillText(song.title, MARGIN, height - 28, room - 65);
  ctx.textAlign = 'right'; ctx.fillText(`${index + 1} / ${count}`, width - MARGIN, height - 28);
  for (const line of page.lines) {
    ctx.save();
    ctx.translate(line.x, line.y); ctx.scale(line.scale, line.scale);
    ctx.font = 'italic 15px Georgia, serif';
    ctx.fillText(line.first, line.left + 9, line.staffY - 9);
    ctx.textAlign = 'center';
    ctx.font = `bold ${fingerSize}px Arial, sans-serif`;
    for (const f of line.numbers) ctx.fillText(f.digit, f.x, f.y + fingerSize * 0.35);
    for (const h of line.heads) {
      ctx.fillStyle = 'white';
      if (h.open) {
        ctx.beginPath(); ctx.ellipse(h.x, h.y, h.w / 2 - 1, h.h / 2 - 1, 0, 0, 2 * Math.PI);
        ctx.fill(); ctx.lineWidth = 1; ctx.stroke(); ctx.fillStyle = 'black';
      }
      const size = h.h * (h.name.length === 1 ? 0.82 : 0.68);
      ctx.font = `bold ${size}px Arial, sans-serif`;
      ctx.fillText(h.name, h.x, h.y + size * 0.35, h.w - 2);
    }
    ctx.restore();
  }
}

async function compress(ctx) {
  const { width, height } = ctx.canvas;
  const pixels = ctx.getImageData(0, 0, width, height).data;
  // Retain antialiasing. Pack rows separately because PDF pads the last byte of each row.
  for (const bits of [8, 4, 2, 1]) {
    const bytes = new Uint8Array(Math.ceil(width * bits / 8) * height);
    let i = 0;
    for (let y = 0; y < height; y++) {
      const offset = y * Math.ceil(width * bits / 8);
      if (bits === 8) {
        for (let x = 0; x < width; x++, i += 4) bytes[offset + x] = pixels[i];
      } else {
        for (let x = 0; x < width; x++, i += 4) {
          bytes[offset + (x * bits >> 3)] |= (pixels[i] >> (8 - bits)) << (8 - bits - x * bits % 8);
        }
      }
    }
    const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate'));
    const data = new Uint8Array(await new Response(stream).arrayBuffer());
    if (data.length < 398000) return { data, bits, width, height };
  }
  throw new Error('This page has too many notes. Try the larger notes.');
}

// One grey image per page. All the strings here are ASCII, so lengths are byte offsets.
function documentPdf(images, width, height) {
  const chunks = [], offsets = [0];
  let length = 0;
  const add = chunk => { chunks.push(chunk); length += chunk.length; };
  const object = (...body) => {
    offsets.push(length); add(`${offsets.length - 1} 0 obj\n`);
    body.forEach(add); add('\nendobj\n');
  };
  add('%PDF-1.4\n%'); add(new Uint8Array([226, 227, 207, 211, 10]));
  object('<< /Type /Catalog /Pages 2 0 R >>');
  object(`<< /Type /Pages /Count ${images.length} /Kids [${images.map((_, i) => 3 + 3 * i + ' 0 R').join(' ')}] /MediaBox [0 0 ${width} ${height}] >>`);
  images.forEach(({ data, bits, width: w, height: h }, i) => {
    const id = 3 + i * 3, draw = `q ${width} 0 0 ${height} 0 0 cm /Sheet Do Q\n`;
    object(`<< /Type /Page /Parent 2 0 R /Resources << /XObject << /Sheet ${id + 2} 0 R >> >> /Contents ${id + 1} 0 R >>`);
    object(`<< /Length ${draw.length} >>\nstream\n`, draw, 'endstream');
    object(`<< /Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceGray /BitsPerComponent ${bits} /Filter /FlateDecode /Length ${data.length} >>\nstream\n`, data, '\nendstream');
  });
  const start = length;
  add(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
  for (const offset of offsets.slice(1)) add(`${String(offset).padStart(10, '0')} 00000 n \n`);
  add(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`);
  return new Blob(chunks, { type: 'application/pdf' });
}

async function pdf(song, { paper = 'a4', fingers = true, letters = false, big = false, progress = () => {} } = {}) {
  const letter = paper === 'letter', [width, height] = letter ? [612, 792] : [595.28, 841.89];
  const scale = 0.54 * (big ? 1.4 : 1);
  progress(0); await Sheet.load(); await pause();
  const box = document.createElement('div'), canvas = document.createElement('canvas');
  box.setAttribute('aria-hidden', 'true'); box.dir = 'ltr';
  box.style.cssText = `position:fixed;inset:0 auto auto 0;visibility:hidden;pointer-events:none;height:1px;overflow:hidden;width:${Math.floor((width - 2 * MARGIN) / scale) + 44}px`;
  document.body.append(box);
  let osmd;
  try {
    osmd = new opensheetmusicdisplay.OpenSheetMusicDisplay(box, {
      backend: 'svg', pageFormat: letter ? 'Letter_P' : 'A4_P', autoResize: false, disableCursor: true,
      drawTitle: false, drawSubtitle: false, drawComposer: false, drawLyricist: false, drawPartNames: false,
      drawMeasureNumbers: false, drawMetronomeMarks: false, drawFingerings: false, autoBeam: true
    });
    Object.assign(osmd.EngravingRules, { PageLeftMargin: 3, PageRightMargin: 3,
      VoiceSpacingAddendVexflow: 4, RenderXMeasuresPerLineAkaSystem: 4, LastSystemMaxScalingFactor: 2 });
    await osmd.load(Sheet.xml(song)); progress(0.1); await pause();
    osmd.render();
    const pages = paginate(systems(osmd, song.whole, fingers, letters), width, height, scale);
    progress(0.25);
    canvas.width = Math.round(width * DPI); canvas.height = Math.round(height * DPI);
    const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: true });
    ctx.direction = 'ltr';
    ctx.scale(canvas.width / width, canvas.height / height);
    const images = [];
    for (const [i, page] of pages.entries()) {
      await pause();
      await draw(ctx, page, song, i, pages.length, width, height);
      images.push(await compress(ctx));
      progress(0.25 + 0.74 * (i + 1) / pages.length);
    }
    const blob = documentPdf(images, width, height);
    progress(1); return blob;
  } finally {
    canvas.width = canvas.height = 0;
    box.remove(); osmd?.destroy();
  }
}
globalThis.PrintSheet = { pdf };
}
