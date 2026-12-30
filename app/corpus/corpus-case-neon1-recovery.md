# Recovery, timed and tested (https://neon1.tech/knowledge/case-studies/neon1-recovery/)

Recovery targets for the client portal's data, and a timed restore to test them.

*neon1 · recovery*

neon1 as its own client, 2026

**~5 min** recovery point

| | In short |
|---|---|
| **Needs** | Get the portal's records and files back after damage or loss. |
| **Execute** | Point-in-time recovery, daily backups, and a copy in a second account. |
| **Observe** | A timed test restore brought every file back. |
| **Normalize** | Targets and steps are written down. |

A project in [how neon1 runs itself](https://neon1.tech/knowledge/case-studies/neon1-runs-itself/). neon1 is the client.

## Needs

For the records and files in [neon1's client portal](https://neon1.tech/knowledge/case-studies/neon1-client-portal/):

| Need | Target |
|---|---|
| Recovery point (RPO), the most recent work at risk | About 5 minutes for records, with point-in-time recovery. 1 day for files, or for anything restored from the daily backup |
| Recovery time (RTO) for damaged data | 4 hours |
| Recovery time (RTO) for a lost table or file store | 1 day |

These are aims neon1 sets for itself, not a promise to clients. Recovery time counts from when neon1 starts on it.

## Execute

- Point-in-time recovery reaches back 35 days.
- AWS Backup takes a daily backup, kept 35 days, with a copy in a second AWS account.
- The setup is defined in Terraform, and the restore steps are written down.

## Observe

A full restore from backup on December 29, 2026, using a development copy with test data:

| Restored | Size | Time |
|---|---|---|
| The portal's table | 289,594 rows, 104 MB | 8 min 9 s |
| Files | 300 files, 368 MB | 16 min 21 s |

Every file came back, the 25 compared matched byte for byte, and 65 pages opened from the restored copy without a failure. The times cover the restore step alone.

On December 30, 2026, the portal's production table was restored from the copy in the second account. Every row matched the copy, and the restored table was deleted afterward.

## Normalize

A restore is run and timed, not assumed, and its result is recorded beside the targets.
