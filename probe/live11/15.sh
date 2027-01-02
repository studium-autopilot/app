#!/usr/bin/env bash
work=$1; cd $work/tap; sudo touch tap.py; sleep 3; tail -3 tap.log
