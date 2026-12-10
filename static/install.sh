#!/bin/sh
# This project-scoped stub deliberately performs no installation or network I/O.
# Production signed-repository configuration has not been approved or deployed.
printf '%s\n' \
  'FreeIDE automatic installation is currently unavailable.' \
  'Production GPG keys and signed repositories are not configured.' \
  'Download and verify the stable release manually:' \
  'https://free-ide.github.io/FreeIDE-Website/downloads/' \
  'This script made no system changes.' >&2
exit 1
