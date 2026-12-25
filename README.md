# Aguacero

Pour a storm on your patio before you pay to change it.

![A tiled patio in a downpour: leaves cover the drain and water has reached the door sill](docs/storm.png)

You have a terrace that ponds, or lets water in at a door, and you are about to pay a mason to move a drain, recut a slope or raise a sill. Aguacero lets you trace the slab, enter a few heights measured with a clear hose, pour a storm on it, change one thing and pour again. When the rain stops, a chalk line marks each puddle and stays there for the next pour.

English and Spanish. No accounts, no server: your drawing stays in your browser.

**Try it:** https://nataliamw.github.io/aguacero/

## Run it

```bash
npm install
npm start
```

Then open `http://127.0.0.1:4173/`. `npm run build` writes a static site to `dist/` with relative paths, so it can be served from any folder. It needs an HTTP server; opening the file directly will not work.

## How to use it

1. **Draw mine.** Make a rectangle, or tap the corners and close the shape.
2. Type the real length of one side.
3. Tap the drain, then the doors (sill height in mm) and any open edges.
4. Measure heights with a water-filled clear hose: tape one end to a wall, carry the other to each spot, and enter the distance from the floor up to the water line. Bigger means lower.
5. Pour. Wipe leaves, drag the drain, raise a sill or recut the floor, and compare.
6. **Sheet** prints one A4 page with before and after, the points and the proposed millimetres of fill or cut.

## What it is not

It shows a likely pattern of surface water. Heights between your points are interpolated (thin-plate spline). It assumes the drain pipe takes whatever the grate lets in, and ignores soaking, wind, roof runoff and blocked pipes. It is not a structural, waterproofing or municipal drainage check, and it cannot promise that a door stays dry.

## The water

- Depth-averaged local-inertial scheme (Bates et al. 2010, with the flux smoothing of de Almeida et al. 2012), implicit Manning friction (n = 0.015), outflow limiter so no cell goes negative.
- Drain: 15 cm square grate, half open. Capacity is the smaller of weir flow `1.66 P h^1.5` and orifice flow `0.67 A sqrt(2 g h)`, times the fraction not covered.
- Door over the sill: weir, `1.7 h^1.5` per metre. Open edge: normal depth on a slope, critical depth on the flat.
- Cells are 6.25 cm, larger for big patios.

The solver is plain TypeScript in a Web Worker and WebGL2 only draws. The code the tests check is the code the browser runs. Without WebGL2 the patio is drawn flat on a 2D canvas. With reduced motion on, the rain is replaced by a time slider.

## Checks

`npm test` (Node 24 or newer) covers:

| Case | Result |
| --- | --- |
| Sealed level box, 63 mm/h for 10 min | 10.5 mm mean depth, within 1% |
| 5 m plane at 2%, n 0.015 | steady outflow 8.75e-5 m²/s, outlet depth 0.956 mm |
| Same plane, rise against the kinematic-wave solution (equilibrium near 55 s) | see below |
| 6 m by 4 m patio | 25.2 L/min of rain |
| Lake at rest on an uneven bed | under 1 mm/s after 60 s |
| Clogged drain | stores exactly what the open one drained |

Deviation of the rising outflow from the kinematic wave:

| Cell | 20 s | 35 s | 55 s | 80 s |
| --- | --- | --- | --- | --- |
| 25 cm | -2.3% | -1.7% | -10.5% | -0.2% |
| 10 cm | -1.5% | -1.1% | -5.9% | 0.0% |
| 5 cm | -1.2% | -0.9% | -3.2% | 0.0% |

The largest gap is at the corner where the analytic curve turns flat, and it shrinks with the cell size.

## Speed

`npm run bench` times 10 storm minutes. Measured on an 8-core Apple M3 that was running other builds (load average about 50):

| Patio | Cells | Wall time | CPU time |
| --- | --- | --- | --- |
| 24 m² sample | 6,144 | 20 s | 8 s |
| 100 m² | 23,688 | 61 to 83 s | 30 s |

The target of 100 m² in under 60 s of wall time was not met on that loaded machine; an idle laptop has not been measured. In a headless browser at 1440 by 900 under the same kind of load, the screen ran at about 37 to 39 frames per second with either patio, using adaptive resolution.

## Licence

MIT. Barlow and Barlow Condensed are under the SIL Open Font License, in `public/fonts/`.
