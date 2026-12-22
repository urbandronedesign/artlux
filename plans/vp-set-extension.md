# Set extension — "like Aximmetry" (notes, 2026-12-22)

For the owner and the next session. **Nothing was built or tested here**: the owner asked for the feature, and most of it
turned out to exist. This page records what was meant, what exists, what is missing, and the next step.

## What the owner wants

Film past the green screen — tilt up to the studio's **ceiling, which is not green** — and see the **sky** there, as if
the green screen went on. The studio: a green wall, a floor the owner called "clean" (**still to confirm: green or
not?**), a tracked camera. The owner will provide a **real-scale mesh of the green surfaces only**.

## It exists: Key ▸ Off the screen ▸ World (VP-K K5)

| Aximmetry | On the screen | Outside it | ArtLux |
|---|---|---|---|
| Green screen, **Normal** mask | person keyed | virtual world | built: *Off the screen* ▸ **World** — the owner's case |
| Green screen, **Window** mask | person keyed | the real studio, unkeyed | built: *Off the screen* ▸ **Plate** |
| LED wall, **Digital Extension** | the picture as shot | virtual world | **not built** (planned, virtual-production.md VP8) |

Proven by `keyer::tests::the_garbage_matte…` and `test:engine-vp-learn` §4 (simulated tracking). **Never** clicked through
in the running app, looked at with a sky and a person, or run on a real camera.

The operator's recipe and the mesh's requirements: docs/VIRTUAL-PRODUCTION.md → *Off the screen* and *The green screen's
model*.

## Missing, in the order worth doing (none asked for yet)

1. **A locked-off camera.** The Key's camera list leaves fixed cameras out (`vpKeySource.tsx` LearnSection:
   `source.kind !== 'fixed'`), so neither Learn nor Off the screen works on a tripod shot. For Learn, a plain **clean
   plate** (a few seconds of the empty screen, compared pixel by pixel) would need no mesh and no tracking.
2. **Blur on the extension** — Aximmetry has it, to match a lens not focused on the background.
3. **Ready-made screen shapes** — Aximmetry's flat / L / corner / U with curve sizes, so no mesh is needed.
4. **Digital Extension** for an LED or projected screen: inside the outline the plate as shot, outside the world. Also
   needs colour matching (a LUT), or the join shows. The actor must stay in front of the screen.

## Next step (offered, not started)

A simulated studio in the app: green wall and floor, grey ceiling with lights, the Mixkit dancer in front, a simulated
tracked camera tilting up, an HDRI sky in the Full look. Judge the join at the top edge and an arm that crosses it.

## Sources (read 2026-12-22, through a summarising fetch)

- https://aximmetry.com/learn/virtual-production-workflow/led-wall-production/setting-up-the-digital-extension/setting-up-the-digital-extension/
- https://aximmetry.com/learn/virtual-production-workflow/green-screen-production/tracked-camera-workflow/studio-control-panel/
