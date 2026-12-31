"""Generate original scroll demo textures with NumPy and Pillow."""
from pathlib import Path
import numpy as np
from PIL import Image
from numpy import sin, cos, pi
out = Path(__file__).parent
rng = np.random.default_rng(43)


def paint(name, rgb, mask):
    rgba = np.dstack([np.clip(rgb, 0, 255), mask * 255]).astype('uint8')
    Image.fromarray(rgba).save(out / (name + '.webp'), quality=93)


def ridge(i, heights, base, light):
    w, h = 1600, 900
    xx = np.arange(w)
    def noise(n):
        return np.interp(xx, np.linspace(0, w, n), rng.normal(size=n))
    y = np.interp(xx, np.linspace(0, w, len(heights)), heights) * h
    for n in (26, 55, 120, 240, 560, 1100):
        y += noise(n) * 118 / n ** .68
    mask = np.arange(h)[:, None] >= y
    rgb = np.zeros((h, w, 3)) + base
    tilt = noise(11)*.3+.68
    # Sweep the ridge into the foreground, shading the folded faces from the right.
    for z in range(430):
        slope = np.gradient(y)
        sun = np.maximum(0, slope / np.sqrt(1 + slope ** 2))
        val = (.065 + .76 * sun ** 4) * np.exp(-z / 63)
        line = base + val[:, None] * light
        for off in (0, 1, 2, 3):
            rgb[np.clip(y.astype(int) + off, 0, h - 1), xx] = line
        y += 1.58 + .67 * noise(420) + .4 * noise(110) + .29*noise(38)
        y = np.interp(xx-tilt,xx,y)
        y = .04*np.roll(y, 1) + .04*np.roll(y, -1) + .92*y
    paint('ridge'+str(i), rgb, mask)


ridge(0,[.39,.34,.44,.42,.49,.36,.49,.39,.46,.31,.44],[67,91,162],[197,171,130])
ridge(1,[.53,.47,.39,.48,.53,.43,.51,.55,.37,.46,.51],[33,53,125],[194,172,150])
ridge(2,[.51,.64,.69,.59,.69,.74,.61,.52,.69],[11,25,67],[70,81,110])
ridge(3,[.65,.77,.72,.85,.79,.72,.90,.83,.70],[2,9,34],[12,19,40])


def ring(knot):
    size = 680
    t = np.linspace(0, 2*pi, 6200, endpoint=False)
    if knot:
        c = np.array([sin(t)+2*sin(2*t),cos(t)-2*cos(2*t),-sin(3*t)]).T
    else:
        r = 2+.18*cos(3*t+.8)
        c = np.array([r*sin(t),r*cos(t),.55*sin(3*t)]).T
    def norm(a):
        return a / np.linalg.norm(a, axis=1)[:, None]
    tangent = norm(np.gradient(c, axis=0))
    a = norm(np.cross(tangent, [0,0,1]))
    b = np.cross(a,tangent)
    z = np.full(size**2, -10.)
    color = np.zeros((size**2,3))
    palette = [[70,9,6],[218,51,2],[255,142,0],[255,220,76],[255,254,214]] if knot else [[6,13,76],[19,49,169],[44,103,230],[135,204,246],[244,255,255]]
    for phi in np.arange(0,2*pi,.006):
        wave = 6*phi+9*t
        p = c+(a*cos(phi)+b*sin(phi))*(.74+.023*cos(wave))[:,None]
        theta = phi+.15*sin(wave)
        nx,ny,nz = (a*cos(theta)[:,None]+b*sin(theta)[:,None]).T
        u = np.arctan2(2*nx*nz, 2*nz*nz-1)+.4*ny
        v = .34+.18*sin(3*u)+.13*cos(5*u)+.3*ny+.12*(1-nz)
        v += .61*np.exp(-((sin(u+.5)+.25)/.13)**2)+.41*np.exp(-((ny-.5)/.14)**2)
        x,y = np.rint(p[:,:2].T*(85 if knot else 111)).astype(int)
        idx = (339-y)*size+x+340
        np.maximum.at(z,idx,p[:,2])
        keep = p[:,2] == z[idx]
        color[idx[keep]] = np.stack([np.interp(v[keep]*4,np.arange(5),ch) for ch in zip(*palette)],axis=1)
    paint('knot' if knot else 'glass',color.reshape(size,size,3),(z>-9).reshape(size,size))


ring(True)
ring(False)

