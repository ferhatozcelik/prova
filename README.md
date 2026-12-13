# Prova

**Rehearse your Betaflight flight before you fly for real.**

Prova is a drone simulator that runs in the browser. It connects to your Betaflight flight controller, reads its real settings and flies with your own radio. Nothing to install.

**[Open Prova](https://ferhatozcelik.github.io/prova/)** · [Türkçe](README.tr.md)

> The interface is in Turkish.

## Features

- **Live link to your board.** Connects over Bluetooth or USB, reads the settings and streams the receiver channels. The real motors stay locked while connected.
- **Any controller.** Radios bound to the board's receiver, USB radios, gamepads and the keyboard.
- **Try settings safely.** Apply Betaflight CLI commands in the simulation first, then copy the CLI commands or press "Karta yaz" (write to board). Nothing is written without your confirmation.
- **Logs.** Events, flights and board telemetry, with CSV export. Logs stay in your browser.
- **Sim extras.** Auto takeoff and landing, wind and a sunset sky. Auto flight exists only in the simulator.

## Safety

> [!WARNING]
> **Remove the propellers before connecting the battery.**
> Before a real flight, unplug the board's USB and battery and plug them back in, otherwise the motors stay locked.

## Requirements

- Desktop **Chrome** or **Edge** to connect to the board (Web Bluetooth and Web Serial). Safari and iPhone are not supported.
- Built and tested with **Betaflight 4.5.5** on a **SpeedyBee F405 AIO**.
- Without a board you can still fly with a gamepad or the keyboard.

## Keyboard

| Key | Action |
|---|---|
| <kbd>Space</kbd> | Arm / disarm |
| <kbd>T</kbd> | Auto takeoff / landing |
| <kbd>W</kbd> <kbd>S</kbd> | Throttle |
| <kbd>A</kbd> <kbd>D</kbd> | Yaw |
| <kbd>↑</kbd> <kbd>↓</kbd> <kbd>←</kbd> <kbd>→</kbd> | Pitch and roll |
| <kbd>H</kbd> | Set throttle to hover |

## How realistic is it?

| | |
|---|---|
| **From the design** | Frame shape, 573 g weight, mass distribution, motor positions |
| **Ported from Betaflight 4.5** | Angle mode, PID, filters, throttle curve, motor mixer, tilt throttle compensation |
| **Estimated** | Motor thrust, drag, propeller inflow |
| **Not simulated** | Vibration, frame flex, battery sag, dynamic notch and RPM filters, anti-gravity |

A tune that flies well here is not guaranteed to fly well in the real world.

## Run locally

```sh
git clone https://github.com/ferhatozcelik/prova.git
cd prova
python3 -m http.server
```

Then open http://localhost:8000. Web Bluetooth and Web Serial need `localhost` or HTTPS.

## Project layout

| Path | Purpose |
|---|---|
| `js/sim.js` | Physics and flight control |
| `js/baglanti.js` | Bluetooth, USB, MSP and CLI |
| `js/kumanda.js` | USB controllers and keyboard |
| `js/sahne.js` | 3D scene |
| `js/kayit.js` | Logs |
| `tools/model_uret.py` | Builds `model/drone.glb` from Fusion export and STLs (Blender) |

## License

[GPL-3.0](LICENSE). Flight control math and protocol details are adapted from [Betaflight](https://github.com/betaflight/betaflight) (GPL-3.0). Prova is not affiliated with or endorsed by Betaflight.

Third party: [three.js](https://threejs.org) (MIT), [Barlow](https://github.com/jpt/barlow) font (SIL OFL 1.1).
