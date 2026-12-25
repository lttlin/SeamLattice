'use strict'
function mismatch(a, b) {
  let d = 0
  for (let i = 0; i < a.length; i += 4)
    for (let c = 0; c < 3; c++)
      d += Math.abs(a[i + c] * a[i + 3] - b[i + c] * b[i + 3]) / 255
  return (d / (a.length * 0.75)).toFixed(1)
}
if (typeof module !== 'undefined') module.exports = { mismatch }
