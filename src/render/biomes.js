/**
 * Colour scripts for the three theatres. All hex values are sRGB. `ground` names the texture layers:
 * main, second, dirt, rock and shore. `weather` lists what the sky brings, in turns; it never snows in the desert. The ground colours are what is drawn until those have loaded.
 */
export const BIOMES = {
  meadow: {
    groundA: 0x667d42, groundB: 0x8b9455, groundC: 0x4d6638, dirt: 0x84704c, shore: 0xc2aa72, rockA: 0x77736a, rockB: 0x55524c, bed: 0x4a5a42,
    waterShallow: 0x5f7566, waterDeep: 0x16343a, foam: 0xf2f7ee, ice: 0,
    ground: ['grass', 'meadow', 'mud', 'stone', 'shingle'], dust: 0x6e5c44, haze: 0xa9b7bd, clouds: 0.55, rays: 2.6, panorama: 'meadow', weather: ['rain', 'snow'], ambient: 0.85,
    sun: 0xffe6c0, sunPower: 4.2, sky: 0xc4d6e8, bounce: 0x6b684c, fill: 0.55, tuftTip: 0x8b8f56, tuftRoot: 0x515a33, tufts: 22000, fog: 0x2a3a35, sunDir: [-0.62, 0.86, 0.3],
  },
  desert: {
    groundA: 0xd09a5e, groundB: 0xe0b87a, groundC: 0xb9764a, dirt: 0xa9623c, shore: 0xead09a, rockA: 0xb4603c, rockB: 0x7e3c28, bed: 0x8a7a55,
    waterShallow: 0x7f9a7e, waterDeep: 0x1c4a4c, foam: 0xfff6e0, ice: 0,
    ground: ['sand', 'gravel', 'redsoil', 'cliff', 'beach'], dust: 0x9c7450, haze: 0xcdb79c, clouds: 0.3, rays: 2.4, panorama: 'desert', weather: ['dust', 'rain'], ambient: 0.85,
    sun: 0xffdfb4, sunPower: 3.7, sky: 0xd0d9e2, bounce: 0x98704f, fill: 0.5, tuftTip: 0xb09b66, tuftRoot: 0x7f6d45, tufts: 7000, fog: 0x45322b, sunDir: [-0.7, 0.72, 0.22],
  },
  snow: {
    groundA: 0xe3eaf0, groundB: 0xf4f6f8, groundC: 0xc6d3de, dirt: 0x8b8278, shore: 0xb9c4c9, rockA: 0x6f7780, rockB: 0x4a525c, bed: 0x5a7480,
    waterShallow: 0x5b7681, waterDeep: 0x10262f, foam: 0xffffff, ice: 1,
    ground: ['snow', 'thaw', 'frozen', 'granite', 'scree'], dust: 0x8d8a86, haze: 0xb4c3d2, clouds: 0.45, rays: 2.2, panorama: 'snow', weather: ['snow', 'rain'], ambient: 0.62,
    sun: 0xffe4cc, sunPower: 2.15, sky: 0xb4c6dc, bounce: 0x98a4b2, fill: 0.55, tuftTip: 0xb8b08c, tuftRoot: 0x8f8a70, tufts: 4200, fog: 0x33465a, sunDir: [-0.74, 0.6, 0.34],
  },
};
