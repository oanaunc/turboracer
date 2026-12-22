import s from 'sharp'
const [out, ...f] = process.argv.slice(2), W = 1000, H = 600; await s({ create: { width: W * 2, height: H * Math.ceil(f.length / 2), channels: 3, background: '#000' } }).composite(await Promise.all(f.map(async (x, i) => ({ input: await s(x).resize(W, H, { fit: 'cover' }).toBuffer(), left: i % 2 * W, top: (i >> 1) * H })))).jpeg({ quality: 90 }).toFile(out)
