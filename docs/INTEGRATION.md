# Git workflow, integration and testing

## 1. Branches

```
main ──●  baseline (tag: baseline)
       ├── feature/controller
       ├── feature/congestion-control
       ├── feature/fairness
       ├── feature/network-simulator
       └── feature/visualization
```

- `main` is the integration branch. It must always pass `npm test` and open in the browser.
  Nobody commits to it directly; changes arrive through pull requests.
- Each member works only on their own branch and only inside their own folder
  ([tools/ownership.json](../tools/ownership.json)). Before every push:

  ```bash
  npm test
  npm run check-ownership
  ```
- Short-lived extra branches are fine (`feature/network-simulator-red-queue`). Merge them into your feature branch.
- Shared interface changes use their own branch `shared/<topic>`, created from `main` (see [src/shared/README.md](../src/shared/README.md#changing-a-shared-interface)).

### First-time setup (each member)

```bash
git clone <repository-url> && cd <repository>
git switch feature/<your-module>
npm test               # 0 failures, about 50 TODO tests
npm start              # http://localhost:8080
```

### Daily loop

```bash
git switch feature/<your-module>
git pull                                 # teammates on the same branch, if any
git fetch origin && git merge origin/main   # pick up merged modules and shared changes
# ... work, commit small and often ...
npm test && npm run check-ownership
git push
```

Commit message style: `<module>: <what changed>`, e.g. `congestion: implement fast recovery window inflation`.

### Publishing the repository (first time, done by one person)

The baseline was created locally. If no remote exists yet, create an **empty** repository on GitHub/GitLab, then:

```bash
git remote add origin <repository-url>
git push -u origin main
git push origin --tags
git push -u origin feature/controller feature/congestion-control feature/fairness \
                   feature/network-simulator feature/visualization
```

Never force-push `main` or a teammate's branch. On the hosting site, protect `main`:
require a pull request, one approval, and no force pushes.

## 2. Pull requests

A pull request from `feature/<module>` to `main` is ready when:

- [ ] `npm test` has no failures, and the TODO tests your module finished are un-`todo`ed
- [ ] `npm run check-ownership` passes
- [ ] the module README's file table is up to date
- [ ] `/?real=<your module>` (plus the controller, unless you are the visualization) works in the browser for at least scenarios 1, 2 and 8
- [ ] one teammate has reviewed; for interface-heavy code, the consumer's owner reviews

Merge small, working increments (for example "Reno passes the unit tests") instead of one big merge at the end.

## 3. Integration order

Every module works against mocks, so the order is flexible. The recommended
path reduces risk because each step adds **one** real module:

| Step | Merge | Check in the browser | Then |
|---|---|---|---|
| 0 | visualization (continuously) | `/` (MockController) | – |
| 1 | controller | `/?real=controller` | set `controller: 'real'` in `integration.config.js`; un-`todo` *real controller + mock modules* |
| 2 | congestion | `/?real=controller,congestion` | set `congestion: 'real'`; un-`todo` *real controller + real congestion* |
| 3 | network | `/?real=controller,congestion,network` | set `network: 'real'`; un-`todo` *real controller + real network* |
| 4 | fairness | `/?real=all` | set `fairness: 'real'`; un-`todo` *all modules real* |
| 5 | – | all 8 scenarios × 1, 2, 4, 8 flows | tag `v1.0` |

`integration.config.js` belongs to the integration lead (Member 1). Flipping a
default to `'real'` is a one-line PR after the module is merged and tested.

### When integration breaks

1. Find the module: switch modules back to mocks one by one with the URL (`/?real=all&mock=network`).
2. Write a failing headless test in `tests/integration/` that reproduces the problem (use `createSimulation(...)` + `runUntil`).
3. If an interface was understood differently by two modules, fix `src/shared/README.md` **first**, then the code.

## 4. Test plan

### Automated (`npm test`)

| Level | Where | What |
|---|---|---|
| Contracts | `tests/shared/contracts.test.js` | Every implementation has every interface method |
| Architecture | `tests/shared/architecture.test.js` | Modules import only `shared/` and themselves |
| Shared | `tests/shared/*.test.js` | Config validation, scenarios, mocks, utilities |
| Unit | `tests/<module>/` | Each module alone (TODO tests = acceptance criteria) |
| Integration | `tests/integration/end-to-end.test.js` | Every scenario through `createSimulation`, mock → real step by step |

### Manual checks in the browser (with `/?real=all`)

| Scenario | Expected observation |
|---|---|
| 1 single flow | Exponential cwnd growth, a loss, then a regular sawtooth; utilisation close to 100% with a BDP-sized buffer |
| 2 equal RTT, 2/4/8 flows | Late flows catch up; Jain index rises towards 1; AIMD phase plot moves towards the fairness line |
| 3 different RTT | Shorter RTT gets more throughput (about ∝ 1/RTT); Jain clearly below 1 |
| 4 join / leave | Throughput re-divides after each change; the fair-share line steps |
| 5 loss 1% | Fast retransmits in the log; occasional timeouts (cwnd → 1); throughput below the loss-free case, near the Mathis estimate |
| 6 bandwidth change | Queue spike and losses after the drop; cwnd grows again after the increase; utilisation recovers |
| 7 buffer size | Tiny: low utilisation, many losses. BDP: high utilisation. Bloated: same throughput, much larger RTT and queue |
| 8 per device | Jain per flow ≈ 1 but Jain per host well below 1; device B gets about (N−1)/N of the link |
| Controls | Pause freezes time; step advances exactly one interval; reset restarts identically (same seed) |

Record the numbers you observe in the report: they are the project's results.
