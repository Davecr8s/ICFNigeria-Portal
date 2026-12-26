# Runbook: local development

| Problem                                                                  | What to do                                                                                                        |
| ------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------- |
| Lost the synthetic account password, or local data is a mess             | `npm run db:reset -- --yes`, then `npm run db:seed`. This erases the local development database only              |
| "Invalid environment settings" at startup                                | The message names each setting. Compare `.env.local` with `.env.example`                                          |
| "database unreachable" at `/api/health`                                  | Check that the Windows service `postgresql-x64-17` is running                                                     |
| Port 3000 is busy                                                        | Find the owner first. Then run `npm run dev -- --port 3001` and set `APP_URL` to match                            |
| Port 3210 is busy (browser tests)                                        | Stop only a server you started. Otherwise change the port in `playwright.config.ts` and `.env.test.local`         |
| Emails do not appear in `.data/email`                                    | Start `npm run worker:dev`. Open the newest `.html` file in that folder. Failures are on the Background jobs page |
| An uploaded file stays "Being checked"                                   | Start `npm run worker:dev`                                                                                        |
| The worker warns `file_missing` right after the sample records were made | Nothing is wrong. The samples have details of files and no files behind them                                      |
| Every Vitest file fails to "find the runner"                             | Use the npm scripts rather than `npx vitest`. They correct a Windows drive-letter problem                         |
| Need a clean start                                                       | Keep the `.env*.local` files, run `npm ci`, then `npm run db:migrate`                                             |

`setup:local` never overwrites settings files. If you delete them, running it again issues new database passwords.
