# Supabase

This directory holds local Supabase CLI configuration and the checked-in Edge Function sources. Commit reviewed migrations and function source, but leave out local CLI state such as `.temp/` and any file with secrets, like `functions/.env`.

The remote database has migration history that has not yet been imported as a verified baseline. Read [`docs/MIGRATIONS.md`](../docs/MIGRATIONS.md) before adding or applying a migration. Seeds are disabled by default. No Docker-based local database or production database is used by the Edge Function unit tests.

Run `supabase --help` to see what the CLI can do, or read the [local development guide](https://supabase.com/docs/guides/local-development).

[Supabase](https://supabase.com) is an open source Postgres development platform.
