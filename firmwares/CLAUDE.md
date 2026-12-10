# Firmware version (`arduino/uno-r3/`, VM core in `vm/`)

A board reporting a firmware older than `SHIPPED_FIRMWARE_VERSION`
(`src/hardware/arduino/remote-io/firmware-version.ts`) is offered an update when it is linked. Any
change to the firmware (sketch, VM core, protocol commands) must reach the boards: whether to
increment the version depends on whether the current one is deployed (root `CLAUDE.md`,
"Versioned artifacts"). A board already flashed with a development build of the same version is
not offered the update; the developer handles that by hand.

Bumping means changing together `FIRMWARE_VERSION` in the sketch and `SHIPPED_FIRMWARE_VERSION`,
then rebuilding the precompiled hex with `arduino/build-uno-r3.sh` (a test checks that all three
agree). After **any** firmware change, rebuild the hex even when the version stays the same.
