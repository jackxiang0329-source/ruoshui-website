import Lean

theorem om_valid (a b : Nat) : a + b = b + a := by
  exact Nat.add_comm a b

theorem om_logic (P Q : Prop) : P ∧ Q → Q ∧ P := by
  intro h
  exact And.intro h.2 h.1

theorem om_identity (n : Nat) : n = n := by rfl

#print axioms om_valid
#print axioms om_logic
#print axioms om_identity
