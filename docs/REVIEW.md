# Review, 2026-12-25

Used as a stranger in headless Chromium at 1440x900 and at 390x844 with touch emulation. No real phone, no human tester, no real patio.

## Verdict

- Send it to a friend: **yes**, one with a patio that ponds, saying it is an estimate.
- Ready to be public: **yes as a free tool**, after a read of the Spanish copy. Not ready to charge for the sheet: nothing has been compared with a real patio.

## Answers checked against something else

| Check | Result |
| --- | --- |
| 63 mm/h on 24 m² | 25.2 L/min by hand; rain at 4:29 is 113 L on screen and by hand |
| Sample patio, drain clear, water left behind | A priority-flood fill of the same floor gives 29.8 L in puddles. The solver shows 41 L at 90 s and drains on to 30.9 L after 1.8 h |
| Water balance over that run | closes to 2e-14 |
| Minimum fall for outdoor tile | 1 in 80 (1.25%), from web search results, not from reading the standard |

## Found and fixed

1. On a phone the sill, drain and floor controls were off screen to the right. The bar now wraps.
2. While tracing on a phone, every value box shrank the plan, so it moved under the finger. The box now sits over the plan.
3. The sheet could say a door stays dry right after the storm showed water at it, because it compared with a clear drain. It now has an "as it is" column and names the leaves in the captions.
4. It proposed a 0.6% fall without saying that is flat for tile. It now says so and how much sill to add.
5. A crossed outline was accepted and gave nonsense areas. It is refused with a reason.
6. The first storm caught up slowly. The worker now uses its idle time: the door alarm came at 17 s and 10 s, from 21 s and 17 s, on a machine whose load varied, so treat the gain as rough.

## Still weak

- 10 to 17 s before the key moment is still long for a stranger. Not measured on an idle machine.
- On a phone the "Draw mine" button covers a corner of the patio.
- The phone tool row scrolls sideways, hiding the later steps until reached.
- The recut floor is a cone, not the flat planes a mason cuts. With leaves on the drain it collects more water, which is correct but surprising.
- Not checked: real touch and the loupe, Safari, Firefox, the no-WebGL2 and reduced-motion paths, the 100 m² timing.
