# crypto-lab-silent-tally

## What It Is

silent-tally is a browser demo of **Multi-Party Computation (MPC)** for secure
summation, built on **Shamir Secret Sharing**, **GF(p) arithmetic** over the
Mersenne prime $p = 2^{61}-1$, **additive homomorphism**, and **Lagrange
interpolation**.

It solves a concrete problem: computing a combined clinical-trial enrollment
total across five hospitals by exchanging shares of their counts. The classroom
view shows all five inputs on one screen. Locking an input confirms the value
used in the tally. In the protocol, each hospital keeps its input on its own device.
The protocol is threshold MPC with $t = 3,\ n = 5$ — fewer than three shares
cannot reconstruct a secret. The privacy guarantee demonstrated here is
**information-theoretic** for the underlying sharing model: with fewer than $t$
shares and independently uniform polynomial coefficients, the observed shares
have the same likelihood for every eligible candidate secret. They therefore
leave the attacker's prior distribution unchanged; this is not a claim that the
prior itself is uniform.

Below the exhibits, a Python **Challenge** lets you write the coalition attack of
Exhibit 6 yourself: your program recruits three hospitals, puts their shares of a
victim's polynomial together and returns the victim's count, and the page measures
how often it wins over fresh games.

## When to Use It

- When multiple organizations must publish a designated aggregate without
  reconstructing individual inputs — additive homomorphism computes the sum from shares.
- When you need **threshold trust** rather than a single trusted server —
  reconstruction requires at least $t$ participants to cooperate.
- For **education or prototyping** that needs concrete Shamir and Lagrange
  mechanics in the browser, with real share generation and interpolation on view.
- **Not** for production-critical deployments without an external audit — this is
  a demo implementation, not an audited system.

## Live Demo

