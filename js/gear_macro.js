/* Дополнение к шаблону KPY.common. Сечения строятся штатными командами
 * вращения и выдавливания КОМПАС API5, доступными классу Part. */
(function(root) {
  'use strict';
  root.GEAR_MACRO = String.raw`
# Коническая и червячная передачи. Локальная ось детали X.
# Разбиение прямозубых венцов по ширине и червяка по углу поворота.
_base_shaft = build_shaft
_base_bevel = build_bevel
_pressure = math.pi / 9.0
_turn = 2.0 * math.pi


def _polar(r, angle):
    return r * math.cos(angle), r * math.sin(angle)


def _section_cuts(p, title, x1, x2, count, profile, high=False):
    # Все межзубные впадины одного сечения вырезаются за одну операцию.
    for j in range(count):
        a = x1 + (x2-x1)*j/count
        b = x1 + (x2-x1)*(j+1)/count
        step(title + ' %d/%d' % (j+1, count), p.slab, 'YOZ', a, b,
             lambda S, x=b if high else a: profile(S, x), True)


def _involute_spaces(S, z, m, cone, phase, radius, limit):
    # Развёртка дополнительного конуса. Для червячного колеса cone=1.
    virtual = m*z/(2*cone)
    base = virtual * math.cos(_pressure)
    half = math.pi/(2*z)
    at_base = half + _inv(_pressure)/cone
    def gap(height):
        alpha = math.acos(min(1.0, base / (virtual+height)))
        return max(0.06*half, min(1.95*half, 2*half-at_base+_inv(alpha)/cone+0.006/z))
    flank = []
    for h in (-1.2*m, -0.5*m, 0.25*m, m):
        flank.append((radius(h), gap(h)))
    flank.append((max(limit+1.5,flank[-1][0]+0.5),flank[-1][1]))
    for i in range(z):
        center = phase + _turn*(i+0.5)/z
        poly(S, [_polar(r,center-h) for r,h in flank] +
                [_polar(r,center+h) for r,h in reversed(flank)])


def _worm_outline(S, g, angle, relief):
    z, m = int(g['z']), g['m']
    r, ra, rf = g['d']/2, g['da']/2, g['df']/2
    def half(rad):
        return (math.pi/2 - 2*(rad-r)*math.tan(_pressure)/m)/z-relief
    top, bottom = half(ra), half(rf)
    corners = [(rf,-bottom),(ra,-top),(ra,top),(rf,bottom),(rf,_turn/z-bottom)]
    pts = []
    for k in range(z):
        offset = angle+_turn*k/z
        for (r0,a0),(r1,a1) in zip(corners,corners[1:]):
            n = max(3, int(math.ceil(48*(a1-a0)/_turn)))
            for j in range(n):
                pts.append(_polar(r0+(r1-r0)*j/n, offset+a0+(a1-a0)*j/n))
    poly(S, pts)


def _worm_threads(p, g, x, length):
    lead = math.pi*g['m']*g['z']
    count = min(128, max(12, int(math.ceil(24*length/lead))))
    # Пересечение всех положений профиля от начала слоя до конца.
    # Учитываем половину углового шага и погрешность ломаной боковой поверхности.
    relief = math.pi*length/(count*lead) + 0.03/g['z']
    for j in range(count):
        a, b = length*j/count, length*(j+1)/count
        theta = g.get('phase',math.pi/2) + _turn*((a+b-length)/2)/lead
        step('Витки червяка %d/%d' % (j+1,count), p.slab, 'YOZ', x+a, x+b,
             lambda S, t=theta: _worm_outline(S, g, t, relief))


def _bevel_pinion(p, g, x, length):
    d = math.radians(g['delta'])
    cone, m, r = math.cos(d), g['m'], g['d']/2
    scale = 1-g['b']*math.sin(d)/r
    ra = g['da']/2
    def stock(S):
        inner = 0.85*scale*g['df']/2
        poly(S, [(x,inner),(x+length,inner),(x+length,ra),(x,scale*ra)])
        S.line(x-5,0,x+length+5,0,3)
    p.body_of_revolution(stock)
    def profile(S, u):
        factor = scale+(1-scale)*(u-x)/length
        _involute_spaces(S, int(g['z']), m, cone, g.get('phase',-math.pi/2),
                         lambda h: factor*(r+h*cone), ra)
    _section_cuts(p, 'Впадины шестерни', x, x+length, 12, profile)


def build_shaft(p, segs, chamfer=1.0):
    # Оставляем сплошную сердцевину на участках под фасонные венцы.
    # Остальные ступени, шпоночные пазы и прямые зубья строит базовая функция.
    stock, special, x = [], [], 0.0
    for seg in segs:
        g = seg.get('gear') or {}
        if g.get('kind') in ('bevel','worm'):
            pinion = g['kind'] == 'bevel'
            factor = 1-2*g['b']*math.sin(math.radians(g['delta']))/g['d'] if pinion else 1
            stock.append(dict(seg, gear=None, d=0.92*g['df']*factor))
            special.append((_bevel_pinion if pinion else _worm_threads, g, x, seg['l']))
        elif seg.get('keyCenters'):
            # Вне общей сборки вал строится из ступеней, без driveOps.
            stock.append(dict(seg, key=None))
        else:
            stock.append(seg)
        x += seg['l']
    full_length = _base_shaft(p, stock, chamfer)
    for fn, g, x, length in special:
        fn(p, g, x, length)
    for seg in segs:
        for center in seg.get('keyCenters', []):
            key, r = seg['key'], seg['d']/2
            step('Паз под ступицу барабана', p.slab, 'XOZ', r-key['t1'], r+2,
                 lambda S, c=center, k=key: slot(S,c,0,k['l'],k['b']), True)
    return full_length

def build_bevel(p, w):
    # Перед вращением удаляем повторённые вершины профиля диска у обода.
    g = dict(w)
    if w.get('prof'):
        prof = []
        for point in w['prof']:
            if not prof or point != prof[-1]:
                prof.append(point)
        g['prof'] = prof
    _base_bevel(p, g)
    z, r, m = int(w['z']), w['de']/2, w['mte']
    d = math.radians(w['delta'])
    cone, sine = math.cos(d), math.sin(d)
    scale = 1-w['b']*sine/r
    if w.get('prof'):
        ti, te = w['prof'][5], w['prof'][6]
    else:
        ti = (-w['b']*cone,scale*(r+m*cone))
        te = (0,r+m*cone)
    phase = w.get('phase', -math.pi/2+math.pi/z)
    if ti[0] > te[0]:
        # У большого колеса высота зуба откладывается по нормали к конусу.
        # Для слоя x решаем x = apex - k*(span + (m-h)*sin(delta)).
        span = (ti[0]-te[0])/(1-scale)
        apex = te[0]+span
        first, last = te[0]-2.2*m*sine, ti[0]
        def profile(S, x):
            def rad(h):
                k = (apex-x)/(span+(m-h)*sine)
                return k*(r+h*cone)
            _involute_spaces(S, z, m, cone, phase, rad, te[1])
    else:
        first, last = ti[0], te[0]
        def profile(S, x):
            k = scale+(1-scale)*(x-first)/(last-first)
            _involute_spaces(S, z, m, cone, phase, lambda h: k*(r+h*cone),te[1])
    _section_cuts(p, 'Впадины конического колеса', first, last, 14, profile, high=ti[0]>te[0])


def build_wormwheel(p, g):
    z, z1, m = int(g['z']), int(g['z1']), g['m']
    rb, rh, pitch = g['dbore']/2, g['dst']/2, g['d']/2
    rf, cap, hb, aw = g['df']/2, g['daM']/2, g['b']/2, g['aw']
    rr = max(rh+2, rf-g['d0'])
    def arc(x, r):
        return aw-math.sqrt(max(0,r*r-x*x))
    def outer(x):
        return min(cap,arc(x,g['Ra']))
    top = [(x,outer(x)) for x in (hb-i*g['b']/20 for i in range(21))]
    p.body_of_revolution(lambda S: wheel_profile(S, rb, rh, g['lst'], rr, g['b'], g['da']/2, g['e'], top))
    step('Шпоночный паз ступицы', hub_keyway, p, g)
    web_holes(p, g)
    rw, lead = aw-pitch, m*z1/2
    phase = g.get('phase', -math.pi/2 + math.pi/z)
    def spaces(S, left, right):
        # Огибающая витка во всём осевом слое. Учитываем смещение
        # впадины между соседними сечениями, включая обе границы.
        xs = [left+(right-left)*i/4 for i in range(5)]
        bottom = min(arc(x,aw-rf) for x in xs)
        peak = max(outer(x) for x in xs)
        flank = []
        for j in range(7):
            r = bottom+(peak-bottom)*j/6
            low, high = math.inf, -math.inf
            for x in xs:
                if outer(x) < r-0.2*m:
                    continue
                end = math.acos(min(1,arc(x,rw+m)/r))
                for k in range(-24,25):
                    angle = end*k/24
                    h = aw-r*math.cos(angle)
                    mid = pitch*angle-r*math.sin(angle)+lead*math.atan2(x,h)
                    width = m*math.pi/4+(rw-math.hypot(x,h))*math.tan(_pressure)+0.02*m
                    low, high = min(low,mid-width), max(high,mid+width)
            flank.append((r,low/pitch,high/pitch))
        flank.append((cap+1,flank[-1][1],flank[-1][2]))
        for i in range(z):
            t = phase+_turn*(i+0.5)/z
            poly(S, [_polar(r,t+a) for r,a,b in flank] +
                    [_polar(r,t+b) for r,a,b in reversed(flank)])
    for i in range(18):
        x1 = -hb*math.cos(math.pi*i/18)
        x2 = -hb*math.cos(math.pi*(i+1)/18)
        step('Вогнутый зубчатый венец %d/18' % (i+1), p.slab, 'YOZ', x1, x2,
             lambda S, a=x1, b=x2: spaces(S,a,b), True)

def build_sprocket(p, w):
    # Ведущая звёздочка. Дно впадины охватывает ролик на делительной
    # окружности. Боковые стороны раскрыты для входа с прямой ветви цепи.
    z, roller, b = int(w['z']), w['d1'], w['b']
    pitch = w['t'] / (2 * math.sin(math.pi/z))
    cap = w['De']/2
    rr = (0.5025*roller+0.05)/math.cos(0.165)
    web = pitch-rr-min(0.45*roller,0.1*pitch)
    p.body_of_revolution(lambda S: wheel_profile(S, w['dbore']/2, w['dst']/2, w['lst'], web, b, cap, 0.66*b))
    step('Шпоночный паз ступицы', hub_keyway, p, w)

    def spaces(S):
        side = 0.405*_turn/z
        for i in range(z):
            t = _turn*i/z
            c, s = math.cos(t), math.sin(t)
            pts = []
            for j in range(-4,5):
                u, v = pitch-rr*math.cos(j*0.33), rr*math.sin(j*0.33)
                pts.append((u*c-v*s,u*s+v*c))
            pts += [_polar(cap,t+side),_polar(cap+2,t+side),
                    _polar(cap+2,t),_polar(cap+2,t-side),_polar(cap,t-side)]
            poly(S,pts)
    step('Впадины ведущей звёздочки', p.slab, 'YOZ', -b/2-1, b/2+1, spaces, True)


`;
})(typeof window !== 'undefined' ? window : globalThis);
