// Escribe archivos de Excel (.xlsx) sin librerías: estilos, fórmulas, gráficas propias de Excel e imagen.
// Los textos siempre se guardan como texto, nunca como fórmula, aunque empiecen con "=".
const enc = new TextEncoder();
const esc = s => String(s).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const col = n => { let s = ''; for (n++; n; n = (n - 1) / 26 | 0) s = String.fromCharCode(65 + (n - 1) % 26) + s; return s; };
export const cell = (r, c, fixed) => fixed ? `$${col(c)}$${r + 1}` : col(c) + (r + 1);
export const range = (r1, c1, r2, c2) => `${cell(r1, c1)}:${cell(r2, c2)}`;
export const serial = day => Date.parse(day + 'T00:00:00Z') / 864e5 + 25569;
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', NS = 'http://schemas.openxmlformats.org/', MAIN = `xmlns="${NS}spreadsheetml/2006/main" xmlns:r="${NS}officeDocument/2006/relationships"`, REL = NS + 'officeDocument/2006/relationships/';

export function book({ title, author }) {
  const sheets = [], fonts = [], fills = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>'], borders = [], formats = [], xfs = [], index = {};
  const slot = (list, x) => { const i = list.indexOf(x); return i < 0 ? list.push(x) - 1 : i; };
  /* style: { size, bold, italic, color, fill, align, valign, wrap, format, top, bottom, box, indent } colores sin # */
  function style(s = {}) {
    const key = JSON.stringify(s); if (key in index) return index[key];
    const font = slot(fonts, `<font>${s.bold ? '<b/>' : ''}${s.italic ? '<i/>' : ''}<sz val="${s.size || 11}"/><color rgb="FF${s.color || '2A211D'}"/><name val="Calibri"/><family val="2"/></font>`);
    const fill = s.fill ? slot(fills, `<fill><patternFill patternType="solid"><fgColor rgb="FF${s.fill}"/><bgColor indexed="64"/></patternFill></fill>`) : 0;
    const side = (n, v) => v ? `<${n} style="${v[1] || 'thin'}"><color rgb="FF${v[0]}"/></${n}>` : `<${n}/>`, box = s.box && [s.box];
    const border = slot(borders, `<border>${side('left', box)}${side('right', box)}${side('top', s.top || box)}${side('bottom', s.bottom || box)}<diagonal/></border>`);
    const num = s.format ? 164 + slot(formats, s.format) : 0;
    return index[key] = xfs.push(`<xf numFmtId="${num}" fontId="${font}" fillId="${fill}" borderId="${border}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="${s.align || (s.indent ? "left" : "general")}" vertical="${s.valign || 'center'}"${s.wrap ? ' wrapText="1"' : ''}${s.indent ? ` indent="${s.indent}"` : ''}/></xf>`) - 1;
  }
  style({});
  /* opts: { cols: [anchos], tab: color, freeze: [fila, columna], repeat: fila de títulos, portrait } */
  function sheet(name, opts = {}) {
    const rows = [], merges = [], heights = {}, charts = [], images = [], scales = [], links = []; let filter = '', valid = '';
    const s = {
      name,
      set(r, c, v, st) { (rows[r] ??= [])[c] = [v, style(st)]; return s; },
      row(r, c, list, st) { list.forEach((v, i) => s.set(r, c + i, v, Array.isArray(st) ? st[i] : st)); return s; },
      fill(r1, c1, r2, c2, st) { for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) if (!rows[r]?.[c]) s.set(r, c, null, st); return s; },
      merge(r1, c1, r2, c2, v, st) { for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) s.set(r, c, r === r1 && c === c1 ? v : null, st); merges.push(range(r1, c1, r2, c2)); return s; },
      height(r, h) { heights[r] = h; return s; },
      filter(r1, c1, r2, c2) { filter = range(r1, c1, r2, c2); s.area = `${cell(r1, c1, 1)}:${cell(r2, c2, 1)}`; return s; },
      scale(ref, low, high) { scales.push([ref, low, high]); return s; },
      link(r, c, to) { links.push([cell(r, c), to]); return s; },
      money(ref) { valid = `<dataValidations count="1"><dataValidation type="decimal" operator="greaterThanOrEqual" allowBlank="1" showErrorMessage="1" errorTitle="Revisa la cantidad" error="Escribe solo un número, sin letras." sqref="${ref}"><formula1>0</formula1></dataValidation></dataValidations>`; return s; },
      /* { kind: 'col' | 'bar' | 'donut', title, at: [c1, r1, c2, r2], cats: {ref, v}, vals: {ref, v}, color, colors, format, name } */
      chart(o) { charts.push(o); return s; },
      image(o) { images.push(o); return s; } // { bytes, at: [col, fila], size: [px, px], alt }
    };
    Object.assign(s, { rows, merges, heights, charts, images, scales, links, opts, filterRef: () => filter, validXml: () => valid });
    sheets.push(s); return s;
  }

  const value = (ref, [v, st]) => {
    if (v === null || v === undefined || v === '') return `<c r="${ref}" s="${st}"/>`;
    if (typeof v === 'number') return `<c r="${ref}" s="${st}"><v>${v}</v></c>`;
    if (typeof v === 'object') return typeof v.v === 'string' ? `<c r="${ref}" s="${st}" t="str"><f>${esc(v.f)}</f><v>${esc(v.v)}</v></c>` : `<c r="${ref}" s="${st}"><f>${esc(v.f)}</f><v>${v.v ?? 0}</v></c>`;
    return `<c r="${ref}" s="${st}" t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
  };
  function sheetXml(s, i) {
    const o = s.opts, [fr, fc] = o.freeze || [0, 0];
    const pane = fr || fc ? `<pane${fc ? ` xSplit="${fc}"` : ''}${fr ? ` ySplit="${fr}"` : ''} topLeftCell="${cell(fr, fc)}" activePane="${fr && fc ? 'bottomRight' : fr ? 'bottomLeft' : 'topRight'}" state="frozen"/>` : '';
    let data = '';
    for (let r = 0; r < Math.max(s.rows.length, ...Object.keys(s.heights).map(h => +h + 1)); r++) {
      const list = s.rows[r], h = s.heights[r]; if (!list && !h) continue;
      data += `<row r="${r + 1}"${h ? ` ht="${h}" customHeight="1"` : ''}>${(list || []).map((x, c) => x ? value(cell(r, c), x) : '').join('')}</row>`;
    }
    return HEAD + `<worksheet ${MAIN}><sheetPr><tabColor rgb="FF${o.tab || '2A211D'}"/><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView showGridLines="0"${i ? '' : ' tabSelected="1"'} workbookViewId="0">${pane}</sheetView></sheetViews><sheetFormatPr defaultRowHeight="18" customHeight="1"/>`
      + `<cols>${o.cols.map((w, c) => `<col min="${c + 1}" max="${c + 1}" width="${w}" customWidth="1"${c === o.hide ? ' hidden="1"' : ''}/>`).join('')}</cols><sheetData>${data}</sheetData>`
      + (s.filterRef() ? `<autoFilter ref="${s.filterRef()}"/>` : '')
      + (s.merges.length ? `<mergeCells count="${s.merges.length}">${s.merges.map(m => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>` : '')
      + s.scales.map(([ref, a, b], k) => `<conditionalFormatting sqref="${ref}"><cfRule type="colorScale" priority="${k + 1}"><colorScale><cfvo type="num" val="0"/><cfvo type="max"/><color rgb="FF${a}"/><color rgb="FF${b}"/></colorScale></cfRule></conditionalFormatting>`).join('')
      + s.validXml()
      + (s.links.length ? `<hyperlinks>${s.links.map(([ref, to]) => `<hyperlink ref="${ref}" location="${esc(to)}" display="${esc(to)}"/>`).join('')}</hyperlinks>` : '')
      + `<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.6" header="0.3" footer="0.3"/><pageSetup paperSize="1" orientation="${o.portrait ? 'portrait' : 'landscape'}" fitToWidth="1" fitToHeight="0"/><headerFooter><oddFooter>&amp;L${esc(title.replace(/&/g, "&&"))}&amp;C${esc(s.name.replace(/&/g, '&&'))}&amp;RPágina &amp;P de &amp;N</oddFooter></headerFooter>`
      + (s.charts.length || s.images.length ? '<drawing r:id="rId1"/>' : '') + '</worksheet>';
  }
  const text = (size, color, bold) => `<a:defRPr sz="${size}" b="${bold ? 1 : 0}"><a:solidFill><a:srgbClr val="${color}"/></a:solidFill><a:latin typeface="Calibri"/></a:defRPr>`;
  const paint = c => `<a:solidFill><a:srgbClr val="${c}"/></a:solidFill>`;
  function chartXml(o) {
    const pts = (v, tag) => v.map((x, i) => `<c:pt idx="${i}"><c:v>${esc(x)}</c:v></c:pt>`).join(''), f = esc(o.format || '"$"#,##0'), many = o.cats.v.length, donut = o.kind === 'donut', bar = o.kind === 'bar';
    const cat = `<c:cat><c:strRef><c:f>${esc(o.cats.ref)}</c:f><c:strCache><c:ptCount val="${many}"/>${pts(o.cats.v)}</c:strCache></c:strRef></c:cat>`, val = `<c:val><c:numRef><c:f>${esc(o.vals.ref)}</c:f><c:numCache><c:formatCode>${f}</c:formatCode><c:ptCount val="${many}"/>${pts(o.vals.v)}</c:numCache></c:numRef></c:val>`;
    const dots = (o.colors || []).map((c, i) => `<c:dPt><c:idx val="${i}"/>${donut ? '' : '<c:invertIfNegative val="0"/>'}<c:bubble3D val="0"/><c:spPr>${paint(c)}${donut ? `<a:ln w="19050">${paint('FFFFFF')}</a:ln>` : ''}</c:spPr></c:dPt>`).join('');
    const labels = donut ? `<c:dLbls><c:numFmt formatCode="0%" sourceLinked="0"/><c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr><c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr>${text(1100, 'FFFFFF', 1)}</a:pPr><a:endParaRPr lang="es-MX"/></a:p></c:txPr><c:showLegendKey val="0"/><c:showVal val="0"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="1"/><c:showBubbleSize val="0"/><c:showLeaderLines val="0"/></c:dLbls>`
      : `<c:dLbls>${o.labels === false ? '<c:delete val="1"/>' : `<c:numFmt formatCode="${f}" sourceLinked="0"/><c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr><c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr>${text(900, '2A211D', 1)}</a:pPr><a:endParaRPr lang="es-MX"/></a:p></c:txPr><c:dLblPos val="outEnd"/><c:showLegendKey val="0"/><c:showVal val="1"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="0"/><c:showBubbleSize val="0"/>`}</c:dLbls>`;
    const ser = `<c:ser><c:idx val="0"/><c:order val="0"/><c:tx><c:v>${esc(o.name || o.title)}</c:v></c:tx><c:spPr>${paint(o.color || '2A211D')}</c:spPr>${donut ? '' : '<c:invertIfNegative val="0"/>'}${dots}${labels}${cat}${val}</c:ser>`;
    const small = `<c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr>${text(900, '4A5876')}</a:pPr><a:endParaRPr lang="es-MX"/></a:p></c:txPr>`;
    const plot = donut ? `<c:doughnutChart><c:varyColors val="1"/>${ser}<c:firstSliceAng val="0"/><c:holeSize val="58"/></c:doughnutChart>`
      : `<c:barChart><c:barDir val="${bar ? 'bar' : 'col'}"/><c:grouping val="clustered"/><c:varyColors val="0"/>${ser}<c:gapWidth val="${bar ? 45 : 40}"/><c:axId val="111"/><c:axId val="222"/></c:barChart>`
      + `<c:catAx><c:axId val="111"/><c:scaling><c:orientation val="${bar ? 'maxMin' : 'minMax'}"/></c:scaling><c:delete val="0"/><c:axPos val="${bar ? 'l' : 'b'}"/><c:numFmt formatCode="General" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="low"/><c:spPr><a:ln w="9525">${paint('B8C4DA')}</a:ln></c:spPr>${small}<c:crossAx val="222"/><c:crosses val="autoZero"/><c:auto val="0"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/><c:noMultiLvlLbl val="1"/></c:catAx>`
      + `<c:valAx><c:axId val="222"/><c:scaling><c:orientation val="minMax"/><c:min val="0"/></c:scaling><c:delete val="${bar || o.labels !== false ? 1 : 0}"/><c:axPos val="${bar ? 't' : 'l'}"/>${bar || o.labels !== false ? '' : `<c:majorGridlines><c:spPr><a:ln w="6350">${paint('E3E9F3')}</a:ln></c:spPr></c:majorGridlines>`}<c:numFmt formatCode="${f}" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:spPr><a:ln><a:noFill/></a:ln></c:spPr>${small}<c:crossAx val="111"/><c:crosses val="autoZero"/></c:valAx>`;
    return HEAD + `<c:chartSpace xmlns:c="${NS}drawingml/2006/chart" xmlns:a="${NS}drawingml/2006/main" xmlns:r="${NS}officeDocument/2006/relationships"><c:roundedCorners val="0"/><c:chart><c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr>${text(1300, '2A211D', 1)}</a:pPr><a:r><a:rPr lang="es-MX" sz="1300" b="1">${paint('2A211D')}<a:latin typeface="Calibri"/></a:rPr><a:t>${esc(o.title)}</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title><c:autoTitleDeleted val="0"/><c:plotArea><c:layout/>${plot}<c:spPr><a:noFill/></c:spPr></c:plotArea>${donut ? `<c:legend><c:legendPos val="b"/><c:overlay val="0"/>${small.replace('sz="900"', 'sz="1000"')}</c:legend>` : ''}<c:plotVisOnly val="0"/><c:dispBlanksAs val="gap"/></c:chart><c:spPr>${paint('FFFFFF')}<a:ln w="9525">${paint('E6DCCF')}</a:ln></c:spPr></c:chartSpace>`;
  }
  const spot = ([c, r]) => `<xdr:col>${c}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${r}</xdr:row><xdr:rowOff>0</xdr:rowOff>`;
  function drawingXml(s) {
    const n = s.charts.length;
    return HEAD + `<xdr:wsDr xmlns:xdr="${NS}drawingml/2006/spreadsheetDrawing" xmlns:a="${NS}drawingml/2006/main">`
      + s.charts.map((o, i) => `<xdr:twoCellAnchor><xdr:from>${spot(o.at.slice(0, 2))}</xdr:from><xdr:to>${spot(o.at.slice(2))}</xdr:to><xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="${i + 2}" name="Gráfica ${i + 1}" descr="${esc(o.title)}"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm><a:graphic><a:graphicData uri="${NS}drawingml/2006/chart"><c:chart xmlns:c="${NS}drawingml/2006/chart" xmlns:r="${NS}officeDocument/2006/relationships" r:id="rId${i + 1}"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor>`).join('')
      + s.images.map((o, i) => `<xdr:oneCellAnchor><xdr:from><xdr:col>${o.at[0]}</xdr:col><xdr:colOff>${(o.nudge?.[0] || 0) * 9525}</xdr:colOff><xdr:row>${o.at[1]}</xdr:row><xdr:rowOff>${(o.nudge?.[1] || 0) * 9525}</xdr:rowOff></xdr:from><xdr:ext cx="${o.size[0] * 9525}" cy="${o.size[1] * 9525}"/><xdr:pic><xdr:nvPicPr><xdr:cNvPr id="${n + i + 2}" name="Logo" descr="${esc(o.alt)}"/><xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr><xdr:blipFill><a:blip xmlns:r="${NS}officeDocument/2006/relationships" r:embed="rId${n + i + 1}"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill><xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${o.size[0] * 9525}" cy="${o.size[1] * 9525}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:oneCellAnchor>`).join('') + '</xdr:wsDr>';
  }
  const rels = list => HEAD + `<Relationships xmlns="${NS}package/2006/relationships">${list.map(([type, target], i) => `<Relationship Id="rId${i + 1}" Type="${type.includes(':') ? type : REL + type}" Target="${target}"/>`).join('')}</Relationships>`;

  async function build(when = new Date()) {
    const files = [], put = (name, data) => files.push([name, typeof data === 'string' ? enc.encode(data) : data]);
    let charts = 0, images = 0, types = '';
    sheets.forEach((s, i) => {
      put(`xl/worksheets/sheet${i + 1}.xml`, sheetXml(s, i)); types += `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`;
      if (!s.charts.length && !s.images.length) return;
      const list = [];
      for (const c of s.charts) { put(`xl/charts/chart${++charts}.xml`, chartXml(c)); list.push(['chart', `../charts/chart${charts}.xml`]); types += `<Override PartName="/xl/charts/chart${charts}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/>`; }
      for (const m of s.images) { put(`xl/media/image${++images}.png`, m.bytes); list.push(['image', `../media/image${images}.png`]); }
      put(`xl/worksheets/_rels/sheet${i + 1}.xml.rels`, rels([['drawing', `../drawings/drawing${i + 1}.xml`]])); put(`xl/drawings/drawing${i + 1}.xml`, drawingXml(s)); put(`xl/drawings/_rels/drawing${i + 1}.xml.rels`, rels(list));
      types += `<Override PartName="/xl/drawings/drawing${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>`;
    });
    const quote = n => `'${n.replace(/'/g, "''")}'`, names = [];
    sheets.forEach((s, i) => { if (s.area) names.push(`<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">${esc(quote(s.name))}!${s.area}</definedName>`); });
    sheets.forEach((s, i) => { if (s.opts.repeat !== undefined) names.push(`<definedName name="_xlnm.Print_Titles" localSheetId="${i}">${esc(quote(s.name))}!$${s.opts.repeat + 1}:$${s.opts.repeat + 1}</definedName>`); });
    put('xl/workbook.xml', HEAD + `<workbook ${MAIN}><bookViews><workbookView activeTab="0" tabRatio="850"/></bookViews><sheets>${sheets.map((s, i) => `<sheet name="${esc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets>${names.length ? `<definedNames>${names.join('')}</definedNames>` : ''}<calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`);
    put('xl/_rels/workbook.xml.rels', rels([...sheets.map((_, i) => ['worksheet', `worksheets/sheet${i + 1}.xml`]), ['styles', 'styles.xml']]));
    put('xl/styles.xml', HEAD + `<styleSheet xmlns="${NS}spreadsheetml/2006/main">${formats.length ? `<numFmts count="${formats.length}">${formats.map((f, i) => `<numFmt numFmtId="${164 + i}" formatCode="${esc(f)}"/>`).join('')}</numFmts>` : ''}<fonts count="${fonts.length}">${fonts.join('')}</fonts><fills count="${fills.length}">${fills.join('')}</fills><borders count="${borders.length}">${borders.join('')}</borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${xfs.length}">${xfs.join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`);
    const iso = when.toISOString().slice(0, 19) + 'Z';
    put('docProps/core.xml', HEAD + `<cp:coreProperties xmlns:cp="${NS}package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${esc(title)}</dc:title><dc:creator>${esc(author)}</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${iso}</dcterms:created></cp:coreProperties>`);
    put('_rels/.rels', rels([['officeDocument', 'xl/workbook.xml'], [NS + 'package/2006/relationships/metadata/core-properties', 'docProps/core.xml']]));
    files.unshift(['[Content_Types].xml', enc.encode(HEAD + `<Types xmlns="${NS}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>${types}</Types>`)]);
    return zip(files, when);
  }
  return { sheet, build };
}

const TABLE = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 8; k--;) n = n & 1 ? 0xEDB88320 ^ n >>> 1 : n >>> 1; return n; });
const crc = b => { let c = -1; for (let i = 0; i < b.length; i++) c = TABLE[(c ^ b[i]) & 255] ^ c >>> 8; return (c ^ -1) >>> 0; };
const squeeze = async b => typeof CompressionStream === 'undefined' ? null : new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());
async function zip(files, when) {
  const parts = [], dir = []; let at = 0;
  const time = when.getHours() << 11 | when.getMinutes() << 5 | when.getSeconds() >> 1, date = when.getFullYear() - 1980 << 9 | when.getMonth() + 1 << 5 | when.getDate();
  const pack = l => { const b = new Uint8Array(l.reduce((s, [n]) => s + n, 0)), v = new DataView(b.buffer); let p = 0; for (const [n, x] of l) { n === 2 ? v.setUint16(p, x, true) : v.setUint32(p, x, true); p += n; } return b; };
  for (const [name, data] of files) {
    const small = await squeeze(data).catch(() => null), body = small && small.length < data.length ? small : data, id = enc.encode(name);
    const info = [[2, 20], [2, 0x800], [2, body === data ? 0 : 8], [2, time], [2, date], [4, crc(data)], [4, body.length], [4, data.length], [2, id.length], [2, 0]];
    parts.push(pack([[4, 0x04034b50], ...info]), id, body);
    dir.push(pack([[4, 0x02014b50], [2, 20], ...info, [2, 0], [2, 0], [2, 0], [4, 0], [4, at]]), id);
    at += 30 + id.length + body.length;
  }
  const size = dir.reduce((s, b) => s + b.length, 0), out = new Uint8Array(at + size + 22); let p = 0;
  for (const b of [...parts, ...dir, pack([[4, 0x06054b50], [2, 0], [2, 0], [2, files.length], [2, files.length], [4, size], [4, at], [2, 0]])]) { out.set(b, p); p += b.length; }
  return out;
}
