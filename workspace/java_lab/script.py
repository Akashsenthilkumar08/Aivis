#!/usr/bin/env python3
"""
Prime Number Generator
----------------------
Generates all prime numbers up to a given limit `n`.

Run in Code Studio IDE:
    python3 prime_generator.py [limit]

If `limit` is omitted, the script will prompt for it.
"""

import sys
import math

def is_prime(num: int) -> bool:
    """Return True if `num` is a prime, else False."""
    if num < 2:
        return False
    if num == 2:
        return True
    if num % 2 == 0:          # eliminate even numbers > 2
        return False
    limit = int(math.isqrt(num))
    for divisor in range(3, limit + 1, 2):
        if num % divisor == 0:
            return False
    return True

def generate_primes(limit: int):
    """Yield prime numbers up to `limit` (inclusive)."""
    for candidate in range(2, limit + 1):
        if is_prime(candidate):
            yield candidate

def _parse_limit(raw: str) -> int:
    """Parse a user-supplied string into a valid positive int limit."""
    try:
        value = int(raw.strip())
    except (ValueError, TypeError):
        raise ValueError(f"'{raw}' is not a valid integer.")
    return value

def main():
    # ---------- Input ----------
    if len(sys.argv) > 1:
        raw = sys.argv[1]
    else:
        raw = input("Enter the upper limit (n): ").strip()

    try:
        limit = _parse_limit(raw)
    except ValueError as exc:
        print(f"⚠️  Invalid input: {exc}", file=sys.stderr)
        sys.exit(1)

    if limit < 2:
        print("⚠️  Please enter a limit of at least 2.", file=sys.stderr)
        sys.exit(1)

    # ---------- Generate ----------
    primes = list(generate_primes(limit))

    # ---------- Output ----------
    print(f"\nPrimes up to {limit}:")
    if not primes:
        print("  (none)")
    else:
        # Print primes in a wrapped grid of 10 per line.
        per_line = 10
        for i in range(0, len(primes), per_line):
            row = primes[i:i + per_line]
            print("  " + "  ".join(f"{p:<7}" for p in row))

    print(f"\n✅ Found {len(primes)} prime(s) up to {limit}.")

if __name__ == "__main__":
    main()