**[systemslibrarian.github.io/crypto-lab-silent-tally](https://systemslibrarian.github.io/crypto-lab-silent-tally/)**

The demo walks through six exhibits — from why a central aggregator fails,
through private input, secret sharing, the share-distribution matrix, and
homomorphic computation, to a coalition attack. You can edit each hospital's
enrollment value, step through the protocol with the on-screen buttons or the
**← / →** arrow keys, and watch the designated total get reconstructed without
the protocol reconstructing an individual input. The classroom view itself shows
all inputs and intermediates, and the total can imply facts about an input when
combined with outside knowledge.

## What Can Go Wrong

- Collusion of $t$ or more parties reconstructs any secret — the threshold is only
  as strong as the assumption that fewer than $t$ participants cooperate.
- The privacy guarantee is information-theoretic only for the sharing model; this
  demo simulates all five parties in one browser tab and implements no secure
  channels, authentication, or malicious-party defenses.
- It assumes semi-honest parties — a malicious participant can submit inconsistent
  or out-of-range shares to corrupt the tally undetected, since there is no
  verifiable secret sharing here.
- Weak randomness breaks privacy — polynomial coefficients must come from a CSPRNG
  (`getrandom`), never `Math.random`, or the shares can leak the secret.
- Field-range limits — all arithmetic is mod $p = 2^{61}-1$; inputs or totals that
  exceed the field wrap around, so values must stay within range.

## Real-World Usage

- Privacy-preserving aggregate statistics — combining counts or totals across
  organizations (clinical trials, salary surveys, ad measurement) without the
  protocol reconstructing a single party's input.
- Shamir Secret Sharing for key management — splitting master keys, HSM backups,
  and root-of-trust material into $t$-of-$n$ shares.
- Threshold custody — distributing control of high-value secrets (cryptocurrency
  keys, signing keys) so no single holder can act alone.
- MPC frameworks — additive secret sharing is a core building block in production
  secure-computation systems for joint analytics.

## How to Run Locally

```bash
git clone https://github.com/systemslibrarian/crypto-lab-silent-tally
cd crypto-lab-silent-tally
npm install
npm run dev
npm test           # Python kit tests, then GF(p) / Shamir and Challenge unit tests
npm run test:e2e   # Playwright: functional claims + WCAG 2.1 AA gate
```

`npm run test:e2e` (and `test:a11y`, the same run) builds first and serves the
production bundle, so what is driven is what ships.

**Functional browser gate:** `e2e/claims.spec.ts` walks all six exhibits and asserts the
numbers each one puts on screen — checked against each other, not against constants. The
reconstructed total must equal the enrollments actually entered, and the cross-check panel
must add them up the same way; every party's local sum expansion must be exactly the
share-matrix column it claims to be summing, and the homomorphism walk-through must show
that same column and land on that same $T_k$; every 3-subset of local sums must reconstruct
the identical total, while two must leave it undetermined and four must be called
redundant; and the coalition boundary must follow the information available — below
$t = 3$ its low-degree interpolation is only one indistinguishable candidate even if
it happens to equal the secret, while at or above $t$ it must reconstruct to the digit,
for the counts the learner entered rather than the seeded ones. Every failure path is
asserted to reach its state *and* name its cause:
out-of-range enrollments that cannot be locked, the gated Next button, the sub-threshold
reconstruction, and the coalition cap that keeps the victim outside. Uncaught page
exceptions fail the run.

## How the Protocol Works

Each hospital $i$ holds a secret $s_i$, samples $a_{i,1}$ and $a_{i,2}$
independently and uniformly from the field, and builds a polynomial of degree at most two

$$f_i(x) = s_i + a_{i,1}x + a_{i,2}x^2 \pmod p, \qquad f_i(0) = s_i$$

It distributes shares $f_i(1), \dots, f_i(5)$ — one to each party. Because Shamir
sharing is **additively homomorphic**, each party $j$ can locally sum the shares
it received:

$$T_j = \sum_i f_i(j)$$

The set $\{T_1, \dots, T_5\}$ is itself a valid Shamir sharing of
$\sum_i s_i$, because polynomial evaluation is linear:
$(f_1 + \dots + f_5)(j) = T_j$ and $(f_1 + \dots + f_5)(0) = \sum_i s_i$.
Exhibit 5 makes this concrete — it lines up the five summed shares at any
$x = k$ against the summed secrets, so you can *see* that $T_k$ is a share of the
total rather than take it on faith. Once all five hospitals have shared their
inputs, any $t = 3$ of those local sums reconstruct the designated grand total via
Lagrange interpolation at $x = 0$ without reconstructing an individual input. A live 3-of-5
chooser lets you confirm every valid subset yields the same total, while any 2
leave it undetermined. The threshold covers a hospital that goes offline *after*
sharing — its shares are already inside the others' local sums — not one that
never submits a count: an input that was never shared is in no local sum.

With only $t - 1 = 2$ shares, the secret is information-theoretically hidden:
for *every* candidate $f(0)$ in $\mathrm{GF}(p)$ there is exactly one polynomial
of degree at most two through those two points. Because the two nonconstant
coefficients were sampled independently and uniformly, the observed pair has
the same conditional likelihood under every eligible candidate. The posterior
therefore equals the prior; candidates are equally probable only when the prior
was uniform. Exhibit 6 draws a sample of these curves for real.

Because the live shares are ~19-digit elements of $\mathrm{GF}(2^{61}-1)$ that
plot as meaningless noise on a linear axis, Exhibit 3 illustrates the *shape* of
a degree-2 sharing over a toy prime $p = 97$ (secret $s = 8$,
$f(x) = 8 + 2x + x^2$), where the five share points sit exactly on a visible
parabola with $f(0)$ marked. This is the identical Shamir math shrunk for
drawing — the running protocol still operates over $2^{61}-1$, and the toy
illustration is unit-tested for correctness (`src-ts/toyfield.test.ts`).

## Architecture

```
┌─────────────────────────┐      ┌──────────────────────────────┐
│  Rust core (src/lib.rs)  │      │  TypeScript UI (src-ts/)       │
│  • GF(2^61-1) arithmetic │ wasm │  • main.ts  — shell / nav      │
│  • Shamir share gen      ├─────▶│  • exhibits/ — six exhibits    │
│  • Lagrange interpolate  │      │  • field.ts — pure-TS mirror   │
│  → compiled with         │      │  • Tailwind CSS, Vite bundler  │
│    wasm-pack             │      └──────────────────────────────┘
└─────────────────────────┘
```

The field math lives in two deliberately mirrored places:

- **`src/lib.rs`** — the Rust/WASM core the app runs in production.
- **`src-ts/field.ts`** — a pure-TypeScript reference, used by the UI for derived
  display values and **unit-tested in Node** with shared test vectors so the two
  implementations can't silently drift.

**Tech stack:** Rust + `wasm-bindgen` · `getrandom` (CSPRNG) · TypeScript · Vite
· Tailwind CSS v4 · Vitest · GitHub Actions → GitHub Pages.

## Exhibits

| # | Exhibit | What it shows |
|---|---------|---------------|
| 1 | The Problem | Why a central aggregator fails, and what MPC offers instead |
| 2 | Private Input | Each hospital locks in its enrollment count locally |
| 3 | Secret Sharing | Each secret split via a polynomial of degree at most two with independently uniform coefficients over GF(p); a field wrap-around primer and an honest toy-field (p=97) parabola illustrate the algebra |
| 4 | Distribution | The 5×5 share matrix — who sends what to whom |
| 5 | Computation & Reconstruction | Additive homomorphism made visible (adding shares at x=k *is* evaluating the summed polynomial), plus a 3-of-5 chooser proving every valid subset reconstructs the same total — and 2 cannot |
| 6 | Coalition Attack | Build a coalition of 1–4 hospitals and Lagrange-interpolate their *actual* shares of a victim's polynomial. Below t = 3 the result is labeled as one candidate among a field of equally consistent secrets (and alternatives are drawn as real polynomials); at t = 3 it reconstructs the victim's count to the digit. |
| — | Challenge | Write the coalition attack yourself in Python and measure it over fresh games (see below). |

## Challenge: recover a count with a coalition

The panel below the exhibits runs your Python in the page (Pyodide). Every game invents
five enrollment counts from 1 to 9,999 for Hospital 1 to Hospital 5 (no names), picks one
of them as the victim, and shares every count with the lab's own `generate_shares` from the
Rust core: threshold 3 of 5 over GF(2^61 − 1), new random coefficients in every game.

- **Your program receives** `oracle.info()` (free, at most 8 calls): the victim's number,
  `hospitals` = 5, `threshold` = 3, `recruit_limit` = 3 and the prime as a string of digits.
  `oracle.recruit(h)` (at most 3 calls) adds Hospital h to the coalition and returns what
  Hospital h received: its own `count`, `received` (the 5 shares sent to it, as strings of digits;
  `received[i - 1]` came from Hospital i) and its `local_sum`. The victim never joins, and a
  hospital joins only once. A broken rule ends the game as an error, never as a win.
- **It returns** `def recover(oracle) -> int:` the victim's count as a whole number.
- **It wins** when the coalition has at least 3 hospitals *and* the number is the victim's
  count. Each part is judged and explained on its own. A right number from fewer than 3
  hospitals is a guess, because every count fits fewer than 3 shares equally well, so it
  does not count.
- **Predicted results:** the worked answer (three hospitals other than the victim, Lagrange
  interpolation of their shares of the victim's polynomial at x = 0) wins 100% of games.
  The starter recruits nobody and returns 0, so it wins none. The control interpolates the
  local sums instead, gets the trial total and wins none. A coalition of two can never win.
  A program without the idea wins at most about 1 game in 5,000 (19,997 / 9,999²).
- **Source:** the interpolation is `derive_interpolating_value` and
  `polynomial_interpolate_constant` of [RFC 9591](https://datatracker.ietf.org/doc/html/rfc9591), Section 4.2 and Appendix C.1.1; the sharing
  is `secret_share_shard` of Appendix C.1. The threshold rule is the one in Shamir's
  [How to share a secret](https://doi.org/10.1145/359168.359176) (1979).
- **Take-home kit:** the page offers `silent-tally-python-kit.zip`, the `python/` folder of
  this repository. It plays the same game with the standard library only (Python 3.10 or
  newer): `python3 run_game.py starters/coalition.py`. It holds the starter, the worked
  answer, `oracle.py`, `run_game.py`, a fixture computed by a separate script with exact
  rational interpolation, and its own tests.

The game is `src/challenge/coalition-recovery.ts` with its tests next to it, the panel is
`src/student-challenge.ts`, and `scripts/challenge-mutations.mjs` lists 51 deliberate
mistakes that the tests must catch (`npm run test:challenge-mutations`).

## Testing

All checks below run in CI and gate every deploy:

```bash
cargo fmt --check                          # Rust formatting
cargo clippy --all-targets -- -D warnings  # Rust lints
cargo test                                 # Rust core (field, Shamir, Lagrange)
npx tsc --noEmit                           # TypeScript typecheck
npm test                                   # Python kit, then Vitest (field reference and Challenge)
```

The Rust and TypeScript suites share test vectors — including all $\binom{5}{3}$
reconstruction subsets, additive homomorphism, edge-case secrets, and a
constructive proof that two shares add no information about the secret beyond the prior.

Building the WASM core needs the Rust toolchain and `wasm-pack`
(`cargo install wasm-pack`); run `npm run wasm` to build the Rust core into
`pkg/` after Rust changes. No environment variables are required.

## Build & Verify

```bash
npm run wasm                       # build the Rust core into pkg/; the build and the unit tests need it
npx tsc --noEmit                   # TypeScript typecheck
npm test                           # Python kit: 10 tests; Vitest: 29 tests in 3 files; publish request: 3 tests
cargo test                         # Rust core: 20 tests
npm run test:e2e                   # Playwright: 30 tests in 3 files (claims, WCAG gate, Challenge)
npm run test:challenge-mutations   # 51 deliberate mistakes in the Challenge game, all must be caught
```

## Security Notes

- Polynomial coefficients come from a **cryptographically secure RNG**
  (`getrandom`), not `Math.random`. Sampling keeps 61 random bits and rejects
  the value $p$, giving every field element the same probability; reducing an
  arbitrary 64-bit draw modulo $p$ would introduce a small bias.
- The privacy guarantee is **information-theoretic for the sharing model** — but
  this demo simulates all five parties in one browser tab and does **not**
  implement secure channels, authentication, or malicious-party defenses.
- The model protects against disclosure beyond coalition members' own inputs and
  shares and the designated aggregate. The aggregate itself can reveal information
  about an input, especially when other inputs or side information are known.
- It is an educational artifact. **Do not** use it to protect real data without a
  proper, audited implementation.

## Primary Sources

- [Shamir, “How to Share a Secret” (1979)](https://hdl.handle.net/1721.1/148961) — the $k$-of-$n$ polynomial sharing construction and its sub-threshold secrecy statement.
- [Ben-Or, Goldwasser and Wigderson, “Completeness Theorems for Non-Cryptographic Fault-Tolerant Distributed Computation” (1988)](https://doi.org/10.1145/62212.62213) — information-theoretic MPC privacy is defined relative to the function value and the corruption model.
- [Chaum, Crépeau and Damgård, “Multiparty Unconditionally Secure Protocols” (1988)](https://crypto.cs.mcgill.ca/~crepeau/PDFx/ASPUBLISHED/CCD88A.pdf) — explicitly notes that the function output inherently reveals some information and states the channel and honesty assumptions.
- [Corrigan-Gibbs and Boneh, “Prio” (NSDI 2017)](https://www.usenix.org/conference/nsdi17/technical-sessions/presentation/corrigan-gibbs) — a deployed-style aggregate-statistics model that limits privacy to what can be inferred from the designated aggregate.
- [WCAG 2.2, Keyboard (2.1.1)](https://www.w3.org/TR/WCAG22/#keyboard) and [Focus Order (2.4.3)](https://www.w3.org/TR/WCAG22/#focus-order) — the keyboard and focus requirements exercised by the matrix and enrollment controls.

## License

[MIT](./LICENSE) © 2026 Paul Clark

---

*Part of the [Crypto Lab](https://crypto-lab.systemslibrarian.dev/) suite.*

*"So whether you eat or drink or whatever you do, do it all for the glory of God." — 1 Corinthians 10:31*

## Publishing requests

`npm run deploy` requests the existing `deploy.yml` workflow at `main`.
The workflow retains Rust, WASM, TypeScript, unit, production-build and browser gates.
A successful request is not evidence of successful publication; inspect the run
and actual public application separately. Failed requests retain their nonzero status.

## Further reading

<!-- BEGIN GENERATED FURTHER READING -->

The research papers and specifications behind this lab: where each construction comes from, the attacks and analyses that test it, and the standards it follows. Each note says what that source adds to this lab.

- **Secret-sharing construction.** Adi Shamir. How to share a secret. Communications of the ACM 22(11), 1979, pp. 612–613. [doi:10.1145/359168.359176](https://doi.org/10.1145/359168.359176). The original Shamir construction underlying the threshold-sharing model.
- **Information-theoretic MPC foundation.** Michael Ben-Or, Shafi Goldwasser, Avi Wigderson. Completeness theorems for non-cryptographic fault-tolerant distributed computation. STOC 1988, ACM, pp. 1–10, 1988. [doi:10.1145/62212.62213](https://doi.org/10.1145/62212.62213). Seminal information-theoretic MPC construction and security model for computing on shared values. Read its passive and active settings separately: the lab implements linear secure summation, not the paper’s general multiplication protocol or active-security machinery.
- **Unconditionally secure MPC construction.** David Chaum, Claude Crépeau, Ivan Damgård. Multiparty unconditionally secure protocols. STOC 1988, ACM, pp. 11–19, 1988. [doi:10.1145/62212.62214](https://doi.org/10.1145/62212.62214). Independent original construction of unconditionally secure multiparty computation with private authenticated channels and an honest-majority condition. The lab’s three-of-five sharing privacy threshold does not itself provide those active-protocol guarantees.
- **Linear sharing and general MPC.** Ronald Cramer, Ivan Damgård, Ueli Maurer. General Secure Multi-party Computation from any Linear Secret-Sharing Scheme. EUROCRYPT 2000, LNCS 1807, pp. 316–334, 2000. [doi:10.1007/3-540-45539-6_22](https://doi.org/10.1007/3-540-45539-6_22). Connects linear secret-sharing access structures with general secure computation. It places the lab’s addition of Shamir shares in a broader construction framework; the teaching tally does not implement a general MPC compiler.
- **Cheating shareholders.** Martin Tompa, Heather Woll. How to share a secret with cheaters. Advances in Cryptology — CRYPTO ’86, LNCS 263, pp. 261–265, 1987. [doi:10.1007/3-540-47721-7_20](https://doi.org/10.1007/3-540-47721-7_20). On sharing a secret when some of the shareholders cheat, as its title says. This lab assumes semi-honest hospitals: as its README notes, a hospital that sends inconsistent shares can corrupt the tally, and nothing in the protocol shown here would catch it.
- **Verifiable secret sharing.** Paul Feldman. A practical scheme for non-interactive verifiable secret sharing. 28th Annual Symposium on Foundations of Computer Science (FOCS), IEEE, 1987, pp. 427–438. [doi:10.1109/SFCS.1987.4](https://doi.org/10.1109/SFCS.1987.4). An efficient, non-interactive protocol for verifiable secret sharing (VSS), which the paper calls a fundamental tool of cryptography and distributed computing. This lab has no such check: every hospital is trusted to send shares of a single polynomial, the gap that the VSS Gate lab closes.
- **Survey of secure aggregation.** Mohamad Mansouri, Melek Önen, Wafa Ben Jaballah, Mauro Conti. SoK: Secure Aggregation Based on Cryptographic Schemes for Federated Learning. Proceedings on Privacy Enhancing Technologies 2023(1), pp. 140–157, 2023. [doi:10.56553/popets-2023-0009](https://doi.org/10.56553/popets-2023-0009). Defines secure aggregation, computing the sum of data from many sources without disclosing the individual inputs, and sorts the cryptographic solutions into categories, with federated learning as its focus. The five-hospital tally of this lab is a small instance of that problem.
- **Attack on secure aggregation in practice.** Dario Pasquini, Danilo Francati, Giuseppe Ateniese. Eluding Secure Aggregation in Federated Learning via Model Inconsistency. ACM CCS 2022, pp. 2429–2443, 2022. [doi:10.1145/3548606.3560557](https://doi.org/10.1145/3548606.3560557). Two attacks in which a malicious federated-learning server infers information about individual users’ private training data although secure aggregation is in place, by exploiting its incorrect use and missing parameter validation. Read it with Exhibits 1 and 5: a secure sum hides the inputs only as far as the designated result and the protocol around it allow.

<!-- END GENERATED FURTHER READING -->

The page and this list share `src/reading.json`, and the Related demos below come from `src/related.json`. Run `npm run reading:write` in the application directory after editing either; the build runs `npm run reading:check`. [The verification record](docs/doi-verification.json) records bibliographic metadata and editions. Existing cryptographic code and dated research claims are unchanged.

## Related demos

<!-- BEGIN GENERATED RELATED DEMOS -->

- [Shamir Gate](https://systemslibrarian.github.io/crypto-lab-shamir-gate/)
- [VSS Gate](https://systemslibrarian.github.io/crypto-lab-vss-gate/)
- [Paillier Gate](https://systemslibrarian.github.io/crypto-lab-paillier-gate/)
- [Threshold Decrypt](https://systemslibrarian.github.io/crypto-lab-threshold-decrypt/)
- [FROST Threshold](https://systemslibrarian.github.io/crypto-lab-frost-threshold/)

<!-- END GENERATED RELATED DEMOS -->
