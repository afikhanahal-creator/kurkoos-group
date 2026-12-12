#!/bin/bash
# name src in out target_dur  (slow = target/(out-in))
mk(){ s=$(python3 -c "print(round($5/($4-$3),4))"); ./cut.sh $1 $2 $3 $4 $s; }
mk a1 part1 0.10  2.85  2.4
mk a2 part1 2.95  5.40  1.95
mk a3 part1 6.05  9.15  3.35
mk a4 part1 9.25  11.00 1.6
mk a5 part1 12.25 14.95 2.15
mk b1 part2 0.60  2.50  2.0
mk b2 part2 2.60  5.85  3.9
mk b3 part2 5.95  8.50  2.15
mk b4 part2 8.60  10.70 2.0
mk b5 part2 10.80 15.00 4.45
mk c1 part3 0.10  2.50  2.7
mk c2 part3 2.80  5.00  1.95
mk c3 part3 5.10  8.15  2.65
mk c4 part3 8.30  11.30 2.4
mk c5 part3 12.40 15.00 2.1
# d1: part4 0.30-1.98 + 2.42-10.80 (a second excavator flashes in between) -> 4.74 s, plain fps
mk d2 part4 10.80 12.30 2.26
mk d3 part4 12.45 15.00 2.6
