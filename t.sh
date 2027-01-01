#!/bin/bash
# short unit test report
node --test --test-reporter=tap tests/unit/*.test.js 2>&1 | grep -E "^\s*(not ok|# (tests|pass|fail))|error:|expected:|actual:|location:|^\s+(\+|-) " | grep -v "location: '.*test.js:1:1'" | head -${1:-70}
