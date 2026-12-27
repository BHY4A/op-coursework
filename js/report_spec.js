/* Спецификация в записке. Строки и графы остаются редактируемыми в Word.
   Данные общие с КОМПАС, рамку и основную надпись задаёт раздел документа. */
(function (root) {
  'use strict';
  const tw = mm => Math.round(mm * 1440 / 25.4);
  const widths = [6, 6, 8, 70, 63, 10, 22].map(tw);
  const headings = ['Формат', 'Зона', 'Поз.', 'Обозначение', 'Наименование', 'Кол.', 'Приме-\nчание'];

  function pagesOf(spec) {
    // Учитываем ширину узкого курсива. Номер ГОСТ переносим вместе со словом.
    const groups = spec.sections.filter(s => s.items.length).map(s => ({
      title: s.title,
      items: s.items.map(it => {
        const names = root.DRWCORE.wrap(String(it.name || '').replace(/ГОСТ /g, 'ГОСТ\u00a0'), 60, 3.15)
          .map(line => line.replace(/\u00a0/g, ' '));
        // В узкой графе «Примечание» оставляем ГОСТ со сталью, а номер на второй строке.
        const notes = root.DRWCORE.wrap(String(it.note || ''), 20, 3.15);
        const lines = [[it.fmt, it.zone, it.noPos ? '' : it.pos, it.code, names[0], it.qty, notes[0]]];
        for (let j = 1; j < Math.max(names.length, notes.length); j++)
          lines.push(['', '', '', '', names[j], '', notes[j]]);
        return lines;
      })
    }));
    // Резервируем свободные строки около заголовков, если это не создаёт
    // дополнительного листа из нескольких позиций.
    const used = groups.reduce((n, g) => n + 1 + g.items.reduce((k, l) => k + l.length, 0), 0);
    const slack = 29 + Math.max(0, Math.ceil((used - 29) / 32)) * 32 - used;
    const gaps = Math.min(4, Math.floor(slack / Math.max(1, groups.length)));
    const pages = [[]];
    let rows = pages[0], capacity = 29;
    for (const group of groups) {
      group.items.forEach((lines, idx) => {
        // Не отделяем название раздела от первой позиции и продолжение
        // наименования от его номера, количества и обозначения.
        const first = idx === 0;
        const before = first && gaps > 1 ? (rows.length ? gaps - 1 : 1) : 0;
        if (rows.length + before + (first ? 1 + Number(gaps > 0) : 0) + lines.length > capacity) {
          rows = []; pages.push(rows); capacity = 32;
        }
        if (first) {
          const blanks = rows.length ? before : Math.min(before, 1);
          for (let i = 0; i < blanks; i++) rows.push([]);
          rows.push({ title: group.title });
          if (gaps) rows.push([]);
        }
        rows.push(...lines);
      });
    }
    return pages;
  }

  function sheet(doc, rows, first) {
    // 185 мм по ширине рамки. Оставляем полмиллиметра для абзаца разрыва раздела.
    const count = first ? 29 : 32, rowHeight = Math.floor(tw(first ? 231.5 : 256.5) / count);
    const border = (side, sz) => `<w:${side} w:val="single" w:sz="${sz}" w:color="000000"/>`;
    const sides = ['top', 'left', 'bottom', 'right'];
    const borders = [...sides, 'insideH', 'insideV'].map(k => border(k, k === 'insideH' ? 4 : 10)).join('');
    const margins = sides.map(k => `<w:${k} w:w="0" w:type="dxa"/>`).join('');
    let xml = `<w:tbl><w:tblPr><w:tblW w:w="${tw(185)}" w:type="dxa"/><w:tblBorders>${borders}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar>${margins}</w:tblCellMar></w:tblPr><w:tblGrid>`;
    xml += widths.map(w => `<w:gridCol w:w="${w}"/>`).join('') + '</w:tblGrid>';
    for (let n = 0; n <= count; n++) {
      const head = n === 0, row = head ? headings : rows[n - 1] || [];
      xml += `<w:tr><w:trPr><w:cantSplit/><w:trHeight w:val="${head ? tw(15) : rowHeight}" w:hRule="exact"/>${head ? '<w:tblHeader/>' : ''}</w:trPr>`;
      widths.forEach((w, j) => {
        const vertical = head && (j < 3 || j === 5);
        const title = !!row.title && j === 4;
        const value = String(title ? row.title : row[j] ?? '');
        const left = !head && !title && (j === 3 || j === 4);
        const size = head ? (vertical ? 21 : 26) : [20, 20, 24, 26, 24, 24, 20][j];
        const style = { font: root.DOCX.stampFont, size, i: true, u: title };
        const pr = doc.pPr({ indent: 0, left: left ? tw(1.2) : 0, align: left ? 'left' : 'center',
          spacing: { before: 0, after: 0, line: vertical ? 240 : 320, rule: 'exact' } });
        const split = head ? '<w:tcBorders>' + border('bottom', 10) + '</w:tcBorders>' : '';
        const dir = vertical ? '<w:textDirection w:val="btLr"/>' : '';
        const fit = j === 3 && value.length > 26 ? '<w:tcFitText/>' : '';
        xml += `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${split}${dir}${fit}<w:vAlign w:val="center"/></w:tcPr>`;
        for (const line of value.split('\n')) xml += '<w:p>' + pr + (line ? doc.runs(line, style) : '') + '</w:p>';
        xml += '</w:tc>';
      });
      xml += '</w:tr>';
    }
    doc.body.push(xml + '</w:tbl>');
  }

  function append(doc, spec) {
    const pages = pagesOf(spec);
    pages.forEach((rows, i) => {
      if (i) doc.p({ xml: '<w:r><w:br w:type="page"/></w:r>' },
        { indent: 0, spacing: { before: 0, after: 0, line: 20, rule: 'exact' } });
      sheet(doc, rows, i === 0);
    });
    return pages.length;
  }
  root.REPORT_SPEC = { append };
})(typeof window !== 'undefined' ? window : globalThis);
