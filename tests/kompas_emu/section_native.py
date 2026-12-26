# -*- coding: utf-8 -*-
"""Сверка примитивов и контуров штриховок после выполнения 30_drawings.py."""
from collections import Counter
import os
import runpy
import sys

import fakewin
fakewin.install()
import model
import render


def check_sheet(sd, sheet):
    objects = [p for group in sheet.prims.values() for p in group]
    vectors = Counter(p for p in objects if p[0] in ('L', 'A', 'C'))
    # Осевые могут быть объектами API7. Обычные линии, дуги и окружности
    # обязаны попасть на лист с той же точностью, что и в исходном макросе.
    expected = Counter(tuple(p) for p in sd['p'] if p[0] in ('A', 'C') or
                       p[0] == 'L' and p[5] != 3 and p[1:3] != p[3:5])
    assert not expected - vectors, (sd['file'], list((expected - vectors).items())[:3])
    hatches = [p for p in objects if p[0] == 'H']
    regions = [p for p in sd['p'] if p[0] == 'H' and p[2]]
    assert len(hatches) == len(regions) > 0, sd['file']
    for (_, edges, angle, step), q in zip(hatches, regions):
        assert [angle, step] == q[3:5]
        assert edges == [model.L(*a, *b, 1) for r in q[2] for a, b in zip(r, r[1:] + r[:1]) if a != b]
    print(sd['file'], 'контурных объектов', sum(expected.values()), 'штриховок', len(hatches))


def check_macro(path, out):
    os.environ['KP_OUT'] = out
    model.EMU = emu = model.Emu(out)
    m = runpy.run_path(path)
    data = m['DATA']
    draw = m['draw_sheet_retry']
    associations = []
    draw.__globals__['log'] = lambda *args: None
    draw.__globals__['draw_model_sheet'] = lambda sd: associations.append(sd['file'])
    for mode in ('native', 'lines'):
        data['kdims'] = mode
        for sd in data['sheets']:
            if not sd.get('hasSections'):
                continue
            assert draw(sd), sd['file']
            assert not associations, associations
            assert not emu.docs, 'не закрыт документ'
            check_sheet(sd, emu.saved[-1][1].sheet)
    assert not [s for kind, s in emu.notes if kind == 'ошибка КОМПАС']

    # Старый лист без готовых примитивов допускает построение прямо по модели.
    draw(dict(file='old.cdw', p=[], model3d={'source': 'old.a3d'}))
    assert associations == ['old.cdw']
    # API возвращает 0 при ошибке создания объекта. Не сохранять неполный лист.
    try:
        draw(dict(sd, p=[['C', 40, 40, 0, 1]], dims=[]))
    except RuntimeError as err:
        assert 'не создал объект разреза' in str(err)
    else:
        raise AssertionError('КОМПАС отказал в создании объекта, но лист сохранён')
    assert not emu.docs


if __name__ == '__main__':
    # Поперечный штрих через середину кольца должен состоять из двух частей.
    edges = [model.L(*a, *b) for r in [[(d, d), (10-d, d), (10-d, 10-d), (d, 10-d)] for d in (0, 3)]
             for a, b in zip(r, r[1:] + r[:1])]
    assert [s for s in render.hatch_segments(edges, 0, 1) if s[1] == 5] == [(0, 5, 3, 5), (7, 5, 10, 5)]
    check_macro(*sys.argv[1:])
