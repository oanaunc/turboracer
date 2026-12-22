#!/bin/sh
# Headless Blender with scripts in opened files disabled.
exec /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --disable-autoexec "$@"
