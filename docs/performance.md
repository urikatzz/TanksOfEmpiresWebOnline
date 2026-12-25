# Performance

The target is 60 frames a second, 16.7 ms a picture, also in big battles. A picture is late when it takes more than 20 ms.

## Results

Measured in December 2026 in Chrome on an M1 Max with other programs keeping its graphics card about 65% busy, so read the numbers as before against after, not as what the machine can do. Each scene ran for 6 seconds after 6 to 8 seconds of settling, with the automatic quality on.

**Computer, 1728 × 1000 window on a high-density screen**

| Scene | Units | Average before → after | Slowest 1% | Late pictures |
| --- | --- | --- | --- | --- |
| Base | 60–75 | 21.9 → 16.7 ms | 33.4 → 16.8 ms | 30% → 0% |
| Two armies | 210 | 20.3 → 16.7 ms | 50.0 → 16.8 ms | 20% → 0% |
| Constant bombing | 134 | 28.5 → 16.7 ms | 50.1 → 16.8 ms | 57% → 0% |
| Fast camera | 60 | 24.5 → 16.7 ms | 33.4 → 16.8 ms | 46% → 0% |
| Four armies | 630 | 65.6 → 17.5 ms | 433 → 33.4 ms | 96% → 5% |

The new version reached this at a lower quality level than the old one in three of the five scenes. At the same quality and resolution (high, 3456 × 2000) one picture costs the graphics card 31 to 35% less: base 47.2 → 30.5 ms, two armies 54.9 → 37.8 ms, four armies 60.9 → 41.5 ms.

**Phone-sized window (915 × 412, density 2.6) with the processor slowed down four times**

| Scene | Average before → after | Late pictures |
| --- | --- | --- |
| Two armies, 200 units | 29.0 → 16.8 ms | 58% → 0.6% |
| Fast camera | 17.0 → 16.7 ms | 2% → 0% |
| Four armies, 630 units | 27.6 → 18.9 ms | 56% → 10% |

**Stalls.** Reaching a new age: 178 → 29 ms. Changing the quality level: 161 → 46 ms. **Simulation** with 600 units: about 15% less time per tick, worst path search 4.6 → 2.6 ms, with bit-identical results. **Memory** stayed between 174 and 180 MB over 14 minutes of battle, and five battles in a row left nothing behind.

## What was slow, and what was done

- **Ground shader.** Broad noise is baked into a texture once per battle (`GroundNoise`), and land nobody has seen skips its shading.
- **Vertices.** Models share corners that are equal (`weld.js`). Plants and rocks are drawn in squares of 44 units, so those outside the picture are skipped.
- **Full-screen steps.** Glow, tone mapping and colour grading are one step instead of three. All levels but high use 4 bytes a pixel instead of 8.
- **Stalls.** `Warmup`, background compiling, and a `GeoKit` that builds models in about 30% less time.
- **Processor.** Path search and neighbour checks without throwaway objects, particles that are reused, uploads of only what is drawn, ground marks stamped eight times a second.

## Known limits

- With 600 units and more, 5 to 10% of the pictures are still late at the lowest level. The limit is the graphics card on the computer, and also the processor in the phone-sized test.
- The first time a new factory or age needs models, one picture can take 25 to 40 ms on a slow phone.
- The automatic quality needs several seconds to settle on a machine that cannot hold the best level. In a run measured 2 seconds after the start, 28 of 122 pictures were late.
- Under pressure the picture gets softer, and at the low level it loses glow and ambient occlusion.

## Not verified

No physical phone was tested. The phone figures come from a computer with a slowed-down processor, which says nothing about a phone's graphics card, heat or battery. The iPhone simulator was only used to see that the title screen and its battle scene draw correctly in Safari. Still to do on an Android phone and an iPhone: frame rate, a 30-minute battle for heat, and battery use.
