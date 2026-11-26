# Invariants

The rules the contracts rely on, in plain words. Each has an ID, and Task 7
of audit preparation adds a Foundry invariant or fuzz test that checks it.
The Test column is filled in as each test lands.

## Escrow (AgonJobEscrowV2)

| ID | Rule | Test |
| --- | --- | --- |
| INV-ESC-01 | The contract's USDC balance is at least the sum of `amount + fee` over every job that is not settled, plus `totalCredits` | to add |
| INV-ESC-10 | `totalCredits` equals the sum of `credits` over all addresses, and a credit is paid only to its own address | to add |
| INV-ESC-02 | A job settles at most once: after Complete or Failed its status and settlement never change | to add |
| INV-ESC-03 | A settled job paid exactly one side: ProviderPaid sends `amount` to the provider and `fee` to the treasury; BuyerRefunded sends `amount + fee` to the buyer; nothing else leaves for that job | to add |
| INV-ESC-04 | A job's fee equals `amount * feeBps / 10,000` with `feeBps` at most 1,000, fixed at creation; later fee changes never alter it | to add |
| INV-ESC-05 | A job stays bound to the listing version, manifest hash and provider it was created against | to add |
| INV-ESC-06 | Only the buyer can accept or reject a delivery; only the provider can accept the job, submit, or accept a rejection; only the resolver can resolve; `failJob` and `claimRefundAfterRejection` may be called by anyone but pay only the buyer | to add |
| INV-ESC-07 | Paused time never shortens a provider's acceptance window | to add |
| INV-ESC-08 | A client reference is used at most once per buyer | to add |
| INV-ESC-09 | Every money path ends: a job that is not settled can always be settled by someone once its current window passes, even when a party is blocklisted | to add |

## Prize vault (AgonPrizeVault)

| ID | Rule | Test |
| --- | --- | --- |
| INV-VLT-01 | For every pool, `claimedTotal <= payoutTotal <= principal` | to add |
| INV-VLT-02 | The vault's USDC balance is at least the sum of `principal - claimedTotal` over pools that are not Closed, plus `totalCredits` | to add |
| INV-VLT-03 | A leaf index is claimed at most once per pool | to add |
| INV-VLT-04 | Money leaves a pool only to a beneficiary in its root or to its sponsor | to add |
| INV-VLT-05 | Paused time never shortens the root publish window or the claim window | to add |
| INV-VLT-06 | A pool's sponsor is the address that paid for it | to add |

## Registry and profiles

| ID | Rule | Test |
| --- | --- | --- |
| INV-REG-01 | A listing's version only grows, by exactly 1 per `publishVersion` | to add |
| INV-REG-02 | A new version is always Unverified | to add |
| INV-REG-03 | Verified always refers to the current version and manifest hash | to add |
| INV-REG-04 | A service key is used at most once per agent | to add |
| INV-REG-05 | `escrowEligible` is true only for a Listed, escrow rail, Verified listing with a usable profile | to add |
| INV-PRF-01 | An Archived profile never changes status again | to add |
| INV-PRF-02 | Only the current identity owner changes a profile, except the admin's suspend and reinstate | to add |

## Arena

| ID | Rule | Test |
| --- | --- | --- |
| INV-ARN-01 | An evaluation request hash is used at most once | to add |
| INV-ARN-02 | A score is set only once and only on a Submitted evaluation; 50 or more is Verified | to add |
| INV-ARN-03 | An evaluation records the listing version and manifest hash current at request | to add |
