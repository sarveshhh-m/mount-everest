# Mount Everest

An animated Mount Everest mod for the Claude desktop app's Code tab. A flat, 2D mountain sits
behind your chat, and it reacts to your session:

- **Snow follows context fill.** Clear at 0%, a steady snowfall near 100%.
- **Weather follows your 5-hour usage.** Storms and avalanches get more frequent as it fills.
  Toasts warn you at 80% and 95% usage, 85% context and 90% weekly usage.
- **Light follows your local time.** Night with stars, aurora and moon; sunrise and sunset
  alpenglow; bright day. The chat colours switch between light and dark with the sun.
- **Mountain ambience.** Wind, wolf howls, birds, yak bells, wind chimes, footsteps in the snow.
  It keeps playing when the app is in the background.
- A **Context / 5h usage / Week** meter row, and a **Sound** control (Off, Low, Med, High), above the prompt.

## Install

In Claude Code:

```
/plugin marketplace add sarveshhh-m/mount-everest
/plugin install mount-everest@mount-everest
/reload-plugins
```

Needs the desktop app with mods (backdrop shaders) available.

## Commands

| Command | What it does |
| --- | --- |
| `/scene <hour 0-23>` | Preview a time of day: `6` sunrise, `12` noon, `18` sunset, `22` night. `/scene auto` follows your clock. |
| `/snow <0-100>` | Preview snowfall at that context fill. `/snow auto` goes back to the real value. |
| `/sound off \| low \| medium \| high` | Mountain ambience volume (also the buttons above the prompt). |

## Notes

- The ambience is a generated 90-second loop (`sounds/everest.wav`): no recordings, no licensing issues.
  The mod plays it through the engine, so it is not tied to window focus.
- Run `/sound off` before `/reload-plugins`, then turn it on again, or the old loop may play under the new one.
- The mountain is a flat vector scene traced from a reference photo, drawn with a GPU shader on top.

MIT licensed.
