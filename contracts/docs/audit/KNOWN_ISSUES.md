# Known issues before external review

Found by our own reading during audit preparation (2026-11-26). Each gets a
fix with a test that failed first, or a recorded decision. The PRE IDs map to
F IDs once the Arc Studio review numbers its findings.

| ID | Severity (ours) | Contract | Issue | Plan |
| --- | --- | --- | --- | --- |
| PRE-01 | Medium | AgonProfileRegistry | `suspendProfile` accepts an Archived profile, and `reinstateProfile` then returns it to Active. Archiving is meant to be final (the function's own comment says "Archived stays archived"), but the admin can undo it in two steps | Fix: `suspendProfile` only from Active. Test `test_archived_profile_cannot_be_suspended_or_reinstated` |
| PRE-02 | High | AgonJobEscrowV2, AgonPrizeVault | Every payout is pushed with `safeTransfer`. If a provider, buyer, treasury or sponsor is blocklisted on Arc, the transfer reverts and the job or pool can never settle: `acceptSubmission`, `autoAccept`, `resolveDispute`, `claimRefundAfterRejection`, `exitStaleDispute`, `failJob`, `refundRemaining`, `refundUnpublished` all revert. A blocked treasury freezes every escrow settlement that carries a fee | Owner decision D3: a failed payout is credited to the address as a claimable balance and the job or pool still settles; add `withdrawCredit()`. Task 5 |
| PRE-03 | Low | AgonArena | Anyone can call `expireEvaluation` on a Submitted evaluation once `expiresAt` passes, even though the participant has already delivered and only the evaluator's score is missing. Pause also does not extend `expiresAt` | To decide: expire only Pending and Active, or let a Submitted evaluation wait for its score; or document as intended |
| PRE-04 | Low | AgonProfileRegistry | The constructor does not refuse a zero admin or a zero identity registry | Fix: revert on zero, like the other contracts |
| PRE-05 | Test gap | AgonJobEscrowV2, AgonArena | Their tests deploy the V1 registry, not the V2 registry they are deployed against | Task 6 moves them to V2 |
| PRE-06 | Test gap | All | No fuzz or invariant tests; branch coverage 24 to 56 percent; one gas test and three pause tests are fragile (see `BASELINE.md`) | Tasks 6 and 7 |
| PRE-07 | Product | AgonJobEscrowV2 | A rejected job's refund waits 7 days even when the provider agrees | Owner decision D4: add `acceptRejection(jobId)` for the provider. Task 5 |
