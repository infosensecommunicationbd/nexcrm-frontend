/*
 * lib/generator.js
 * Cryptographically-strong password generator. Global NexGen.
 * Uses crypto.getRandomValues with rejection sampling (no modulo bias) and
 * guarantees at least one character from every enabled set.
 */
(function (root) {
  'use strict';

  var SETS = {
    upper: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
    lower: 'abcdefghijklmnopqrstuvwxyz',
    digits: '0123456789',
    symbols: '!@#$%^&*()-_=+'
  };

  // Unbiased random integer in [0, max) using rejection sampling.
  function randInt(max) {
    if (max <= 0) return 0;
    var limit = Math.floor(0x100000000 / max) * max;
    var buf = new Uint32Array(1);
    var x;
    do {
      crypto.getRandomValues(buf);
      x = buf[0];
    } while (x >= limit);
    return x % max;
  }

  function pick(chars) {
    return chars.charAt(randInt(chars.length));
  }

  // Fisher-Yates shuffle of an array using the unbiased randInt.
  function shuffle(arr) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = randInt(i + 1);
      var tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  function generate(opts) {
    opts = opts || {};
    var length = parseInt(opts.length, 10);
    if (isNaN(length) || length < 8) length = 16;
    if (length > 64) length = 64;

    var enabled = [];
    if (opts.upper) enabled.push(SETS.upper);
    if (opts.lower) enabled.push(SETS.lower);
    if (opts.digits) enabled.push(SETS.digits);
    if (opts.symbols) enabled.push(SETS.symbols);

    // Default to lower+upper+digits if nothing selected.
    if (enabled.length === 0) {
      enabled.push(SETS.lower, SETS.upper, SETS.digits);
    }

    var pool = enabled.join('');
    var out = [];

    // Guarantee one from each enabled set (only if length allows).
    for (var i = 0; i < enabled.length && i < length; i++) {
      out.push(pick(enabled[i]));
    }

    // Fill the rest from the full pool.
    while (out.length < length) {
      out.push(pick(pool));
    }

    return shuffle(out).join('');
  }

  root.NexGen = {
    SETS: SETS,
    generate: generate
  };
})(typeof self !== 'undefined' ? self : (typeof globalThis !== 'undefined' ? globalThis : this));
