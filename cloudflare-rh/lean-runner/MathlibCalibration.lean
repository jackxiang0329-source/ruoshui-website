import Mathlib

theorem om_ring (a b : ℝ) : (a + b)^2 = a^2 + 2*a*b + b^2 := by ring
theorem om_order (a b : ℝ) : 2*a*b ≤ a^2 + b^2 := by nlinarith [sq_nonneg (a-b)]
theorem om_prime : Nat.Prime 97 := by norm_num

#print axioms om_ring
#print axioms om_order
#print axioms om_prime
