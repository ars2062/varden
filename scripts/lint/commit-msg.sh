#!/bin/sh
# Conventional commit with an optional scope (see docs/conventions/git.md).
scopes='app|core|ci'
types='build|chore|ci|docs|feat|fix|perf|refactor|revert|style|test'
subject=$(head -n1 "$1")

echo "$subject" | grep -qE "^(Merge|Revert|fixup!|squash!) " && exit 0
echo "$subject" | grep -qE "^($types)(\(($scopes)\))?!?: .+" && exit 0

echo "Invalid commit message: $subject"
echo "Expected: <type>(<scope>)?: <subject>"
echo "  types:  $types"
echo "  scopes: $scopes"
exit 1
