#!/usr/bin/env bash
# Append one row to the decision log: log.sh <phase> <decision> <why> <evidence> <result>
printf '%s\t%s\t%s\t%s\t%s\t%s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$1" "$2" "$3" "$4" "$5" >> "$(dirname "$0")/../docs/decisions.tsv"
