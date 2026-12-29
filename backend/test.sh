#!/usr/bin/env bash
# Builds an empty shopdb_test from the migrations, runs the backend tests on it, and drops it.
# Run from the repo root:   bash backend/test.sh [Maven options, such as -Dtest=AuthTest]
set -euo pipefail
trap 'bash db/test-db.sh drop' EXIT
bash db/test-db.sh create | tail -1
rm -rf backend/target/surefire-reports
(cd backend && mvn -q test "$@") && echo "Backend tests passed: $(cat backend/target/surefire-reports/*.txt | awk -F'[:,]' '/Tests run/ {n+=$2} END {print n}')"
