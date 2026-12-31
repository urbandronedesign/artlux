# Maths: single nodes or one formula

- One step: the single node (`multiply`, `add` ...). One range into another: always `map-range`.
- Three or more steps in a row with ONE result: `formula`. Two steps: either one.
- The person wants to see or turn each step, or a value between is needed elsewhere: single nodes.
- Never rebuild maths that is there and works.

`formula`: set Formula to "A * B + C". Wire or write A, B, C, D.

- Only A B C D and pi. No time, no chance: wire `stopwatch`, `lfo` or `random` into A.
- `+ - * / % ^ ( )`, `< <= > >= = <>`, `and or not`. Yes is 1, no is 0.
- abs floor ceil round sqrt sin cos: one value. sin and cos take turns: degrees / 360.
- min max: 2 to 8 values. mix(from, to, amount), clamp(x, low, high), smooth(x, low, high), if(test, yes, no)
- A list on A gives a list.

| Wish | Formula | Example |
|---|---|---|
| average of three | (A + B + C) / 3 | 2, 4, 6 -> 4 |
| price, a tenth less above 50 | if(A * B > 50, A * B * 0.9, A * B) | 20, 3 -> 54 |
| breathe around a size | A + B * sin(C) | 100, 20, 0.25 -> 120 |
| seconds left after whole minutes | floor(A) % 60 | 125.4 -> 5 |
| copies in a row, middle at 0 | (A - (B - 1) / 2) * C | 0, 1, 2; 3, 120 -> -120, 0, 120 |
| on only between two numbers | A > B and A < C | 5, 2, 8 -> 1 |

Mistakes: 2A (write 2 * A), 0,5 (write 0.5), a ? b : c (write if), sin of degrees (divide by 360), names such as Speed (wire it into A, write A). A formula that cannot be read is refused, and the answer says why.
