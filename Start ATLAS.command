#!/bin/bash
set -e
cd "$(dirname "$0")/gpt/atlas"
exec bash bin/local start
