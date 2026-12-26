# Runbook: backups

For technical support. **DRAFT:** no server exists (D17), and ICF Nigeria has agreed neither the times below nor how long backups are kept (D20, D21). Practised on one computer with invented data: see the [rehearsal](../evidence/p36/operations.md).

## What a backup is

A folder such as `icf-production-20270115T010000Z-k3x9ab`. It holds every record and every private file of one moment, encrypted with AES-256-GCM. `about.json` can be read without the key and says only when, how many files and how large.

Backups hold records and files. They do not hold the settings and secrets of the server, or the program, which is in the source code.

## The key

**Without `BACKUP_KEY` no backup can ever be opened. Nobody can recover it, and that includes the developer.**

1. Make one for each environment: `openssl rand -hex 32`.
2. **Two named people** each keep a copy in a password manager. The host's secret store holds a third, for the nightly command only.
3. Never keep the key beside the backups, in an email or in this project. The portal itself never gets it.
4. After a change of the key, keep the old one for as long as any backup needs it. Each `about.json` names its key by a short code, which reveals nothing.
5. If somebody leaves, make a new key.

| Key holder | Name                |
| ---------- | ------------------- |
| First      | Not confirmed (D20) |
| Second     | Not confirmed (D20) |

## Every night

The host's schedule runs this in the portal's folder, with `DATABASE_MIGRATION_URL`, `BACKUP_KEY`, `BACKUP_DIR` and the settings of the environment:

```
node dist/backup.mjs
```

**Without a storage service** (D19) the command keeps every record. If the records name no file, that is a good backup. If they do name files, the backup is kept, but the command ends with an error, says how many files are missing, and the monitor tells people.

PostgreSQL's own programs, version 17, must be installed. Set `PG_BIN` if they are not on the path. The command makes the backup, opens every part again, and writes the time of the last good one for the monitor. It ends with an error if anything is wrong.

- **`BACKUP_DIR` must be in another place than the database,** and nobody should be able to delete from it with the login of the portal. A backup on the same server is lost with the server.
- `BACKUP_KEEP_DAYS` stays empty until ICF Nigeria has agreed a period. Nothing is removed before that. With a period, older ones go only after a new good one, and the three newest whole ones always stay.
- The command reads private files from the portal's own storage. When a storage service is chosen (D19), its files must be added and this practised again.

## What we propose. ICF Nigeria decides

| Question                          | Our proposal                         | Agreed   |
| --------------------------------- | ------------------------------------ | -------- |
| How much may be lost at worst?    | One day, with a backup each night    | No (D20) |
| How long may the portal be away?  | One working day                      | No (D20) |
| How long is a backup kept?        | 35 days                              | No (D21) |
| How often is a restore practised? | Every month, and before each release | No (D20) |

If losing a day of payments is too much, the database needs continuous backups. A managed database usually offers them: see the [hosting comparison](../hosting-options.md).

## An alert came

| Alert                          | What to do                                                                                                                                                                                |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The last backup failed         | Read its message. Correct the cause: the disk, the database or a setting. Run it again                                                                                                    |
| Files were missing             | The backup was kept, but storage lacks files that the records name. Do not remove older backups. Find the files. If it says "no storage service is connected", check `STORAGE_MODE` first |
| No good backup of the last day | Run it now. Two missed nights are an incident: see [running the portal](operations.md)                                                                                                    |

## Restore

A restore never overwrites anything. It needs an **empty** database and an **empty** folder.

1. Ask the person who may decide. Everything after the backup is lost. See "Restore a backup" in [running the portal](operations.md).
2. Check it: `node dist/backup.mjs check <folder of the backup>`.
3. Create an empty database, owned by the owner's login. Put its address in `RESTORE_DATABASE_URL`.
4. `node dist/backup.mjs restore <folder of the backup> <empty folder for files>`. It compares every record, every rule and every file, and must say `yes` twice.
5. For a practice: write down the time, then remove the copy. It holds real people's details if the backup does. **Practise a production backup only where production data may be.**
6. For a real restore: create the logins first if the database is on a new server, run `node dist/migrate.mjs` for the new database to be sure of the rights, then point the portal to the new database and folder.

A program with the settings of another environment refuses the restored database, so a copy of production can never send its emails or take payments elsewhere.
