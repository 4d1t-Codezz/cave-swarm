#!/bin/sh
# Runs caves $1..$2 in three low-priority processes.
for k in 0 1 2; do nice -n 19 node tools/dev/run.mjs $(seq $(($1+k)) 3 $2) & done; wait
