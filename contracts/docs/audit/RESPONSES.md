# Responses to the Olympix findings

Olympix reviews commit `<tagged commit>` (tag `audit-olympix-1`) of
`Agon-build/agon-contracts`. We answer every finding within 30 days of
receiving the results: a fix with its commit and the test that failed first,
or an acknowledgement with the reason.

Results received: `<date>`. Answers due: `<date + 30 days>`.

## BugPoCer findings

| Olympix ID | Severity | Title | Response | Fix commit | Test |
| --- | --- | --- | --- | --- | --- |
| | | | Fixed / Acknowledged | | `test_OLY_<id>_...` |

For each acknowledged finding, the reason goes below the table under its ID,
with what a user could lose and why the current behaviour stays.

## Mutation testing

| Mutant | File and line | Change | Caught before? | Response | Test |
| --- | --- | --- | --- | --- | --- |
| | | | No | New test / Equivalent (reason) | |

## Findings already open before Olympix

These were open after the Arc Studio review (`OLYMPIX_SUBMISSION.md`,
section 4). If Olympix reports the same issue, the answer here carries over.

| Arc Studio ID | Topic | Decision | Commit |
| --- | --- | --- | --- |
| F-02 | Arena request hash can be reserved by another participant | | |
| F-03 | Custom errors carry no values | | |
| F-05 | Payee after an identity transfer | | |
| F-14 | A pause postpones refund deadlines | | |
| F-15 | No maximum fee on `createJob` | | |

## Final state

Commit after all responses: `<commit>`. Test run: `<command>` on
`<date>`, `<passed> passed, <failed> failed`.
