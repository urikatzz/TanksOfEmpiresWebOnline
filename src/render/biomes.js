/** Colour scripts for the three theatres. All hex values are sRGB. */
export const BIOMES = {
  meadow: {
    groundA: 0x667d42, groundB: 0x8b9455, groundC: 0x4d6638, dirt: 0x84704c, shore: 0xc2aa72, rockA: 0x77736a, rockB: 0x55524c, bed: 0x4a5a42,
    waterShallow: 0x6fb0a6, waterDeep: 0x2a6a80, foam: 0xf2f7ee, ice: 0,
    sun: 0xffe3b0, sunPower: 3.5, sky: 0xb9d6ee, bounce: 0x6b6a3c, fill: 1.25, tuftTip: 0xa9b465, tuftRoot: 0x5b7038, tufts: 14000, fog: 0x2a3a35, sunDir: [-0.62, 0.86, 0.3],
  },
  desert: {
    groundA: 0xd09a5e, groundB: 0xe0b87a, groundC: 0xb9764a, dirt: 0xa9623c, shore: 0xead09a, rockA: 0xb4603c, rockB: 0x7e3c28, bed: 0x8a7a55,
    waterShallow: 0x6cc0ae, waterDeep: 0x1f6d78, foam: 0xfff6e0, ice: 0,
    sun: 0xffd9a0, sunPower: 3.8, sky: 0xcfdcea, bounce: 0xa5693f, fill: 1.15, tuftTip: 0xcdb36a, tuftRoot: 0x9b8447, tufts: 5000, fog: 0x45322b, sunDir: [-0.7, 0.72, 0.22],
  },
  snow: {
    groundA: 0xe3eaf0, groundB: 0xf4f6f8, groundC: 0xc6d3de, dirt: 0x8b8278, shore: 0xb9c4c9, rockA: 0x6f7780, rockB: 0x4a525c, bed: 0x5a7480,
    waterShallow: 0x74aabb, waterDeep: 0x1c4861, foam: 0xffffff, ice: 1,
    sun: 0xffe2c4, sunPower: 2.7, sky: 0xa9c4e6, bounce: 0x9fb0c4, fill: 1.35, tuftTip: 0xb8b08c, tuftRoot: 0x8f8a70, tufts: 4200, fog: 0x33465a, sunDir: [-0.74, 0.6, 0.34],
  },
};
